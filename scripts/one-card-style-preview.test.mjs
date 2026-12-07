import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import test from "node:test";

const root = new URL("../", import.meta.url);

function source(path) {
  return readFileSync(new URL(path, root), "utf8");
}

function walk(dir, found = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git") continue;
    const path = `${dir}/${name}`;
    const info = statSync(path);
    if (info.isDirectory()) walk(path, found);
    else if (/\.(tsx|ts|mjs|jsx|js)$/.test(name)) found.push(path);
  }
  return found;
}

test("production has no inert one-card preview control", () => {
  assert.equal(existsSync(new URL("src/components/one-card-style-preview.tsx", root)), false);
  assert.equal(existsSync(new URL("src/lib/encounters/one-card-style-preview.mjs", root)), false);
  assert.equal(existsSync(new URL("scripts/one-card-style-mount.tsx", root)), false);
  const card = source("src/components/card-art-style.tsx");
  const deck = source("src/components/encounter-style-deck.tsx");
  const review = source("src/components/companion-draft-review.tsx");
  for (const file of [card, deck]) {
    assert.match(file, /A separate one-card style preview is not available\./);
    assert.equal(file.includes("OneCardStylePreview"), false);
    assert.equal(file.includes("Preview this card only"), false);
    assert.equal(file.includes("staged={null}"), false);
    assert.equal(file.includes("one-card-style-preview"), false);
  }
  assert.equal(card.includes("<button") && card.includes("one-card"), false);
  const production = walk(new URL("src", root).pathname);
  const inert = production.filter((path) => {
    const text = readFileSync(path, "utf8");
    return text.includes("Preview this card only") || text.includes("oneCardStylePreview") || text.includes("kind: \"local\"");
  });
  assert.deepEqual(inert, []);
  assert.match(card, /Stylize Deck/);
  assert.match(deck, /Stylize Deck/);
  assert.match(card, /publishEncounterStyle\(\{ data: \{ jobId: job\?\.jobId \|\| "", approved: true \} \}\)/);
  assert.match(deck, /publishEncounterStyle\(\{ data: \{ jobId: job\.jobId, approved: true \} \}\)/);
  assert.match(card, /Compare this draft/);
  assert.match(deck, /Compare this draft/);
  assert.match(review, /aria-label="Draft comparison"/);
  assert.match(review, /Close comparison/);
  assert.equal(review.includes("publishEncounterStyle"), false);
  assert.equal(review.includes("cancelEncounterStyle"), false);
  assert.equal(review.includes("Approve"), false);
});
