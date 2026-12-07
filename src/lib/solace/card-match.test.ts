import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { guestMayEnableAi } from "../auth/sandbox-guest.ts";
import { rememberReadingContext } from "./capabilities.ts";
import { evidencePrompt, referenceRequestAllowed, resolveQualified, selectReferenceCards, settleModelReply, type OwnedCard } from "./reference-card.ts";
import { bindReadingAccount, captureLiveReading, clearFaceUpReading, publishFaceUpReading } from "./reading-surface.ts";
import { prepareSolaceOutbound } from "./resonance.ts";
import type { SpreadFace } from "./reading-context.ts";

const LIBRARY: OwnedCard[] = [
  { ownerId: "reader-a", deckId: "72", deckName: "Glass Test", cardId: "7", name: "Dawn" },
  { ownerId: "reader-a", deckId: "72", deckName: "Glass Test", cardId: "8", name: "Dawn" },
  { ownerId: "reader-a", deckId: "73", deckName: "Copper Test", cardId: "7", name: "Dawn" },
  { ownerId: "reader-a", deckId: "80", deckName: "Glass Copy", cardId: "3", name: "Lantern" },
  { ownerId: "reader-a", deckId: "81", deckName: "Thought Tarot", cardId: "8", name: "Eight of Disks" },
  { ownerId: "reader-b", deckId: "99", deckName: "Private Test", cardId: "7", name: "Dawn", upright: "HIDDEN_READING" },
  { ownerId: "reader-a", deckId: "72;drop", deckName: "Broken", cardId: "1", name: "Only Once" },
  { ownerId: "reader-a", deckId: "90", deckName: "Paper", cardId: "nope", name: "Missing Id" },
];

function face(partial: Partial<SpreadFace> & Pick<SpreadFace, "cardKey" | "deckKey" | "name" | "orientation" | "position">): SpreadFace {
  return { revealSequence: 1, visible: true, committed: true, ...partial };
}

function focusOf(reading: ReturnType<typeof captureLiveReading>) {
  return reading?.snapshot.revealed.map((card) => {
    const prefix = `${card.deckKey}:`;
    const cardId = card.cardKey.startsWith(prefix) ? card.cardKey.slice(prefix.length) : card.cardKey;
    return { deckId: card.deckKey, cardId };
  });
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

test("ambiguous installed names ask instead of choosing a card", () => {
  let calls = 0;
  const previous = globalThis.fetch;
  globalThis.fetch = (() => {
    calls += 1;
    return Promise.resolve(new Response(""));
  }) as typeof fetch;
  const before = JSON.stringify(LIBRARY);
  const across = resolveQualified(LIBRARY, "reader-a", { cardHint: "Dawn" });
  assert.equal(across.status, "ambiguous");
  assert.equal(across.card, null);
  assert.equal(across.reason, "deck");
  assert.deepEqual(across.matches.map((item) => `${item.deckId}:${item.cardId}`).sort(), ["72:7", "72:8", "73:7"]);
  assert.equal(JSON.stringify(across).includes("99"), false);
  assert.equal(JSON.stringify(across).includes("HIDDEN_READING"), false);

  const within = resolveQualified(
    LIBRARY.filter((card) => card.deckId === "72"),
    "reader-a",
    { cardHint: "Dawn" },
  );
  assert.equal(within.status, "ambiguous");
  assert.equal(within.reason, "card");
  assert.equal(within.card, null);
  assert.deepEqual(within.matches.map((item) => item.cardId).sort(), ["7", "8"]);

  const duplicateDeck = resolveQualified(LIBRARY, "reader-a", { deckHint: "Glass", cardHint: "Lantern" });
  assert.equal(duplicateDeck.status, "ambiguous");
  assert.equal(duplicateDeck.card, null);
  assert.equal(duplicateDeck.reason, "deck");
  assert.equal(duplicateDeck.matches.some((item) => item.deckId === "80"), true);

  const named = selectReferenceCards({
    accountId: "reader-a",
    cards: LIBRARY,
    message: 'Tell me about "Dawn"',
  });
  assert.equal(named.cards.length, 0);
  assert.equal(named.resolution, "ambiguous");
  assert.match(named.ask, /Ask again with the deck's full name/);
  assert.equal(named.ask.includes("Private"), false);
  assert.equal(named.ask.includes("HIDDEN_READING"), false);
  const prompt = evidencePrompt({ cards: [], journals: [], ask: named.ask });
  assert.match(prompt, /Ask again with the deck's full name/);
  assert.equal(prompt.includes("99"), false);
  const settled = settleModelReply({
    raw: JSON.stringify({ schema: "solace-reply/1", text: "Dawn.", showReference: { evidenceId: "c1" }, proposeReference: { deckName: "Glass", cardName: "Dawn" } }),
    packet: { cards: [], journals: [], ask: named.ask },
  });
  assert.equal(settled.reference, null);
  assert.equal(settled.propose, null);
  assert.match(settled.text, /Ask again with the deck's full name/);
  const proposed = selectReferenceCards({
    accountId: "reader-a",
    cards: LIBRARY,
    proposal: { deckName: "Glass", cardName: "Dawn" },
  });
  assert.equal(proposed.cards.length, 0);
  assert.equal(proposed.resolution, "ambiguous");

  const sameDeck = selectReferenceCards({
    accountId: "reader-a",
    cards: LIBRARY.filter((card) => card.deckId === "72"),
    message: 'Tell me about "Dawn" from my Glass deck',
  });
  assert.equal(sameDeck.cards.length, 0);
  assert.equal(sameDeck.resolution, "ambiguous");
  assert.match(sameDeck.ask, /None was chosen/);
  assert.match(sameDeck.ask, /Which card do you mean/);
  assert.equal(sameDeck.ask.includes("72:7") || sameDeck.ask.includes("card 7"), false);

  const copper = selectReferenceCards({
    accountId: "reader-a",
    cards: LIBRARY,
    message: 'Tell me about "Dawn" from my Copper deck',
  });
  assert.equal(copper.cards.length, 1);
  assert.equal(copper.cards[0]?.deckId, "73");
  assert.equal(copper.cards[0]?.cardId, "7");
  assert.equal(copper.ask, "");
  const thought = resolveQualified(LIBRARY, "reader-a", { deckHint: "Thought", cardHint: "Eight of Disks" });
  assert.equal(thought.status, "exact");
  assert.equal(thought.card?.deckId, "81");
  assert.equal(thought.card?.cardId, "8");

  const focused = selectReferenceCards({
    accountId: "reader-a",
    cards: LIBRARY,
    focus: [{ deckId: "72", cardId: "7" }],
    message: 'Tell me about "Dawn"',
  });
  assert.deepEqual(focused.cards.map((card) => `${card.deckId}:${card.cardId}`), ["72:7"]);
  assert.equal(focused.resolution, "ambiguous");
  assert.match(focused.ask, /Ask again with the deck's full name/);

  const dubious = resolveQualified(LIBRARY, "reader-a", { cardHint: "Only Once" });
  assert.equal(dubious.status, "none");
  assert.equal(dubious.card, null);
  assert.equal(dubious.matches.length, 0);
  const missingId = selectReferenceCards({ accountId: "reader-a", cards: LIBRARY, message: 'Tell me about "Missing Id"' });
  assert.equal(missingId.cards.length, 0);
  assert.equal(missingId.resolution, "none");
  assert.equal(missingId.ask, "");
  const unknown = selectReferenceCards({ accountId: "reader-a", cards: LIBRARY, message: 'Tell me about "No Such Card"' });
  assert.equal(unknown.resolution, "none");
  assert.equal(unknown.cards.length, 0);
  const foreign = resolveQualified(LIBRARY, "reader-a", { deckHint: "Private", cardHint: "Dawn" });
  assert.equal(foreign.status, "none");
  assert.equal(foreign.card, null);

  assert.equal(referenceRequestAllowed({ ai: false, lookup: true, reference: true }), false);
  assert.equal(referenceRequestAllowed({ ai: true, lookup: true, reference: false }), false);
  assert.equal(prepareSolaceOutbound({ ai: false, lookup: true, reference: true, message: 'Tell me about "Dawn"', revealed: null, reading: null }), null);
  assert.equal(guestMayEnableAi(`guest_${"ab".repeat(16)}`), false);

  withBrowser(() => {
    bindReadingAccount("reader-a");
    rememberReadingContext("reader-a", false);
    publishFaceUpReading({
      spread: "One card",
      readingId: "hidden-reading",
      faces: [
        face({ position: "Center", cardKey: "72:7", deckKey: "72", name: "Dawn", orientation: "reversed", visible: false }),
        face({ position: "Past", cardKey: "99:7", deckKey: "99", name: "Dawn", orientation: "upright", visible: true }),
      ],
    });
    const quiet = captureLiveReading("reader-a", "session-a", "talk-a", 1);
    assert.equal(quiet, null);
    const withheld = selectReferenceCards({
      accountId: "reader-a",
      cards: LIBRARY,
      focus: focusOf(quiet),
      message: 'Tell me about "Dawn"',
    });
    assert.equal(withheld.cards.length, 0);
    assert.equal(JSON.stringify(withheld).includes("99"), false);
    assert.equal(JSON.stringify(withheld).includes("HIDDEN_READING"), false);
  });

  const resolver = readFileSync(new URL("./reference-card.ts", import.meta.url), "utf8");
  const server = readFileSync(new URL("./server.ts", import.meta.url), "utf8");
  assert.equal(resolver.includes("peekFaceUp"), false);
  assert.equal(server.includes("peekFaceUp"), false);
  assert.equal(server.includes("isSandboxGuestId(userId)"), true);
  assert.equal(server.includes("proposalEvidence"), true);
  assert.equal(JSON.stringify(LIBRARY), before);
  assert.equal(calls, 0);
  globalThis.fetch = previous;
});
