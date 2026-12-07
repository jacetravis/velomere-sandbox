import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { rememberReadingContext } from "./capabilities.ts";
import { REFERENCE_ROLE_TEXT } from "./card-source.ts";
import { evidencePrompt, selectReferenceCards, type OwnedCard } from "./reference-card.ts";
import { formatReadingData, projectReading } from "./reading-context.ts";
import { bindReadingAccount, captureLiveReading, clearFaceUpReading, peekFaceUp, publishFaceUpReading } from "./reading-surface.ts";
import { prepareSolaceOutbound } from "./resonance.ts";
import type { SpreadFace } from "./reading-context.ts";

const LIBRARY: OwnedCard[] = [
  { deckId: "4", cardId: "9", deckName: "Velomere", name: "The Moon" },
  { deckId: "8", cardId: "9", deckName: "Other", name: "The Moon" },
];

function revealedOf(reading: ReturnType<typeof captureLiveReading>) {
  return reading?.snapshot.revealed;
}

function face(partial: Partial<SpreadFace> & Pick<SpreadFace, "cardKey" | "deckKey" | "name" | "orientation" | "position">): SpreadFace {
  return { revealSequence: 1, visible: true, committed: true, ...partial };
}

function withBrowser(run: () => void) {
  const bag = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => (bag.has(key) ? bag.get(key)! : null),
    setItem: (key: string, value: string) => { bag.set(key, String(value)); },
    removeItem: (key: string) => { bag.delete(key); },
    clear: () => bag.clear(),
    key: () => null,
    length: 0,
  };
  const previousWindow = globalThis.window;
  const previousStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: localStorage });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage, dispatchEvent: () => true, addEventListener() {}, removeEventListener() {} },
  });
  try {
    run();
  } finally {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: previousStorage });
    Object.defineProperty(globalThis, "window", { configurable: true, value: previousWindow });
    clearFaceUpReading();
  }
}

test("a reference label does not claim a table position, and consented lookup focus stays scoped", () => {
  let calls = 0;
  const previous = globalThis.fetch;
  globalThis.fetch = (() => {
    calls += 1;
    return Promise.resolve(new Response(""));
  }) as typeof fetch;
  withBrowser(() => {
    assert.equal(REFERENCE_ROLE_TEXT, "Referenced in chat. This reference does not add a position to the reading.");
    assert.equal(REFERENCE_ROLE_TEXT.includes("reversed"), false);
    assert.equal(REFERENCE_ROLE_TEXT.includes("also face up"), false);
    const ui = readFileSync(new URL("../../components/solace-reference.tsx", import.meta.url), "utf8");
    assert.equal(ui.includes("REFERENCE_ROLE_TEXT"), true);
    assert.equal(ui.includes("peekFaceUp"), false);
    assert.equal(ui.includes("solace-faces"), false);
    assert.equal(ui.includes("This card is not on the table"), false);
    const outboundSource = readFileSync(new URL("./resonance.ts", import.meta.url), "utf8");
    assert.match(outboundSource, /focus: acceptedFocus\(focusFromRevealed\(input\.revealed\)\)/);

    clearFaceUpReading();
    bindReadingAccount("reader-a");
    rememberReadingContext("reader-a", true);
    rememberReadingContext("reader-b", false);
    const before = JSON.stringify(peekFaceUp());
    publishFaceUpReading({
      spread: "Two card",
      readingId: "reading-a",
      faces: [
        face({ position: "Center", cardKey: "4:9", deckKey: "4", deckName: "Velomere", name: "The Moon", orientation: "reversed", revealSequence: 1 }),
        face({ position: "Past", cardKey: "4:9", deckKey: "4", deckName: "Velomere", name: "The Moon", orientation: "upright", revealSequence: 2 }),
        face({ position: "Hidden", cardKey: "4:3", deckKey: "4", name: "Hidden", orientation: "upright", revealSequence: 3, visible: false }),
        face({ position: "Staged", cardKey: "4:1", deckKey: "4", name: "Staged", orientation: "upright", revealSequence: 4, committed: false }),
      ],
    });
    const shared = captureLiveReading("reader-a", "session-a", "talk-a", 1);
    assert.ok(shared);
    assert.equal(shared?.scope.accountId, "reader-a");
    assert.equal(shared?.scope.conversationId, "talk-a");
    assert.equal(shared?.scope.readingId, "reading-a");
    assert.equal(shared?.snapshot.revealed.length, 2);
    assert.equal(shared?.snapshot.revealed[0]?.orientation, "reversed");
    assert.equal(shared?.snapshot.revealed[1]?.orientation, "upright");
    const readingText = formatReadingData(projectReading(shared?.snapshot, shared!.scope, { ai: true, reading: true }));
    assert.match(readingText, /Center: The Moon/);
    assert.match(readingText, /Past: The Moon/);
    assert.match(readingText, /another deck is not this position/);
    assert.equal(readingText.includes("Hidden"), false);
    assert.equal(readingText.includes("Staged"), false);
    assert.equal(readingText.includes("Other"), false);
    const consented = prepareSolaceOutbound({
      ai: true,
      lookup: true,
      reference: true,
      message: "What about this card?",
      revealed: revealedOf(shared),
      reading: shared,
    });
    assert.deepEqual(consented?.reference, {
      show: true,
      focus: [{ deckId: "4", cardId: "9" }, { deckId: "4", cardId: "9" }],
    });
    assert.equal(JSON.stringify(consented).includes("4:3"), false);
    assert.equal(JSON.stringify(consented).includes("4:1"), false);
    const lookedUp = selectReferenceCards({
      accountId: "reader-a",
      cards: LIBRARY,
      focus: consented?.reference?.focus,
      message: "What about this card?",
    });
    assert.equal(lookedUp.cards.length, 1);
    assert.equal(lookedUp.cards[0]?.deckId, "4");
    assert.equal(lookedUp.cards[0]?.cardId, "9");
    const unnamed = selectReferenceCards({ accountId: "reader-a", cards: LIBRARY, message: "What about this card?" });
    assert.equal(unnamed.cards.length, 0);
    const otherTalk = captureLiveReading("reader-a", "session-a", "talk-b", 1);
    assert.equal(otherTalk?.scope.conversationId, "talk-b");
    assert.equal(otherTalk?.snapshot.revealed.length, 2);
    const named = selectReferenceCards({
      accountId: "reader-a",
      cards: LIBRARY,
      message: "What does the Eight of Disks from my Other deck say?",
    });
    assert.equal(named.cards.length, 0);
    const moonNamed = selectReferenceCards({
      accountId: "reader-a",
      cards: [
        { deckId: "4", cardId: "9", deckName: "Velomere", name: "Eight of Disks" },
        { deckId: "8", cardId: "9", deckName: "Other", name: "Eight of Disks" },
      ],
      message: "What does the Eight of Disks from my Other deck say?",
    });
    assert.equal(moonNamed.cards.length, 1);
    assert.equal(moonNamed.cards[0]?.deckId, "8");
    const prompt = evidencePrompt({ cards: moonNamed.cards.map((card, index) => ({ ...card, evidenceId: `c${index + 1}` })), journals: [] });
    assert.match(prompt, /not positions in the spread/);
    assert.equal(projectReading(shared?.snapshot, shared!.scope, { ai: true, reading: false }), null);

    rememberReadingContext("reader-a", false);
    const quiet = captureLiveReading("reader-a", "session-a", "talk-a", 1);
    assert.equal(quiet, null);
    const withheld = prepareSolaceOutbound({
      ai: true,
      lookup: true,
      reference: true,
      message: "What about this card?",
      revealed: revealedOf(quiet),
      reading: quiet,
    });
    assert.deepEqual(withheld?.reference, { show: true, focus: [] });
    assert.equal(JSON.stringify(withheld).includes("4:9"), false);
    const stranger = captureLiveReading("reader-b", "session-b", "talk-b", 1);
    assert.equal(stranger, null);

    rememberReadingContext("reader-b", true);
    bindReadingAccount("reader-b");
    const cleared = captureLiveReading("reader-b", "session-b", "talk-b", 2);
    assert.equal(cleared, null);
    bindReadingAccount("reader-a");
    rememberReadingContext("reader-a", true);
    publishFaceUpReading({
      spread: "One card",
      readingId: "reading-b",
      faces: [face({ position: "Center", cardKey: "4:2", deckKey: "4", name: "The Star", orientation: "upright" })],
    });
    const next = captureLiveReading("reader-a", "session-a", "talk-a", 3);
    assert.equal(next?.scope.readingId, "reading-b");
    assert.equal(next?.snapshot.revealed.length, 1);
    assert.equal(next?.snapshot.revealed[0]?.cardKey, "4:2");
    const moved = prepareSolaceOutbound({
      ai: true,
      lookup: true,
      reference: true,
      message: "What about this card?",
      revealed: revealedOf(next),
      reading: next,
    });
    assert.deepEqual(moved?.reference?.focus, [{ deckId: "4", cardId: "2" }]);
    assert.equal(JSON.stringify(moved).includes("4:9"), false);
    assert.equal(JSON.stringify(peekFaceUp()).includes("Hidden"), false);
    assert.notEqual(JSON.stringify(peekFaceUp()), before);
    assert.equal(calls, 0);
  });
  globalThis.fetch = previous;
});
