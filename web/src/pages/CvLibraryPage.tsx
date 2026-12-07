import { useEffect, useState } from "react";
import { CV_THEMES, cssColor, SAVED_CV_LIMITS, toApiError, type SavedCv } from "@assma/shared";
import { Icon } from "../components/Icon";
import type { Preferences } from "../lib/preferences";
import { linkHandler } from "../lib/router";
import type { Session } from "../lib/session";

/**
 * The person's prepared CVs, for example one per specialisation or language. Each opens in
 * the CV editor; any project can load one under "Saved CVs" and tailor it further.
 */
export function CvLibraryPage({
  session,
  preferences,
}: {
  session: Session;
  preferences: Preferences;
}) {
  const { copy, locale } = preferences;
  const text = copy.cv;
  const library = text.library;
  const { api, signOut } = session;
  const [list, setList] = useState<SavedCv[] | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function fail(failure: unknown) {
    const apiError = toApiError(failure);
    if (apiError.isUnauthorized) {
      signOut(copy.common.sessionExpired);
      return;
    }
    setError(copy.common.error);
  }

  useEffect(() => {
    let active = true;
    api
      .savedCvs()
      .then((loaded) => active && setList(loaded))
      .catch((failure: unknown) => active && fail(failure));
    return () => {
      active = false;
    };
  }, [api]);

  async function remove(entry: SavedCv) {
    setBusy(true);
    setError("");
    try {
      await api.deleteSavedCv(entry.id);
      setList((current) => (current ?? []).filter((item) => item.id !== entry.id));
      setStatus(library.deleted(entry.name));
      setConfirming(null);
    } catch (failure) {
      fail(failure);
    } finally {
      setBusy(false);
    }
  }

  const limitReached = (list?.length ?? 0) >= SAVED_CV_LIMITS.perAccount;
  const date = (value: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(value));

  return (
    <div className="page wide cv-library">
      <div className="page-header">
        <div>
          <h1>{library.title}</h1>
          <p className="lead">{library.lead}</p>
        </div>
        {limitReached ? (
          <span className="pill" aria-disabled="true">
            <Icon name="plus" />
            {library.create}
          </span>
        ) : (
          <a className="button primary" href="/cv/new" onClick={linkHandler("/cv/new")}>
            <Icon name="plus" />
            {library.create}
          </a>
        )}
      </div>
      {error && (
        <p className="alert error" role="alert">
          {error}
        </p>
      )}
      <p className="status" aria-live="polite">
        {status}
      </p>
      {list === null ? (
        !error && <p className="muted">{copy.common.loading}</p>
      ) : list.length === 0 ? (
        <div className="card empty-card">
          <p>{library.empty}</p>
          <a className="button primary" href="/cv/new" onClick={linkHandler("/cv/new")}>
            {library.create}
          </a>
        </div>
      ) : (
        <>
          <ul className="cv-library-list">
            {list.map((entry) => {
              const palette = CV_THEMES[entry.cv.design.theme];
              const language = entry.cv.language
                ? text.languageNames[entry.cv.language]
                : text.languageNames[locale];
              const path = `/cv/${entry.id}`;
              return (
                <li key={entry.id} className="card cv-library-item">
                  <span
                    className="cv-library-swatch"
                    aria-hidden="true"
                    style={{
                      background: `linear-gradient(135deg, ${cssColor(palette.panel)} 0 55%, ${cssColor(palette.accent)} 55% 100%)`,
                    }}
                  />
                  <div className="cv-library-body">
                    <h2>
                      <a className="link" href={path} onClick={linkHandler(path)}>
                        {entry.name}
                      </a>
                    </h2>
                    <p className="muted small">
                      {[
                        entry.cv.translate ? `${language} · ${library.translated}` : language,
                        text.layouts[entry.cv.design.layout],
                        text.themes[entry.cv.design.theme],
                        library.references(entry.cv.referenceIds.length),
                        library.updated(date(entry.updatedAt)),
                      ].join(" · ")}
                    </p>
                  </div>
                  <div className="cv-library-actions">
                    {confirming === entry.id ? (
                      <>
                        <span className="small">{library.confirmDelete(entry.name)}</span>
                        <button
                          type="button"
                          className="button destructive compact"
                          onClick={() => void remove(entry)}
                          disabled={busy}
                        >
                          <Icon name="trash" size={16} />
                          {library.delete}
                        </button>
                        <button
                          type="button"
                          className="pill"
                          onClick={() => setConfirming(null)}
                          disabled={busy}
                        >
                          {text.cancel}
                        </button>
                      </>
                    ) : (
                      <>
                        <a className="pill secondary" href={path} onClick={linkHandler(path)}>
                          {library.open}
                        </a>
                        <button
                          type="button"
                          className="pill destructive"
                          onClick={() => {
                            setConfirming(entry.id);
                            setStatus("");
                          }}
                        >
                          {library.delete}
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="muted small">{library.useHint}</p>
          {limitReached && (
            <p className="muted small">{library.limit(SAVED_CV_LIMITS.perAccount)}</p>
          )}
        </>
      )}
    </div>
  );
}
