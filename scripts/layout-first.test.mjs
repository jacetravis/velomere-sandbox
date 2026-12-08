/**
 * Mounted fixture only. Synthetic guest. Not a signed-in session and not device hardware.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";
import { createServer } from "vite";

test("layout first, a local note, and reopen stay on this browser", { timeout: 120000 }, async () => {
  const root = new URL("../", import.meta.url).pathname;
  let server = null;
  let browser = null;
  const requests = [];
  const errors = [];
  try {
    server = await createServer({
      root,
      configFile: new URL("../vite.config.ts", import.meta.url).pathname,
      server: { host: "127.0.0.1", port: 8124, strictPort: true, cors: true },
    });
    server.middlewares.stack.unshift({
      route: "",
      handle(req, res, next) {
        const path = req.url?.split("?")[0] ?? "";
        if (path !== "/__layout-first.html") return next();
        res.setHeader("content-type", "text/html; charset=utf-8");
        res.end(`<!doctype html><html><head>
          <script type="module">
            import RefreshRuntime from "/@react-refresh";
            RefreshRuntime.injectIntoGlobalHook(window);
            window.$RefreshReg$ = () => {};
            window.$RefreshSig$ = () => (type) => type;
            window.__vite_plugin_react_preamble_installed__ = true;
          </script>
        </head><body><div id="root"></div><script type="module" src="/scripts/layout-first-fixture.tsx"></script></body></html>`);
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
    await page.goto("http://127.0.0.1:8124/__layout-first.html", { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.locator("[data-component='fixture-layout-first']").waitFor();
    const closed = await page.locator("body").innerText();
    assert.match(closed, /Face down/);
    assert.equal(closed.includes("Harbor"), false);
    assert.match(closed, /Nothing is generated/);
    await page.getByRole("button", { name: "Reveal" }).click();
    assert.match(await page.locator("body").innerText(), /Harbor, upright/);
    await page.locator("[data-saved-spreads]").getByText("Kept layout:0.2").waitFor();
    await page.getByRole("button", { name: "Arrange a layout" }).click();
    const move = page.getByRole("button", { name: "Move right" });
    await move.scrollIntoViewIfNeeded();
    const box = await move.boundingBox();
    assert.ok(box && box.height >= 44);
    await move.click();
    assert.equal(await page.locator("[data-layout-name='Position 1']").getAttribute("data-layout-x"), "0.54");
    await page.getByRole("button", { name: "Position 1, position 1" }).focus();
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.locator("[data-layout-name='Position 1']").getAttribute("data-layout-x"), "0.58");
    await page.getByRole("button", { name: "Cancel layout" }).click();
    assert.equal(await page.locator("[data-layout-draft]").count(), 0);
    assert.match(await page.locator("[data-saved-spreads]").innerText(), /^Kept layout:0\.2$/);
    await page.getByRole("button", { name: "Arrange a layout" }).click();
    await page.getByLabel("Name").fill("Drawn first");
    await page.getByRole("button", { name: "Save layout" }).click();
    await page.locator("[data-saved-spreads]").getByText(/Drawn first/).waitFor();
    assert.match(await page.locator("[data-saved-spreads]").innerText(), /Kept layout:0\.2/);
    await page.getByRole("button", { name: "Open a private margin" }).click();
    await page.getByLabel("Your margin").fill("a lantern on the table");
    await page.getByRole("button", { name: "Save margin" }).click();
    await page.getByRole("button", { name: "Close" }).click();
    await page.getByRole("button", { name: "Open a private margin" }).click();
    assert.match(await page.locator("[data-saved-margin]").innerText(), /a lantern on the table/);
    await page.getByRole("button", { name: "Pause this reading" }).click();
    await page.getByLabel("Carry-away question, optional").fill("What stays");
    await page.getByRole("button", { name: "Save pause" }).click();
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("[data-saved-spreads]").getByText(/Kept layout:0\.2/).waitFor();
    assert.match(await page.locator("[data-saved-spreads]").innerText(), /Drawn first/);
    await page.getByRole("button", { name: "Reveal" }).click();
    await page.getByRole("button", { name: "Open a private margin" }).click();
    assert.match(await page.locator("[data-saved-margin]").innerText(), /a lantern on the table/);
    await page.getByRole("button", { name: "Saved snapshots" }).click();
    assert.match(await page.locator("[data-reading-pause='list']").innerText(), /What stays/);
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
  } finally {
    await browser?.close();
    await server?.close();
  }
});
