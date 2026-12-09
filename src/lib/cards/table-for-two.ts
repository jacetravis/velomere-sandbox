export const TWO_NOTE_LIMIT = 360;

export type TwoReaderState =
  | { phase: "first" }
  | { phase: "handoff" | "second"; first: string }
  | { phase: "ready" | "revealed"; first: string; second: string };

export type TwoReaderAction =
  | { type: "seal"; reader: 1 | 2; note: string; consent: boolean }
  | { type: "accept-device" | "reveal" | "reset" };

export function twoReaderStep(state: TwoReaderState, action: TwoReaderAction): TwoReaderState {
  if (action.type === "reset") return { phase: "first" };
  if (action.type === "accept-device" && state.phase === "handoff") return { phase: "second", first: state.first };
  if (action.type === "reveal" && state.phase === "ready") return { phase: "revealed", first: state.first, second: state.second };
  if (action.type !== "seal" || !action.consent) return state;
  const note = action.note.trim();
  if (!note || note.length > TWO_NOTE_LIMIT) return state;
  if (action.reader === 1 && state.phase === "first") return { phase: "handoff", first: note };
  if (action.reader === 2 && state.phase === "second") return { phase: "ready", first: state.first, second: note };
  return state;
}

export function sharedNotes(state: TwoReaderState): readonly [string, string] | null {
  return state.phase === "revealed" ? [state.first, state.second] : null;
}
