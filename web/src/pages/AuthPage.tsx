import { Wordmark } from "../components/GrapeMark";
import { LocaleSelect, ThemeButton } from "../components/Controls";
import { SiteFooter } from "../components/SiteFooter";
import type { Preferences } from "../lib/preferences";
import { hasSeed } from "../lib/seed";
import { linkHandler } from "../lib/router";
import type { Session } from "../lib/session";

/**
 * Signing in and registering happen on yappio-auth, in assma's look; this page only explains
 * where the person is going and sends them there.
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
