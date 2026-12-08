import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  bindReferenceAccount,
  bindReferenceConversation,
  offerReference,
  peekReference,
  resetReferenceSurface,
  setReferenceEdge,
} from "./reference-surface.ts";
import {
  peekTableFaces,
  publishTableFaces,
  referenceEdge,
  resetTableFaces,
  subscribeTableFaces,
  type FaceCard,
} from "./reference-edge.ts";

const reference = { deckId: "1", cardId: "10" };

function face(over: Partial<FaceCard> & Pick<FaceCard, "deckId" | "cardId" | "face">): FaceCard {
  return { location: "table", ...over };
}

test("a reference edge marks one face-up card and leaves every other case alone", () => {
  const cards = [
    face({ deckId: "1", cardId: "10", face: "up" }),
    face({ deckId: "2", cardId: "10", face: "up" }),
  ];
  const before = JSON.stringify(cards);
  assert.deepEqual(referenceEdge(reference, cards, false), { status: "off" });
  assert.deepEqual(referenceEdge(null, cards, true), { status: "off" });
  assert.deepEqual(referenceEdge(reference, cards, true), { status: "mark", deckId: "1", cardId: "10" });
  assert.deepEqual(referenceEdge(reference, [face({ deckId: "1", cardId: "10", face: "down" })], true), { status: "sealed" });
  assert.deepEqual(referenceEdge(reference, [
    face({ deckId: "1", cardId: "10", face: "up" }),
    face({ deckId: "1", cardId: "10", face: "up" }),
  ], true), { status: "ambiguous" });
  assert.deepEqual(referenceEdge(reference, [face({ deckId: "9", cardId: "10", face: "up" })], true), { status: "beside" });
  const notOnTable = { deckId: "1", cardId: "10", face: "up" as const, location: "waiting" as const };
  assert.equal(referenceEdge(reference, [notOnTable as FaceCard], true).status, "beside");
  assert.equal(JSON.stringify(cards), before);
  assert.deepEqual(cards.map((card) => card.cardId), ["10", "10"]);
});

test("published faces are copies, and arming does nothing until a reference is shown", () => {
  resetReferenceSurface();
  resetTableFaces();
  let notices = 0;
  const stop = subscribeTableFaces(() => {
    notices += 1;
  });
  const original = [face({ deckId: "1", cardId: "10", face: "down" })];
  publishTableFaces(original);
  original[0].face = "up";
  original.push(face({ deckId: "1", cardId: "11", face: "up" }));
  assert.deepEqual(peekTableFaces(), [{ deckId: "1", cardId: "10", face: "down", location: "table" }]);
  publishTableFaces([{ deckId: "1", cardId: "10", face: "down", location: "table" }]);
  assert.equal(notices, 1);
  assert.equal(setReferenceEdge(true), undefined);
  assert.equal(peekReference().edgeArmed, false);
  bindReferenceAccount("reader");
  bindReferenceConversation("talk");
  assert.equal(offerReference({
    accountId: "reader",
    conversationId: "talk",
    replyKey: "reply",
    deckId: "1",
    cardId: "10",
    deckName: "Glass",
    cardName: "The Star",
    grounding: "provided",
    sources: [],
  }), "shown");
  setReferenceEdge(true);
  assert.equal(peekReference().edgeArmed, true);
  offerReference({
    accountId: "reader",
    conversationId: "talk",
    replyKey: "reply-2",
    deckId: "2",
    cardId: "10",
    deckName: "Copper",
    cardName: "The Star",
    grounding: "provided",
    sources: [],
  });
  assert.equal(peekReference().edgeArmed, false);
  stop();
  resetReferenceSurface();
  resetTableFaces();
});

test("the table outline is optional and does not flip, focus, or rewrite geometry", () => {
  const table = readFileSync(new URL("../../components/reading-table.tsx", import.meta.url), "utf8");
  const spread = readFileSync(new URL("../../components/spread-table.tsx", import.meta.url), "utf8");
  const control = readFileSync(new URL("../../components/reference-edge-control.tsx", import.meta.url), "utf8");
  const layer = readFileSync(new URL("../../components/solace-reference.tsx", import.meta.url), "utf8");
  assert.match(table, /publishTableFaces\(/);
  assert.match(table, /data-reference-edge=\{marked \? "true" : undefined\}/);
  assert.match(table, /boxShadow: "0 0 0 2px currentColor"/);
  assert.match(table, /if \(event\.detail !== 0\) return/);
  assert.match(spread, /data-reference-edge=\{marked \? "true" : undefined\}/);
  assert.match(spread, /Flip first card/);
  assert.equal(spread.includes("referenceEdge"), true);
  assert.equal(control.includes(".focus("), false);
  assert.equal(control.includes("flip("), false);
  assert.match(layer, /ReferenceEdgeControl/);
  assert.match(control, /Mark the matching card/);
  assert.match(control, /stays beside the table/);
});
