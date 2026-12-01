import { useCallback, useEffect, useRef, useState } from "react";
import {
  LOCALES,
  preferredLocale,
  toApiError,
  type AdminOverview,
  type Copy,
  type Locale,
} from "@assma/shared";
import { useAdminSession, type AdminSession } from "./session";

function Brand({ copy }: { copy: Copy }) {
  return (
    <div className="brand">
      <img src="/icon.svg" width={30} height={30} alt="" />
      <div>
        assma
        <small>{copy.admin.subtitle}</small>
      </div>
    </div>
  );
}

/**
 * Sends the person to yappio-auth right away; shows itself only with an error, such as a
 * sign-in without the admin role, so that cannot loop.
 */
function Login({ session, copy }: { session: AdminSession; copy: Copy }) {
  const leaving = !session.error;
  const sent = useRef(false);

  useEffect(() => {
    if (leaving && !sent.current) {
      sent.current = true;
      session.signIn();
    }
  }, [leaving, session]);

  if (leaving) {
    return null;
  }
  return (
    <main className="access">
      <Brand copy={copy} />
      <section className="access-card">
        <h1>{copy.admin.loginTitle}</h1>
        {session.error && (
          <p className="alert error" role="alert">
            {session.error}
          </p>
        )}
        <button className="button" type="button" onClick={session.signIn}>
          {copy.auth.login}
        </button>
        <p className="muted">{copy.auth.hostedHint}</p>
      </section>
    </main>
  );
}

function Overview({
  session,
  locale,
  onLocale,
}: {
  session: AdminSession;
  locale: Locale;
  onLocale: (locale: Locale) => void;
}) {
  const copy = LOCALES[locale];
  const { api, signOut } = session;
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      setOverview(await api.adminOverview());
    } catch (failure) {
      // An expired session or a demoted account returns to the login.
      const apiError = toApiError(failure);
      if (apiError.isUnauthorized || apiError.status === 403) {
        signOut(apiError.isUnauthorized ? copy.common.sessionExpired : copy.admin.noPermission);
      } else {
        setError(copy.common.error);
      }
    } finally {
      setBusy(false);
    }
  }, [api, copy, signOut]);

  useEffect(() => {
    void load();
  }, [api]);

  const tiles = overview
    ? [
        [copy.admin.users, overview.users],
        [copy.admin.newUsersThisWeek, overview.newUsersThisWeek],
      ]
    : [];

  return (
    <div className="app">
      <header className="app-header">
        <Brand copy={copy} />
        <div className="header-actions">
          <span className="muted">{session.profile?.name}</span>
          <select
            className="pill"
            value={locale}
            onChange={(event) => onLocale(event.target.value as Locale)}
            aria-label={copy.common.language}
          >
            {(Object.keys(LOCALES) as Locale[]).map((option) => (
              <option key={option} value={option}>
                {option.toUpperCase()}
              </option>
            ))}
          </select>
          <button type="button" className="pill" onClick={() => signOut()}>
            {copy.auth.logout}
          </button>
        </div>
      </header>
      <main className="main">
        <div className="page-heading">
          <h1>{copy.admin.overview}</h1>
          <button type="button" className="pill" disabled={busy} onClick={() => void load()}>
            {busy ? copy.common.loading : copy.admin.refresh}
          </button>
        </div>
        <p className="muted">{copy.admin.privacyNote}</p>
        {error && (
          <p className="alert error" role="alert">
            {error}
          </p>
        )}
        {overview && (
          <>
            <div className="tiles">
              {tiles.map(([label, value]) => (
                <div className="tile" key={String(label)}>
                  <span className="muted">{label}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
            <p className="muted small">
              {copy.admin.version} {overview.system.version} · {copy.admin.database}{" "}
              {overview.system.database}
            </p>
          </>
        )}
      </main>
    </div>
  );
}

export default function App() {
  // Kept in memory only: the admin panel stores nothing but the sign-in.
  const [locale, setLocale] = useState<Locale>(() =>
    preferredLocale(navigator.languages ?? [navigator.language]),
  );
  const session = useAdminSession(LOCALES[locale]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  if (session.starting) {
    // Coming back from yappio-auth, or on the way there.
    return null;
  }
  return session.profile ? (
    <Overview session={session} locale={locale} onLocale={setLocale} />
  ) : (
    <Login session={session} copy={LOCALES[locale]} />
  );
}
