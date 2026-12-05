import { useEffect, useState } from "react";
import { ensureSandboxGuest } from "./sandbox-guest-api";
import { SANDBOX_ANONYMOUS, getSandboxGuestToken, rememberSandboxGuestToken } from "./sandbox-guest";
import { authClient, authEnabled } from "./client";

/** Normalized user shape used across the app, auth on or off. */
export type AppUser = {
  id: string;
  displayName: string | null;
  primaryEmail: string | null;
  profileImageUrl: string | null;
  /** True when this is the sandbox/dev fallback (auth not configured). */
  isDevFallback: boolean;
  /** True for this browser's private sandbox guest. Not an account. */
  isSandboxGuest?: boolean;
};

/**
 * Stable fallback user, used ONLY when auth is disabled
 * (`VITE_AUTH_ENABLED=false`, the shipped default). With auth on, the sandbox
 * live preview does real sign-in via the baked preview client. Its id is
 * `"dev-user"` — the SAME id `verify.server.ts` returns server-side — so per-user
 * rows written in that mode belong to one consistent owner.
 */
export const DEV_USER: AppUser = {
  id: "dev-user",
  displayName: "Dev User",
  primaryEmail: "dev@example.com",
  profileImageUrl: null,
  isDevFallback: true,
};

export type CurrentUserState = {
  /** The user — `null` BOTH while the session loads and when signed out. */
  user: AppUser | null;
  /** True while the session is still resolving — don't treat `user: null` as signed out yet. */
  isPending: boolean;
  /** The authenticated session id, or a stable dev id when auth is off. Null while pending or signed out. */
  sessionId: string | null;
};

const DEV_SESSION_ID = "dev-session";

let guestOpen: Promise<{ userId: string; token: string | null }> | null = null;

function openGuest() {
  guestOpen ??= ensureSandboxGuest({ data: { token: getSandboxGuestToken() } })
    .then((guest) => {
      if (guest.token) rememberSandboxGuestToken(guest.token);
      return guest;
    })
    .finally(() => {
      guestOpen = null;
    });
  return guestOpen;
}

function useSandboxGuest(active: boolean): CurrentUserState {
  const [state, setState] = useState<CurrentUserState>({ user: null, isPending: true, sessionId: null });
  useEffect(() => {
    if (!active || !SANDBOX_ANONYMOUS) return;
    let cancel = false;
    void openGuest()
      .then((guest) => {
        if (cancel) return;
        setState({
          user: {
            id: guest.userId,
            displayName: "Guest",
            primaryEmail: null,
            profileImageUrl: null,
            isDevFallback: false,
            isSandboxGuest: true,
          },
          isPending: false,
          sessionId: guest.userId,
        });
      })
      .catch((error) => {
        if (!cancel) {
          console.error(error instanceof Error ? error.message : "The guest table did not open.");
          setState({ user: null, isPending: false, sessionId: null });
        }
      });
    return () => {
      cancel = true;
    };
  }, [active]);
  if (!active || !SANDBOX_ANONYMOUS) return { user: null, isPending: false, sessionId: null };
  return state;
}

/**
 * Current user + loading state. Same behavior in live preview and when deployed:
 *   - Auth enabled -> the real signed-in user; `user` is `null` while
 *                            the session resolves (`isPending: true`) and when
 *                            signed out (`isPending: false`). Session comes from
 *                            Better Auth `useSession()` → `/api/auth/get-session`
 *                            (cookie when deployed; bearer in live preview).
 *   - This sandbox, signed out -> a private per-browser guest, not a shared user.
 *   - Auth disabled (`VITE_AUTH_ENABLED=false`) -> `DEV_USER`, never pending.
 *
 * Protect a route by waiting out `isPending` before acting on `user` —
 * redirecting on `user: null` alone bounces signed-in visitors to sign-in on
 * every hard reload:
 *
 *   import { RedirectToSignIn } from "@/lib/auth/gates";
 *   const { user, isPending } = useCurrentUserState();
 *   if (isPending) return null;              // still resolving — don't redirect yet
 *   if (!user) return <RedirectToSignIn />;  // definitely signed out
 *
 * `authEnabled` is a module-level constant fixed at load, so the guarded hook
 * call keeps a stable hook order across every render of a given component.
 */
export function useCurrentUserState(): CurrentUserState {
  if (!authEnabled) return { user: DEV_USER, isPending: false, sessionId: DEV_SESSION_ID };
  // eslint-disable-next-line react-hooks/rules-of-hooks -- authEnabled is constant for the app's lifetime
  const { data, isPending } = authClient.useSession();
  const user = data?.user;
  const sessionId = typeof data?.session?.id === "string" ? data.session.id : null;
  const sessionUser: AppUser | null = user
    ? {
        id: user.id,
        displayName: user.name ?? null,
        primaryEmail: user.email ?? null,
        profileImageUrl: user.image ?? null,
        isDevFallback: false,
      }
    : null;
  // eslint-disable-next-line react-hooks/rules-of-hooks -- authEnabled is constant for the app's lifetime
  const guest = useSandboxGuest(SANDBOX_ANONYMOUS && !isPending && !sessionUser);
  if (sessionUser) return { user: sessionUser, isPending: false, sessionId };
  if (isPending) return { user: null, isPending: true, sessionId: null };
  return guest;
}

/**
 * Convenience view of `useCurrentUserState().user` for display (e.g.
 * `user?.displayName ?? "Guest"`). NOTE: `null` means *loading OR signed out* —
 * for redirects/guards use `useCurrentUserState()` and check `isPending`.
 */
export function useCurrentUser(): AppUser | null {
  return useCurrentUserState().user;
}
