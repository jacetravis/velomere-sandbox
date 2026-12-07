import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";
import { createServer } from "vite";

test("reference labels stay keyboard reachable and do not fetch", { timeout: 120000 }, async () => {
  const root = new URL("../", import.meta.url).pathname;
  let server = null;
  let browser = null;
  const requests = [];
  const errors = [];
  try {
    server = await createServer({
      root,
      configFile: new URL("../vite.config.ts", import.meta.url).pathname,
      server: { host: "127.0.0.1", port: 8110, strictPort: true, cors: true },
    });
    server.middlewares.stack.unshift({
      route: "",
      handle(req, res, next) {
        const path = req.url?.split("?")[0] ?? "";
        if (path !== "/__card-source.html") return next();
        res.setHeader("content-type", "text/html; charset=utf-8");
        res.end(`<!doctype html><html><head>
          <script type="module">
            import RefreshRuntime from "/@react-refresh";
            RefreshRuntime.injectIntoGlobalHook(window);
            window.$RefreshReg$ = () => {};
            window.$RefreshSig$ = () => (type) => type;
            window.__vite_plugin_react_preamble_installed__ = true;
          </script>
        </head><body><div id="root"></div><script type="module" src="/scripts/card-source-mount.tsx"></script></body></html>`);
      },
    });
    await server.listen();
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 360, height: 480 } });
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("request", (request) => {
      const url = request.url();
      if (url.includes("/api/") || url.includes("x.ai") || request.method() !== "GET") requests.push(`${request.method()} ${url}`);
    });
    await page.goto("http://127.0.0.1:8110/__card-source.html", { waitUntil: "domcontentloaded", timeout: 60000 });
    const label = page.getByRole("button", { name: /Solace reference, The Moon/ });
    await label.waitFor();
    await label.focus();
    const sentence = "Referenced in chat. This reference does not add a position to the reading.";
    assert.match(await label.getAttribute("aria-label") ?? "", new RegExp(sentence.replace(/[.]/g, "\\.")));
    assert.equal((await label.getAttribute("aria-label") ?? "").includes("reversed"), false);
    assert.equal((await label.getAttribute("aria-label") ?? "").includes("also face up"), false);
    assert.equal(await label.evaluate((node) => node === document.activeElement), true);
    for (const name of ["Other account", "Other reading", "Share off"]) {
      await page.getByRole("button", { name }).focus();
      await page.keyboard.press("Enter");
      assert.match(await label.getAttribute("aria-label") ?? "", new RegExp(sentence.replace(/[.]/g, "\\.")));
      assert.equal((await label.getAttribute("aria-label") ?? "").includes("reversed"), false);
    }
    assert.equal(await page.locator("[data-which='share-off']").count(), 1);
    assert.equal(await page.locator(".sr-only").innerText(), sentence);
    assert.deepEqual(requests, []);
    assert.equal(errors.length, 0, errors.join(" | "));
  } finally {
    await browser?.close();
    await server?.close();
  }
});
