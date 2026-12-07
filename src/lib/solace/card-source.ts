/** Face-up cards in this reading stay separate from chat references. Names do not merge them. */

export type FaceUpCard = {
  deckKey?: string | null;
  cardKey?: string | null;
  name?: string | null;
  position?: string | null;
  orientation?: string | null;
  visible?: boolean;
  committed?: boolean;
};

export type MentionedCard = {
  status?: string | null;
  deckId?: string | null;
  cardId?: string | null;
  deckName?: string | null;
  cardName?: string | null;
};

export type FaceUpLabel = {
  role: "face-up";
  deckId: string;
  cardId: string;
  name: string;
  position: string;
  orientation: "upright" | "reversed" | "sideways" | "unknown";
};

export type ReferenceLabel = {
  role: "reference";
  deckId: string;
  cardId: string;
  name: string;
  deckName: string;
  alsoFaceUp: boolean;
  orientation: FaceUpLabel["orientation"] | null;
};

export type UnclassifiedLabel = {
  role: "unclassified";
  reason: "ambiguous" | "missing";
};

function clean(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function orientationOf(value: unknown): FaceUpLabel["orientation"] {
  if (value === "upright" || value === "reversed" || value === "sideways") return value;
  return "unknown";
}

function cardIdOf(deckId: string, cardKey: string) {
  const prefix = `${deckId}:`;
  return cardKey.startsWith(prefix) ? cardKey.slice(prefix.length) : cardKey;
}

function exactId(deckId: string, cardId: string) {
  return /^\d+$/.test(deckId) && /^\d+$/.test(cardId);
}

export function separateCardSources(input: {
  share: boolean;
  faceUp?: FaceUpCard[] | null;
  mentions?: MentionedCard[] | null;
}) {
  const faceUp: FaceUpLabel[] = [];
  if (input.share) {
    for (const card of input.faceUp ?? []) {
      if (card.visible === false || card.committed === false) continue;
      const deckId = clean(card.deckKey);
      const cardId = cardIdOf(deckId, clean(card.cardKey));
      if (!exactId(deckId, cardId)) continue;
      faceUp.push({
        role: "face-up",
        deckId,
        cardId,
        name: clean(card.name),
        position: clean(card.position) || "Card",
        orientation: orientationOf(card.orientation),
      });
    }
  }
  const referenced: ReferenceLabel[] = [];
  const unclassified: UnclassifiedLabel[] = [];
  for (const mention of input.mentions ?? []) {
    const deckId = clean(mention.deckId);
    const cardId = clean(mention.cardId);
    const status = mention.status === "exact" ? "exact" : mention.status === "ambiguous" ? "ambiguous" : "missing";
    if (status !== "exact" || !exactId(deckId, cardId)) {
      unclassified.push({ role: "unclassified", reason: status === "ambiguous" ? "ambiguous" : "missing" });
      continue;
    }
    const shown = faceUp.find((card) => card.deckId === deckId && card.cardId === cardId) ?? null;
    referenced.push({
      role: "reference",
      deckId,
      cardId,
      name: clean(mention.cardName),
      deckName: clean(mention.deckName),
      alsoFaceUp: Boolean(shown),
      orientation: shown?.orientation ?? null,
    });
  }
  return { faceUp, referenced, unclassified };
}

export function referenceRoleText(input: { deckId: string; cardId: string; share: boolean; faceUp?: FaceUpCard[] | null }) {
  const separated = separateCardSources({
    share: input.share,
    faceUp: input.faceUp,
    mentions: [{ status: "exact", deckId: input.deckId, cardId: input.cardId, cardName: "", deckName: "" }],
  });
  const reference = separated.referenced[0];
  if (!reference?.alsoFaceUp) return "Referenced in chat. Not a position in this reading.";
  const shown = separated.faceUp.find((card) => card.deckId === reference.deckId && card.cardId === reference.cardId);
  const facing = shown?.orientation ?? "unknown";
  return `Referenced in chat. This exact card is also face up in this reading, ${shown?.position || "Card"}, ${facing}. The reference is not another position.`;
}
