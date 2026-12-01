import { useCallback, useEffect, useMemo, useState } from "react";
import { createAuth, YappioClient } from "yappio-client";
import { AssmaApi, isAdministrator, type AccountInfo, type Copy } from "@assma/shared";

export const apiBase = import.meta.env.VITE_API_URL || "http://localhost:4100";
const authIssuer = import.meta.env.VITE_AUTH_ISSUER || "https://auth.yappai.de";
const apiResource = import.meta.env.VITE_API_RESOURCE || apiBase;
/** Set when a silent restore found no session, so this tab does not try again. */
const SIGNED_OUT = "assma-admin.signedOut";

function remember(signedOut: boolean): void {
  try {
    if (signedOut) {
      sessionStorage.setItem(SIGNED_OUT, "1");
    } else {
      sessionStorage.removeItem(SIGNED_OUT);
    }
  } catch {
    // Without storage, a reload restores once more.
  }
}

function knownSignedOut(): boolean {
  try {
    return sessionStorage.getItem(SIGNED_OUT) === "1";
  } catch {
    return false;
  }
}

export type AdminSession = ReturnType<typeof useAdminSession>;

/**
 * Signs in through yappio-auth with assma's admin client, which yappio-auth opens to admin and
 * root only. The API checks the role again on every request, so this only decides what the
 * panel shows.
 */
export function useAdminSession(copy: Copy) {
  const auth = useMemo(
    () =>
      createAuth({
        issuer: authIssuer,
        clientId: "assma-admin",
        redirectUri: `${window.location.origin}/auth/callback`,
        resource: apiResource,
        locale: () => document.documentElement.lang,
      }),
    [],
  );
  const client = useMemo(() => new YappioClient({ baseUrl: apiBase, auth }), [auth]);
  const api = useMemo(() => new AssmaApi(client), [client]);
  const [profile, setProfile] = useState<AccountInfo | null>(null);
  const [starting, setStarting] = useState(true);
  const [error, setError] = useState("");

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

    async function start(): Promise<boolean> {
      if (auth.isRedirect()) {
        const result = await auth.handleRedirect();
        if (result.status === "signed_in") {
          remember(false);
          const account = await api.account().catch(() => null);
          if (account && isAdministrator(account.role)) {
            setProfile(account);
          } else {
            setError(account ? copy.admin.noPermission : copy.common.error);
          }
        } else if (result.status === "signed_out") {
          remember(true);
        } else {
          // yappio-auth refuses people who are not administrators of assma.
          setError(
            result.error === "access_denied" ? copy.admin.noPermission : copy.auth.loginFailed,
          );
        }
        return false;
      }
      if (!knownSignedOut()) {
        await auth.restore("/");
        return true;
      }
      return false;
    }
    // Runs once per page load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signIn = useCallback(() => {
    remember(false);
    void auth.signIn("/");
  }, [auth]);

  const signOut = useCallback(
    (message = "") => {
      setProfile(null);
      setError(message);
      remember(true);
      if (auth.state === "signed_in") {
        void auth.signOut();
      }
    },
    [auth],
  );

  return { api, profile, starting, error, signIn, signOut };
}
