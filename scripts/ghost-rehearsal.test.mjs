/**
 * Mounted fixture only. Synthetic seats. Not the reading table and not a device.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";
import { createServer } from "vite";

test("ghost rehearsal click, keyboard, discard, and watch change", { timeout: 120000 }, async () => {
  const root = new URL("../", import.meta.url).pathname;
  let server = null;
  let browser = null;
  const requests = [];
  const errors = [];
  try {
    server = await createServer({
      root,
      configFile: new URL("../vite.config.ts", import.meta.url).pathname,
      server: { host: "127.0.0.1", port: 8121, strictPort: true, cors: true },
    });
    server.middlewares.stack.unshift({
      route: "",
      handle(req, res, next) {
        const path = req.url?.split("?")[0] ?? "";
        if (path !== "/__ghost-rehearsal.html") return next();
        res.setHeader("content-type", "text/html; charset=utf-8");
        res.end(`<!doctype html><html><head>
          <script type="module">
            import RefreshRuntime from "/@react-refresh";
            RefreshRuntime.injectIntoGlobalHook(window);
            window.$RefreshReg$ = () => {};
            window.$RefreshSig$ = () => (type) => type;
            window.__vite_plugin_react_preamble_installed__ = true;
          </script>
        </head><body><div id="root"></div><script type="module" src="/scripts/ghost-rehearsal-fixture.tsx"></script></body></html>`);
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
    await page.goto("http://127.0.0.1:8121/__ghost-rehearsal.html", { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.locator("[data-component='fixture-ghost-rehearsal']").waitFor();
    const open = page.getByRole("button", { name: "Rehearse this spread" });
    await open.click();
    const near = page.locator("[data-ghost-seat='near']");
    const far = page.locator("[data-ghost-seat='far']");
    await near.click();
    await far.click();
    assert.match(await far.innerText(), /Harbor/);
    assert.match(await near.innerText(), /Face down/);
    assert.equal(await near.getAttribute("aria-pressed"), "false");
    await page.getByRole("button", { name: "Discard" }).click();
    assert.equal(await page.locator("[data-rehearsal='ghost']").count(), 0);
    await open.click();
    await near.click();
    await near.press("ArrowRight");
    assert.match(await far.innerText(), /Harbor/);
    assert.match(await near.innerText(), /Face down/);
    await page.getByRole("button", { name: "Discard" }).click();
    await open.click();
    assert.match(await page.locator("[data-rehearsal='ghost']").innerText(), /Harbor/);
    await page.getByRole("button", { name: "Switch deck" }).click();
    assert.equal(await page.locator("[data-watch]").innerText(), "deck-b");
    const text = await page.locator("[data-component='fixture-ghost-rehearsal']").innerText();
    assert.equal(text.includes("Harbor"), false);
    assert.equal(text.includes("Rehearse this spread"), true);
    assert.equal(await page.locator("[data-rehearsal='ghost']").count(), 0);
    const flashes = await page.evaluate(() => window.__ghostFlashes ?? []);
    assert.deepEqual(flashes, []);
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
  } finally {
    await browser?.close();
    await server?.close();
  }
});
