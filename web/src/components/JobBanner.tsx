import { isRunning, type JobKind } from "@assma/shared";
import { jobPath, jobsChanged, useJobs } from "../lib/jobs";
import type { Preferences } from "../lib/preferences";
import { linkHandler } from "../lib/router";
import type { Session } from "../lib/session";

/**
 * Background work on this page's subject: still running (with a way to cancel), or, for a
 * CV import, finished and waiting for the review.
 */
export function JobBanner({
  kind,
  subject,
  session,
  preferences,
}: {
  kind: Exclude<JobKind, "assistant">;
  subject?: string | null;
  session: Session;
  preferences: Preferences;
}) {
  const text = preferences.copy.jobs;
  const { latest } = useJobs();
  const job = latest(kind, subject);
  if (!job) {
    return null;
  }
  if (isRunning(job)) {
    return (
      <section className="card progress-card job-banner" aria-live="polite">
        <div className="spinner" aria-hidden="true" />
        <div>
          <strong>
            {job.state === "queued" && job.position > 0
              ? text.queued(job.position)
              : text.running[kind]}
          </strong>
          <p className="muted small">{text.leaveHint}</p>
        </div>
        <button
          type="button"
          className="pill"
          onClick={() => void session.api.cancelJob(job.id).finally(jobsChanged)}
        >
          {text.cancel}
        </button>
      </section>
    );
  }
  if (kind === "cv" && job.state === "done") {
    const path = jobPath(job);
    return (
      <section className="card job-banner">
        <p>{text.reviewWaiting}</p>
        <a className="button small" href={path} onClick={linkHandler(path)}>
          {text.open.cv}
        </a>
      </section>
    );
  }
  return null;
}

/** A short note on a list row: the model is working on it, or its suggestions are ready. */
export function JobTag({
  kind,
  subject,
  preferences,
}: {
  kind: "listing" | "fit";
  subject: string;
  preferences: Preferences;
}) {
  const text = preferences.copy.jobs.badge;
  const job = useJobs().latest(kind, subject);
  if (!job) {
    return null;
  }
  if (isRunning(job)) {
    return (
      <span className="tag job-tag is-running">
        {kind === "listing" ? text.reading : text.assessing}
      </span>
    );
  }
  return kind === "listing" && job.state === "done" ? (
    <span className="tag job-tag">{text.ready}</span>
  ) : null;
}
