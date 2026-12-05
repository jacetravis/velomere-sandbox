import { strFromU8, unzipSync } from "fflate";
import { GUEST_COOKIE_MAX_AGE_SECONDS, isSandboxGuestId } from "@/lib/auth/sandbox-guest";

/**
 * Shown in Settings, not during startup. It does not turn the cookie lifetime
 * into a promise: browsers drop site data, and this app has no deletion timer.
 */
export const GUEST_STORAGE_SUMMARY =
  "This browser keeps its own table. It is not an account. Nothing in the app deletes it on a timer, and the browser can still clear site data. Download a file if you want a copy you can keep.";

export const GUEST_EXPORT_SCOPE =
  "Export all downloads this guest's library archive: journals, unlocked deck cards, and the table settings that archive already carries. It does not include the guest credential, cookies, keys, or the live physical shuffle. It does not include another browser's rows. If the file cannot be prepared, nothing already stored is changed.";

const SECRET = /solace-sandbox-guest-token|solace_sandbox_guest|DATABASE_URL|BEGIN [A-Z ]*PRIVATE KEY|solace-physical-v1:/i;
const GUEST_ID = /guest_[0-9a-f]{32}/g;
const OVERPROMISE = /400 days|forever|permanent|guaranteed|never expires|never be deleted/i;

export type GuestLibrary = Record<string, unknown>;

export type GuestDeck = {
  id: number;
  name: string;
  locked: boolean;
  ownerId?: string | null;
};

export type ExportDecision = {
  ok: boolean;
  reason: string | null;
  library: GuestLibrary;
  decks: GuestDeck[];
};

export function guestStorageCopy(): { summary: string; scope: string; cookieMaxAgeSeconds: number } {
  const summary = GUEST_STORAGE_SUMMARY;
  const scope = GUEST_EXPORT_SCOPE;
  if (OVERPROMISE.test(`${summary}\n${scope}`)) throw new Error("Guest storage copy overpromises.");
  return { summary, scope, cookieMaxAgeSeconds: GUEST_COOKIE_MAX_AGE_SECONDS };
}

export function archiveHasSecret(text: string): boolean {
  return SECRET.test(text);
}

export function foreignGuestIds(text: string, selfId: string): string[] {
  return [...new Set((text.match(GUEST_ID) ?? []).filter((id) => id !== selfId))];
}

/** Refuse a download that is not this guest's. The inputs are returned unchanged. */
export function decideGuestExport(input: {
  userId: string;
  library: GuestLibrary;
  decks: GuestDeck[];
  text?: string;
}): ExportDecision {
  const library = input.library;
  const decks = input.decks;
  const packed = `${JSON.stringify({ library, decks })}\n${input.text ?? ""}`;
  if (!isSandboxGuestId(input.userId) || archiveHasSecret(packed) || foreignGuestIds(packed, input.userId).length > 0) {
    return { ok: false, reason: "This export is not available.", library, decks };
  }
  if (decks.some((deck) => typeof deck.ownerId === "string" && deck.ownerId !== input.userId)) {
    return { ok: false, reason: "This export is not available.", library, decks };
  }
  return { ok: true, reason: null, library, decks };
}

/** Read an existing library zip and refuse it when it is not safe to download. Does not rewrite the file. */
export function assertGuestArchive(bytes: Uint8Array, userId: string): void {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new Error("This export is not available.");
  }
  const text = Object.entries(files)
    .filter(([name]) => name.endsWith(".json"))
    .map(([, data]) => strFromU8(data))
    .join("\n");
  const decision = decideGuestExport({ userId, library: {}, decks: [], text });
  if (!decision.ok) throw new Error(decision.reason ?? "This export is not available.");
}
