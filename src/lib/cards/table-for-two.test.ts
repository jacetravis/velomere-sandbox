import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { sharedNotes, twoReaderStep, TWO_NOTE_LIMIT, type TwoReaderState } from "./table-for-two.ts";

const start: TwoReaderState = { phase: "first" };
const seal = (reader: 1 | 2, note: string, consent = true) => ({ type: "seal" as const, reader, note, consent });

test("only two deliberate consents and a separate reveal show notes together", () => {
  assert.equal(twoReaderStep(start, seal(2, "Wrong reader")), start);
  assert.equal(twoReaderStep(start, seal(1, "Not shared", false)), start);
  const handoff = twoReaderStep(start, seal(1, " One "));
  assert.equal(handoff.phase, "handoff");
  assert.equal(twoReaderStep(handoff, seal(2, "Too early")), handoff);
  assert.equal(twoReaderStep(handoff, { type: "reveal" }), handoff);
  assert.equal(sharedNotes(handoff), null);
  const second = twoReaderStep(handoff, { type: "accept-device" });
  assert.equal(sharedNotes(second), null);
  assert.equal(twoReaderStep(second, seal(2, "x".repeat(TWO_NOTE_LIMIT + 1))), second);
  const ready = twoReaderStep(second, seal(2, " Two "));
  assert.equal(sharedNotes(ready), null);
  assert.deepEqual(sharedNotes(twoReaderStep(ready, { type: "reveal" })), ["One", "Two"]);
});

test("closing clears notes from any phase and consent cannot survive reset", () => {
  const handoff = twoReaderStep(start, seal(1, "Not retained"));
  assert.deepEqual(twoReaderStep(handoff, { type: "reset" }), start);
  assert.equal(sharedNotes(twoReaderStep(start, { type: "reveal" })), null);
});

test("UI renders only the revealed projection and connects to neither notes nor services", () => {
  const ui = readFileSync(new URL("../../components/table-for-two.tsx", import.meta.url), "utf8");
  assert.match(ui, /selectedCard \? sharedNotes\(state\) : null/);
  assert.match(ui, /setDraft\(""\)/);
  assert.doesNotMatch(ui, /state\.(first|second)|fetch\(|localStorage|sessionStorage|useJournal|useSolace/);
});
