export type CardNoteFace = {
  deckId: string;
  cardId: string;
  face: "up";
  cardName: string;
  deckName: string;
};

export const CARD_NOTE_LIMIT = 240;

export function cardNoteKey(face: CardNoteFace) {
  return JSON.stringify([face.deckId, face.cardId]);
}

const oneLine = (text: string) => text.replace(/[\r\n\u2028\u2029\t]+/g, " ").trim();

export function cardNoteOptions(faces: readonly CardNoteFace[]) {
  const valid = faces.filter((face) => face.face === "up" && face.deckId && face.cardId && oneLine(face.cardName));
  const counts = new Map<string, number>();
  for (const face of valid) {
    const key = cardNoteKey(face);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return valid.filter((face) => counts.get(cardNoteKey(face)) === 1);
}

export function cardNoteText(faces: readonly CardNoteFace[], selected: string, sentence: string) {
  const card = cardNoteOptions(faces).find((face) => cardNoteKey(face) === selected);
  const note = oneLine(sentence);
  if (!card || !note || note.length > CARD_NOTE_LIMIT) return null;
  const cardName = oneLine(card.cardName);
  const deckName = oneLine(card.deckName);
  return [deckName ? `${cardName} · ${deckName}` : cardName, "", note].join("\n");
}
