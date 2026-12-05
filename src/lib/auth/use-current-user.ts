import { useEffect, useSyncExternalStore } from "react";
import { ensureSandboxGuest } from "./sandbox-guest-api";
import { SANDBOX_ANONYMOUS, getSandboxGuestToken, rememberSandboxGuestToken } from "./sandbox-guest";
import { authClient, authEnabled } from "./client";
import {
  STARTUP_WAIT_MS,
  createGuestStartup,
  type StartupPhase,
  type StartupRecord,
} from "@/lib/startup-recovery";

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
  /** Which opening step is on screen, if the table is not up yet. */
  startupKind: "off" | "ready" | "session" | "guest";
  /** Spinner, retry, or finished for the sandbox opening step. */
  startupPhase: StartupPhase;
  /** Starts one new opening attempt. Ignored while one is already pending. */
  retryStartup: () => boolean;
};

const DEV_SESSION_ID = "dev-session";
const IDLE_RECORD: StartupRecord = { attempt: 0, phase: "idle" };
const idleStartup = {
  startupKind: "off" as const,
  startupPhase: "ready" as const,
  retryStartup: () => false,
};

let guestStartup: ReturnType<typeof createGuestStartup> | null = null;

function guestStartupGate() {
  guestStartup ??= createGuestStartup({
    waitMs: STARTUP_WAIT_MS,
    schedule: (fn, ms) => {
      const id = window.setTimeout(fn, ms);
      return () => window.clearTimeout(id);
    },
    open: (token) => ensureSandboxGuest({ data: { token } }),
    readToken: getSandboxGuestToken,
    rememberToken: rememberSandboxGuestToken,
  });
  return guestStartup;
}

function subscribeGuest(listener: () => void) {
  return guestStartupGate().subscribe(listener);
}

function readGuestRecord() {
  return guestStartupGate().record;
}

function subscribeIdle() {
  return () => {};
}

function readIdle() {
  return IDLE_RECORD;
}

function guestUser(id: string): AppUser {
  return {
    id,
    displayName: "Guest",
    primaryEmail: null,
    profileImageUrl: null,
    isDevFallback: false,
    isSandboxGuest: true,
  };
}

function useSandboxGuest(active: boolean): CurrentUserState {
  const enabled = active && SANDBOX_ANONYMOUS;
  const record = useSyncExternalStore(
    enabled ? subscribeGuest : subscribeIdle,
    enabled ? readGuestRecord : readIdle,
    readIdle,
  );
  useEffect(() => {
    if (!enabled) return;
    const gate = guestStartupGate();
    if (gate.record.phase === "idle") gate.begin();
  }, [enabled]);
  if (!enabled) {
    return { user: null, isPending: false, sessionId: null, ...idleStartup, startupKind: "ready" };
  }
  const gate = guestStartupGate();
  const phase = record.phase;
  const guest = phase === "ready" ? gate.guest : null;
  return {
    user: guest ? guestUser(guest.userId) : null,
    isPending: phase === "idle" || phase === "pending" || phase === "stalled",
    sessionId: guest?.userId ?? null,
    startupKind: "guest",
    startupPhase: phase,
    retryStartup: () => gate.retry(),
  };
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
  if (!authEnabled) {
    return { user: DEV_USER, isPending: false, sessionId: DEV_SESSION_ID, ...idleStartup };
  }
  // eslint-disable-next-line react-hooks/rules-of-hooks -- authEnabled is constant for the app's lifetime
  const { data, isPending, refetch } = authClient.useSession();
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
  if (sessionUser) {
    return { user: sessionUser, isPending: false, sessionId, startupKind: "ready", startupPhase: "ready", retryStartup: () => false };
  }
  if (isPending) {
    return {
      user: null,
      isPending: true,
      sessionId: null,
      startupKind: "session",
      startupPhase: "pending",
      retryStartup: () => {
        void refetch();
        return true;
      },
    };
  }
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
