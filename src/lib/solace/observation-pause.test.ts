import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { mayDispatchAi } from "../ai/consent.ts";
import { guestMayEnableAi } from "../auth/sandbox-guest.ts";
import { observationsEnabled, readingContextEnabled, rememberObservations, rememberReadingContext, rememberResonanceLookup, rememberSuggestions, resonanceLookupEnabled, suggestionsEnabled } from "./capabilities.ts";
import { decideObservation, EMPTY_OBSERVATION, OBSERVATION_GAP_MS, observationEligible, type ObservationInput } from "./observations.ts";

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
  evidenceIds: ["edge-a"],
};

function gates(observations: boolean, evidenceKey: string): ObservationInput {
  return { ...open, observations, evidenceIds: [evidenceKey] };
}

test("pausing observations hides a pending note and does not replay skipped ones", () => {
  const bag = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => (bag.has(key) ? bag.get(key)! : null),
    setItem: (key: string, value: string) => {
      bag.set(key, String(value));
    },
    removeItem: (key: string) => {
      bag.delete(key);
    },
    clear: () => {
      throw new Error("shared storage must not be cleared");
    },
    key: () => null,
    length: 0,
  };
  const previousWindow = globalThis.window;
  const previousStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: localStorage });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage, dispatchEvent: () => true },
  });
  const journal = { readings: [{ id: "saved-57", notes: "Keep this." }] };
  const journalBefore = JSON.stringify(journal);
  try {
    rememberReadingContext("reader-57", true);
    rememberResonanceLookup("reader-57", true);
    rememberSuggestions("reader-57", true);
    rememberObservations("reader-57", true);
    const beforeKeys = [...bag.keys()].sort();

    const pending = decideObservation({
      gates: gates(false, "edge-a"),
      readingId: "reading-57",
      evidenceKey: "edge-a",
      text: "Note A.",
      now: 1_000,
      state: EMPTY_OBSERVATION,
    });
    assert.equal(pending.show, null);
    assert.equal(pending.state.used, false);
    assert.equal(pending.state.evidenceKey, null);

    const shown = decideObservation({
      gates: gates(true, "edge-a"),
      readingId: "reading-57",
      evidenceKey: "edge-a",
      text: "Note A.",
      now: 1_000,
      state: pending.state,
    });
    assert.equal(shown.show, "Note A.");
    const visible = Boolean(shown.show) && observationsEnabled("reader-57");
    assert.equal(visible, true);

    rememberObservations("reader-57", false);
    assert.equal(observationsEnabled("reader-57"), false);
    assert.equal(Boolean(shown.show) && observationsEnabled("reader-57"), false);
    const paused = decideObservation({
      gates: gates(false, "edge-b"),
      readingId: "reading-57",
      evidenceKey: "edge-b",
      text: "Note B.",
      now: 2_000,
      state: shown.state,
    });
    assert.equal(paused.show, null);
    assert.equal(paused.state.evidenceKey, "edge-a");
    assert.equal(paused.state.used, true);
    const resumed = decideObservation({
      gates: gates(true, "edge-b"),
      readingId: "reading-57",
      evidenceKey: "edge-b",
      text: "Note B.",
      now: shown.state.at + OBSERVATION_GAP_MS,
      state: paused.state,
    });
    assert.equal(resumed.show, null);
    assert.equal(JSON.stringify(resumed.state), JSON.stringify(paused.state));

    rememberObservations("reader-57", true);
    assert.equal(bag.get("solace-observations:reader-57"), "on");
    assert.equal(readingContextEnabled("reader-57"), true);
    assert.equal(resonanceLookupEnabled("reader-57"), true);
    assert.equal(suggestionsEnabled("reader-57"), true);
    assert.equal(observationsEnabled("reader-other"), false);
    assert.deepEqual([...bag.keys()].sort(), beforeKeys);

    assert.equal(observationEligible({ ...open, ai: false }).dispatch, false);
    assert.equal(mayDispatchAi("disabled"), false);
    assert.equal(guestMayEnableAi(`guest_${"ef".repeat(16)}`), false);
    assert.equal(JSON.stringify(journal), journalBefore);

    const session = readFileSync(new URL("../../components/solace-session.tsx", import.meta.url), "utf8");
    const quietAt = session.indexOf("function SolaceQuietNotes");
    const stageAt = session.indexOf("export function SolaceStage");
    const notes = session.slice(quietAt, stageAt);
    assert.equal(session.slice(0, quietAt).includes("observationsEnabled("), false);
    assert.equal(session.slice(stageAt).includes("observationsEnabled("), false);
    assert.match(notes, /const found = observationsOn \? localObservation/);
    assert.match(notes, /observationsEnabled\(accountId\)/);
    assert.equal(notes.includes("applyDeliver"), false);
    const settings = readFileSync(new URL("../../components/settings-page.tsx", import.meta.url), "utf8");
    assert.match(settings, /Pausing this hides unsolicited notes without closing the conversation/);
    assert.match(settings, /skipped notes are not replayed/);
    assert.match(settings, /htmlFor="solace-observations"/);
  } finally {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: previousStorage });
    Object.defineProperty(globalThis, "window", { configurable: true, value: previousWindow });
  }
});
