import { strToU8, zipSync } from "fflate";
import { GUEST_COOKIE_MAX_AGE_SECONDS, isSandboxGuestId } from "@/lib/auth/sandbox-guest";

/**
 * Shown in Settings, not during startup. The cookie lifetime is not a promise:
 * browsers drop site data, and this app has no deletion timer.
 */
export const GUEST_STORAGE_SUMMARY =
  "This browser keeps this guest's saved journal, custom spreads, table card order, and saved preferences. Opening this same browser again still finds them. A private window, another browser or device, or if you clear site data, does not. Unsaved drafts and Undo are not kept past this page. This is not an account, and nothing is synced.";

/** What a guest download contains. The builder copies these and nothing else. */
export const GUEST_EXPORT_INCLUDES = ["readings", "dreams", "rituals", "conversations", "labels", "deck names"] as const;

/** Named so the Settings sentence cannot claim a category the file does not carry. */
export const GUEST_EXPORT_OMITS = [
  "guest credential",
  "cookies",
  "keys",
  "card pictures",
  "physical shuffle",
  "another browser",
] as const;

export const GUEST_ARCHIVE_KIND = "solace-guest-library";

export const GUEST_EXPORT_SCOPE =
  "Export all downloads this guest's readings, dreams, rituals, conversation text, labels, and deck names. Readings, dreams, rituals, and conversation text are private journal entries. Anyone with the file can read that text. It does not include the guest credential, cookies, keys, card pictures, the live physical shuffle, custom spreads, table card order, saved preferences, Undo, or another browser's rows. This browser-local file is library-only and cannot be restored. It is not a full table backup and it does not sync. If it cannot be prepared, nothing already stored is changed.";

const UNAVAILABLE = "This export is not available.";
const SECRET = /solace-sandbox-guest-token|solace_sandbox_guest|DATABASE_URL|BEGIN [A-Z ]*PRIVATE KEY|solace-physical-v1:/i;
const GUEST_ID = /guest_[0-9a-f]{32}/g;
const OVERPROMISE = /400 days|forever|permanent|guaranteed|never expires|never be deleted|unlocked deck cards|table settings/i;
const TEXT_MAX = 100_000;

const READING_FIELDS = ["id", "cardName", "suit", "rank", "orientation", "notes", "question", "pulledAt", "updatedAt", "deckName", "manual"] as const;
const DREAM_FIELDS = ["id", "title", "body", "dreamedOn", "createdAt", "updatedAt"] as const;
const RITUAL_FIELDS = ["id", "title", "body", "heldOn", "createdAt", "updatedAt"] as const;
const LABEL_FIELDS = ["id", "name", "color"] as const;

export type GuestDeck = {
  id: number;
  name: string;
  locked: boolean;
  active?: boolean;
  ownerId?: string | null;
};

export function guestStorageCopy(): { summary: string; scope: string; cookieMaxAgeSeconds: number } {
  const summary = GUEST_STORAGE_SUMMARY;
  const scope = GUEST_EXPORT_SCOPE;
  if (OVERPROMISE.test(`${summary}\n${scope}`)) throw new Error("Guest storage copy overpromises.");
  for (const omitted of GUEST_EXPORT_OMITS) {
    if (!scope.toLowerCase().includes(omitted)) throw new Error(`Guest export scope does not name ${omitted}.`);
  }
  return { summary, scope, cookieMaxAgeSeconds: GUEST_COOKIE_MAX_AGE_SECONDS };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function textField(value: unknown): string {
  if (typeof value !== "string") return "";
  if (value.length > TEXT_MAX) throw new Error(UNAVAILABLE);
  return value;
}

function pickText(source: Record<string, unknown>, fields: readonly string[]): Record<string, string> {
  const picked: Record<string, string> = {};
  for (const field of fields) picked[field] = textField(source[field]);
  return picked;
}

function pickReadings(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw new Error(UNAVAILABLE);
  return value.map((item) => {
    const source = asRecord(item);
    if (!source) throw new Error(UNAVAILABLE);
    const picked = pickText(source, READING_FIELDS.filter((field) => field !== "manual"));
    return { ...picked, manual: source.manual === true };
  });
}

function pickTextRows(value: unknown, fields: readonly string[]): Record<string, string>[] {
  if (!Array.isArray(value)) throw new Error(UNAVAILABLE);
  return value.map((item) => {
    const source = asRecord(item);
    if (!source) throw new Error(UNAVAILABLE);
    return pickText(source, fields);
  });
}

function pickConversations(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw new Error(UNAVAILABLE);
  return value.map((item) => {
    const source = asRecord(item);
    if (!source) throw new Error(UNAVAILABLE);
    if (!Array.isArray(source.turns)) throw new Error(UNAVAILABLE);
    const turns = source.turns.map((turn) => {
      const row = asRecord(turn);
      if (!row || (row.role !== "user" && row.role !== "assistant")) throw new Error(UNAVAILABLE);
      return { role: row.role, content: textField(row.content) };
    });
    return {
      id: textField(source.id),
      savedAt: textField(source.savedAt),
      updatedAt: textField(source.updatedAt),
      turns,
    };
  });
}

function pickDecks(decks: GuestDeck[], userId: string) {
  return decks.map((deck) => {
    if (deck.ownerId !== userId || !Number.isInteger(deck.id)) throw new Error(UNAVAILABLE);
    const name = textField(deck.name).trim();
    if (!name || name.length > 80) throw new Error(UNAVAILABLE);
    return { id: deck.id, name, locked: deck.locked === true, active: deck.active === true };
  });
}

export type GuestArchiveInput = {
  userId: string;
  readings: unknown;
  dreams: unknown;
  rituals: unknown;
  conversations: unknown;
  labels: unknown;
  decks: GuestDeck[];
};

/**
 * Build this guest's download from the allowlist only.
 * Throws without writing when the guest, a deck owner, or an included string is not safe.
 * Does not read credentials and does not mutate the input arrays.
 */
export function buildGuestArchive(input: GuestArchiveInput): Uint8Array {
  if (!isSandboxGuestId(input.userId)) throw new Error(UNAVAILABLE);
  const library = {
    readings: pickReadings(input.readings),
    dreams: pickTextRows(input.dreams, DREAM_FIELDS),
    rituals: pickTextRows(input.rituals, RITUAL_FIELDS),
    conversations: pickConversations(input.conversations),
    labels: pickTextRows(input.labels, LABEL_FIELDS),
  };
  const decks = pickDecks(input.decks, input.userId);
  const manifest = {
    kind: GUEST_ARCHIVE_KIND,
    version: 1,
    ownerId: input.userId,
    includes: [...GUEST_EXPORT_INCLUDES],
    omits: [...GUEST_EXPORT_OMITS],
    decks,
  };
  const packed = JSON.stringify({ manifest, library });
  if (SECRET.test(packed)) throw new Error(UNAVAILABLE);
  const foreign = (packed.match(GUEST_ID) ?? []).filter((id) => id !== input.userId);
  if (foreign.length > 0) throw new Error(UNAVAILABLE);
  return zipSync({
    "manifest.json": strToU8(JSON.stringify(manifest)),
    "library.json": strToU8(JSON.stringify(library)),
  });
}
