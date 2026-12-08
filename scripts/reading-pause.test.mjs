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
    const form = await page.locator("[data-reading-pause='form']").innerText();
    assert.match(form, /Face down, reversed/);
    assert.match(form, /Harbor, upright/);
    assert.equal(form.includes("Folded Secret"), false);
    await page.getByLabel("Carry-away question, optional").fill("What stays");
    await page.getByRole("button", { name: "Save pause" }).click();
    const saved = await page.locator("[data-reading-pause='list']").innerText();
    assert.match(saved, /What stays/);
    assert.match(saved, /Already written/);
    assert.match(saved, /Face down, reversed/);
    assert.equal(saved.includes("Folded Secret"), false);
    const revealName = await page.getByRole("button", { name: "Reveal the card at Far" }).getAttribute("aria-label");
    assert.equal(revealName, null);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("[data-component='fixture-reading-pause']").waitFor();
    const returned = await page.locator("[data-component='fixture-reading-pause']").innerText();
    assert.equal(returned.includes("Folded Secret"), false);
    assert.equal(returned.includes("What stays"), false);
    assert.equal(returned.includes("Paused readings"), true);
    await page.getByRole("button", { name: "Paused readings" }).click();
    assert.equal((await page.locator("[data-reading-pause='list']").innerText()).includes("Folded Secret"), false);
    await page.getByRole("button", { name: "Reveal the card at Far" }).click();
    assert.match(await page.locator("[data-reading-pause='list']").innerText(), /Folded Secret, reversed/);
    await page.getByLabel("Revisit note").fill("First return");
    await page.getByRole("button", { name: "Add revisit note" }).click();
    await page.getByLabel("Revisit note").fill("Second return");
    await page.getByRole("button", { name: "Add revisit note" }).click();
    const notes = await page.locator("[data-reading-pause='list']").innerText();
    assert.match(notes, /First return/);
    assert.match(notes, /Second return/);
    assert.match(notes, /What stays/);
    assert.match(notes, /Already written/);
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
  } finally {
    await browser?.close();
    await server?.close();
  }
});
