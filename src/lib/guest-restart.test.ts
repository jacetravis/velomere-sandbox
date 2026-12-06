import assert from "node:assert/strict";
import test from "node:test";
import { strFromU8, unzipSync } from "fflate";
import { buildGuestArchive } from "./guest-export.ts";
import { noteSpreadUndo } from "./spread-undo.ts";
import { newState } from "./physical-deck/state.ts";

const owner = `guest_${"ab".repeat(16)}`;
const box = new Map<string, string>();
const storage = {
  getItem: (key: string) => box.get(key) ?? null,
  setItem: (key: string, value: string) => {
    box.set(key, value);
  },
  removeItem: (key: string) => {
    box.delete(key);
  },
};
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
Object.assign(globalThis, { addEventListener() {}, removeEventListener() {} });
Object.defineProperty(globalThis, "window", { configurable: true, value: globalThis });
Object.defineProperty(globalThis, "document", {
  configurable: true,
  value: { addEventListener() {}, visibilityState: "visible", documentElement: { dataset: {} } },
});

const draft = "unsaved-draft-sentinel";
const spreadName = "Restart Spread Sentinel";

test("the same browser keeps guest journal, spreads, card order, and preferences; a new or cleared store does not", async () => {
  const { peekPhysical } = await import("./physical-deck/runtime.ts");
  const { useSpreads } = await import("./spreads/store.ts");
  const { useJournal } = await import("./journal/store.ts");
  if (!useSpreads.persist.hasHydrated()) {
    await new Promise<void>((resolve) => {
      const stop = useSpreads.persist.onFinishHydration(() => {
        stop();
        resolve();
      });
    });
  }
  const pile = newState(4, "guest-session", [41, 42, 43]);
  box.set(`solace-physical-v1:${owner}:4`, JSON.stringify({
    version: 3,
    ownerId: owner,
    snapshot: pile,
    outbox: [],
    reading: null,
  }));
  useSpreads.setState({
    custom: [{
      id: "my-restart",
      name: spreadName,
      description: "kept",
      openingQuestion: "What stays?",
      revision: 1,
      categoryId: "my-spreads" as const,
      tile: "/spreads/one-card.svg",
      positions: [],
    }],
    customOrder: ["my-restart"],
  });
  useJournal.setState({
    readings: [{
      id: "reading-kept",
      cardName: "Kept Stone",
      suit: "cups",
      rank: "ace",
      orientation: "upright",
      notes: "synthetic-reading-keep-7f3a",
      question: "synthetic question",
      pulledAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      deckName: "Synthetic",
      manual: true,
    }],
  });
  box.set("solace-theme", "rite");
  noteSpreadUndo({
    token: "spread-undo-restart",
    spread: {
      id: "my-undo",
      name: "Undo Sentinel",
      description: "",
      openingQuestion: "",
      revision: 1,
      categoryId: "my-spreads",
      tile: "",
      positions: [],
    },
    leftId: null,
    rightId: null,
    activeBefore: "std-one-card",
    activeAfter: "std-one-card",
    session: null,
  });
  for (let attempt = 0; attempt < 20 && !box.get("lumen-journal")?.includes("synthetic-reading-keep-7f3a"); attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  const kept = new Map(box);
  assert.deepEqual(peekPhysical(owner, 4)?.drawPile, [41, 42, 43]);
  assert.equal(kept.get("solace-spreads")?.includes(spreadName), true);
  assert.equal(kept.get("lumen-journal")?.includes("synthetic-reading-keep-7f3a"), true);
  assert.equal(kept.get("solace-theme"), "rite");
  const stored = [...kept.values()].join("\n");
  assert.equal(stored.includes("spread-undo-restart"), false);
  assert.equal(stored.includes(draft), false);

  box.clear();
  assert.equal(peekPhysical(owner, 4), null);
  assert.equal(box.get("solace-spreads") ?? null, null);
  assert.equal(box.get("lumen-journal") ?? null, null);
  assert.equal(box.get("solace-theme") ?? null, null);

  for (const [key, value] of kept) box.set(key, value);
  assert.deepEqual(peekPhysical(owner, 4)?.drawPile, [41, 42, 43]);
  assert.equal(box.get("solace-spreads")?.includes(spreadName), true);
  assert.equal(box.get("lumen-journal")?.includes("synthetic-reading-keep-7f3a"), true);

  box.clear();
  assert.equal(peekPhysical(owner, 4), null);
  assert.equal(box.has("lumen-journal"), false);

  const archive = buildGuestArchive({
    userId: owner,
    readings: [{
      id: "reading-kept",
      cardName: "Kept Stone",
      suit: "cups",
      rank: "ace",
      orientation: "upright",
      notes: "synthetic-reading-keep-7f3a",
      question: "synthetic question",
      pulledAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      deckName: "Synthetic",
      manual: true,
    }],
    dreams: [],
    rituals: [],
    conversations: [],
    labels: [],
    decks: [{ id: 4, name: "Synthetic", locked: false, active: true, ownerId: owner }],
  });
  const packed = Buffer.from(archive).toString("utf8");
  const library = strFromU8(unzipSync(archive)["library.json"]);
  assert.equal(library.includes("synthetic-reading-keep-7f3a"), true);
  assert.equal(packed.includes(spreadName), false);
  assert.equal(packed.includes("solace-physical-v1"), false);
  assert.equal(packed.includes("spread-undo-restart"), false);
  assert.equal(packed.includes(draft), false);
});
