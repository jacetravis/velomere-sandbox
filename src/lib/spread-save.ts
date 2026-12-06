import type { SpreadDefinition } from "@/lib/spreads/engine";
import { rememberWriteError } from "@/lib/storage-notice";

/** The fields the spread list already writes to this device. */
export type SpreadPersistState = {
  overlays: Record<string, SpreadDefinition>;
  custom: SpreadDefinition[];
  activeSpreadId: string;
  standardOrder: string[];
  customOrder: string[];
  sectionOrder: string[];
  session: unknown;
};

export type SpreadStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
};

export const SPREAD_STORAGE_KEY = "solace-spreads";

export function nextCustomSpread(state: { custom: SpreadDefinition[]; customOrder: string[] }, spread: SpreadDefinition, present: boolean) {
  const next = { ...spread, revision: Math.max(1, spread.revision) + (present ? 1 : 0) };
  const custom = state.custom.some((item) => item.id === spread.id)
    ? state.custom.map((item) => (item.id === spread.id ? { ...next, categoryId: "my-spreads" as const } : item))
    : [...state.custom, { ...next, categoryId: "my-spreads" as const, factoryTemplateId: undefined }];
  const customOrder = state.customOrder.includes(next.id) ? state.customOrder : [...state.customOrder, next.id];
  return { custom, customOrder };
}

function persisted(state: SpreadPersistState, custom: SpreadDefinition[], customOrder: string[]) {
  return {
    overlays: state.overlays,
    custom,
    activeSpreadId: state.activeSpreadId,
    standardOrder: state.standardOrder,
    customOrder,
    sectionOrder: state.sectionOrder,
    session: state.session,
  };
}

/**
 * Writes one custom spread and reads it back.
 * A thrown or unreadable write leaves the previous stored value in place when that can be done.
 */
export function writeSpreadState(storage: SpreadStorage, key: string, state: SpreadPersistState): { ok: true; raw: string } | { ok: false; error: unknown } {
  const raw = JSON.stringify({ state, version: 0 });
  let previous: string | null;
  try {
    previous = storage.getItem(key);
  } catch (error) {
    return { ok: false, error };
  }
  try {
    storage.setItem(key, raw);
  } catch (error) {
    return { ok: false, error };
  }
  let read: string | null;
  try {
    read = storage.getItem(key);
  } catch (error) {
    return { ok: false, error };
  }
  if (read !== raw) {
    try {
      if (previous == null) storage.removeItem?.(key);
      else storage.setItem(key, previous);
    } catch {
      /* The write is still a failure if the previous value cannot be put back. */
    }
    const error = new Error("The spread could not be read back from this device.");
    error.name = "NotReadableError";
    return { ok: false, error };
  }
  return { ok: true, raw };
}

export function saveCustomSpread(
  state: SpreadPersistState,
  spread: SpreadDefinition,
  present: boolean,
  storage: SpreadStorage,
  key = SPREAD_STORAGE_KEY,
): { status: "saved"; patch: { custom: SpreadDefinition[]; customOrder: string[] }; raw: string } | { status: "failed"; error: unknown } {
  if (spread.categoryId !== "my-spreads") return { status: "failed", error: new Error("This save is only for a custom spread.") };
  const next = nextCustomSpread(state, spread, present);
  const wrote = writeSpreadState(storage, key, persisted(state, next.custom, next.customOrder));
  if (!wrote.ok) {
    rememberWriteError(wrote.error, "unknown");
    return { status: "failed", error: wrote.error };
  }
  return { status: "saved", patch: { custom: next.custom, customOrder: next.customOrder }, raw: wrote.raw };
}
