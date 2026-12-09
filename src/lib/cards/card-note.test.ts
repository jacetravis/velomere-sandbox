import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CARD_NOTE_LIMIT, cardNoteKey, cardNoteOptions, cardNoteText, type CardNoteFace } from "./card-note.ts";

const first = { deckId: "2", cardId: "10", face: "up", cardName: "Gate", deckName: "Lantern" } as const;
const other = { ...first, deckId: "7", cardName: "Threshold", deckName: "Map" };
const sealed = { ...first, cardId: "11", face: "down", cardName: "Something concealed" } as unknown as CardNoteFace;

test("payload is exactly one face-up identity and the author's sentence", () => {
  const faces = [{ ...first, journal: "not for export", details: "private" }, other, sealed];
  assert.equal(cardNoteText(faces, cardNoteKey(first), "   I can wait.  "), "Gate · Lantern\n\nI can wait.");
  assert.equal(cardNoteText(faces, cardNoteKey(other), "I can wait."), "Threshold · Map\n\nI can wait.");
  assert.equal(cardNoteText(faces, cardNoteKey(sealed), "I can wait."), null);
});

test("stale or duplicate seats never export, and the editor does not silently truncate", () => {
  assert.deepEqual(cardNoteOptions([first, first, other, sealed]), [other]);
  assert.equal(cardNoteText([first, first], cardNoteKey(first), "Text."), null);
  assert.equal(cardNoteText([other], cardNoteKey(first), "Text."), null);
  assert.equal(cardNoteText([first], cardNoteKey(first), " \n "), null);
  assert.equal(cardNoteText([first], cardNoteKey(first), "x".repeat(CARD_NOTE_LIMIT + 1)), null);
  assert.equal(cardNoteText([first], cardNoteKey(first), "What\nnow?"), "Gate · Lantern\n\nWhat now?");
});

test("editor previews exactly the clipboard payload, with no send or auto-selection path", () => {
  const component = readFileSync(new URL("../../components/card-note-export.tsx", import.meta.url), "utf8");
  assert.equal(component.split("clipboard.writeText(payload)").length, 2);
  assert.match(component, /aria-label="Exact copy preview".*\{payload\}/);
  assert.match(component, /Choose a face-up card/);
  assert.doesNotMatch(component, /fetch\(|navigator\.share|localStorage|sessionStorage|useJournal|useSolace/);
});
