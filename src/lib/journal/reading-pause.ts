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

const QUESTION_LIMIT = 500;
const NOTE_LIMIT = 500;
const TEXT_LIMIT = 2000;

function clip(value: string, limit: number) {
  return value.trim().slice(0, limit);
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
    })),
  };
}

export function exportPause(record: PauseRecord) {
  return publicPause(record);
}

export function solacePausePayload(record: PauseRecord) {
  const view = publicPause(record);
  return {
    spreadLabel: view.spreadLabel,
    question: view.question,
    interpretation: view.interpretation,
    revisits: view.revisits,
    seats: view.seats,
  };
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

export function readPauseStore(raw: string | null): PauseRecord[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as { version?: unknown; pauses?: unknown };
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.pauses)) return [];
    return parsed.pauses.map(asRecord).filter((item): item is PauseRecord => item != null);
  } catch {
    return [];
  }
}

function writeStore(storage: PauseStorage, pauses: readonly PauseRecord[]): boolean {
  try {
    storage.setItem(PAUSE_STORAGE_KEY, JSON.stringify({ version: 1, pauses }));
    return true;
  } catch {
    return false;
  }
}

export function loadRecords(storage: PauseStorage): PauseRecord[] {
  try {
    return readPauseStore(storage.getItem(PAUSE_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function loadPublicPauses(storage: PauseStorage): PublicPause[] {
  return loadRecords(storage).map(publicPause);
}

export function savePauseRecord(storage: PauseStorage, record: PauseRecord): { ok: true } | { ok: false } {
  const pauses = [record, ...loadRecords(storage).filter((item) => item.id !== record.id)].slice(0, 20);
  return writeStore(storage, pauses) ? { ok: true } : { ok: false };
}

export function revealStored(storage: PauseStorage, id: string, key: string): { ok: true } | { ok: false } {
  const pauses = loadRecords(storage);
  const next = pauses.map((item) => (item.id === id ? revealSeat(item, key) : item));
  return writeStore(storage, next) ? { ok: true } : { ok: false };
}

export function appendStoredRevisit(storage: PauseStorage, id: string, note: { at: string; text: string }): { ok: true } | { ok: false } {
  const pauses = loadRecords(storage);
  let changed = false;
  const next = pauses.map((item) => {
    if (item.id !== id) return item;
    const updated = addRevisit(item, note);
    if (!updated) return item;
    changed = true;
    return updated;
  });
  if (!changed) return { ok: false };
  return writeStore(storage, next) ? { ok: true } : { ok: false };
}
