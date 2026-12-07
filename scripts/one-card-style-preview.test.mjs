import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { chromium } from "playwright";
import { createServer } from "vite";
import { oneCardStylePreview } from "../src/lib/encounters/one-card-style-preview.mjs";

const collectionId = "c".repeat(32);
const cardA = "a".repeat(32);
const cardB = "b".repeat(32);
const styleId = "veiled_luminescence";
const styleUrl = "data:image/svg+xml,style-a";
const otherUrl = "data:image/svg+xml,style-b";
const currentUrl = "data:image/svg+xml,current-a";
const geometryUrl = "data:image/svg+xml,geometry-a";

function staged(overrides = {}) {
  return {
    collectionId,
    jobId: "d".repeat(32),
    styleId,
    candidates: [
      { membershipId: cardA, imageUrl: styleUrl, geometryUrl },
      { membershipId: cardB, imageUrl: otherUrl, geometryUrl: "data:image/svg+xml,geometry-b" },
    ],
    ...overrides,
  };
}

test("one-card style preview stays on the exact card and style", () => {
  const match = oneCardStylePreview({
    collectionId,
    membershipId: cardA,
    styleId,
    currentUrl,
    geometryUrl,
    staged: staged(),
  });
  assert.equal(match.available, true);
  assert.equal(match.writes, false);
  assert.equal(match.source, "staged");
  assert.equal(match.styleUrl, styleUrl);
  assert.equal(match.currentUrl, currentUrl);
  assert.equal(match.geometryUrl, geometryUrl);
  assert.notEqual(match.styleUrl, match.currentUrl);
  assert.notEqual(match.styleUrl, match.geometryUrl);
  const otherCard = oneCardStylePreview({
    collectionId,
    membershipId: cardB,
    styleId,
    currentUrl: "data:image/svg+xml,current-b",
    geometryUrl: "data:image/svg+xml,geometry-b",
    staged: staged(),
  });
  assert.equal(otherCard.styleUrl, otherUrl);
  assert.equal(otherCard.styleUrl.includes("style-a"), false);

  const rejects = [
    oneCardStylePreview({ collectionId, membershipId: cardB, styleId, currentUrl, geometryUrl, staged: staged({ candidates: [{ membershipId: cardA, imageUrl: styleUrl, geometryUrl }] }) }),
    oneCardStylePreview({ collectionId, membershipId: cardA, styleId: "living_matter", currentUrl, geometryUrl, staged: staged() }),
    oneCardStylePreview({ collectionId: "e".repeat(32), membershipId: cardA, styleId, currentUrl, geometryUrl, staged: staged() }),
    oneCardStylePreview({ collectionId, membershipId: cardA, styleId, currentUrl, geometryUrl, staged: staged({ jobId: "" }) }),
    oneCardStylePreview({ collectionId, membershipId: cardA, styleId, currentUrl, geometryUrl, staged: staged({ candidates: [{ membershipId: cardA, imageUrl: geometryUrl, geometryUrl }] }) }),
    oneCardStylePreview({ collectionId, membershipId: cardA, styleId, currentUrl: styleUrl, geometryUrl, staged: staged() }),
    oneCardStylePreview({
      collectionId,
      membershipId: cardA,
      styleId,
      currentUrl,
      geometryUrl,
      staged: staged({ candidates: [{ membershipId: cardA, imageUrl: otherUrl, geometryUrl }, { membershipId: cardB, imageUrl: otherUrl, geometryUrl: "data:image/svg+xml,geometry-b" }] }),
    }),
    oneCardStylePreview({ collectionId, membershipId: cardA, styleId, currentUrl, geometryUrl, staged: null }),
    oneCardStylePreview({ collectionId, membershipId: "", styleId, staged: staged() }),
  ];
  for (const rejected of rejects) {
    assert.equal(rejected.available, false);
    assert.equal(rejected.styleUrl, null);
    assert.equal(rejected.currentUrl, null);
    assert.equal(rejected.geometryUrl, null);
    assert.equal(rejected.writes, false);
  }

  const local = oneCardStylePreview({
    collectionId,
    membershipId: cardA,
    styleId,
    currentUrl,
    geometryUrl,
    local: { kind: "local", styleId, imageUrl: "data:image/svg+xml,local-style" },
  });
  assert.equal(local.available, true);
  assert.equal(local.source, "local");
  assert.equal(local.styleUrl, "data:image/svg+xml,local-style");
  assert.equal(local.writes, false);
  const fakeLocal = oneCardStylePreview({
    collectionId,
    membershipId: cardA,
    styleId,
    currentUrl,
    geometryUrl,
    local: { kind: "generated", styleId, imageUrl: geometryUrl },
  });
  assert.equal(fakeLocal.available, false);
  assert.equal(fakeLocal.styleUrl, null);
});

test("the live style screens do not turn a one-card look into a deck write", () => {
  const card = readFileSync(new URL("../src/components/card-art-style.tsx", import.meta.url), "utf8");
  const deck = readFileSync(new URL("../src/components/encounter-style-deck.tsx", import.meta.url), "utf8");
  const view = readFileSync(new URL("../src/components/one-card-style-preview.tsx", import.meta.url), "utf8");
  const store = readFileSync(new URL("../src/lib/encounters/store.mjs", import.meta.url), "utf8");
  const server = readFileSync(new URL("../src/lib/encounters/server.ts", import.meta.url), "utf8");
  assert.match(card, /Stylize Deck/);
  assert.match(deck, /Stylize Deck/);
  assert.match(card, /publishEncounterStyle\(\{ data: \{ jobId: job\?\.jobId \|\| "", approved: true \} \}\)/);
  assert.match(deck, /publishEncounterStyle\(\{ data: \{ jobId: job\.jobId, approved: true \} \}\)/);
  assert.equal(card.includes("staged={null}"), true);
  assert.equal(deck.includes("staged={null}"), true);
  assert.equal(view.includes("previewEncounterStyle"), false);
  assert.equal(view.includes("publishEncounterStyle"), false);
  assert.equal(view.includes("cancelEncounterStyle"), false);
  assert.equal(view.includes("fetch("), false);
  assert.equal(store.includes("one-card-style-preview"), false);
  assert.equal(server.includes("one-card-style-preview"), false);
  assert.match(store, /if \(scope !== "unlocked_only" && scope !== "unlock_all"\)/);
});

test("keyboard one-card preview never shows another card or style and sends nothing", { timeout: 120000 }, async () => {
  const root = new URL("../", import.meta.url).pathname;
  let server = null;
  let browser = null;
  const writes = [];
  const errors = [];
  try {
    server = await createServer({
      root,
      configFile: new URL("../vite.config.ts", import.meta.url).pathname,
      server: { host: "127.0.0.1", port: 8105, strictPort: true, cors: true },
    });
    server.middlewares.stack.unshift({
      route: "",
      handle(req, res, next) {
        if (req.url?.split("?")[0] !== "/__one-card-style.html") return next();
        res.setHeader("content-type", "text/html; charset=utf-8");
        res.setHeader("cache-control", "no-store");
        res.end(`<!doctype html>
<html><head>
  <script type="module">
    import RefreshRuntime from "/@react-refresh";
    RefreshRuntime.injectIntoGlobalHook(window);
    window.$RefreshReg$ = () => {};
    window.$RefreshSig$ = () => (type) => type;
    window.__vite_plugin_react_preamble_installed__ = true;
  </script>
</head><body><div id="root"></div><script type="module" src="/scripts/one-card-style-mount.tsx"></script></body></html>`);
      },
    });
    await server.listen();
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 360, height: 780 } });
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("request", (request) => {
      if (request.method() !== "GET") writes.push(`${request.method()} ${request.url()}`);
    });
    await page.goto("http://127.0.0.1:8105/__one-card-style.html", { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.getByRole("button", { name: "Preview this card only" }).waitFor();
    const cardSelect = page.locator("#one-card-style-card");
    await cardSelect.focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    const unselected = page.getByRole("region", { name: "One-card style preview" });
    await unselected.waitFor();
    assert.match(await unselected.innerText(), /Choose one card and one style/);
    assert.equal(await unselected.locator("img").count(), 0);
    await cardSelect.selectOption({ label: "Beta" });
    assert.match(await unselected.innerText(), /not available/);
    assert.equal(await unselected.locator("img").count(), 0);
    await cardSelect.selectOption({ label: "Alpha" });
    await unselected.locator("img").first().waitFor();
    const srcs = await unselected.locator("img").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("src")));
    assert.equal(srcs.some((src) => src?.includes("style-a")), true);
    assert.equal(srcs.some((src) => src?.includes("style-b") || src?.includes("late-b")), false);
    assert.match(await unselected.innerText(), /Current artwork/);
    assert.match(await unselected.innerText(), /Original geometry/);
    await page.getByRole("button", { name: "Request another style" }).click();
    assert.match(await unselected.innerText(), /not available/);
    assert.equal(await unselected.locator("img").count(), 0);
    await page.getByRole("button", { name: "Request the staged style" }).click();
    await unselected.locator("img").first().waitFor();
    await page.getByRole("button", { name: "Late other card" }).click();
    assert.match(await unselected.innerText(), /not available/);
    assert.equal(await unselected.locator("img").count(), 0);
    await page.getByRole("button", { name: "Close preview" }).focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Preview this card only" }).waitFor();
    assert.equal(await page.evaluate(() => document.activeElement?.textContent), "Preview this card only");
    assert.equal(await page.locator("[data-current]").getAttribute("data-current"), "kept");
    assert.deepEqual(writes, []);
    assert.equal(errors.length, 0, errors.join(" | "));
  } finally {
    await browser?.close();
    await server?.close();
  }
});
