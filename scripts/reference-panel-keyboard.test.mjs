import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";
import { createServer } from "vite";

test("reference controls do not move the table, and focus returns to the opener", { timeout: 120000 }, async () => {
  const root = new URL("../", import.meta.url).pathname;
  let server = null;
  let browser = null;
  const requests = [];
  const errors = [];
  try {
    server = await createServer({
      root,
      configFile: new URL("../vite.config.ts", import.meta.url).pathname,
      server: { host: "127.0.0.1", port: 8113, strictPort: true, cors: true },
    });
    server.middlewares.stack.unshift({
      route: "",
      handle(req, res, next) {
        const path = req.url?.split("?")[0] ?? "";
        if (path !== "/__reference-panel.html") return next();
        res.setHeader("content-type", "text/html; charset=utf-8");
        res.end(`<!doctype html><html><head>
          <script type="module">
            import RefreshRuntime from "/@react-refresh";
            RefreshRuntime.injectIntoGlobalHook(window);
            window.$RefreshReg$ = () => {};
            window.$RefreshSig$ = () => (type) => type;
            window.__vite_plugin_react_preamble_installed__ = true;
          </script>
        </head><body><div id="root"></div><script type="module" src="/scripts/reference-panel-fixture.tsx"></script></body></html>`);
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
    await page.goto("http://127.0.0.1:8113/__reference-panel.html", { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.locator("[data-component='fixture-not-solace-reference-layer']").waitFor();
    assert.equal(await page.getByRole("button", { name: /Solace reference, Dawn/ }).count(), 0);
    await page.getByRole("button", { name: "Uncertain lookup" }).click();
    assert.equal(await page.locator("[data-uncertain]").getAttribute("data-uncertain"), "no-overlay");
    assert.equal(await page.getByRole("button", { name: /Solace reference, Dawn/ }).count(), 0);
    assert.equal(await page.getByRole("dialog").count(), 0);
    assert.equal(await page.locator("[data-moves]").innerText(), "0");
    await page.getByRole("button", { name: "Show exact reference" }).click();
    const opener = page.getByRole("button", { name: /Solace reference, Dawn/ });
    await opener.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("dialog").waitFor();
    assert.equal(await page.locator("[data-moves]").innerText(), "0");
    const close = page.getByRole("button", { name: "Close", exact: true }).first();
    await close.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    assert.equal(await opener.evaluate((node) => node === document.activeElement), true);
    assert.equal(await page.locator("[data-moves]").innerText(), "0");
    await page.keyboard.press("Enter");
    await page.getByRole("dialog").waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    assert.equal(await opener.evaluate((node) => node === document.activeElement), true);
    await page.keyboard.press("Enter");
    await page.getByRole("dialog").waitFor();
    const dismiss = page.getByRole("dialog").getByRole("button", { name: "Dismiss reference" });
    await dismiss.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: /Solace reference, Dawn/ }).waitFor({ state: "detached" });
    const resting = await page.evaluate(() => ({ id: document.activeElement?.id ?? "", tag: document.activeElement?.tagName ?? "" }));
    assert.notEqual(resting.id, "table-deliver");
    assert.equal(await page.locator("[data-moves]").innerText(), "0");
    await page.locator("#table-deliver").click();
    assert.equal(await page.locator("[data-moves]").innerText(), "1");
    assert.deepEqual(requests, []);
    assert.equal(errors.length, 0, errors.join(" | "));
  } finally {
    await browser?.close();
    await server?.close();
  }
});
