import { useCallback, useEffect, useMemo, useState } from "react";
import { createAuth, YappioClient } from "yappio-client";
import { AssmaApi, type AccountInfo, type Copy } from "@assma/shared";
import type { Preferences } from "./preferences";

export const apiBase = import.meta.env.VITE_API_URL || "http://localhost:4100";
/** yappio-auth, where people sign in, register and manage their account. */
export const authIssuer = import.meta.env.VITE_AUTH_ISSUER || "https://auth.yappai.de";
/** The API's resource as registered in yappio-auth; its public address unless set. */
const apiResource = import.meta.env.VITE_API_RESOURCE || apiBase;

/** Set when a silent restore found no session, so this tab does not try again. */
const SIGNED_OUT = "assma.signedOut";

function remember(signedOut: boolean): void {
  try {
    if (signedOut) {
      sessionStorage.setItem(SIGNED_OUT, "1");
    } else {
      sessionStorage.removeItem(SIGNED_OUT);
    }
  } catch {
    // Without storage, a reload of a workspace page restores once more.
  }
}

function knownSignedOut(): boolean {
  try {
    return sessionStorage.getItem(SIGNED_OUT) === "1";
  } catch {
    return false;
  }
}

export type Session = ReturnType<typeof useSession>;

/**
 * Sign-in through yappio-auth: Authorization Code with PKCE, tokens in memory only. A reload
 * of a page that needs a session restores it with one redirect; the role comes from the API.
 */
export function useSession(
  preferences: Pick<Preferences, "locale" | "theme" | "copy">,
  needsSession: (path: string) => boolean,
) {
  const { copy } = preferences;
  const auth = useMemo(
    () =>
      createAuth({
        issuer: authIssuer,
        clientId: "assma-web",
        redirectUri: `${window.location.origin}/auth/callback`,
        resource: apiResource,
        locale: () => document.documentElement.lang,
        theme: () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"),
      }),
    [],
  );
  const client = useMemo(() => new YappioClient({ baseUrl: apiBase, auth }), [auth]);
  const api = useMemo(() => new AssmaApi(client), [client]);
  const [profile, setProfile] = useState<AccountInfo | null>(null);
  const [starting, setStarting] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const unsubscribe = auth.subscribe((event) => {
      if (event.type === "signed_out") {
        setProfile(null);
      }
    });
    void start().then((leaving) => {
      if (!leaving) {
        setStarting(false);
      }
    });
    return unsubscribe;

    /** Resolves `true` when the page is on its way to yappio-auth. */
    async function start(): Promise<boolean> {
      if (auth.isRedirect()) {
        const result = await auth.handleRedirect();
        // handleRedirect put the page's own address back; let the router see it.
        window.dispatchEvent(new PopStateEvent("popstate"));
        if (result.status === "signed_in") {
          remember(false);
          try {
            setProfile(await api.account());
          } catch {
            setError(copy.common.error);
          }
        } else if (result.status === "signed_out") {
          remember(true);
        } else {
          setError(copy.auth.loginFailed);
        }
        return false;
      }
      if (needsSession(window.location.pathname) && !knownSignedOut()) {
        await auth.restore();
        return true;
      }
      return false;
    }
    // Runs once per page load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signIn = useCallback(
    (returnTo = "/dashboard") => {
      remember(false);
      void auth.signIn(returnTo);
    },
    [auth],
  );

  const signOut = useCallback(
    (message = "") => {
      setProfile(null);
      setNotice(message);
      remember(true);
      if (auth.state === "signed_in") {
        // Ends the yappio-auth session too and comes back to the start page.
        void auth.signOut();
      }
    },
    [auth],
  );

  /** Password, second factor and account deletion, on yappio-auth. */
  const accountUrl = `${authIssuer}/account?app=assma`;

  return { api, profile, starting, error, notice, setError, signIn, signOut, accountUrl };
}
