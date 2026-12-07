import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { chromium } from "playwright";
import { createServer } from "vite";
import { artworkUse, companionAssetUrl } from "../src/lib/cards/artwork-source.mjs";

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
  assert.equal(note.includes("recordedUsage"), false);
  assert.equal(source.includes("recordedUsage"), false);
  assert.equal(source.includes("imported"), false);
  assert.equal(zoom.includes("ArtworkSourceNote"), false);
  assert.match(deck, /companionUrl=\{deckGeometry\.bound\?\.companionUrl/);
  assert.match(store, /companionAssetUrl\(role, row\.render_id, row\.image_url\)/);
  assert.equal(store.includes("companionUrl: row.render_id"), false);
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
