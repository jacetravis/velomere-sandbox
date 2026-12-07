import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { chromium } from "playwright";
import { createServer } from "vite";
import { draftComparison } from "../src/lib/encounters/companion-draft-review.mjs";

test("draft comparison is read-only and the deck-wide style contract matches cc2f528", () => {
  const diff = execFileSync("git", ["diff", "--exit-code", "cc2f528", "--", "src/lib/encounters/store.mjs", "src/lib/encounters/server.ts", "scripts/encounter-store.test.mjs"], {
    cwd: new URL("..", import.meta.url),
    encoding: "utf8",
  });
  assert.equal(diff, "");
  const store = readFileSync(new URL("../src/lib/encounters/store.mjs", import.meta.url), "utf8");
  const server = readFileSync(new URL("../src/lib/encounters/server.ts", import.meta.url), "utf8");
  const card = readFileSync(new URL("../src/components/card-art-style.tsx", import.meta.url), "utf8");
  const deck = readFileSync(new URL("../src/components/encounter-style-deck.tsx", import.meta.url), "utf8");
  const review = readFileSync(new URL("../src/components/companion-draft-review.tsx", import.meta.url), "utf8");
  assert.match(store, /export async function publishStyle\(sql, ownerId, \{ jobId, approved \}\)/);
  assert.equal(store.includes("companionDraft"), false);
  assert.match(server.slice(server.indexOf("export const publishEncounterStyle"), server.indexOf("export const readEncounterGeometry")), /return \{ jobId, approved: raw\.approved === true \}/);
  assert.equal(server.slice(server.indexOf("export const publishEncounterStyle"), server.indexOf("export const readEncounterGeometry")).includes("membershipId"), false);
  assert.match(card, /Approve and Save/);
  assert.match(deck, /Approve and Save Styles/);
  assert.match(card, /publishEncounterStyle\(\{ data: \{ jobId: job\?\.jobId \|\| "", approved: true \} \}\)/);
  assert.match(deck, /publishEncounterStyle\(\{ data: \{ jobId: job\.jobId, approved: true \} \}\)/);
  assert.equal(review.includes("Approve"), false);
  assert.equal(review.includes("publishEncounterStyle"), false);
  assert.equal(review.includes("cancelEncounterStyle"), false);
  const compared = draftComparison({
    draftUrl: "data:image/svg+xml,draft",
    currentUrl: "data:image/svg+xml,current",
    geometryUrl: "data:image/svg+xml,geometry",
  });
  assert.equal(compared.writes, false);
  assert.equal(compared.draftLabel, "Draft");
  assert.equal(compared.currentLabel, "Current artwork");
  assert.equal(compared.geometryLabel, "Original geometry");
  assert.notEqual(compared.draftUrl, compared.currentUrl);
  assert.notEqual(compared.geometryUrl, compared.draftUrl);
  const same = draftComparison({ draftUrl: "data:image/svg+xml,only", currentUrl: "data:image/svg+xml,only", geometryUrl: "data:image/svg+xml,only" });
  assert.equal(same.currentUrl, null);
  assert.equal(same.draftUrl, "data:image/svg+xml,only");
});

test("closing a draft comparison writes nothing", { timeout: 120000 }, async () => {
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
    await page.getByRole("region", { name: "Draft comparison" }).waitFor();
    const text = await page.evaluate(() => document.body.innerText);
    assert.match(text, /Draft\. Not the current artwork\./);
    assert.match(text, /Original geometry/);
    assert.match(text, /Current artwork/);
    assert.equal(await page.getByRole("button", { name: /Approve|Reject|Save|Keep current/ }).count(), 0);
    await page.getByRole("button", { name: "Close comparison" }).focus();
    await page.keyboard.press("Enter");
    await page.getByText("Comparison closed.").waitFor();
    assert.equal(await page.evaluate(() => window.__draftLog.join(",")), "close");
    assert.equal(await page.locator("[data-current]").getAttribute("data-current"), "current-art");
    assert.equal(errors.length, 0, errors.join(" | "));
  } finally {
    await browser?.close();
    await server?.close();
  }
});
