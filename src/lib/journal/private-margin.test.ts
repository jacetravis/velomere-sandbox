import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { PublicPause } from "./reading-pause.ts";
import {
  createMargin,
  deleteMargin,
  loadMargins,
  marginStorageKey,
  readMarginStore,
  saveMargin,
  searchReflections,
  type MarginNote,
  type MarginStorage,
} from "./private-margin.ts";

const view = readFileSync(new URL("../../components/private-margin.tsx", import.meta.url), "utf8");
const source = readFileSync(new URL("./private-margin.ts", import.meta.url), "utf8");
const table = readFileSync(new URL("../../components/reading-table.tsx", import.meta.url), "utf8");
const spread = readFileSync(new URL("../../components/spread-table.tsx", import.meta.url), "utf8");
const reader = "reader-a";

function memory(seed: Record<string, string> = {}): MarginStorage & { raw: (key: string) => string | null; writes: () => number } {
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

function note(patch: Partial<MarginNote> & Pick<MarginNote, "id" | "deckId" | "cardId" | "margin">): MarginNote {
  return {
    version: 1,
    cardTitle: "Harbor",
    counterreading: "",
    updatedAt: "2026-12-08T00:00:00.000Z",
    ...patch,
  };
}

const sealedPause = {
  id: "pause-1",
  savedAt: "2026-12-08T00:00:00.000Z",
  spreadLabel: "Two harbors",
  question: "the lantern again",
  interpretation: "",
  revisits: [],
  seats: [{ key: "far", order: 2, label: "Far", facing: "reversed", sealed: true, title: "Folded Secret" }],
} as PublicPause;

test("the same title in two decks stays two notes, and a literal search skips a sealed card", () => {
  const first = note({ id: "n1", deckId: 4, cardId: 7, margin: "a lantern in the café", counterreading: "The other shore" });
  const second = note({ id: "n2", deckId: 9, cardId: 7, margin: "a different shore" });
  const store = memory();
  assert.equal(saveMargin(store, reader, first).ok, true);
  assert.equal(saveMargin(store, reader, second).ok, true);
  const loaded = loadMargins(store, reader);
  assert.equal(loaded.ok && loaded.notes.length, 2);
  const hits = searchReflections("Lantern", [first, second], [sealedPause]);
  assert.equal(hits.length, 2);
  assert.equal(hits.some((item) => item.place.includes("deck 4")), true);
  assert.equal(hits.some((item) => item.place.includes("deck 9")), false);
  assert.equal(hits.some((item) => item.place.startsWith("Pause question")), true);
  assert.equal(JSON.stringify(hits).includes("Folded Secret"), false);
  assert.equal(JSON.stringify(hits).includes("a different shore"), false);
  assert.equal(searchReflections("Folded", [first, second], [sealedPause]).length, 0);
  assert.equal(searchReflections("   ", [first, second], [sealedPause]).length, 0);
  const cafe = searchReflections("CAFÉ", [first], []);
  assert.equal(cafe.length, 1);
  assert.match(cafe[0]?.excerpt ?? "", /café/);
  const other = loadMargins(store, "reader-b");
  assert.equal(other.ok && other.notes.length, 0);
  assert.equal(store.raw(marginStorageKey(reader))?.includes("lantern"), true);
  assert.equal(store.raw(marginStorageKey("reader-b")), null);
});

test("a bad read, a full store, and a delete leave the other notes", () => {
  const store = memory();
  for (let index = 0; index < 25; index += 1) {
    const saved = saveMargin(store, reader, note({ id: `n-${index}`, deckId: 4, cardId: index + 1, margin: `note ${index}` }));
    assert.equal(saved.ok, true);
  }
  const full = loadMargins(store, reader);
  assert.equal(full.ok && full.notes.length, 25);
  const edited = note({ id: "n-0", deckId: 4, cardId: 1, margin: "rewritten on purpose" });
  assert.equal(saveMargin(store, reader, edited).ok, true);
  const afterEdit = loadMargins(store, reader);
  assert.equal(afterEdit.ok && afterEdit.notes.find((item) => item.id === "n-0")?.margin, "rewritten on purpose");
  assert.equal(afterEdit.ok && afterEdit.notes.find((item) => item.id === "n-1")?.margin, "note 1");
  const raw = store.raw(marginStorageKey(reader));
  const broken = memory({ [marginStorageKey(reader)]: "{" });
  assert.equal(saveMargin(broken, reader, edited).reason, "unreadable");
  assert.equal(broken.writes(), 0);
  assert.equal(broken.raw(marginStorageKey(reader)), "{");
  assert.equal(readMarginStore(JSON.stringify({ version: 2, notes: [] })).ok, false);
  assert.equal(readMarginStore(null).ok, true);
  const prior = memory({ [marginStorageKey(reader)]: raw ?? "" });
  const failing: MarginStorage = {
    getItem: (key) => prior.getItem(key),
    setItem: () => {
      throw new Error("full");
    },
  };
  assert.equal(saveMargin(failing, reader, edited).reason, "quota");
  assert.equal(prior.raw(marginStorageKey(reader)), raw);
  assert.equal(deleteMargin(store, reader, "missing").reason, "missing");
  const beforeDelete = store.raw(marginStorageKey(reader));
  assert.equal(deleteMargin(store, reader, "n-3").ok, true);
  const kept = loadMargins(store, reader);
  assert.equal(kept.ok && kept.notes.some((item) => item.id === "n-3"), false);
  assert.equal(kept.ok && kept.notes.some((item) => item.id === "n-4"), true);
  assert.notEqual(store.raw(marginStorageKey(reader)), beforeDelete);
  assert.equal(createMargin({
    id: "blank",
    deckId: 4,
    cardId: 7,
    cardTitle: "Harbor",
    margin: " ",
    counterreading: " ",
    updatedAt: "",
  }), null);
  assert.equal(source.includes("seat.title"), false);
  assert.equal(source.includes("addReading"), false);
  assert.equal(view.includes("useSolace"), false);
  assert.equal(view.includes("fetch("), false);
  assert.equal(view.includes("addReading"), false);
  assert.match(view, /Someone with this browser profile can read it/);
  assert.match(view, /if \(face !== "up"\) return null/);
  assert.match(table, /<PrivateMargin/);
  assert.match(spread, /card\.face === "up"/);
});
