/** Decide whether a validated reference may outline one face-up card. This does not move or flip anything. */

export type FaceCard = {
  deckId: string;
  cardId: string;
  face: "up" | "down";
  location: "table";
};

export type EdgeDecision =
  | { status: "off" }
  | { status: "mark"; deckId: string; cardId: string }
  | { status: "sealed" }
  | { status: "ambiguous" }
  | { status: "beside" };

export function referenceEdge(
  reference: { deckId: string; cardId: string } | null,
  cards: readonly FaceCard[],
  armed: boolean,
): EdgeDecision {
  if (!armed || !reference?.deckId || !reference.cardId) return { status: "off" };
  const same = cards.filter((card) => card.location === "table" && card.deckId === reference.deckId && card.cardId === reference.cardId);
  const up = same.filter((card) => card.face === "up");
  if (up.length === 1) return { status: "mark", deckId: up[0].deckId, cardId: up[0].cardId };
  if (up.length > 1) return { status: "ambiguous" };
  if (same.some((card) => card.face === "down")) return { status: "sealed" };
  return { status: "beside" };
}

let faces: FaceCard[] = [];
let faceKey = "";
const listeners = new Set<() => void>();

export function publishTableFaces(next: readonly FaceCard[]) {
  const key = next.map((card) => `${card.deckId}:${card.cardId}:${card.face}:${card.location}`).join("|");
  if (key === faceKey) return;
  faceKey = key;
  faces = next.map((card) => ({ ...card }));
  for (const listener of listeners) listener();
}

export function peekTableFaces() {
  return faces;
}

export function subscribeTableFaces(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function resetTableFaces() {
  faces = [];
  faceKey = "";
  for (const listener of listeners) listener();
}
