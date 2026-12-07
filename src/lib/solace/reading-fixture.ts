/**
 * Test-only invented reading. Fixed ids and one timestamp.
 * Not loaded by the app, not a canonical deck, and not artwork.
 */
export const readingFixture = {
  at: "2026-01-15T18:00:00.000Z",
  spread: {
    id: "kit-two-harbors",
    name: "Two harbors",
    question: "Which harbor is on the table?",
    revision: 2,
    positions: [
      { id: "near", order: 1, name: "Near" },
      { id: "far", order: 2, name: "Far" },
    ],
  },
  paper: {
    deckId: "41",
    cardId: "11",
    deckName: "Paper Kit",
    name: "Harbor",
    keywords: "quiet water, a kept boat",
    upright: "A made-up harbor keeps a small boat at rest.",
  },
  glass: {
    deckId: "42",
    cardId: "27",
    deckName: "Glass Kit",
    name: "Harbor",
    keywords: "borrowed light, a glass shore",
    upright: "A made-up glass shore is not the paper harbor.",
  },
  hidden: { deckId: "41", cardId: "90", name: "Folded" },
  staged: { deckId: "41", cardId: "80", name: "Unplaced" },
  later: { deckId: "41", cardId: "2", name: "Wick" },
} as const;

export const readingFixtureReference = {
  deckId: readingFixture.glass.deckId,
  cardId: readingFixture.glass.cardId,
  deckName: readingFixture.glass.deckName,
  cardName: readingFixture.glass.name,
  grounding: "provided" as const,
  at: readingFixture.at,
};
