import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compareCards, findCard, type ComparedCard } from "./deck-disagree.ts";

function card(over: Partial<ComparedCard> & Pick<ComparedCard, "deckId" | "cardId">): ComparedCard {
  return {
    deckName: over.deckName ?? "Deck",
    source: over.source ?? "Stored card text",
    name: over.name ?? "The Star",
    upright: over.upright ?? "upright",
    reversed: over.reversed ?? "reversed",
    ...over,
  };
}

test("two explicit ids stay separate even when the title matches", () => {
  const left = card({ deckId: "1", cardId: "10", deckName: "Glass", upright: "hope in glass" });
  const right = card({ deckId: "2", cardId: "10", deckName: "Copper", upright: "hope in copper" });
  const before = JSON.stringify([left, right]);
  const compared = compareCards(left, right);
  assert.equal(compared.status, "ready");
  if (compared.status !== "ready") return;
  assert.equal(compared.left, left);
  assert.equal(compared.right, right);
  assert.notEqual(compared.left.upright, compared.right.upright);
  assert.equal(compared.left.name, compared.right.name);
  assert.equal(JSON.stringify([left, right]), before);
  assert.equal(findCard([left, right], "2", "10"), right);
  assert.equal(findCard([left, right], "1", "11"), null);
});

test("a missing card and the same id are not a comparison", () => {
  const left = card({ deckId: "1", cardId: "10" });
  assert.equal(compareCards(left, null).status, "unavailable");
  assert.equal(compareCards(null, left).status, "unavailable");
  assert.equal(compareCards(card({ deckId: "", cardId: "10" }), left).status, "unavailable");
  assert.equal(compareCards(left, card({ deckId: "1", cardId: "10", upright: "other" })).status, "same");
  const page = readFileSync(new URL("../../components/deck-comparison.tsx", import.meta.url), "utf8");
  assert.match(page, /Choose a different card/);
  assert.equal(page.includes("openai"), false);
  assert.equal(page.includes("generateText"), false);
});

