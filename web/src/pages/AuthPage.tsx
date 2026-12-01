import { useEffect, useRef } from "react";
import { Wordmark } from "../components/GrapeMark";
import { LocaleSelect, ThemeButton } from "../components/Controls";
import { SiteFooter } from "../components/SiteFooter";
import type { Preferences } from "../lib/preferences";
import { hasSeed } from "../lib/seed";
import { linkHandler } from "../lib/router";
import type { Session } from "../lib/session";

/**
 * Signing in and registering happen on yappio-auth, in assma's look, so this page sends the
 * person there right away. It shows itself only when a sign-in came back without success (an
 * error, or "Back to assma" on yappio-auth), so that cannot loop.
 */
export function AuthPage({
  mode,
  session,
  preferences,
}: {
  mode: "login" | "signup";
  session: Session;
  preferences: Preferences;
}) {
  const { copy } = preferences;
  const signup = mode === "signup";
  // A project typed on the landing page opens in the editor right away.
  const returnTo = hasSeed() ? "/projects/new" : "/dashboard";
  const leaving = !session.error;
  const sent = useRef(false);

  useEffect(() => {
    if (leaving && !sent.current) {
      sent.current = true;
      session.signIn(returnTo);
    }
  }, [leaving, returnTo, session]);

  if (leaving) {
    return null;
  }

  return (
    <main className="access">
      <header className="access-header">
        <a href="/" onClick={linkHandler("/")} aria-label={copy.auth.back}>
          <Wordmark />
        </a>
        <div className="header-actions">
          <LocaleSelect preferences={preferences} />
          <ThemeButton preferences={preferences} />
        </div>
      </header>
      <section className="access-card">
        <h1>{signup ? copy.auth.signupTitle : copy.auth.loginTitle}</h1>
        <p className="muted">{signup ? copy.auth.signupLead : copy.auth.loginLead}</p>
        {session.notice && <p className="alert">{session.notice}</p>}
        {session.error && (
          <p className="alert error" role="alert">
            {session.error}
          </p>
        )}
        <button className="button" type="button" onClick={() => session.signIn(returnTo)}>
          {signup ? copy.auth.signup : copy.auth.login}
        </button>
        <p className="muted">{copy.auth.hostedHint}</p>
      </section>
      <SiteFooter preferences={preferences} />
    </main>
  );
}
