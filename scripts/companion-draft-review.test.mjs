import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { chromium } from "playwright";
import { createServer } from "vite";
import { companionDraftGate, companionDraftReview } from "../src/lib/encounters/companion-draft-review.mjs";

const card = {
  membershipId: "a".repeat(32),
  imageUrl: "data:image/svg+xml,current",
  geometryUrl: "data:image/svg+xml,geometry",
  artRole: "companion",
  locked: false,
  presentationVersion: 2,
  sceneHash: "scene-a",
};
const draft = {
  membershipId: card.membershipId,
  renderId: "b".repeat(32),
  imageUrl: "data:image/svg+xml,draft",
  geometryUrl: card.geometryUrl,
  presentationVersion: 2,
  sceneHash: "scene-a",
};

test("a companion draft replaces nothing unless it is the exact unlocked card", () => {
  const ok = companionDraftReview({ selectedId: card.membershipId, candidate: draft, card, jobSize: 1 });
  assert.equal(ok.approve, true);
  assert.equal(ok.reject, true);
  assert.equal(ok.draftLabel, "Draft");
  assert.equal(ok.currentLabel, "Current artwork");
  assert.equal(ok.geometryLabel, "Original geometry");
  assert.equal(ok.currentUrl, card.imageUrl);
  assert.notEqual(ok.draftUrl, ok.currentUrl);
  assert.notEqual(ok.geometryUrl, ok.draftUrl);
  assert.equal(companionDraftReview({ selectedId: null, candidate: draft, card, jobSize: 1 }).approve, false);
  assert.equal(companionDraftReview({ selectedId: card.membershipId, candidate: draft, card, jobSize: 2 }).approve, false);
  assert.equal(companionDraftReview({ selectedId: card.membershipId, candidate: draft, card: { ...card, locked: true }, jobSize: 1 }).approve, false);
  assert.equal(companionDraftReview({ selectedId: card.membershipId, candidate: { ...draft, renderId: null }, card, jobSize: 1 }).approve, false);
  assert.equal(companionDraftReview({ selectedId: card.membershipId, candidate: { ...draft, presentationVersion: 1 }, card, jobSize: 1 }).approve, false);
  assert.equal(companionDraftReview({ selectedId: card.membershipId, candidate: { ...draft, sceneHash: "other" }, card, jobSize: 1 }).approve, false);
  assert.equal(companionDraftReview({ selectedId: "c".repeat(32), candidate: draft, card, jobSize: 1 }).approve, false);
  assert.equal(companionDraftGate({ membershipId: null, renderId: draft.renderId, candidates: [draft], locked: false }), "Choose the card and the draft. Nothing was replaced.");
  assert.equal(companionDraftGate({ membershipId: draft.membershipId, renderId: draft.renderId, candidates: [draft, draft], locked: false })?.includes("not one card"), true);
  assert.equal(companionDraftGate({ membershipId: draft.membershipId, renderId: "d".repeat(32), candidates: [draft], locked: false })?.includes("does not match"), true);
  assert.equal(companionDraftGate({ membershipId: draft.membershipId, renderId: draft.renderId, candidates: [draft], locked: true }), "This card is locked. Nothing was replaced.");
  assert.equal(companionDraftGate({ membershipId: draft.membershipId, renderId: draft.renderId, candidates: [draft], locked: false }), null);
  const page = readFileSync(new URL("../src/components/card-art-style.tsx", import.meta.url), "utf8");
  const deck = readFileSync(new URL("../src/components/encounter-style-deck.tsx", import.meta.url), "utf8");
  assert.equal(page.includes("Approve and Save"), false);
  assert.equal(deck.includes("Approve and Save"), false);
  assert.equal(page.includes("onKeep"), true);
  assert.equal(deck.includes("onKeep"), true);
});

test("draft review keeps the current picture on preview, close, and keep, and approves only the exact card", { timeout: 120000 }, async () => {
  const root = new URL("../", import.meta.url).pathname;
  let server = null;
  let browser = null;
  const errors = [];
  try {
    server = await createServer({
      root,
      configFile: new URL("../vite.config.ts", import.meta.url).pathname,
      server: { host: "127.0.0.1", port: 8104, strictPort: true, cors: true },
    });
    server.middlewares.stack.unshift({
      route: "",
      handle(req, res, next) {
        if (req.url?.split("?")[0] !== "/__draft-review.html") return next();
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
</head><body><div id="root"></div><script type="module" src="/scripts/companion-draft-mount.tsx"></script></body></html>`);
      },
    });
    await server.listen();
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 360, height: 780 } });
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto("http://127.0.0.1:8104/__draft-review.html", { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.getByRole("region", { name: "Draft review" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Approve this draft" }).count(), 0);
    await page.getByRole("button", { name: "Keep current" }).focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => window.__draftLog.join(",")), "keep");
    assert.equal(await page.locator("[data-current]").getAttribute("data-current"), "current-art");
    await page.getByRole("button", { name: "Review draft for Lantern" }).press("Enter");
    const text = async () => page.evaluate(() => document.body.innerText);
    assert.match(await text(), /Draft\. Not the current artwork\./);
    assert.match(await text(), /Original geometry/);
    assert.match(await text(), /Current artwork/);
    assert.equal(await page.getByRole("button", { name: "Approve this draft" }).count(), 0);
    await page.getByRole("button", { name: "Show supported draft" }).click();
    await page.getByRole("button", { name: "Approve this draft" }).waitFor();
    await page.getByRole("button", { name: "Keep current" }).focus();
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), "Approve this draft");
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => window.__draftLog.join(",")), "keep,keep");
    await page.getByRole("button", { name: "Show supported draft" }).click();
    await page.getByRole("button", { name: "Approve this draft" }).press("Enter");
    const log = await page.evaluate(() => window.__draftLog.join(","));
    assert.equal(log, "keep,keep,approve");
    assert.equal(await page.locator("[data-current]").getAttribute("data-current"), "current-art");
    await page.getByRole("button", { name: "Show stale draft" }).click();
    assert.equal(await page.getByRole("button", { name: "Approve this draft" }).count(), 0);
    await page.getByRole("button", { name: "Close review" }).click();
    assert.equal(await page.evaluate(() => window.__draftLog.join(",")), "keep,keep,approve");
    assert.equal(errors.length, 0, errors.join(" | "));
  } finally {
    await browser?.close();
    await server?.close();
  }
});
