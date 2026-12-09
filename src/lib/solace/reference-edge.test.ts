import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  bindReferenceAccount,
  bindReferenceConversation,
  clearReference,
  correctReferenceEdge,
  offerReference,
  peekReference,
  resetReferenceSurface,
  setReferenceEdge,
} from "./reference-surface.ts";
import {
  peekTableFaces,
  projectVisibleFaces,
  publishTableFaces,
  referenceEdge,
  resetTableFaces,
  subscribeTableFaces,
} from "./reference-edge.ts";

const reference = { deckId: "1", cardId: "10" };
const offer = {
  accountId: "reader",
  conversationId: "talk",
  replyKey: "reply",
  deckId: "1",
  cardId: "10",
  deckName: "Glass",
  cardName: "The Star",
  grounding: "provided" as const,
  sources: [],
};

test("a concealed card and an absent card are the same edge decision", () => {
  const hidden = [
    { deckId: "1", cardId: "10", face: "down" as const, location: "table" as const },
    { deckId: "9", cardId: "4", face: "up" as const, location: "table" as const },
  ];
  const absent = [{ deckId: "9", cardId: "4", face: "up" as const, location: "table" as const }];
  const before = JSON.stringify(hidden);
  assert.deepEqual(referenceEdge(reference, hidden, true), referenceEdge(reference, absent, true));
  assert.deepEqual(referenceEdge(reference, hidden, true), { status: "beside" });
  assert.deepEqual(referenceEdge(reference, hidden, false), { status: "off" });
  assert.deepEqual(referenceEdge(reference, absent, false), { status: "off" });
  assert.equal(JSON.stringify(referenceEdge(reference, hidden, true)).includes("10"), false);
  assert.deepEqual(referenceEdge(reference, [{ deckId: "1", cardId: "10", face: "up", location: "table" }], true), {
    status: "mark",
    deckId: "1",
    cardId: "10",
  });
  assert.deepEqual(referenceEdge(reference, [
    { deckId: "1", cardId: "10", face: "up", location: "table" },
    { deckId: "1", cardId: "10", face: "up", location: "table" },
  ], true), { status: "ambiguous" });
  assert.deepEqual(referenceEdge(null, absent, true), { status: "off" });
  assert.equal(JSON.stringify(hidden), before);
  assert.deepEqual(projectVisibleFaces(hidden), projectVisibleFaces(absent));
});

test("the edge store keeps only face-up ids and clears with the reference scope", () => {
  resetReferenceSurface();
  resetTableFaces();
  let notices = 0;
  const stop = subscribeTableFaces(() => {
    notices += 1;
  });
  const concealed = { deckId: "1", cardId: "10", face: "down" as const, location: "table" as const };
  publishTableFaces([concealed]);
  assert.deepEqual(peekTableFaces(), []);
  assert.equal(JSON.stringify(peekTableFaces()).includes("10"), false);
  const visible = { deckId: "9", cardId: "4", face: "up" as const, location: "table" as const };
  publishTableFaces([concealed, visible]);
  visible.cardId = "99";
  assert.deepEqual(peekTableFaces(), [{ deckId: "9", cardId: "4", face: "up", location: "table" }]);
  publishTableFaces([{ deckId: "1", cardId: "10", face: "down", location: "table" }, { deckId: "9", cardId: "4", face: "up", location: "table" }]);
  assert.equal(notices, 1);
  assert.equal(setReferenceEdge(true), undefined);
  assert.equal(peekReference().edgeArmed, false);
  bindReferenceAccount("reader");
  bindReferenceConversation("talk");
  publishTableFaces([{ deckId: "1", cardId: "10", face: "up", location: "table" }]);
  assert.equal(offerReference(offer), "shown");
  setReferenceEdge(true);
  assert.equal(peekReference().edgeArmed, true);
  assert.equal(peekTableFaces()[0]?.cardId, "10");
  offerReference({ ...offer, replyKey: "reply-2", deckId: "2" });
  assert.equal(peekReference().edgeArmed, false);
  assert.equal(peekTableFaces()[0]?.cardId, "10");
  bindReferenceConversation("talk-2");
  assert.deepEqual(peekTableFaces(), []);
  assert.equal(peekReference().shown, null);
  bindReferenceConversation("talk-2");
  publishTableFaces([{ deckId: "1", cardId: "10", face: "up", location: "table" }]);
  bindReferenceAccount("reader");
  assert.equal(peekTableFaces()[0]?.cardId, "10");
  bindReferenceAccount("reader-b");
  assert.deepEqual(peekTableFaces(), []);
  bindReferenceAccount("reader");
  bindReferenceConversation("talk");
  publishTableFaces([{ deckId: "1", cardId: "10", face: "up", location: "table" }]);
  clearReference();
  assert.equal(peekReference().edgeArmed, false);
  assert.equal(peekReference().shown, null);
  assert.deepEqual(peekTableFaces(), []);
  publishTableFaces([{ deckId: "1", cardId: "8", face: "up", location: "table" }]);
  resetReferenceSurface();
  assert.deepEqual(peekTableFaces(), []);
  stop();
});

test("the table outline is optional and does not publish a concealed identity", () => {
  const table = readFileSync(new URL("../../components/reading-table.tsx", import.meta.url), "utf8");
  const spread = readFileSync(new URL("../../components/spread-table.tsx", import.meta.url), "utf8");
  const control = readFileSync(new URL("../../components/reference-edge-control.tsx", import.meta.url), "utf8");
  const layer = readFileSync(new URL("../../components/solace-reference.tsx", import.meta.url), "utf8");
  const surface = readFileSync(new URL("./reference-surface.ts", import.meta.url), "utf8");
  const publish = table.slice(table.indexOf("publishTableFaces(spreadLive"), table.indexOf("const singleMark"));
  assert.equal(publish.includes("down"), false);
  assert.match(publish, /item\.face === "up"/);
  assert.match(spread, /item\.face === "up"/);
  assert.equal(spread.slice(spread.indexOf("const edge"), spread.indexOf("const deliverGate")).includes("down"), false);
  assert.match(table, /data-reference-edge=\{marked \? "true" : undefined\}/);
  assert.match(table, /boxShadow: "0 0 0 2px currentColor"/);
  assert.match(table, /if \(event\.detail !== 0\) return/);
  assert.match(spread, /data-reference-edge=\{marked \? "true" : undefined\}/);
  assert.match(spread, /Flip first card/);
  assert.equal(control.includes("face down"), false);
  assert.equal(control.includes("sealed"), false);
  assert.equal(control.includes(".focus("), false);
  assert.equal(control.includes("flip("), false);
  assert.match(control, /Mark the matching card/);
  assert.match(control, /stays beside the table/);
  assert.match(layer, /ReferenceEdgeControl/);
  assert.match(surface, /resetTableFaces\(\)/);
});

test("reader correction only outlines one live face and preserves the original citation", () => {
  resetReferenceSurface();
  bindReferenceAccount(offer.accountId);
  bindReferenceConversation(offer.conversationId);
  const other = { deckId: "2", cardId: "22", cardName: "Harbor", face: "up", location: "table" } as const;
  const sealed = { ...other, face: "down", cardName: "Hidden" } as const;
  offerReference(offer);
  publishTableFaces([sealed]);
  assert.equal(correctReferenceEdge(offer, other), false);
  assert.equal(JSON.stringify(peekTableFaces()).includes("Hidden"), false);
  publishTableFaces([other, other]);
  assert.equal(correctReferenceEdge(offer, other), false);
  publishTableFaces([other]);
  assert.equal(correctReferenceEdge(offer, other), true);
  assert.deepEqual(peekReference().correctedEdge, { deckId: "2", cardId: "22" });
  assert.equal(peekReference().shown, offer);
  assert.equal(peekReference().edgeArmed, true);

  publishTableFaces([sealed]);
  assert.equal(peekReference().correctedEdge, null);
  assert.equal(peekReference().edgeArmed, false);
  assert.equal(peekReference().shown, offer);
  const newer = { ...offer, replyKey: "newer" };
  offerReference(newer);
  publishTableFaces([other]);
  assert.equal(correctReferenceEdge(offer, other), false);
  assert.equal(correctReferenceEdge(newer, other), true);
  bindReferenceAccount("other reader");
  assert.equal(peekReference().correctedEdge, null);
  assert.equal(correctReferenceEdge(newer, other), false);
  resetReferenceSurface();
});
