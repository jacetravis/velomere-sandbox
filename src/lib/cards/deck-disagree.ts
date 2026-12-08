/** Two stored cards, chosen by id. A shared title is not a match and nothing is rewritten. */

export type ComparedCard = {
  deckId: string;
  cardId: string;
  deckName: string;
  source: string;
  name: string;
  upright: string;
  reversed: string;
};

export type Comparison =
  | { status: "unavailable" }
  | { status: "same" }
  | { status: "ready"; left: ComparedCard; right: ComparedCard };

export function cardKey(deckId: string, cardId: string) {
  return `${deckId}:${cardId}`;
}

export function findCard(cards: readonly ComparedCard[], deckId: string, cardId: string) {
  return cards.find((card) => card.deckId === deckId && card.cardId === cardId) ?? null;
}

export function compareCards(left: ComparedCard | null, right: ComparedCard | null): Comparison {
  if (!left || !right) return { status: "unavailable" };
  if (!left.deckId || !left.cardId || !right.deckId || !right.cardId) return { status: "unavailable" };
  if (left.deckId === right.deckId && left.cardId === right.cardId) return { status: "same" };
  return { status: "ready", left, right };
}
