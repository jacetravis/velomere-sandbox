/**
 * A local pause beside the journal. Version 1 lives under its own key.
 * Face-down names stay in that record and out of the public view until a reveal.
 */

export const PAUSE_STORAGE_KEY = "velomere-sandbox-pause-v1";

export type PauseStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
};

export type PauseFacing = "upright" | "reversed" | "sideways";

export type PauseSeatInput = {
  key: string;
  order: number;
  label: string;
  facing: PauseFacing;
  face: "up" | "down";
  title: string;
  x?: number;
  y?: number;
};

export type PauseSeat = PauseSeatInput;

export type PauseRevisit = { at: string; text: string };

export type PauseRecord = {
  version: 1;
  id: string;
  savedAt: string;
  spreadLabel: string;
  question: string;
  interpretation: string;
  seats: PauseSeat[];
  revisits: PauseRevisit[];
};

export type PublicSeat = {
  key: string;
  order: number;
  label: string;
  facing: PauseFacing;
  sealed: boolean;
  title: string | null;
  x?: number;
  y?: number;
};

export type PublicPause = {
  id: string;
  savedAt: string;
  spreadLabel: string;
  question: string;
  interpretation: string;
  seats: PublicSeat[];
  revisits: PauseRevisit[];
};

export type PauseFailure = "unavailable" | "unreadable" | "quota" | "missing" | "unchanged";

export type PauseRead =
  | { ok: true; pauses: PauseRecord[] }
  | { ok: false; reason: "unavailable" | "unreadable" };

export type PauseWrite = { ok: true } | { ok: false; reason: PauseFailure };

const QUESTION_LIMIT = 500;
const NOTE_LIMIT = 500;
const TEXT_LIMIT = 2000;

function clip(value: string, limit: number) {
  return value.trim().slice(0, limit);
}

function finitePoint(x: unknown, y: unknown): x is number {
  return typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y);
}

function pointOf(x: unknown, y: unknown) {
  return finitePoint(x, y) ? { x, y } : {};
}

function facingOf(angle: number): PauseFacing {
  if (angle === 180) return "reversed";
  if (angle === 90 || angle === 270) return "sideways";
  return "upright";
}

export function seatsFromTable(input: {
  assignments: readonly {
    positionId: string;
    positionOrder: number;
    positionName: string;
    cardName: string;
    face: "up" | "down";
    location: string;
    angle: number;
    x?: number;
    y?: number;
  }[] | null;
  single: { label: string; name: string; reversed: boolean; faceUp: boolean } | null;
}): PauseSeatInput[] {
  if (input.assignments) {
    return input.assignments
      .filter((item) => item.location === "table")
      .map((item) => ({
        key: item.positionId,
        order: item.positionOrder,
        label: item.positionName,
        facing: facingOf(item.angle),
        face: item.face === "down" ? "down" : "up",
        title: item.cardName,
        ...(finitePoint(item.x, item.y) ? { x: item.x, y: item.y } : {}),
      }))
      .sort((a, b) => a.order - b.order);
  }
  if (!input.single) return [];
  return [{
    key: "single",
    order: 1,
    label: input.single.label,
    facing: input.single.reversed ? "reversed" : "upright",
    face: input.single.faceUp ? "up" : "down",
    title: input.single.name,
  }];
}

export function createPause(input: {
  id: string;
  savedAt: string;
  spreadLabel: string;
  question: string;
  interpretation: string;
  seats: readonly PauseSeatInput[];
}): PauseRecord {
  return {
    version: 1,
    id: input.id.trim().slice(0, 80),
    savedAt: input.savedAt,
    spreadLabel: clip(input.spreadLabel, 80) || "Reading",
    question: clip(input.question, QUESTION_LIMIT),
    interpretation: clip(input.interpretation, TEXT_LIMIT),
    seats: input.seats.map((seat) => ({
      key: seat.key,
      order: seat.order,
      label: seat.label,
      facing: seat.facing,
      face: seat.face === "down" ? "down" : "up",
      title: seat.title.trim(),
      ...pointOf(seat.x, seat.y),
    })),
    revisits: [],
  };
}

export function publicPause(record: PauseRecord): PublicPause {
  return {
    id: record.id,
    savedAt: record.savedAt,
    spreadLabel: record.spreadLabel,
    question: record.question,
    interpretation: record.interpretation,
    revisits: record.revisits.map((item) => ({ at: item.at, text: item.text })),
    seats: record.seats.map((seat) => ({
      key: seat.key,
      order: seat.order,
      label: seat.label,
      facing: seat.facing,
      sealed: seat.face === "down",
      title: seat.face === "down" ? null : seat.title || null,
      ...pointOf(seat.x, seat.y),
    })),
  };
}

export function exportPause(record: PauseRecord) {
  return publicPause(record);
}

export function revealSeat(record: PauseRecord, key: string): PauseRecord {
  return {
    ...record,
    seats: record.seats.map((seat) => (seat.key === key ? { ...seat, face: "up" } : seat)),
    revisits: record.revisits.map((item) => ({ ...item })),
  };
}

export function addRevisit(record: PauseRecord, note: { at: string; text: string }): PauseRecord | null {
  const text = clip(note.text, NOTE_LIMIT);
  if (!text || record.revisits.length >= 40) return null;
  return {
    ...record,
    question: record.question,
    interpretation: record.interpretation,
    seats: record.seats.map((seat) => ({ ...seat })),
    revisits: [...record.revisits.map((item) => ({ ...item })), { at: note.at, text }],
  };
}

function asRecord(value: unknown): PauseRecord | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<PauseRecord>;
  if (raw.version !== 1 || typeof raw.id !== "string" || !raw.id.trim()) return null;
  if (!Array.isArray(raw.seats) || !Array.isArray(raw.revisits)) return null;
  const seats: PauseSeat[] = [];
  for (const seat of raw.seats) {
    if (!seat || typeof seat !== "object") return null;
    const item = seat as Partial<PauseSeat>;
    if (typeof item.key !== "string" || typeof item.label !== "string" || typeof item.title !== "string") return null;
    if (item.facing !== "upright" && item.facing !== "reversed" && item.facing !== "sideways") return null;
    if (item.face !== "up" && item.face !== "down") return null;
    seats.push({
      key: item.key,
      order: typeof item.order === "number" ? item.order : 0,
      label: item.label,
      facing: item.facing,
      face: item.face,
      title: item.title,
      ...pointOf(item.x, item.y),
    });
  }
  const revisits: PauseRevisit[] = [];
  for (const note of raw.revisits) {
    if (!note || typeof note !== "object") continue;
    const item = note as Partial<PauseRevisit>;
    if (typeof item.at !== "string" || typeof item.text !== "string" || !item.text.trim()) continue;
    revisits.push({ at: item.at, text: item.text });
  }
  return {
    version: 1,
    id: raw.id,
    savedAt: typeof raw.savedAt === "string" ? raw.savedAt : "",
    spreadLabel: typeof raw.spreadLabel === "string" ? raw.spreadLabel : "Reading",
    question: typeof raw.question === "string" ? raw.question : "",
    interpretation: typeof raw.interpretation === "string" ? raw.interpretation : "",
    seats,
    revisits,
  };
}

export function pauseStorageKey(readerId: string) {
  const token = readerId.trim();
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(token)) return `${PAUSE_STORAGE_KEY}:local`;
  return `${PAUSE_STORAGE_KEY}:${token}`;
}

export function browserPauseStorage(): PauseStorage | null {
  try {
    if (typeof window === "undefined") return null;
    const storage = window.localStorage;
    if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") return null;
    return storage;
  } catch {
    return null;
  }
}

export function readPauseStore(raw: string | null): PauseRead {
  if (raw == null) return { ok: true, pauses: [] };
  try {
    const parsed = JSON.parse(raw) as { version?: unknown; pauses?: unknown };
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.pauses)) return { ok: false, reason: "unreadable" };
    const pauses: PauseRecord[] = [];
    for (const item of parsed.pauses) {
      const record = asRecord(item);
      if (!record) return { ok: false, reason: "unreadable" };
      pauses.push(record);
    }
    return { ok: true, pauses };
  } catch {
    return { ok: false, reason: "unreadable" };
  }
}

function writeStore(storage: PauseStorage, readerId: string, pauses: readonly PauseRecord[]): PauseWrite {
  try {
    storage.setItem(pauseStorageKey(readerId), JSON.stringify({ version: 1, pauses }));
    return { ok: true };
  } catch {
    return { ok: false, reason: "quota" };
  }
}

export function loadRecords(storage: PauseStorage, readerId: string): PauseRead {
  try {
    return readPauseStore(storage.getItem(pauseStorageKey(readerId)));
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

export function loadPublicPauses(storage: PauseStorage, readerId: string): { ok: true; pauses: PublicPause[] } | { ok: false; reason: "unavailable" | "unreadable" } {
  const read = loadRecords(storage, readerId);
  if (!read.ok) return read;
  return { ok: true, pauses: read.pauses.map(publicPause) };
}

export function savePauseRecord(storage: PauseStorage, readerId: string, record: PauseRecord): PauseWrite {
  if (!record.id.trim()) return { ok: false, reason: "missing" };
  const current = loadRecords(storage, readerId);
  if (!current.ok) return current;
  const pauses = [record, ...current.pauses.filter((item) => item.id !== record.id)];
  return writeStore(storage, readerId, pauses);
}

export function revealStored(storage: PauseStorage, readerId: string, id: string, key: string): PauseWrite {
  const current = loadRecords(storage, readerId);
  if (!current.ok) return current;
  const record = current.pauses.find((item) => item.id === id);
  if (!record) return { ok: false, reason: "missing" };
  const seat = record.seats.find((item) => item.key === key);
  if (!seat || seat.face === "up") return { ok: false, reason: seat ? "unchanged" : "missing" };
  return writeStore(storage, readerId, current.pauses.map((item) => (item.id === id ? revealSeat(item, key) : item)));
}

export function appendStoredRevisit(storage: PauseStorage, readerId: string, id: string, note: { at: string; text: string }): PauseWrite {
  const current = loadRecords(storage, readerId);
  if (!current.ok) return current;
  const record = current.pauses.find((item) => item.id === id);
  if (!record) return { ok: false, reason: "missing" };
  const updated = addRevisit(record, note);
  if (!updated) return { ok: false, reason: "unchanged" };
  return writeStore(storage, readerId, current.pauses.map((item) => (item.id === id ? updated : item)));
}
