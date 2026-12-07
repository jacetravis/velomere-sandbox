import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { deliverNext, drawWaiting, flipFirst, newState, stageFirst } from "../physical-deck/state.ts";
import { decideObservation, dismissObservation, EMPTY_OBSERVATION, localObservation, observationEligible, type ObservationInput } from "./observations.ts";
import { commitProposal, followSuggestion, PROPOSAL_EXECUTION, suggestForReading } from "./proposals.ts";

const open: ObservationInput = {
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
  evidenceIds: ["edge"],
};

function laid() {
  let state = newState(54, "session-54", [1, 2, 3, 4]);
  state = drawWaiting(state, "wait-1");
  state = drawWaiting(state, "wait-2");
  state = stageFirst(state, "stage-1", 2);
  return flipFirst(state, "flip-1");
}

test("a notice and a suggestion are not an applied action", () => {
  let calls = 0;
  const previous = globalThis.fetch;
  globalThis.fetch = (() => {
    calls += 1;
    return Promise.resolve(new Response(""));
  }) as typeof fetch;
  const table = laid();
  const before = JSON.stringify(table);
  const found = localObservation([
    { name: "Lantern", keywords: "patient guidance, renewal", deckKey: "72", cardKey: "3" },
    { name: "Dawn", keywords: "patient guidance, renewal", deckKey: "73", cardKey: "7" },
  ]);
  assert.ok(found);
  assert.match(found.text, /not a message sent to Solace/);
  const noticed = decideObservation({
    gates: open,
    readingId: "reading-54",
    evidenceKey: found.key,
    text: found.text,
    now: 5_000,
    state: EMPTY_OBSERVATION,
  });
  assert.equal(noticed.show, found.text);
  assert.equal(JSON.stringify(table), before);
  const pending = suggestForReading({ readingId: "reading-54", faces: [{ position: "1" }, { position: "2" }] });
  assert.equal(pending?.kind, "clarifier");
  const followed = followSuggestion(pending);
  assert.equal(followed.executed, false);
  assert.equal(followed.draft, pending?.text);
  assert.equal(commitProposal().executed, false);
  assert.equal(PROPOSAL_EXECUTION, false);
  assert.equal(JSON.stringify(table).includes(pending?.text ?? "missing"), false);
  const claimed = followSuggestion({ id: "p9", kind: "clarifier", text: "I applied the draw and moved the cards." });
  assert.equal(claimed.executed, false);
  assert.equal(claimed.draft.includes("applied"), true);
  assert.equal(JSON.stringify(table), before);
  const dismissed = decideObservation({
    gates: open,
    readingId: "reading-54",
    evidenceKey: found.key,
    text: found.text,
    now: 6_000,
    state: dismissObservation(noticed.state, found.key),
  });
  assert.equal(dismissed.show, null);
  assert.equal(observationEligible({ ...open, ai: false }).dispatch, false);
  assert.equal(observationEligible({ ...open, observations: false }).dispatch, false);
  assert.equal(decideObservation({
    gates: { ...open, ai: false },
    readingId: "reading-54",
    evidenceKey: found.key,
    text: found.text,
    now: 7_000,
    state: noticed.state,
  }).show, null);
  assert.equal(JSON.stringify(table), before);
  const acted = deliverNext(table, "deliver-reader", 2);
  assert.equal(acted.revision, table.revision + 1);
  assert.equal(acted.operations.at(-1)?.kind, "deliver_next");
  assert.equal(JSON.stringify(acted.operations.at(-1)).includes(pending?.text ?? "missing"), false);
  assert.equal(JSON.stringify(acted.operations.at(-1)).includes("I'll draw"), false);
  const quiet = readFileSync(new URL("../../components/solace-session.tsx", import.meta.url), "utf8");
  const notes = quiet.slice(quiet.indexOf("function SolaceQuietNotes"), quiet.indexOf("export function SolaceStage"));
  assert.match(notes, /aria-label="Noticed\. This did not change the table\."/);
  assert.match(notes, /aria-label="Ask about this notice\. This does not change the table\."/);
  assert.match(notes, /aria-label="Dismiss this notice"/);
  assert.match(notes, /aria-label="Suggestion\. Optional and not applied\."/);
  assert.match(notes, /aria-label="Put this question in the draft\. Not applied\."/);
  assert.equal(notes.includes("Applied"), false);
  assert.equal(notes.includes("applyDeliver"), false);
  assert.equal(notes.includes("applyDraw"), false);
  assert.equal(notes.includes("applyFlip"), false);
  assert.match(notes, /const blocked = !ai /);
  assert.match(notes, /observationsEnabled\(accountId\)/);
  assert.match(notes, /suggestionsEnabled\(accountId\)/);
  assert.match(notes, /if \(!suggestionsOn\)/);
  assert.match(notes, /if \(blocked \|\| \(!showNote && !showSuggestion\)\) return null/);
  assert.equal(calls, 0);
  globalThis.fetch = previous;
});
