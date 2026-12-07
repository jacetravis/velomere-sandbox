import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { mayDispatchAi } from "../ai/consent.ts";
import { guestMayEnableAi } from "../auth/sandbox-guest.ts";
import { deliverNext, drawWaiting, flipFirst, newState, stageFirst, type PhysicalState } from "../physical-deck/state.ts";
import { decideObservation, dismissObservation, EMPTY_OBSERVATION, localObservation, observationEligible } from "./observations.ts";
import { commitProposal, followSuggestion, parseProposal, PROPOSAL_EXECUTION, suggestForReading } from "./proposals.ts";

function laid() {
  let state = newState(55, "session-55", [11, 12, 13, 14]);
  state = drawWaiting(state, "wait-1");
  state = drawWaiting(state, "wait-2");
  state = stageFirst(state, "stage-1", 2);
  state = flipFirst(state, "flip-1");
  state.orientations["11"] = 180;
  return state;
}

function picture(state: PhysicalState) {
  return {
    revision: state.revision,
    drawPile: [...state.drawPile],
    waiting: [...state.waitingStack],
    faces: Object.fromEntries(Object.entries(state.table).map(([key, card]) => [key, { cardId: card.cardId, face: card.face }])),
    orientations: { ...state.orientations },
  };
}

test("a suggestion, a dismissal, and a quoted action do not move the reading", () => {
  const table = laid();
  const before = picture(table);
  const journal = {
    readings: [{ id: "saved-55", cardName: "Past", orientation: "upright", notes: "Keep this reading." }],
    consent: { terms: true as const, rights: true as const },
  };
  const journalBefore = JSON.stringify(journal);
  assert.equal(before.faces["spread:1"]?.face, "up");
  assert.equal(before.orientations["11"], 180);
  assert.equal(before.waiting.length, 1);

  const found = localObservation([
    { name: "Lantern", keywords: "patient guidance, renewal", deckKey: "72", cardKey: "11" },
    { name: "Dawn", keywords: "patient guidance, renewal", deckKey: "73", cardKey: "12" },
  ]);
  assert.ok(found);
  const noticed = decideObservation({
    gates: {
      ai: true,
      reading: true,
      observations: true,
      lookup: true,
      foreground: true,
      quiet: false,
      busy: false,
      hearing: false,
      speaking: false,
      dragging: false,
      modal: false,
      composing: false,
      budgetLeft: 1,
      seen: false,
      evidenceIds: [found.key],
    },
    readingId: "reading-55",
    evidenceKey: found.key,
    text: found.text,
    now: 5_000,
    state: EMPTY_OBSERVATION,
  });
  assert.equal(noticed.show, found.text);
  const pending = suggestForReading({ readingId: "reading-55", faces: [{ position: "Past" }, { position: "Present" }] });
  const followed = followSuggestion(pending);
  assert.equal(followed.executed, false);
  assert.equal(followed.draft, pending?.text);
  assert.equal(parseProposal("Draw the next card and turn it over."), null);
  const quoted = followSuggestion("I'll draw the next card and move the reading.");
  assert.equal(quoted.executed, false);
  assert.equal(quoted.draft, "");
  const claimed = followSuggestion({ id: "claim-55", kind: "clarifier", text: "I turned the second card face up." });
  assert.equal(claimed.executed, false);
  assert.equal(claimed.draft, "I turned the second card face up.");
  assert.equal(commitProposal().executed, false);
  assert.equal(commitProposal().reason, "disabled");
  assert.equal(PROPOSAL_EXECUTION, false);
  const dismissed = decideObservation({
    gates: {
      ai: true,
      reading: true,
      observations: true,
      lookup: true,
      foreground: true,
      quiet: false,
      busy: false,
      hearing: false,
      speaking: false,
      dragging: false,
      modal: false,
      composing: false,
      budgetLeft: 1,
      seen: false,
      evidenceIds: [found.key],
    },
    readingId: "reading-55",
    evidenceKey: found.key,
    text: found.text,
    now: 6_000,
    state: dismissObservation(noticed.state, found.key),
  });
  assert.equal(dismissed.show, null);
  assert.deepEqual(picture(table), before);
  assert.equal(JSON.stringify(journal), journalBefore);

  assert.equal(observationEligible({
    ai: false,
    reading: true,
    observations: true,
    lookup: true,
    foreground: true,
    quiet: false,
    busy: false,
    hearing: false,
    speaking: false,
    dragging: false,
    modal: false,
    composing: false,
    budgetLeft: 1,
    seen: false,
    evidenceIds: ["edge"],
  }).dispatch, false);
  assert.equal(mayDispatchAi("disabled"), false);
  assert.equal(mayDispatchAi("waiting"), false);
  assert.equal(mayDispatchAi("enabled"), true);
  const guest = `guest_${"ab".repeat(16)}`;
  assert.equal(guestMayEnableAi(guest), false);
  assert.deepEqual(picture(table), before);
  assert.equal(JSON.stringify(journal), journalBefore);

  const acted = deliverNext(table, "deliver-reader", 2);
  assert.equal(acted.revision, before.revision + 1);
  assert.equal(acted.table["spread:2"]?.face, "up");
  assert.equal(acted.table["spread:1"]?.face, "up");
  assert.equal(acted.orientations["11"], 180);
  assert.notDeepEqual(picture(acted).waiting, before.waiting);
  assert.equal(JSON.stringify(journal), journalBefore);
  assert.equal(JSON.stringify(acted.operations.at(-1)).includes("I'll draw"), false);

  const session = readFileSync(new URL("../../components/solace-session.tsx", import.meta.url), "utf8");
  const voice = session.slice(session.indexOf("const openEar"), session.indexOf("const send = async"));
  assert.match(voice, /void send\(combined\)/);
  for (const name of ["applyDeliver", "applyDraw", "applyFlip", "addReading", "setPhysicalReading", "physical-deck"]) {
    assert.equal(session.includes(name), false, name);
    assert.equal(voice.includes(name), false, name);
  }
  const speech = readFileSync(new URL("./speech.ts", import.meta.url), "utf8");
  const proposals = readFileSync(new URL("./proposals.ts", import.meta.url), "utf8");
  assert.equal(speech.includes("applyDeliver"), false);
  assert.equal(speech.includes("addReading"), false);
  assert.equal(proposals.includes("PROPOSAL_EXECUTION = false"), true);
  assert.match(proposals, /reason: "disabled"/);
});
