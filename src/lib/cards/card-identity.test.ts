import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { commitImportedDeck, type ImportedCardRow } from "./deck-import-commit.ts";

const USER = "guest-synthetic";
const OTHER = "guest-other";

type CardRow = {
  id: number;
  deck_id: number;
  name: string;
  upright: string;
  sort_order: number;
  image_scale: number;
  image_x: number;
  image_y: number;
};

type SavedRef = {
  deckId: number;
  cardId: number;
  cardName: string;
  facing: "upright" | "reversed";
  notes: string;
};

function between(source: string, start: string, end: string): string {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `missing ${start}`);
  return source.slice(from, to);
}

function statement(slice: string, pattern: RegExp): string {
  const found = slice.match(pattern);
  assert.ok(found?.[0], pattern.source);
  return found[0];
}

function exactRow(rows: readonly CardRow[], ref: SavedRef): CardRow | null {
  const hits = rows.filter((row) => row.id === ref.cardId && row.deck_id === ref.deckId);
  return hits.length === 1 ? hits[0]! : null;
}

test("ordinary edits keep the deck and card ids in the existing statements", () => {
  const server = readFileSync(new URL("./server.ts", import.meta.url), "utf8");
  const page = readFileSync(new URL("../../components/deck-page.tsx", import.meta.url), "utf8");
  const journal = readFileSync(new URL("../../components/journal-page.tsx", import.meta.url), "utf8");
  const rename = between(server, "export const renameDeck", "export const updateCardMeaning");
  const meaning = between(server, "export const updateCardMeaning", "export const setActiveDeck");
  const edit = between(server, "export const updateCard = createServerFn", "export const deleteCard");
  const reorder = between(server, "export const reorderCards", "export const importCards");
  const writeCard = between(page, "const writeCard = (id: any, input: any)", "const commitOrder");
  const commitOrder = between(page, "const commitOrder = (next: any[])", "const sortByName");

  for (const slice of [rename, meaning, edit, reorder, writeCard, commitOrder]) {
    assert.equal(/\binsert\b/i.test(slice), false);
    assert.equal(/\bdelete\b/i.test(slice), false);
    assert.equal(slice.includes("remapReadings"), false);
  }
  assert.match(rename, /update decks set name = \$2 where id = \$1 and user_id = \$3/);
  assert.match(meaning, /update cards set upright = \$2, reversed = \$3, learn_url = \$4 where id = \$1/);
  const cardUpdate = statement(edit, /update cards\s+set name = \$2,[\s\S]*?where id = \$1/);
  assert.equal(/deck_id|user_id|\bid\s*=/.test(cardUpdate.slice(0, cardUpdate.lastIndexOf("where"))), false);
  assert.match(reorder, /update cards set sort_order = \$3 where id = \$1 and deck_id = \$2/);
  assert.match(writeCard, /card\.id === id \? fromInput\(next, id, card\.sortOrder\)/);
  assert.match(page, /cards\.find\(\(item: any\) => item\.id === focusCardId\)/);
  assert.match(journal, /data\?\.find\(\(card\) => card\.id === reading\.cardId\)/);
  assert.match(journal, /deckCards\?\.find\(\(card\) => card\.id === shown\.cardId\)/);
  assert.match(journal, /if \(reading\.cardId > 0 && reading\.deckId\) return `id:\$\{reading\.deckId\}:\$\{reading\.cardId\}`/);
});

test("a saved card reference still resolves after rename, meaning, reorder, and art edits", async () => {
  const server = readFileSync(new URL("./server.ts", import.meta.url), "utf8");
  const renameSql = statement(
    between(server, "export const renameDeck", "export const updateCardMeaning"),
    /update decks set name = \$2 where id = \$1 and user_id = \$3/,
  );
  const meaningSql = statement(
    between(server, "export const updateCardMeaning", "export const setActiveDeck"),
    /update cards set upright = \$2, reversed = \$3, learn_url = \$4 where id = \$1/,
  );
  const editSql = statement(
    between(server, "export const updateCard = createServerFn", "export const deleteCard"),
    /update cards\s+set name = \$2,[\s\S]*?where id = \$1/,
  );
  const reorderSql = statement(
    between(server, "export const reorderCards", "export const importCards"),
    /update cards set sort_order = \$3 where id = \$1 and deck_id = \$2/,
  );
  const db = new PGlite();
  await db.exec(`
    create table decks (
      id serial primary key,
      name text not null,
      locked boolean not null default false,
      active boolean not null default false,
      user_id text
    );
    create table cards (
      id serial primary key,
      name text not null,
      suit text not null,
      rank text not null default '',
      keywords text not null default '',
      upright text not null default '',
      reversed text not null default '',
      image_url text,
      is_seed boolean not null default false,
      sort_order integer not null default 0,
      image_scale integer not null default 100,
      image_scale_x integer,
      image_x integer not null default 0,
      image_y integer not null default 0,
      image_radius integer not null default 2,
      learn_url text,
      deck_id integer
    );
  `);
  await db.exec(`
    insert into decks (id, name, locked, active, user_id) values
      (4, 'Lantern', false, true, '${USER}'),
      (8, 'Other shelf', false, false, '${USER}'),
      (5, 'Elsewhere', false, false, '${OTHER}');
    insert into cards (id, name, suit, rank, keywords, upright, reversed, image_url, sort_order, image_scale, image_x, image_y, image_radius, deck_id) values
      (9, 'The Lantern', 'major', '0', 'light', 'A kept flame.', 'A dropped flame.', null, 0, 100, 0, 0, 2, 4),
      (10, 'The Lantern', 'major', '1', 'echo', 'Another flame.', 'Another drop.', null, 1, 100, 0, 0, 2, 4),
      (12, 'The Lantern', 'major', '0', 'shelf', 'Shelf flame.', 'Shelf drop.', null, 0, 100, 0, 0, 2, 8),
      (11, 'The Lantern', 'major', '0', 'other', 'Other flame.', 'Other drop.', null, 0, 100, 0, 0, 2, 5);
    select setval('decks_id_seq', 8);
    select setval('cards_id_seq', 12);
  `);
  const saved: SavedRef = { deckId: 4, cardId: 9, cardName: "The Lantern", facing: "reversed", notes: "kept note" };
  const before = { ...saved };

  const incoming: ImportedCardRow = {
    name: "The Lantern",
    suit: "major",
    rank: "0",
    keywords: "light",
    upright: "A kept flame.",
    reversed: "A dropped flame.",
    imageUrl: null,
  };
  const sql = (tx: { query: (text: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }) => ({
    query: async <T>(text: string, params?: unknown[]) => (await tx.query(text, params)).rows as T[],
  });
  const copy = await db.transaction(async (tx) =>
    commitImportedDeck(sql(tx), USER, {
      decision: "keep-both",
      name: "Lantern copy",
      cards: [
        incoming,
        {
          name: "The Lantern",
          suit: "major",
          rank: "1",
          keywords: "echo",
          upright: "Another flame.",
          reversed: "Another drop.",
          imageUrl: null,
          sortOrder: 1,
        },
      ],
    }),
  );
  assert.equal(copy.wrote, true);
  assert.ok(copy.deckId != null && copy.deckId !== saved.deckId);

  await db.query(renameSql, [saved.deckId, "Hearth", USER]);
  await db.query(meaningSql, [saved.cardId, "Edited upright.", "Edited reversed.", "https://example.com/lantern"]);
  await db.query(editSql, [
    saved.cardId,
    "Hearth Lamp",
    "major",
    "0",
    "light",
    "Edited upright.",
    "Edited reversed.",
    null,
    null,
    120,
    null,
    3,
    4,
    2,
    "https://example.com/lantern",
  ]);
  await db.query(reorderSql, [10, saved.deckId, 0]);
  await db.query(reorderSql, [saved.cardId, saved.deckId, 1]);

  const cards = (await db.query<CardRow>(`select id, deck_id, name, upright, sort_order, image_scale, image_x, image_y from cards order by id`)).rows;
  const row = exactRow(cards, saved);
  assert.ok(row);
  assert.equal(row.id, 9);
  assert.equal(row.deck_id, 4);
  assert.equal(row.name, "Hearth Lamp");
  assert.equal(row.upright, "Edited upright.");
  assert.equal(row.image_scale, 120);
  assert.equal(row.image_x, 3);
  assert.equal(row.image_y, 4);
  assert.equal(saved.facing, "reversed");
  assert.deepEqual(saved, before);

  const byName = cards.filter((item) => item.deck_id === saved.deckId && item.name === saved.cardName);
  assert.deepEqual(byName.map((item) => item.id), [10]);
  const byPosition = cards
    .filter((item) => item.deck_id === saved.deckId)
    .sort((left, right) => left.sort_order - right.sort_order || left.id - right.id);
  assert.equal(byPosition[0]?.id, 10);
  assert.notEqual(byPosition[0]?.id, saved.cardId);

  const neighbor = cards.find((item) => item.id === 10);
  const otherDeck = cards.find((item) => item.id === 12);
  const otherOwner = cards.find((item) => item.id === 11);
  assert.equal(neighbor?.upright, "Another flame.");
  assert.equal(neighbor?.deck_id, 4);
  assert.equal(otherDeck?.name, "The Lantern");
  assert.equal(otherDeck?.deck_id, 8);
  assert.equal(otherOwner?.upright, "Other flame.");
  assert.equal(otherOwner?.deck_id, 5);
  const decks = (await db.query<{ id: number; name: string; user_id: string }>(`select id, name, user_id from decks order by id`)).rows;
  assert.equal(decks.find((deck) => deck.id === 4)?.name, "Hearth");
  assert.equal(decks.find((deck) => deck.id === 4)?.user_id, USER);
  const copies = cards.filter((item) => item.deck_id === copy.deckId);
  assert.equal(copies.length, 2);
  assert.deepEqual(copies.some((item) => item.id === 9 || item.id === 10 || item.id === 11 || item.id === 12), false);
  assert.equal(exactRow(cards, saved)?.id, 9);
  assert.equal(exactRow(cards, { ...saved, deckId: copy.deckId ?? 0 })?.id ?? null, null);
});
