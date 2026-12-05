/**
 * This unlisted sandbox copy only. Anonymous visitors get a private browser
 * session. They are not the shared dev user and they are not an existing account.
 * The flag is source, not a secret, and it is not access control.
 */
export const SANDBOX_ANONYMOUS = true;

const GUEST_ID_RE = /^guest_[0-9a-f]{32}$/;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const TOKEN_KEY = "solace-sandbox-guest-token";

/** How long the browser is asked to keep the guest credential cookie. Not a promise that journals last that long. */
export const GUEST_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 400;

export function isSandboxGuestId(id: string | null | undefined): boolean {
  return typeof id === "string" && GUEST_ID_RE.test(id);
}

/** Model calls stay account-only. A guest link must not turn them on. */
export function guestMayEnableAi(userId: string): boolean {
  return !isSandboxGuestId(userId);
}

/** Orphan rows are existing data. A new guest must not adopt them. */
export function guestMayClaimOrphanDecks(userId: string): boolean {
  return !isSandboxGuestId(userId);
}

export function isGuestToken(value: string | null | undefined): value is string {
  return typeof value === "string" && TOKEN_RE.test(value);
}

/** Cookie wins over a header so one browser cannot be switched by a second token. */
export function selectGuestCredential(cookie: string | null, header: string | null): string | null {
  if (isGuestToken(cookie)) return cookie;
  if (isGuestToken(header)) return header;
  return null;
}

export function getSandboxGuestToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(TOKEN_KEY);
    return isGuestToken(value) ? value : null;
  } catch {
    return null;
  }
}

export function rememberSandboxGuestToken(token: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (isGuestToken(token)) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* private mode can refuse storage; the cookie still identifies this browser */
  }
}
