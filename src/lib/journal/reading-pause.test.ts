import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  addRevisit,
  appendStoredRevisit,
  createPause,
  exportPause,
  loadPublicPauses,
  PAUSE_STORAGE_KEY,
  publicPause,
  readPauseStore,
  revealSeat,
  revealStored,
  savePauseRecord,
  seatsFromTable,
  solacePausePayload,
  type PauseStorage,
} from "./reading-pause.ts";

const view = readFileSync(new URL("../../components/reading-pause.tsx", import.meta.url), "utf8");
const table = readFileSync(new URL("../../components/reading-table.tsx", import.meta.url), "utf8");

function checksum(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function memory(initial?: string): PauseStorage & { raw: () => string | null } {
  let value = initial ?? null;
  return {
    getItem: (key) => (key === PAUSE_STORAGE_KEY ? value : null),
    setItem: (key, next) => {
      if (key !== PAUSE_STORAGE_KEY) throw new Error("wrong key");
      value = next;
    },
    raw: () => value,
  };
}

const seats = [
  { key: "near", order: 1, label: "Near", facing: "upright" as const, face: "up" as const, title: "Harbor" },
  { key: "far", order: 2, label: "Far", facing: "reversed" as const, face: "down" as const, title: "Folded Secret" },
];

test("a pause with no interpretation keeps a sealed card out of the public view", () => {
  const journal = { readings: [{ id: "kept", notes: "original interpretation" }] };
  const physical = { pile: [4, 8, 15], revision: 3 };
  const before = checksum({ journal, physical });
  const record = createPause({
    id: "pause-1",
    savedAt: "2026-12-08T00:00:00.000Z",
    spreadLabel: "Two harbors",
    question: "What stays",
    interpretation: "",
    seats,
  });
  const viewPause = publicPause(record);
  assert.equal(viewPause.interpretation, "");
  assert.equal(viewPause.question, "What stays");
  assert.equal(viewPause.seats[0]?.title, "Harbor");
  assert.equal(viewPause.seats[1]?.title, null);
  assert.equal(viewPause.seats[1]?.sealed, true);
  assert.equal(viewPause.seats[1]?.facing, "reversed");
  assert.equal(JSON.stringify(exportPause(record)).includes("Folded Secret"), false);
  assert.equal(JSON.stringify(solacePausePayload(record)).includes("Folded Secret"), false);
  const store = memory();
  assert.equal(savePauseRecord(store, record).ok, true);
  assert.equal(store.raw()?.includes("Folded Secret"), true);
  assert.equal(JSON.stringify(loadPublicPauses(store)).includes("Folded Secret"), false);
  const revealed = revealSeat(record, "far");
  assert.equal(publicPause(revealed).seats[1]?.title, "Folded Secret");
  assert.equal(publicPause(revealed).seats[0]?.title, "Harbor");
  assert.equal(checksum({ journal, physical }), before);
  assert.equal(JSON.stringify(seats).includes("Folded Secret"), true);
});

test("two revisit notes append and older journal text stays", () => {
  const record = createPause({
    id: "pause-2",
    savedAt: "2026-12-08T00:00:00.000Z",
    spreadLabel: "Two harbors",
    question: "",
    interpretation: "Already written",
    seats,
  });
  const first = addRevisit(record, { at: "2026-12-09T00:00:00.000Z", text: "First return" });
  assert.ok(first);
  const second = addRevisit(first, { at: "2026-12-10T00:00:00.000Z", text: "Second return" });
  assert.ok(second);
  assert.deepEqual(second.revisits.map((item) => item.text), ["First return", "Second return"]);
  assert.equal(second.question, "");
  assert.equal(second.interpretation, "Already written");
  assert.equal(record.revisits.length, 0);
  assert.equal(publicPause(second).seats[1]?.title, null);
  const store = memory();
  savePauseRecord(store, record);
  assert.equal(appendStoredRevisit(store, "pause-2", { at: "2026-12-09T00:00:00.000Z", text: "First return" }).ok, true);
  assert.equal(appendStoredRevisit(store, "pause-2", { at: "2026-12-10T00:00:00.000Z", text: "Second return" }).ok, true);
  const loaded = loadPublicPauses(store)[0];
  assert.deepEqual(loaded?.revisits.map((item) => item.text), ["First return", "Second return"]);
  assert.equal(revealStored(store, "pause-2", "far").ok, true);
  assert.equal(loadPublicPauses(store)[0]?.seats[1]?.title, "Folded Secret");
  assert.equal(loadPublicPauses(store)[0]?.seats.find((seat) => seat.key === "near")?.title, "Harbor");
});

test("first load, old records, and a failed write leave existing data alone", () => {
  const empty = memory();
  assert.deepEqual(loadPublicPauses(empty), []);
  assert.deepEqual(readPauseStore(null), []);
  assert.deepEqual(readPauseStore("{"), []);
  assert.deepEqual(readPauseStore(JSON.stringify({ readings: [{ cardName: "The Moon", notes: "old journal" }] })), []);
  const old = JSON.stringify({ readings: [{ cardName: "The Moon" }] });
  const kept = memory(old);
  assert.deepEqual(loadPublicPauses(kept), []);
  assert.equal(kept.raw(), old);
  const blocked = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("full");
    },
  };
  assert.deepEqual(loadPublicPauses(blocked), []);
  const prior = memory(JSON.stringify({ version: 1, pauses: [] }));
  const failing: PauseStorage = {
    getItem: (key) => prior.getItem(key),
    setItem: () => {
      throw new Error("full");
    },
  };
  const record = createPause({
    id: "pause-3",
    savedAt: "2026-12-08T00:00:00.000Z",
    spreadLabel: "Table",
    question: "",
    interpretation: "",
    seats: [],
  });
  assert.equal(savePauseRecord(failing, record).ok, false);
  assert.equal(prior.raw(), JSON.stringify({ version: 1, pauses: [] }));
  const waiting = seatsFromTable({
    assignments: [
      { positionId: "near", positionOrder: 1, positionName: "Near", cardName: "Harbor", face: "up", location: "table", angle: 0 },
      { positionId: "stack", positionOrder: 2, positionName: "Stack", cardName: "Hidden Wait", face: "down", location: "waiting_stack", angle: 0 },
    ],
    single: { label: "The card", name: "Should not replace", reversed: false, faceUp: false },
  });
  assert.deepEqual(waiting.map((seat) => seat.title), ["Harbor"]);
  assert.match(table, /<ReadingPause spreadLabel=\{ghostVisible\.spreadLabel\} interpretation="" seats=\{pauseSeats\} \/>/);
  assert.equal(view.includes("useSolace"), false);
  assert.equal(view.includes("toast"), false);
  assert.equal(view.includes("addReading"), false);
  assert.equal(view.includes("publishFaceUpReading"), false);
  assert.match(view, /Reveal the card at \{seat\.label\}/);
});
