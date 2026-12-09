/** Decide whether a validated reference may outline one face-up card. Concealed cards are not recorded or matched. */

export type FaceCard = {
  deckId: string;
  cardId: string;
  cardName?: string;
  face: "up";
  location: "table";
};

export type EdgeDecision =
  | { status: "off" }
  | { status: "mark"; deckId: string; cardId: string }
  | { status: "ambiguous" }
  | { status: "beside" };

type FaceCandidate = {
  deckId?: string;
  cardId?: string;
  cardName?: string;
  face?: string;
  location?: string;
};

/** Face-up table cards only. A face-down id never enters the result. */
export function projectVisibleFaces(next: readonly FaceCandidate[]): FaceCard[] {
  const visible: FaceCard[] = [];
  for (const card of next) {
    if (card?.face !== "up" || card.location !== "table") continue;
    if (typeof card.deckId !== "string" || !card.deckId || typeof card.cardId !== "string" || !card.cardId) continue;
    const cardName = typeof card.cardName === "string" ? card.cardName.trim() : "";
    visible.push({ deckId: card.deckId, cardId: card.cardId, ...(cardName ? { cardName } : {}), face: "up", location: "table" });
  }
  return visible;
}

export function referenceEdge(
  reference: { deckId: string; cardId: string } | null,
  cards: readonly FaceCandidate[],
  armed: boolean,
): EdgeDecision {
  if (!armed || !reference?.deckId || !reference.cardId) return { status: "off" };
  const same = projectVisibleFaces(cards).filter((card) => card.deckId === reference.deckId && card.cardId === reference.cardId);
  if (same.length === 1) return { status: "mark", deckId: same[0].deckId, cardId: same[0].cardId };
  if (same.length > 1) return { status: "ambiguous" };
  return { status: "beside" };
}

let faces: FaceCard[] = [];
let faceKey = "";
const listeners = new Set<() => void>();

export function publishTableFaces(next: readonly FaceCandidate[]) {
  const visible = projectVisibleFaces(next);
  const key = visible.length ? JSON.stringify(visible) : "";
  if (key === faceKey) return;
  faceKey = key;
  faces = visible;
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
  const notify = faceKey !== "" || faces.length > 0;
  faces = [];
  faceKey = "";
  if (!notify) return;
  for (const listener of listeners) listener();
}
