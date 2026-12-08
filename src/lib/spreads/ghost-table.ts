/**
 * A rehearsal copy of what is already visible.
 * Position labels stay put. Tokens can move. Nothing is stored or applied.
 */

export type GhostFacing = "empty" | "face-down" | "upright" | "reversed" | "sideways";

export type GhostSeat = {
  key: string;
  label: string;
  order: number;
  facing: GhostFacing;
  title: string | null;
};

export type GhostRehearsal = {
  watch: string;
  spreadLabel: string;
  seats: GhostSeat[];
  picked: string | null;
};

export type VisibleSeat = {
  key: string;
  label: string;
  order: number;
  visual: "ghost" | "first_face_down" | "revealed_face_up";
  title?: string | null;
  angle?: number | null;
};

export function facingFromAngle(angle: number | null | undefined): GhostFacing {
  if (angle === 180) return "reversed";
  if (angle === 90 || angle === 270) return "sideways";
  return "upright";
}

function sealed(seat: { key: string; label: string; order: number; facing: GhostFacing; title?: string | null }): GhostSeat {
  const hidden = seat.facing === "empty" || seat.facing === "face-down";
  return {
    key: seat.key,
    label: seat.label,
    order: seat.order,
    facing: seat.facing,
    title: hidden ? null : seat.title?.trim() || null,
  };
}

export function seatsFromVisible(input: {
  spreadLabel: string;
  projected: readonly VisibleSeat[] | null;
  single: { label: string; name: string; reversed: boolean; faceUp: boolean } | null;
}): { spreadLabel: string; seats: GhostSeat[] } {
  if (input.projected) {
    return {
      spreadLabel: input.spreadLabel,
      seats: input.projected.map((seat) =>
        sealed({
          key: seat.key,
          label: seat.label,
          order: seat.order,
          facing: seat.visual === "revealed_face_up" ? facingFromAngle(seat.angle) : seat.visual === "first_face_down" ? "face-down" : "empty",
          title: seat.visual === "revealed_face_up" ? seat.title : null,
        }),
      ),
    };
  }
  if (input.single) {
    return {
      spreadLabel: input.spreadLabel,
      seats: [
        sealed({
          key: "single",
          label: input.single.label,
          order: 1,
          facing: input.single.faceUp ? (input.single.reversed ? "reversed" : "upright") : "face-down",
          title: input.single.faceUp ? input.single.name : null,
        }),
      ],
    };
  }
  return { spreadLabel: input.spreadLabel, seats: [] };
}

export function openGhostRehearsal(input: { watch: string; spreadLabel: string; seats: readonly GhostSeat[] }): GhostRehearsal {
  return {
    watch: input.watch,
    spreadLabel: input.spreadLabel,
    seats: [...input.seats].map((seat) => sealed(seat)).sort((a, b) => a.order - b.order),
    picked: null,
  };
}

function swapTokens(state: GhostRehearsal, from: string, to: string): GhostRehearsal {
  if (from === to) return { ...state, picked: null };
  const seats = state.seats.map((seat) => ({ ...seat }));
  const left = seats.find((seat) => seat.key === from);
  const right = seats.find((seat) => seat.key === to);
  if (!left || !right) return { ...state, picked: null };
  const token = { facing: left.facing, title: left.title };
  left.facing = right.facing;
  left.title = right.title;
  right.facing = token.facing;
  right.title = token.title;
  return { ...state, seats, picked: null };
}

export function rehearseGhost(
  state: GhostRehearsal,
  action:
    | { type: "pick"; key: string }
    | { type: "place"; from: string; to: string }
    | { type: "step"; direction: "next" | "prev" }
    | { type: "cancel" }
    | { type: "discard" },
): GhostRehearsal | null {
  if (action.type === "discard") return null;
  if (action.type === "cancel") return { ...state, picked: null };
  if (action.type === "place") return swapTokens(state, action.from, action.to);
  if (action.type === "pick") {
    if (!state.seats.some((seat) => seat.key === action.key)) return state;
    if (state.picked == null) return { ...state, picked: action.key };
    if (state.picked === action.key) return { ...state, picked: null };
    return swapTokens(state, state.picked, action.key);
  }
  if (state.picked == null) return state;
  const index = state.seats.findIndex((seat) => seat.key === state.picked);
  if (index < 0) return { ...state, picked: null };
  const next = index + (action.direction === "next" ? 1 : -1);
  const target = state.seats[next];
  if (!target) return state;
  return swapTokens(state, state.picked, target.key);
}

export function dismissGhost(state: GhostRehearsal | null, watch: string) {
  if (!state || state.watch !== watch) return null;
  return state;
}
