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
  pauseStorageKey,
  publicPause,
  readPauseStore,
  revealSeat,
  revealStored,
  savePauseRecord,
  seatsFromTable,
  type PauseStorage,
} from "./reading-pause.ts";

const view = readFileSync(new URL("../../components/reading-pause.tsx", import.meta.url), "utf8");
const source = readFileSync(new URL("./reading-pause.ts", import.meta.url), "utf8");
const table = readFileSync(new URL("../../components/reading-table.tsx", import.meta.url), "utf8");
const reader = "reader-a";

function checksum(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function memory(seed: Record<string, string> = {}): PauseStorage & { raw: (key: string) => string | null; writes: () => number } {
  const data = new Map(Object.entries(seed));
  let writes = 0;
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      writes += 1;
      data.set(key, value);
    },
    raw: (key) => data.get(key) ?? null,
    writes: () => writes,
  };
}

const seats = [
  { key: "near", order: 1, label: "Near", facing: "upright" as const, face: "up" as const, title: "Harbor", x: 0.2, y: 0.4 },
  { key: "far", order: 2, label: "Far", facing: "reversed" as const, face: "down" as const, title: "Folded Secret", x: 0.7, y: 0.6 },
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
  assert.equal(viewPause.seats[1]?.x, 0.7);
  assert.equal(JSON.stringify(exportPause(record)).includes("Folded Secret"), false);
  const store = memory();
  assert.equal(savePauseRecord(store, reader, record).ok, true);
  assert.equal(store.raw(pauseStorageKey(reader))?.includes("Folded Secret"), true);
  const loaded = loadPublicPauses(store, reader);
  assert.equal(loaded.ok, true);
  if (loaded.ok) assert.equal(JSON.stringify(loaded.pauses).includes("Folded Secret"), false);
  const revealed = revealSeat(record, "far");
  assert.equal(publicPause(revealed).seats[1]?.title, "Folded Secret");
  assert.equal(publicPause(revealed).seats[0]?.title, "Harbor");
  assert.equal(checksum({ journal, physical }), before);
  assert.equal(source.includes("solacePausePayload"), false);
  assert.equal(view.includes("useSolace"), false);
});

test("two revisit notes append and a second reader does not see them", () => {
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
  assert.equal(second.interpretation, "Already written");
  const store = memory();
  assert.equal(savePauseRecord(store, reader, record).ok, true);
  assert.equal(appendStoredRevisit(store, reader, "pause-2", { at: "2026-12-09T00:00:00.000Z", text: "First return" }).ok, true);
  assert.equal(appendStoredRevisit(store, reader, "pause-2", { at: "2026-12-10T00:00:00.000Z", text: "Second return" }).ok, true);
  const loaded = loadPublicPauses(store, reader);
  assert.equal(loaded.ok && loaded.pauses[0]?.revisits.map((item) => item.text).join("|"), "First return|Second return");
  const other = loadPublicPauses(store, "reader-b");
  assert.equal(other.ok && other.pauses.length, 0);
  assert.equal(revealStored(store, reader, "missing", "far").reason, "missing");
  assert.equal(store.writes(), 3);
  assert.equal(revealStored(store, reader, "pause-2", "near").reason, "unchanged");
  assert.equal(store.writes(), 3);
  assert.equal(revealStored(store, reader, "pause-2", "far").ok, true);
  const after = loadPublicPauses(store, reader);
  assert.equal(after.ok && after.pauses[0]?.seats[1]?.title, "Folded Secret");
});

test("a full store, a bad read, and a failed write leave the old bytes", () => {
  const store = memory();
  for (let index = 0; index < 21; index += 1) {
    const saved = savePauseRecord(store, reader, createPause({
      id: `pause-${index}`,
      savedAt: "2026-12-08T00:00:00.000Z",
      spreadLabel: "Table",
      question: "",
      interpretation: "",
      seats: [],
    }));
    assert.equal(saved.ok, true);
  }
  const full = loadPublicPauses(store, reader);
  assert.equal(full.ok && full.pauses.length, 21);
  assert.equal(full.ok && full.pauses.some((item) => item.id === "pause-20"), true);
  const raw = store.raw(pauseStorageKey(reader));
  const broken = memory({ [pauseStorageKey(reader)]: "{" });
  assert.equal(savePauseRecord(broken, reader, createPause({
    id: "new",
    savedAt: "2026-12-08T00:00:00.000Z",
    spreadLabel: "Table",
    question: "",
    interpretation: "",
    seats: [],
  })).reason, "unreadable");
  assert.equal(broken.raw(pauseStorageKey(reader)), "{");
  assert.equal(broken.writes(), 0);
  const old = JSON.stringify({ version: 2, pauses: [{ id: "old-format" }] });
  const unknown = memory({ [pauseStorageKey(reader)]: old });
  assert.equal(readPauseStore(old).ok, false);
  assert.equal(loadPublicPauses(unknown, reader).ok, false);
  assert.equal(unknown.raw(pauseStorageKey(reader)), old);
  assert.equal(unknown.writes(), 0);
  const journalShaped = JSON.stringify({ readings: [{ cardName: "The Moon", notes: "old journal" }] });
  assert.equal(readPauseStore(journalShaped).ok, false);
  assert.equal(readPauseStore(null).ok, true);
  const blocked: PauseStorage = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("full");
    },
  };
  assert.equal(loadPublicPauses(blocked, reader).reason, "unavailable");
  const prior = memory({ [pauseStorageKey(reader)]: raw ?? "" });
  const failing: PauseStorage = {
    getItem: (key) => prior.getItem(key),
    setItem: () => {
      throw new Error("full");
    },
  };
  assert.equal(savePauseRecord(failing, reader, createPause({
    id: "extra",
    savedAt: "2026-12-08T00:00:00.000Z",
    spreadLabel: "Table",
    question: "",
    interpretation: "",
    seats: [],
  })).reason, "quota");
  assert.equal(prior.raw(pauseStorageKey(reader)), raw);
  const waiting = seatsFromTable({
    assignments: [
      { positionId: "near", positionOrder: 1, positionName: "Near", cardName: "Harbor", face: "up", location: "table", angle: 0, x: 0.2, y: 0.3 },
      { positionId: "stack", positionOrder: 2, positionName: "Stack", cardName: "Hidden Wait", face: "down", location: "waiting_stack", angle: 0 },
    ],
    single: null,
  });
  assert.deepEqual(waiting.map((seat) => seat.title), ["Harbor"]);
  assert.equal(waiting[0]?.x, 0.2);
  assert.match(table, /readerId=\{user\?\.id \?\? "local"\}/);
  assert.match(view, /notes\[pause\.id\]/);
  assert.match(view, /Interpretation, optional/);
  assert.match(view, /not the live table/);
  assert.match(view, /Saved in this browser only/);
  assert.match(view, /data-pause-space="snapshot"/);
  assert.equal(view.includes("<img"), false);
  assert.equal(source.includes("solacePausePayload"), false);
});
