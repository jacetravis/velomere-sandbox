import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { clampLayout, editorAddPoint, editorNumber, nextLayoutPoint, nudgeLayout } from "./layout-first.ts";
import { nextCustomSpread } from "../spread-save.ts";
import type { SpreadDefinition } from "./engine.ts";

const editor = readFileSync(new URL("../../components/spread-editor.tsx", import.meta.url), "utf8");
const library = readFileSync(new URL("../../components/spread-library.tsx", import.meta.url), "utf8");
const route = readFileSync(new URL("../../routes/deck.spreads.$spreadId.edit.tsx", import.meta.url), "utf8");
const board = readFileSync(new URL("../../components/layout-board.tsx", import.meta.url), "utf8");

function spread(name: string, x: number): SpreadDefinition {
  return {
    id: name === "Kept" ? "kept-layout" : "draft-layout",
    name,
    description: "",
    openingQuestion: "",
    revision: 1,
    categoryId: "my-spreads",
    tile: "/spreads/one-card.svg",
    positions: [{
      id: `${name}-p`,
      order: 1,
      name: "Position 1",
      question: "",
      meaningApplication: "",
      x,
      y: 0.5,
      rotationDeg: 0,
      zIndex: 1,
      angleNotes: { "0": "", "90": "", "180": "", "270": "" },
    }],
  };
}

test("a new layout stays inside the board and does not move a saved spread", () => {
  assert.equal(clampLayout(1.4), 0.92);
  assert.equal(clampLayout(-1), 0.08);
  assert.equal(clampLayout(Number.NaN), 0.5);
  assert.equal(nudgeLayout(0.5, 1), 0.54);
  assert.equal(nudgeLayout(0.92, 1), 0.92);
  const spot = nextLayoutPoint(1);
  assert.ok(spot.x > 0.3 && spot.x <= 0.92);
  const kept = spread("Kept", 0.2);
  const draft = spread("Drawn", 0.5);
  const next = nextCustomSpread({ custom: [kept], customOrder: [kept.id] }, draft);
  assert.equal(next.custom.find((item) => item.id === "kept-layout")?.positions[0]?.x, 0.2);
  assert.equal(next.custom.find((item) => item.id === "kept-layout")?.name, "Kept");
  assert.equal(next.custom.some((item) => item.id === "draft-layout"), true);
  assert.equal(kept.positions[0]?.x, 0.2);
});

test("an existing spread keeps the 0 to 1 numbers and the center, and the draft resets with the route", () => {
  assert.deepEqual(editorAddPoint(false, 1), { x: 0.5, y: 0.5 });
  assert.deepEqual(editorAddPoint(true, 1), nextLayoutPoint(1));
  assert.equal(editorNumber(false, 0), 0);
  assert.equal(editorNumber(false, 1), 1);
  assert.equal(editorNumber(true, 0), 0.08);
  assert.equal(editorNumber(true, 1.4), 0.92);
  assert.match(editor, /editorAddPoint\(layoutFirst/);
  assert.match(editor, /editorNumber\(layoutFirst/);
  assert.match(editor, /min=\{layoutFirst \? 0\.08 : 0\}/);
  assert.match(editor, /max=\{layoutFirst \? 0\.92 : 1\}/);
  assert.match(editor, /if \(spreadId !== seenId\)/);
  assert.match(editor, /past\.current = \[\]/);
  assert.match(route, /<SpreadEditor key=\{spreadId\} spreadId=\{spreadId\} \/>/);
  assert.match(board, /Move left/);
  assert.match(board, /ArrowRight/);
  assert.equal(editor.includes("localStorage"), false);
  const handler = library.slice(library.indexOf('spreadId: "new"') - 120, library.indexOf('spreadId: "new"') + 20);
  assert.equal(handler.includes("saveSpread"), false);
  assert.match(library, /saveSpread\(spread\)/);
  assert.match(editor, /spreadId === "new"/);
  assert.match(editor, /newCustomSpread\(\)/);
  assert.match(editor, /to="\/deck\/spreads"/);
  assert.match(editor, /saveCustom\(body\)/);
  assert.match(board, /position\.name \|\| `Position \$\{position\.order\}`/);
  assert.equal(board.includes("useSolace"), false);
  assert.equal(editor.includes("useSolace"), false);
});
