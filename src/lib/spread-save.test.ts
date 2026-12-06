import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { lastWriteError } from "./storage-notice.ts";
import { saveCustomSpread, type SpreadPersistState, type SpreadStorage } from "./spread-save.ts";
import type { SpreadDefinition } from "./spreads/engine.ts";

const memory = new Map<string, string>();
const realStorage = {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => {
    memory.set(key, value);
  },
  removeItem: (key: string) => {
    memory.delete(key);
  },
};
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: realStorage });
Object.defineProperty(globalThis, "window", { configurable: true, value: globalThis });

function spread(name: string): SpreadDefinition {
  return {
    id: "my-kept",
    name,
    description: `${name} body`,
    openingQuestion: "What stays?",
    revision: 2,
    categoryId: "my-spreads",
    tile: "/spreads/one-card.svg",
    positions: [
      {
        id: "my-kept-p",
        order: 1,
        name: "Place",
        question: "Ask",
        meaningApplication: `${name} meaning`,
        x: 0.2,
        y: 0.4,
        rotationDeg: 0,
        zIndex: 1,
        angleNotes: { "0": "up", "90": "side", "180": "rev", "270": "side" },
      },
    ],
  };
}

function shelf(item: SpreadDefinition): SpreadPersistState {
  return {
    overlays: {},
    custom: [item],
    activeSpreadId: "std-one-card",
    standardOrder: ["std-one-card"],
    customOrder: [item.id],
    sectionOrder: ["standard", "my-spreads"],
    session: { id: "live-reading" },
  };
}

test("a custom spread save is readable after the write, and a failed write keeps the previous record", () => {
  const box = new Map<string, string>();
  const storage: SpreadStorage = {
    getItem: (key) => box.get(key) ?? null,
    setItem: (key, value) => box.set(key, value),
    removeItem: (key) => box.delete(key),
  };
  const saved = saveCustomSpread(shelf(spread("Alpha")), spread("Beta"), true, storage, "spreads");
  assert.equal(saved.status, "saved");
  if (saved.status !== "saved") return;
  assert.equal(storage.getItem("spreads"), saved.raw);
  const parsed = JSON.parse(saved.raw) as { version: number; state: SpreadPersistState };
  assert.equal(parsed.version, 0);
  assert.equal(parsed.state.custom.length, 1);
  assert.equal(parsed.state.custom[0]?.name, "Beta");
  assert.equal(parsed.state.custom[0]?.revision, 3);
  assert.equal(parsed.state.session && (parsed.state.session as { id: string }).id, "live-reading");
  assert.equal(JSON.stringify(parsed).includes("undo"), false);

  let writes = 0;
  const failing: SpreadStorage = {
    getItem: (key) => box.get(key) ?? null,
    setItem: () => {
      writes += 1;
      const error = new Error("full");
      error.name = "QuotaExceededError";
      throw error;
    },
  };
  const failed = saveCustomSpread(shelf(spread("Beta")), spread("Gamma"), true, failing, "spreads");
  assert.equal(failed.status, "failed");
  assert.equal(writes, 1);
  assert.equal(storage.getItem("spreads"), saved.raw);
  const again = saveCustomSpread(shelf(spread("Beta")), spread("Gamma"), true, storage, "spreads");
  assert.equal(again.status, "saved");
  if (again.status !== "saved") return;
  const restored = JSON.parse(again.raw) as { state: { custom: SpreadDefinition[] } };
  assert.equal(restored.state.custom.length, 1);
  assert.equal(restored.state.custom[0]?.name, "Gamma");
  assert.equal(restored.state.custom[0]?.id, "my-kept");
});

test("a write that cannot be read back is not treated as saved", () => {
  let stored = "previous-value";
  let reads = 0;
  const storage: SpreadStorage = {
    getItem: () => {
      reads += 1;
      return reads === 1 ? "previous-value" : "different";
    },
    setItem: (_key, value) => {
      stored = value;
    },
    removeItem: () => {
      stored = "";
    },
  };
  const result = saveCustomSpread(shelf(spread("Alpha")), spread("Beta"), true, storage, "spreads");
  assert.equal(result.status, "failed");
  assert.equal(stored, "previous-value");
  const recorded = lastWriteError();
  assert.equal(recorded?.error instanceof Error && recorded.error.name, "NotReadableError");
});

test("the saved list reloads the custom spread, and a quota error does not add another copy", async () => {
  memory.delete("solace-spreads");
  const { useSpreads } = await import("./spreads/store.ts");
  if (!useSpreads.persist.hasHydrated()) {
    await new Promise<void>((resolve) => {
      const stop = useSpreads.persist.onFinishHydration(() => {
        stop();
        resolve();
      });
    });
  }
  const session = { id: "live-reading", cards: [1] };
  const original = spread("Alpha");
  useSpreads.setState({
    custom: [original],
    customOrder: [original.id],
    activeSpreadId: "std-one-card",
    session: session as never,
  });
  const current = useSpreads.getState();
  const saved = saveCustomSpread(current, spread("Beta"), true, realStorage);
  assert.equal(saved.status, "saved");
  assert.equal(useSpreads.getState().custom[0]?.name, "Alpha");
  await useSpreads.persist.rehydrate();
  assert.equal(useSpreads.getState().custom.filter((item) => item.id === original.id).length, 1);
  assert.equal(useSpreads.getState().custom[0]?.name, "Beta");
  assert.equal((useSpreads.getState().session as { id?: string } | null)?.id, "live-reading");
  const before = realStorage.getItem("solace-spreads");
  const failed = saveCustomSpread(useSpreads.getState(), spread("Gamma"), true, {
    getItem: (key) => realStorage.getItem(key),
    setItem: () => {
      const error = new Error("full");
      error.name = "QuotaExceededError";
      throw error;
    },
  });
  assert.equal(failed.status, "failed");
  assert.equal(realStorage.getItem("solace-spreads"), before);
  assert.equal(useSpreads.getState().custom[0]?.name, "Beta");
  assert.equal(lastWriteError()?.error instanceof Error && (lastWriteError()?.error as Error).name, "QuotaExceededError");
  const retry = saveCustomSpread(useSpreads.getState(), spread("Gamma"), Boolean(useSpreads.getState().effective(original.id)), realStorage);
  assert.equal(retry.status, "saved");
  if (retry.status !== "saved") return;
  useSpreads.setState(retry.patch);
  const seen = JSON.parse(realStorage.getItem("solace-spreads") ?? "{}") as { state?: { custom?: SpreadDefinition[]; session?: { id: string } } };
  assert.equal(seen.state?.custom?.length, 1);
  assert.equal(seen.state?.custom?.[0]?.name, "Gamma");
  assert.equal(seen.state?.custom?.[0]?.revision, 3);
  assert.equal(seen.state?.session?.id, "live-reading");
  assert.equal(JSON.stringify(seen).includes("\"undo\""), false);
});

test("the custom spread Save control waits for the write before saying it was saved", () => {
  const page = readFileSync(new URL("../components/spread-editor.tsx", import.meta.url), "utf8");
  const branch = page.slice(page.indexOf("const result = saveCustomSpread"), page.indexOf('setSaveNote("saved")'));
  assert.ok(branch.indexOf('result.status !== "saved"') < branch.indexOf("setDirty(false)"));
  assert.equal(branch.includes("navigate("), false);
  assert.equal(page.includes("Saved on this device."), true);
  assert.equal(page.includes("Not saved on this device."), true);
  assert.equal(page.includes("Use Save to try again."), true);
  assert.equal(page.includes("pending"), false);
  assert.equal(page.includes("cloud"), false);
});
