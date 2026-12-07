import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { prepareSolaceOutbound } from "./resonance.ts";
import { evidencePrompt, selectReferenceCards, type OwnedCard } from "./reference-card.ts";
import { formatReadingData, projectReading, type ReadingScope } from "./reading-context.ts";
import { referenceRoleText, separateCardSources } from "./card-source.ts";

const scope: ReadingScope = {
  accountId: "reader",
  sessionId: "session",
  consentGeneration: 1,
  conversationId: "talk",
  readingId: "table",
  readingRevision: 1,
  permissionRevision: 1,
};

const face = {
  deckKey: "4",
  cardKey: "4:9",
  name: "The Moon",
  position: "Center",
  orientation: "reversed" as const,
  visible: true,
  committed: true,
};

test("face-up cards stay distinct from same-name and exact references", () => {
  let calls = 0;
  const previous = globalThis.fetch;
  globalThis.fetch = (() => {
    calls += 1;
    return Promise.resolve(new Response(""));
  }) as typeof fetch;
  const beforeFace = JSON.stringify(face);
  const separated = separateCardSources({
    share: true,
    faceUp: [face, { deckKey: "4", cardKey: "4:3", name: "Hidden", visible: false, committed: true, orientation: "upright" }],
    mentions: [
      { status: "exact", deckId: "8", cardId: "9", deckName: "Other", cardName: "The Moon" },
      { status: "exact", deckId: "4", cardId: "9", deckName: "Velomere", cardName: "The Moon" },
      { status: "ambiguous", deckId: "", cardId: "", cardName: "The Moon" },
      { status: "missing", deckId: "4", cardId: "nope", cardName: "Lost" },
    ],
  });
  assert.equal(separated.faceUp.length, 1);
  assert.equal(separated.faceUp[0]?.orientation, "reversed");
  assert.equal(separated.faceUp[0]?.cardId, "9");
  assert.equal(separated.referenced.length, 2);
  assert.equal(separated.referenced[0]?.alsoFaceUp, false);
  assert.equal(separated.referenced[0]?.deckId, "8");
  assert.equal(separated.referenced[1]?.alsoFaceUp, true);
  assert.equal(separated.referenced[1]?.orientation, "reversed");
  assert.equal(separated.unclassified.map((item) => item.reason).join(","), "ambiguous,missing");
  assert.equal(JSON.stringify(separated).includes("Hidden"), false);
  assert.equal(JSON.stringify(face), beforeFace);
  assert.equal(separated.faceUp.some((card) => card.deckId === "8"), false);

  const quiet = separateCardSources({
    share: false,
    faceUp: [face],
    mentions: [
      { status: "exact", deckId: "8", cardId: "9", deckName: "Other", cardName: "The Moon" },
      { status: "exact", deckId: "4", cardId: "9", deckName: "Velomere", cardName: "The Moon" },
    ],
  });
  assert.equal(quiet.faceUp.length, 0);
  assert.equal(quiet.referenced[1]?.alsoFaceUp, false);
  assert.equal(referenceRoleText({ deckId: "4", cardId: "9", share: false, faceUp: [face] }), "Referenced in chat. Not a position in this reading.");
  assert.match(referenceRoleText({ deckId: "4", cardId: "9", share: true, faceUp: [face] }), /also face up/);
  assert.match(referenceRoleText({ deckId: "4", cardId: "9", share: true, faceUp: [face] }), /reversed/);
  assert.doesNotMatch(referenceRoleText({ deckId: "8", cardId: "9", share: true, faceUp: [face] }), /reversed/);

  const cards: OwnedCard[] = [
    { deckId: "4", cardId: "9", deckName: "Velomere", name: "Eight of Disks" },
    { deckId: "8", cardId: "9", deckName: "Other", name: "Eight of Disks" },
  ];
  const picked = selectReferenceCards({ accountId: "reader", cards, message: "What does the Eight of Disks from my Other deck say?" });
  assert.equal(picked.cards.length, 1);
  assert.equal(picked.cards[0]?.deckId, "8");
  assert.equal(picked.cards.some((card) => card.deckId === "4"), false);
  const prompt = evidencePrompt({ cards: picked.cards.map((card, index) => ({ ...card, evidenceId: `c${index + 1}` })), journals: [] });
  assert.match(prompt, /not positions in the spread/);
  const projected = projectReading({
    scope,
    spread: "One card",
    revealed: [{
      committed: true,
      visible: true,
      cardKey: "4:9",
      deckKey: "4",
      name: "The Moon",
      orientation: "reversed",
      position: "Center",
    }],
  }, scope, { ai: true, reading: true });
  const reading = formatReadingData(projected);
  assert.match(reading, /reversed/);
  assert.match(reading, /another deck is not this position/);
  assert.equal(projectReading(projected ? { scope, revealed: [] } : null, scope, { ai: true, reading: false }), null);
  const outbound = prepareSolaceOutbound({
    ai: true,
    lookup: true,
    reference: true,
    message: "What about the Moon from Other?",
    revealed: [face],
    reading: { spread: "One card" },
  });
  assert.deepEqual(outbound?.reference, { show: true, focus: [] });
  assert.equal(JSON.stringify(outbound).includes("4:9"), false);
  assert.equal(calls, 0);
  globalThis.fetch = previous;
  const ui = readFileSync(new URL("../../components/solace-reference.tsx", import.meta.url), "utf8");
  assert.equal(ui.includes("referenceRoleText"), true);
  assert.equal(ui.includes("readingContextEnabled"), true);
  assert.equal(ui.includes("This card is not on the table"), false);
  const outboundSource = readFileSync(new URL("./resonance.ts", import.meta.url), "utf8");
  assert.match(outboundSource, /focus:\s*\[\]/);
  assert.match(outboundSource, /focus: focusFromRevealed\(input\.revealed\)/);
});
