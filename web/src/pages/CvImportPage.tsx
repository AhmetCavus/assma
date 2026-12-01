import { useEffect, useRef, useState } from "react";
import {
  CV_IMPORT_LIMITS,
  cvImportRequestSchema,
  estimateCvSeconds,
  formatPeriod,
  isKnownReference,
  profileFill,
  referenceInputSchema,
  suggestionInput,
  toApiError,
  type CvImportJob,
  type Experience,
  type ExperienceProfile,
  type Copy,
  type CvSuggestions,
  type ReferenceSuggestion,
} from "@assma/shared";
import { extractCvText, ExtractionError } from "../lib/cvText";
import { setFlash } from "../lib/flash";
import { jobsChanged, useJobs } from "../lib/jobs";
import type { Preferences } from "../lib/preferences";
import { linkHandler, navigate } from "../lib/router";
import type { Session } from "../lib/session";
import { PencilIcon, ReferenceForm } from "./ExperiencePage";

type Step = "choose" | "extracting" | "reading" | "review";
type Reviewed = ReferenceSuggestion & { key: number; selected: boolean; known: boolean };

const PROFILE_FIELDS = [
  "name",
  "headline",
  "location",
  "address",
  "phone",
  "email",
  "website",
  "summary",
  "certificates",
  "languages",
  "education",
  "hobbies",
] as const;

type ProfileSuggestion = CvSuggestions["profile"];

/** Label and readable value of one profile field in the import review. */
function describeField(
  field: (typeof PROFILE_FIELDS)[number],
  profile: Partial<ProfileSuggestion>,
  copy: Copy,
): { label: string; shown: string } {
  const text = copy.experience;
  switch (field) {
    case "certificates":
      return {
        label: text.certificatesTitle,
        shown: (profile.certificates ?? []).map((certificate) => certificate.name).join(", "),
      };
    case "languages":
      return {
        label: text.languagesTitle,
        shown: (profile.languages ?? [])
          .map((language) => `${language.name} (${text.levels[language.level]})`)
          .join(", "),
      };
    case "education":
      return {
        label: text.educationTitle,
        shown: (profile.education ?? []).map((entry) => entry.degree).join(", "),
      };
    case "hobbies":
      return { label: text.hobbies, shown: (profile.hobbies ?? []).join(", ") };
    default:
      return { label: text[field], shown: profile[field] ?? "" };
  }
}

const valid = (suggestion: ReferenceSuggestion) =>
  referenceInputSchema.safeParse(suggestionInput(suggestion)).success;

export function CvImportPage({
  session,
  preferences,
}: {
  session: Session;
  preferences: Preferences;
}) {
  const { copy, locale } = preferences;
  const text = copy.cvImport;
  const { api, signOut } = session;
  const [step, setStep] = useState<Step>("choose");
  const [available, setAvailable] = useState<boolean | null>(null);
  const [experience, setExperience] = useState<Experience | null>(null);
  const [source, setSource] = useState("");
  const [pasted, setPasted] = useState("");
  const [job, setJob] = useState<CvImportJob | null>(null);
  const [suggestions, setSuggestions] = useState<Reviewed[]>([]);
  const [profile, setProfile] = useState<Partial<ProfileSuggestion>>({});
  const [useProfile, setUseProfile] = useState(true);
  const [editing, setEditing] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [now, setNow] = useState(Date.now());
  const fileInput = useRef<HTMLInputElement>(null);
  const { markSeen } = useJobs();

  function fail(failure: unknown, fallback = copy.common.error) {
    const apiError = toApiError(failure);
    if (apiError.isUnauthorized) {
      signOut(copy.common.sessionExpired);
      return;
    }
    if (apiError.status === 413) {
      setError(text.tooLong);
      return;
    }
    const messages: Record<string, string> = {
      too_many_attempts: text.tooMany,
      reference_limit: copy.experience.referenceLimit,
      not_found: text.expired,
    };
    setError(messages[apiError.code] ?? fallback);
  }

  // The import runs on the server: coming back here picks up the latest one, from any device.
  useEffect(() => {
    let active = true;
    Promise.all([api.cvImportStatus(), api.experience(), api.jobs()])
      .then(async ([status, current, jobs]) => {
        if (!active) {
          return;
        }
        setAvailable(status.available);
        setExperience(current);
        const latest = jobs.find((entry) => entry.kind === "cv");
        if (!latest) {
          return;
        }
        if (latest.state === "queued" || latest.state === "reading") {
          setJob({ id: latest.id } as CvImportJob);
          setStep("reading");
        } else if (latest.state === "done") {
          const finished = await api.cvImport(latest.id);
          if (active && finished.suggestions) {
            markSeen(latest.id);
            setJob(finished);
            setSource(finished.text ?? "");
            review(finished, current);
          }
        } else if (!latest.seen) {
          markSeen(latest.id);
          setError(latest.error === "timeout" ? text.timeout : text.failed);
        }
      })
      .catch((failure: unknown) => active && fail(failure));
    return () => {
      active = false;
    };
  }, [api]);

  // Poll the job every two seconds while the model reads.
  useEffect(() => {
    if (step !== "reading" || !job || !experience) {
      return;
    }
    let active = true;
    const poll = async () => {
      try {
        const next = await api.cvImport(job.id);
        if (!active) {
          return;
        }
        setJob(next);
        if (next.state === "done" && next.suggestions) {
          markSeen(next.id);
          setSource(next.text ?? "");
          review(next, experience);
        } else if (next.state === "failed") {
          markSeen(next.id);
          setError(next.error === "timeout" ? text.timeout : text.failed);
          setStep("choose");
        }
      } catch (failure) {
        if (active) {
          fail(failure);
          setStep("choose");
        }
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 2000);
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    // Background tabs slow timers down; catch up as soon as the tab is visible again.
    const visible = () => {
      if (document.visibilityState === "visible") {
        setNow(Date.now());
        void poll();
      }
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.clearInterval(clock);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [step, job?.id, experience]);

  function review(finished: CvImportJob, current: Experience) {
    const found = finished.suggestions?.references ?? [];
    setSuggestions(
      found.map((suggestion, key) => {
        const known = isKnownReference(suggestion, current.references);
        return { ...suggestion, key, known, selected: !known && valid(suggestion) };
      }),
    );
    // An unsaved profile is only the account's draft: everything the CV states may fill it.
    const fill = profileFill(
      current.profile.updatedAt === null ? null : current.profile,
      finished.suggestions!.profile,
    );
    setProfile(fill);
    setUseProfile(Object.keys(fill).length > 0);
    setStep("review");
  }

  async function start(cvText: string) {
    const request = cvImportRequestSchema.safeParse({ text: cvText });
    if (!request.success) {
      const issue = request.error.issues[0]?.message;
      setError(issue === "too_long" ? text.tooLong : text.tooShort);
      setStep("choose");
      return;
    }
    setError("");
    setSource(request.data.text);
    try {
      await api.startCvImport({ text: request.data.text });
      // Nobody has to wait here: the assistant reports when the suggestions are ready.
      jobsChanged();
      setFlash(copy.jobs.started.cv);
      navigate("/experience");
    } catch (failure) {
      fail(failure, text.failed);
      setStep("choose");
    }
  }

  async function readFile(file: File) {
    setError("");
    setStep("extracting");
    try {
      await start(await extractCvText(file));
    } catch (failure) {
      if (failure instanceof ExtractionError) {
        setError(text[failure.problem]);
      } else {
        setError(copy.common.error);
      }
      setStep("choose");
    }
  }

  async function cancel() {
    if (job) {
      await api.cancelCvImport(job.id).catch(() => undefined);
      jobsChanged();
    }
    setJob(null);
    setStep("choose");
  }

  async function apply() {
    const chosen = suggestions.filter((suggestion) => suggestion.selected && valid(suggestion));
    const includeProfile = useProfile && Object.keys(profile).length > 0;
    if (chosen.length === 0 && !includeProfile) {
      setError(text.nothingSelected);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await api.applyCvImport({
        profile: includeProfile ? profile : null,
        references: chosen.map(suggestionInput),
        jobId: job?.id ?? null,
      });
      jobsChanged();
      setFlash(copy.experience.imported(result.references, result.profileFields.length));
      navigate("/experience");
    } catch (failure) {
      fail(failure);
    } finally {
      setBusy(false);
    }
  }

  const back = (
    <a className="link" href="/experience" onClick={linkHandler("/experience")}>
      ← {text.back}
    </a>
  );

  if (step === "review") {
    const period = (suggestion: ReferenceSuggestion) =>
      suggestion.start
        ? formatPeriod(
            suggestion.start,
            suggestion.ongoing ? null : (suggestion.end ?? suggestion.start),
            locale,
            copy.experience.today,
          )
        : "";
    const selectedCount =
      suggestions.filter((suggestion) => suggestion.selected).length +
      (useProfile && Object.keys(profile).length > 0 ? 1 : 0);
    return (
      <div className="page wide">
        {back}
        <h1>{text.reviewTitle}</h1>
        <p className="lead">{text.reviewLead}</p>
        {error && (
          <p className="alert error" role="alert">
            {error}
          </p>
        )}
        <div className="import-grid">
          <section className="card" aria-labelledby="source-title">
            <h2 id="source-title">{text.sourceTitle}</h2>
            <pre className="source-document">{source}</pre>
          </section>
          <section className="card" aria-labelledby="suggestions-title">
            <h2 id="suggestions-title">{text.suggestionsTitle}</h2>
            {suggestions.length === 0 && <p className="muted">{text.nothingFound}</p>}
            <ul className="suggestion-list">
              <li className="suggestion">
                {Object.keys(profile).length > 0 ? (
                  <label className="suggestion-choice">
                    <input
                      type="checkbox"
                      checked={useProfile}
                      onChange={(event) => setUseProfile(event.target.checked)}
                    />
                    <span>
                      <strong>{text.profileSuggestion}</strong>
                      <span className="muted small">{text.profileFillHint}</span>
                      {PROFILE_FIELDS.filter((field) => profile[field] !== undefined).map(
                        (field) => {
                          const value = profile[field]!;
                          const { label, shown } = describeField(field, profile, copy);
                          return (
                            <span key={field} className="suggestion-detail">
                              {label}: {shown}
                            </span>
                          );
                        },
                      )}
                    </span>
                  </label>
                ) : (
                  <p className="muted small">{text.profileNothing}</p>
                )}
              </li>
              {suggestions.map((suggestion) => {
                const ready = valid(suggestion);
                const update = (changes: Partial<Reviewed>) =>
                  setSuggestions((current) =>
                    current.map((item) =>
                      item.key === suggestion.key ? { ...item, ...changes } : item,
                    ),
                  );
                if (editing === suggestion.key) {
                  return (
                    <li key={suggestion.key} className="suggestion">
                      <ReferenceForm
                        title={suggestion.organization || suggestion.role}
                        initial={{ ...suggestion, start: suggestion.start ?? "" }}
                        copy={copy}
                        onSave={async (input) => {
                          const parsed = referenceInputSchema.parse(input);
                          update({
                            ...parsed,
                            end: parsed.end,
                            ongoing: parsed.end === null,
                            selected: true,
                          });
                          setEditing(null);
                        }}
                        onCancel={() => setEditing(null)}
                        onFailure={() => setError(copy.common.error)}
                      />
                    </li>
                  );
                }
                return (
                  <li key={suggestion.key} className="suggestion">
                    <label className="suggestion-choice">
                      <input
                        type="checkbox"
                        checked={suggestion.selected}
                        disabled={!ready}
                        onChange={(event) => update({ selected: event.target.checked })}
                      />
                      <span>
                        <strong>{suggestion.organization || "—"}</strong>
                        <span>
                          {[suggestion.role, period(suggestion)].filter(Boolean).join(" · ")}
                        </span>
                        {suggestion.skills.length > 0 && (
                          <span className="muted small">{suggestion.skills.join(" · ")}</span>
                        )}
                        {suggestion.known && <span className="tag">{text.known}</span>}
                        {!ready && <span className="tag warn">{text.needsReview}</span>}
                      </span>
                    </label>
                    <button
                      type="button"
                      className="icon-button small-button"
                      onClick={() => setEditing(suggestion.key)}
                      aria-label={`${text.edit}: ${suggestion.organization}`}
                      title={text.edit}
                    >
                      <PencilIcon />
                    </button>
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              className="button full"
              onClick={() => void apply()}
              disabled={busy || editing !== null || selectedCount === 0}
            >
              {busy ? copy.common.working : text.apply}
            </button>
            <button type="button" className="link" onClick={() => void cancel()}>
              {text.startOver}
            </button>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      {back}
      <h1>{text.title}</h1>
      <p className="lead">{text.lead}</p>
      {error && (
        <p className="alert error" role="alert">
          {error}
        </p>
      )}
      {available === false && (
        <p className="alert error" role="alert">
          {text.unavailable}
        </p>
      )}
      {step === "reading" || step === "extracting" ? (
        <section className="card progress-card" aria-live="polite">
          <div className="spinner" aria-hidden="true" />
          <div>
            <h2>
              {step === "extracting"
                ? text.extracting
                : job?.state === "queued" && job.position > 0
                  ? text.queued(job.position)
                  : text.reading}
            </h2>
            {step === "reading" && (
              <>
                <p className="muted">
                  {(() => {
                    const estimate = estimateCvSeconds(source.length);
                    return text.readingHint(
                      Math.max(1, Math.round(estimate.min / 60)),
                      Math.max(1, Math.ceil(estimate.max / 60)),
                    );
                  })()}
                </p>
                <p>
                  {job && job.parts > 1 && job.part > 0 && (
                    <strong>{text.part(job.part, job.parts)} · </strong>
                  )}
                  {text.found(job?.found ?? 0)}{" "}
                  {job?.startedAt && (
                    <span className="muted">
                      ·{" "}
                      {text.elapsed(
                        Math.max(0, Math.round((now - Date.parse(job.startedAt)) / 1000)),
                      )}
                    </span>
                  )}
                </p>
                <p className="muted small">{copy.jobs.leaveHint}</p>
                <button type="button" className="pill" onClick={() => void cancel()}>
                  {text.cancel}
                </button>
              </>
            )}
          </div>
        </section>
      ) : (
        <section className="card" aria-labelledby="choose-title">
          <h2 id="choose-title">{text.chooseTitle}</h2>
          <p className="muted">{text.chooseLead}</p>
          <div
            className={`dropzone ${dragging ? "active" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              const file = event.dataTransfer.files[0];
              if (file && available) {
                void readFile(file);
              }
            }}
          >
            <button
              type="button"
              className="button"
              disabled={!available}
              onClick={() => fileInput.current?.click()}
            >
              {text.chooseFile}
            </button>
            <span className="muted">{text.dropHint}</span>
            <input
              ref={fileInput}
              type="file"
              hidden
              accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) {
                  void readFile(file);
                }
              }}
            />
          </div>
          <form
            className="form compact"
            onSubmit={(event) => {
              event.preventDefault();
              void start(pasted);
            }}
          >
            <label>
              {text.pasteLabel}
              <textarea
                value={pasted}
                onChange={(event) => setPasted(event.target.value)}
                rows={8}
                maxLength={CV_IMPORT_LIMITS.text + 2000}
              />
            </label>
            <div className="form-actions">
              <button
                className="button"
                disabled={!available || pasted.trim().length < CV_IMPORT_LIMITS.minText}
              >
                {text.read}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
