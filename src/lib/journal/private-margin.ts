/**
 * Browser-local margin notes and counterreadings.
 * They are not canon, not a journal, and not sent anywhere.
 */

import { loadPublicPauses, type PauseStorage, type PublicPause } from "./reading-pause.ts";

export const MARGIN_STORAGE_KEY = "velomere-sandbox-margin-v1";

export type MarginStorage = PauseStorage;

export type MarginNote = {
  version: 1;
  id: string;
  deckId: number;
  cardId: number;
  cardTitle: string;
  margin: string;
  counterreading: string;
  updatedAt: string;
};

export type MarginFailure = "unavailable" | "unreadable" | "quota" | "missing" | "unchanged" | "limit";

export type MarginRead =
  | { ok: true; notes: MarginNote[] }
  | { ok: false; reason: "unavailable" | "unreadable" };

export type MarginWrite = { ok: true } | { ok: false; reason: MarginFailure };

export type ReflectionHit = {
  id: string;
  place: string;
  excerpt: string;
};

const MARGIN_LIMIT = 4000;
const NAME_LIMIT = 120;

export function marginStorageKey(readerId: string) {
  const token = readerId.trim();
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(token)) return `${MARGIN_STORAGE_KEY}:local`;
  return `${MARGIN_STORAGE_KEY}:${token}`;
}

export function browserMarginStorage(): MarginStorage | null {
  try {
    if (typeof window === "undefined") return null;
    const storage = window.localStorage;
    if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") return null;
    return storage;
  } catch {
    return null;
  }
}

function wholeId(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

export function createMargin(input: {
  id: string;
  deckId: number;
  cardId: number;
  cardTitle: string;
  margin: string;
  counterreading: string;
  updatedAt: string;
}): MarginNote | null {
  const margin = input.margin.trim();
  const counterreading = input.counterreading.trim();
  const cardTitle = input.cardTitle.trim();
  if (!input.id.trim() || !wholeId(input.deckId) || !wholeId(input.cardId)) return null;
  if (!margin && !counterreading) return null;
  if (margin.length > MARGIN_LIMIT || counterreading.length > NAME_LIMIT || cardTitle.length > NAME_LIMIT) return null;
  return {
    version: 1,
    id: input.id.trim(),
    deckId: input.deckId,
    cardId: input.cardId,
    cardTitle,
    margin,
    counterreading,
    updatedAt: input.updatedAt,
  };
}

function asNote(value: unknown): MarginNote | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<MarginNote>;
  if (raw.version !== 1 || typeof raw.id !== "string" || !raw.id.trim()) return null;
  if (!wholeId(raw.deckId) || !wholeId(raw.cardId)) return null;
  if (typeof raw.cardTitle !== "string" || typeof raw.margin !== "string" || typeof raw.counterreading !== "string") return null;
  if (!raw.margin.trim() && !raw.counterreading.trim()) return null;
  if (raw.margin.length > MARGIN_LIMIT || raw.counterreading.length > NAME_LIMIT || raw.cardTitle.length > NAME_LIMIT) return null;
  return {
    version: 1,
    id: raw.id,
    deckId: raw.deckId,
    cardId: raw.cardId,
    cardTitle: raw.cardTitle,
    margin: raw.margin,
    counterreading: raw.counterreading,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : "",
  };
}

export function readMarginStore(raw: string | null): MarginRead {
  if (raw == null) return { ok: true, notes: [] };
  try {
    const parsed = JSON.parse(raw) as { version?: unknown; notes?: unknown };
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.notes)) return { ok: false, reason: "unreadable" };
    const notes: MarginNote[] = [];
    for (const item of parsed.notes) {
      const note = asNote(item);
      if (!note) return { ok: false, reason: "unreadable" };
      notes.push(note);
    }
    return { ok: true, notes };
  } catch {
    return { ok: false, reason: "unreadable" };
  }
}

function writeStore(storage: MarginStorage, readerId: string, notes: readonly MarginNote[]): MarginWrite {
  try {
    storage.setItem(marginStorageKey(readerId), JSON.stringify({ version: 1, notes }));
    return { ok: true };
  } catch {
    return { ok: false, reason: "quota" };
  }
}

export function loadMargins(storage: MarginStorage, readerId: string): MarginRead {
  try {
    return readMarginStore(storage.getItem(marginStorageKey(readerId)));
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

export function saveMargin(storage: MarginStorage, readerId: string, note: MarginNote): MarginWrite {
  const current = loadMargins(storage, readerId);
  if (!current.ok) return current;
  const notes = [note, ...current.notes.filter((item) => item.id !== note.id)];
  return writeStore(storage, readerId, notes);
}

export function deleteMargin(storage: MarginStorage, readerId: string, id: string): MarginWrite {
  const current = loadMargins(storage, readerId);
  if (!current.ok) return current;
  if (!current.notes.some((item) => item.id === id)) return { ok: false, reason: "missing" };
  return writeStore(storage, readerId, current.notes.filter((item) => item.id !== id));
}

function fold(value: string) {
  return value.normalize("NFC").toLocaleLowerCase();
}

function excerpt(text: string, query: string) {
  const body = text.normalize("NFC");
  const at = fold(body).indexOf(fold(query.trim()));
  if (at < 0) return null;
  const needle = fold(query.trim()).length;
  const start = Math.max(0, at - 24);
  const end = Math.min(body.length, at + needle + 24);
  const slice = fold(body).length === body.length ? body.slice(start, end) : body.slice(0, 80);
  return `${start > 0 && slice === body.slice(start, end) ? "…" : ""}${slice}${end < body.length && slice === body.slice(start, end) ? "…" : ""}`;
}

function hitsFrom(text: string, place: string, id: string, query: string, into: ReflectionHit[]) {
  const found = excerpt(text, query);
  if (!found) return;
  into.push({ id, place, excerpt: found });
}

export function searchReflections(query: string, notes: readonly MarginNote[], pauses: readonly PublicPause[]): ReflectionHit[] {
  const needle = query.trim();
  if (!needle) return [];
  const hits: ReflectionHit[] = [];
  for (const note of notes) {
    const place = `${note.cardTitle || "Card"} · deck ${note.deckId}, card ${note.cardId}`;
    hitsFrom(note.margin, `Private margin · ${place}`, `${note.id}:margin`, needle, hits);
    hitsFrom(note.counterreading, `Counterreading · ${note.counterreading} · ${place}`, `${note.id}:counter`, needle, hits);
  }
  for (const pause of pauses) {
    const where = pause.spreadLabel || "Paused snapshot";
    hitsFrom(pause.question, `Pause question · ${where}`, `${pause.id}:question`, needle, hits);
    hitsFrom(pause.interpretation, `Pause note · ${where}`, `${pause.id}:note`, needle, hits);
    pause.revisits.forEach((item, index) => {
      hitsFrom(item.text, `Pause revisit · ${where}`, `${pause.id}:revisit:${index}`, needle, hits);
    });
  }
  return hits;
}

export function reflectionsFor(storage: MarginStorage, readerId: string, query: string): { ok: true; hits: ReflectionHit[] } | { ok: false; reason: "unavailable" | "unreadable" } {
  const notes = loadMargins(storage, readerId);
  if (!notes.ok) return notes;
  const pauses = loadPublicPauses(storage, readerId);
  if (!pauses.ok) return pauses;
  return { ok: true, hits: searchReflections(query, notes.notes, pauses.pauses) };
}
