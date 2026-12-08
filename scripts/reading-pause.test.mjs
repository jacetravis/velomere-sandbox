/**
 * Mounted fixture only. Synthetic seats. Not the reading table and not a device.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";
import { createServer } from "vite";

test("quiet pause saves, seals, reveals, and appends two notes", { timeout: 120000 }, async () => {
  const root = new URL("../", import.meta.url).pathname;
  let server = null;
  let browser = null;
  const requests = [];
  const errors = [];
  try {
    server = await createServer({
      root,
      configFile: new URL("../vite.config.ts", import.meta.url).pathname,
      server: { host: "127.0.0.1", port: 8122, strictPort: true, cors: true },
    });
    server.middlewares.stack.unshift({
      route: "",
      handle(req, res, next) {
        const path = req.url?.split("?")[0] ?? "";
        if (path !== "/__reading-pause.html") return next();
        res.setHeader("content-type", "text/html; charset=utf-8");
        res.end(`<!doctype html><html><head>
          <script type="module">
            import RefreshRuntime from "/@react-refresh";
            RefreshRuntime.injectIntoGlobalHook(window);
            window.$RefreshReg$ = () => {};
            window.$RefreshSig$ = () => (type) => type;
            window.__vite_plugin_react_preamble_installed__ = true;
          </script>
        </head><body><div id="root"></div><script type="module" src="/scripts/reading-pause-fixture.tsx"></script></body></html>`);
      },
    });
    await server.listen();
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("request", (request) => {
      const url = request.url();
      if (url.includes("/api/") || url.includes("x.ai") || request.method() !== "GET") requests.push(`${request.method()} ${url}`);
    });
    await page.goto("http://127.0.0.1:8122/__reading-pause.html", { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.locator("[data-component='fixture-reading-pause']").waitFor();
    const before = await page.locator("[data-component='fixture-reading-pause']").innerText();
    assert.equal(before.includes("Folded Secret"), false);
    assert.equal(before.includes("Already written"), false);
    await page.getByRole("button", { name: "Pause this reading" }).click();
    const form = page.locator("[data-reading-pause='form']");
    const formText = await form.innerText();
    assert.match(formText, /not the live table/);
    assert.match(formText, /Saved in this browser only/);
    assert.match(formText, /Face down, reversed/);
    assert.match(formText, /Harbor, upright/);
    assert.equal(formText.includes("Folded Secret"), false);
    assert.equal(await form.locator("img").count(), 0);
    assert.equal(await form.locator("[data-pause-space='snapshot']").count(), 1);
    await page.getByLabel("Carry-away question, optional").fill("What stays");
    await page.getByRole("button", { name: "Save pause" }).click();
    await page.getByRole("button", { name: "Close" }).click();
    await page.getByRole("button", { name: "Pause this reading" }).click();
    assert.equal(await page.getByLabel("Carry-away question, optional").inputValue(), "");
    assert.equal(await page.getByLabel("Interpretation, optional").inputValue(), "");
    await page.getByLabel("Carry-away question, optional").fill("Second question");
    await page.getByLabel("Interpretation, optional").fill("Second look");
    await page.getByRole("button", { name: "Save pause" }).click();
    const saved = await page.locator("[data-reading-pause='list']").innerText();
    assert.match(saved, /What stays/);
    assert.match(saved, /Already written/);
    assert.match(saved, /Second question/);
    assert.match(saved, /Second look/);
    assert.match(saved, /does not restore the live table/);
    assert.equal(saved.includes("Folded Secret"), false);
    const drafts = page.getByLabel("Revisit note");
    assert.equal(await drafts.count(), 2);
    await drafts.nth(0).fill("Only the first draft");
    assert.equal(await drafts.nth(1).inputValue(), "");
    const revealName = await page.getByRole("button", { name: "Reveal the card at Far" }).first().getAttribute("aria-label");
    assert.equal(revealName, null);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("[data-component='fixture-reading-pause']").waitFor();
    const returned = await page.locator("[data-component='fixture-reading-pause']").innerText();
    assert.equal(returned.includes("Folded Secret"), false);
    assert.equal(returned.includes("What stays"), false);
    assert.equal(returned.includes("Saved snapshots"), true);
    await page.getByRole("button", { name: "Saved snapshots" }).click();
    assert.equal((await page.locator("[data-reading-pause='list']").innerText()).includes("Folded Secret"), false);
    await page.getByRole("button", { name: "Reveal the card at Far" }).first().click();
    assert.match(await page.locator("[data-reading-pause='list']").innerText(), /Folded Secret, reversed/);
    await page.getByLabel("Revisit note").first().fill("First return");
    await page.getByRole("button", { name: "Add revisit note" }).first().click();
    await page.getByLabel("Revisit note").nth(1).fill("Second return");
    await page.getByRole("button", { name: "Add revisit note" }).nth(1).click();
    const notes = await page.locator("[data-reading-pause='list']").innerText();
    assert.match(notes, /First return/);
    assert.match(notes, /Second return/);
    await page.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function block(key, value) {
        if (String(key).includes("velomere-sandbox-pause")) throw new Error("quota");
        return set.call(this, key, value);
      };
    });
    await page.getByLabel("Revisit note").first().fill("Should not land");
    await page.getByRole("button", { name: "Add revisit note" }).first().click();
    assert.match(await page.locator("[role='status']").innerText(), /Earlier snapshots were left as they are/);
    assert.equal((await page.locator("[data-reading-pause='list']").innerText()).includes("Should not land"), false);
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
  } finally {
    await browser?.close();
    await server?.close();
  }
});
