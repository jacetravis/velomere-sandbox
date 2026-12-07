import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { chromium } from "playwright";
import { createServer } from "vite";
import { artworkUse, companionAssetUrl } from "../src/lib/cards/artwork-source.mjs";
import { geometryForDeckCard } from "../src/lib/encounters/store.mjs";

const render = "/encounters/art/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const geometry = "/encounters/art/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const manual = "/cards/owned/manual.png";

test("companion requires the displayed file to be that card's render", () => {
  assert.equal(companionAssetUrl("companion", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", render), render);
  assert.equal(companionAssetUrl("companion", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", manual), null);
  assert.equal(companionAssetUrl("legacy", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", render), null);
  assert.equal(companionAssetUrl("companion", "../secret", render), null);

  const matched = artworkUse({ cardId: 1, companionCardId: 1, shownUrl: render, geometryUrl: geometry, companionUrl: render });
  assert.equal(matched.origin, "companion");
  assert.equal(matched.usageLabel, "Usage is not recorded.");

  const replaced = artworkUse({ cardId: 1, companionCardId: 1, shownUrl: manual, geometryUrl: geometry, companionUrl: render });
  assert.equal(replaced.origin, "unknown");

  const staleRole = artworkUse({ cardId: 1, companionCardId: 1, shownUrl: manual, geometryUrl: geometry, companionUrl: null });
  assert.equal(staleRole.origin, "unknown");

  const otherCard = artworkUse({ cardId: 2, companionCardId: 1, shownUrl: render, geometryUrl: geometry, companionUrl: render });
  assert.equal(otherCard.origin, "unknown");

  const opened = artworkUse({ cardId: 1, companionCardId: 1, shownUrl: geometry, geometryUrl: geometry, companionUrl: render });
  assert.equal(opened.origin, "procedural");
  assert.equal(opened.usageLabel, "Usage is not recorded.");

  const missing = artworkUse({});
  assert.equal(missing.origin, "unknown");
  assert.equal(missing.usageRecorded, false);
});

test("labels stay on the deck detail and do not claim usage", () => {
  const note = readFileSync(new URL("../src/components/artwork-source-note.tsx", import.meta.url), "utf8");
  const source = readFileSync(new URL("../src/lib/cards/artwork-source.mjs", import.meta.url), "utf8");
  const zoom = readFileSync(new URL("../src/components/art-zoom.tsx", import.meta.url), "utf8");
  const deck = readFileSync(new URL("../src/components/deck-page.tsx", import.meta.url), "utf8");
  const store = readFileSync(new URL("../src/lib/encounters/store.mjs", import.meta.url), "utf8");
  const owners = readFileSync(new URL("../migrations/0005_owners.sql", import.meta.url), "utf8");
  assert.match(store, /import \{ clampFreedom, DEFAULT_INTERPRETIVE_FREEDOM, freedomDescription \} from "\.\/interpretive-freedom\.mjs";/);
  assert.match(store, /import \{ companionAssetUrl \} from "\.\.\/cards\/artwork-source\.mjs";/);
  assert.match(owners, /alter table decks add column if not exists user_id text/);
  assert.match(store, /d\.user_id = m\.owner_id/);
  assert.equal(note.includes("recordedUsage"), false);
  assert.equal(source.includes("recordedUsage"), false);
  assert.equal(source.includes("imported"), false);
  assert.equal(zoom.includes("ArtworkSourceNote"), false);
  assert.match(deck, /companionUrl=\{deckGeometry\.bound\?\.companionUrl/);
  assert.match(store, /companionAssetUrl\(role, row\.render_id, row\.image_url\)/);
  assert.equal(store.includes("companionUrl: row.render_id"), false);
});

test("deck ownership mismatch does not make a companion match", async () => {
  const pg = new PGlite();
  await pg.waitReady;
  for (const name of ["0002_cards.sql", "0003_decks.sql", "0005_owners.sql", "0008_encounters.sql"]) {
    await pg.exec(await readFile(new URL(`../migrations/${name}`, import.meta.url), "utf8"));
  }
  const sql = { query: async (text, params = []) => (await pg.query(text, params)).rows };
  await geometryForDeckCard(sql, "user-a", 999999);
  const renderId = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  const renderUrl = `/encounters/art/${renderId}`;
  const mine = (await sql.query(`insert into decks (name, locked, active, user_id) values ('Mine', false, false, 'user-a') returning id`))[0].id;
  const theirs = (await sql.query(`insert into decks (name, locked, active, user_id) values ('Theirs', false, false, 'user-b') returning id`))[0].id;
  const matchedId = (await sql.query(`insert into cards (name, suit, image_url, deck_id) values ('Moon', 'cups', $1, $2) returning id`, [renderUrl, mine]))[0].id;
  const foreignId = (await sql.query(`insert into cards (name, suit, image_url, deck_id) values ('Moon', 'cups', $1, $2) returning id`, [renderUrl, theirs]))[0].id;
  const changedId = (await sql.query(`insert into cards (name, suit, image_url, deck_id) values ('Moon', 'cups', $1, $2) returning id`, ["/cards/owned/manual.png", mine]))[0].id;
  let n = 0;
  for (const cardId of [matchedId, foreignId, changedId]) {
    n += 1;
    const adopted = `adopted-${n}`;
    await sql.query(
      `insert into vel_adopted_cards (id, owner_id, source_card_id, source_snapshot_json, personal_json, approval_json)
       values ($1, 'user-a', 'source', '{}', '{}', '{}')`,
      [adopted],
    );
    await sql.query(
      `insert into vel_collection_memberships
         (id, collection_id, adopted_card_id, owner_id, position, render_id, card_id, scene_hash, geometry_render_id, art_role)
       values ($1, 'collection', $2, 'user-a', $3, $4, $5, 'scene', 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', 'companion')`,
      [`member-${n}`, adopted, n, renderId, cardId],
    );
  }
  const matched = await geometryForDeckCard(sql, "user-a", Number(matchedId));
  const foreign = await geometryForDeckCard(sql, "user-a", Number(foreignId));
  const changed = await geometryForDeckCard(sql, "user-a", Number(changedId));
  assert.equal(matched.companionUrl, renderUrl);
  assert.equal(matched.geometryUrl, "/encounters/art/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb");
  assert.equal(foreign.companionUrl, null);
  assert.equal(changed.companionUrl, null);
  assert.equal(artworkUse({ cardId: foreignId, companionCardId: foreignId, shownUrl: renderUrl, companionUrl: foreign.companionUrl, geometryUrl: foreign.geometryUrl }).origin, "unknown");
  assert.equal(artworkUse({ cardId: changedId, companionCardId: changedId, shownUrl: "/cards/owned/manual.png", companionUrl: changed.companionUrl, geometryUrl: changed.geometryUrl }).origin, "unknown");
  assert.equal(artworkUse({ cardId: matchedId, companionCardId: matchedId, shownUrl: matched.companionUrl, companionUrl: matched.companionUrl, geometryUrl: matched.geometryUrl }).origin, "companion");
  await pg.close();
});

test("keyboard keeps a replaced or other card unknown", { timeout: 120000 }, async () => {
  const root = new URL("../", import.meta.url).pathname;
  let server = null;
  let browser = null;
  const errors = [];
  try {
    server = await createServer({
      root,
      configFile: new URL("../vite.config.ts", import.meta.url).pathname,
      server: { host: "127.0.0.1", port: 8109, strictPort: true, cors: true },
    });
    server.middlewares.stack.unshift({
      route: "",
      handle(req, res, next) {
        const path = req.url?.split("?")[0] ?? "";
        if (path !== "/__artwork-source.html") return next();
        res.setHeader("content-type", "text/html; charset=utf-8");
        res.end(`<!doctype html>
<html><head>
  <script type="module">
    import RefreshRuntime from "/@react-refresh";
    RefreshRuntime.injectIntoGlobalHook(window);
    window.$RefreshReg$ = () => {};
    window.$RefreshSig$ = () => (type) => type;
    window.__vite_plugin_react_preamble_installed__ = true;
  </script>
</head><body><div id="root"></div><script type="module" src="/scripts/artwork-source-mount.tsx"></script></body></html>`);
      },
    });
    await server.listen();
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto("http://127.0.0.1:8109/__artwork-source.html", { waitUntil: "domcontentloaded", timeout: 60000 });
    const note = page.locator("[data-artwork-origin]");
    await note.waitFor();
    assert.match(await note.innerText(), /Companion artwork/);
    assert.match(await note.innerText(), /Usage is not recorded/);
    await page.getByRole("button", { name: "Show Original Geometry" }).focus();
    await page.keyboard.press("Enter");
    await page.locator("[data-artwork-origin='procedural']").waitFor();
    assert.match(await note.innerText(), /Usage is not recorded/);
    await page.getByRole("button", { name: "Return to Artwork" }).focus();
    await page.keyboard.press("Enter");
    await page.locator("[data-artwork-origin='companion']").waitFor();
    await page.getByRole("button", { name: "Replace art" }).focus();
    await page.keyboard.press("Enter");
    await page.locator("[data-artwork-origin='unknown']").waitFor();
    assert.equal(await note.innerText().then((text) => text.includes("Companion artwork")), false);
    await page.getByRole("button", { name: "Other card" }).focus();
    await page.keyboard.press("Enter");
    await page.locator("[data-artwork-card='2']").waitFor();
    assert.equal(await note.getAttribute("data-artwork-origin"), "unknown");
    assert.equal(errors.length, 0, errors.join(" | "));
  } finally {
    await browser?.close();
    await server?.close();
  }
});
