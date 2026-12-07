import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { chromium } from "playwright";
import { createServer } from "vite";
import { artworkUse } from "../src/lib/cards/artwork-source.mjs";

const companion = "/art/companion-a.png";
const geometry = "/art/geometry-a.png";
const other = "/art/other-b.png";

test("artwork labels stay on the selected file and do not invent usage", () => {
  const missing = artworkUse({});
  assert.equal(missing.origin, "unknown");
  assert.equal(missing.originLabel, "Unknown");
  assert.equal(missing.usageLabel, "Usage is not recorded.");

  const current = artworkUse({ cardId: 1, shownUrl: companion, cardImage: companion, geometryUrl: geometry, artRole: "companion" });
  assert.equal(current.origin, "companion");
  assert.equal(current.originLabel, "Companion artwork");
  assert.equal(current.usageRecorded, false);

  const opened = artworkUse({ cardId: 1, shownUrl: geometry, cardImage: companion, geometryUrl: geometry, artRole: "companion" });
  assert.equal(opened.origin, "procedural");
  assert.equal(opened.originLabel, "Preserved procedural geometry");

  const imported = artworkUse({
    cardId: 2,
    shownUrl: other,
    cardImage: other,
    artRole: null,
    recordedOrigin: { cardId: 2, url: other, kind: "imported" },
  });
  assert.equal(imported.origin, "imported");
  assert.equal(imported.originLabel, "Imported image");

  const borrowed = artworkUse({
    cardId: 2,
    shownUrl: other,
    cardImage: other,
    artRole: "legacy",
    recordedOrigin: { cardId: 1, url: companion, kind: "imported" },
    recordedUsage: { cardId: 1, url: companion, text: "Personal copy" },
  });
  assert.equal(borrowed.origin, "unknown");
  assert.equal(borrowed.usageLabel, "Usage is not recorded.");

  const path = artworkUse({
    cardId: 9,
    shownUrl: "/cards/owned/imported-moon.jpg",
    cardImage: "/cards/owned/imported-moon.jpg",
    artRole: null,
  });
  assert.equal(path.origin, "unknown");

  const rights = artworkUse({
    cardId: 1,
    shownUrl: companion,
    cardImage: companion,
    geometryUrl: geometry,
    artRole: "companion",
    recordedUsage: { cardId: 1, url: companion, text: "https://example.test/license" },
  });
  assert.equal(rights.usageLabel, "Usage is not recorded.");

  const exact = artworkUse({
    cardId: 1,
    shownUrl: companion,
    cardImage: companion,
    geometryUrl: geometry,
    artRole: "companion",
    recordedUsage: { cardId: 1, url: companion, text: "Personal copy" },
  });
  assert.equal(exact.usageLabel, "Personal copy");
  const switched = artworkUse({
    cardId: 1,
    shownUrl: geometry,
    cardImage: companion,
    geometryUrl: geometry,
    artRole: "companion",
    recordedUsage: { cardId: 1, url: companion, text: "Personal copy" },
  });
  assert.equal(switched.origin, "procedural");
  assert.equal(switched.usageLabel, "Usage is not recorded.");
});

test("the source note does not read notes or fetch", () => {
  const note = readFileSync(new URL("../src/components/artwork-source-note.tsx", import.meta.url), "utf8");
  const zoom = readFileSync(new URL("../src/components/art-zoom.tsx", import.meta.url), "utf8");
  const deck = readFileSync(new URL("../src/components/deck-page.tsx", import.meta.url), "utf8");
  assert.equal(note.includes("fetch("), false);
  assert.equal(note.includes("journal"), false);
  assert.match(zoom, /ArtworkSourceNote/);
  assert.match(deck, /ArtworkSourceNote/);
  assert.equal(deck.includes("recordedUsage"), false);
});

test("keyboard switches artwork source without borrowing another card", { timeout: 120000 }, async () => {
  const root = new URL("../", import.meta.url).pathname;
  let server = null;
  let browser = null;
  const errors = [];
  const requests = [];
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
    page.on("request", (request) => {
      if (request.url().includes("/art/")) requests.push(request.url());
    });
    await page.goto("http://127.0.0.1:8109/__artwork-source.html", { waitUntil: "domcontentloaded", timeout: 60000 });
    const note = page.locator("[data-artwork-origin]");
    await note.waitFor();
    assert.match(await note.innerText(), /Companion artwork/);
    assert.match(await note.innerText(), /Personal copy/);
    assert.match(await note.innerText(), /not permission to reuse/);
    await page.getByRole("button", { name: "Show Original Geometry" }).focus();
    await page.keyboard.press("Enter");
    await page.locator("[data-artwork-origin='procedural']").waitFor();
    assert.equal(await note.innerText().then((text) => text.includes("Personal copy")), false);
    assert.match(await note.innerText(), /Usage is not recorded/);
    await page.getByRole("button", { name: "Other card" }).focus();
    await page.keyboard.press("Enter");
    await page.locator("[data-artwork-origin='imported']").waitFor();
    assert.equal(await note.getAttribute("data-artwork-card"), "2");
    assert.equal(await note.innerText().then((text) => text.includes("Companion artwork")), false);
    assert.equal(await note.innerText().then((text) => text.includes("Personal copy")), false);
    assert.match(await note.innerText(), /Imported image/);
    assert.match(await note.innerText(), /Usage is not recorded/);
    assert.deepEqual(requests, []);
    assert.equal(errors.length, 0, errors.join(" | "));
  } finally {
    await browser?.close();
    await server?.close();
  }
});
