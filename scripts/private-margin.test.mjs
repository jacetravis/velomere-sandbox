/**
 * Mounted fixture only. Synthetic cards. Not the reading table and not a device.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";
import { createServer } from "vite";

test("a private margin stays with its deck and a literal search skips a sealed card", { timeout: 120000 }, async () => {
  const root = new URL("../", import.meta.url).pathname;
  let server = null;
  let browser = null;
  const requests = [];
  const errors = [];
  try {
    server = await createServer({
      root,
      configFile: new URL("../vite.config.ts", import.meta.url).pathname,
      server: { host: "127.0.0.1", port: 8123, strictPort: true, cors: true },
    });
    server.middlewares.stack.unshift({
      route: "",
      handle(req, res, next) {
        const path = req.url?.split("?")[0] ?? "";
        if (path !== "/__private-margin.html") return next();
        res.setHeader("content-type", "text/html; charset=utf-8");
        res.end(`<!doctype html><html><head>
          <script type="module">
            import RefreshRuntime from "/@react-refresh";
            RefreshRuntime.injectIntoGlobalHook(window);
            window.$RefreshReg$ = () => {};
            window.$RefreshSig$ = () => (type) => type;
            window.__vite_plugin_react_preamble_installed__ = true;
          </script>
        </head><body><div id="root"></div><script type="module" src="/scripts/private-margin-fixture.tsx"></script></body></html>`);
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
    await page.goto("http://127.0.0.1:8123/__private-margin.html", { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.locator("[data-component='fixture-private-margin']").waitFor();
    assert.equal(await page.locator("body").innerText().then((text) => text.includes("Folded Secret")), false);
    await page.getByRole("button", { name: "Open a private margin" }).click();
    assert.match(await page.locator("[data-private-margin='open']").innerText(), /Someone with this browser profile can read it/);
    await page.getByLabel("Your margin").fill("a lantern in the café");
    await page.getByLabel("Counterreading, optional").fill("The other shore");
    await page.getByRole("button", { name: "Save margin" }).click();
    await page.getByRole("button", { name: "Deck 9" }).click();
    await page.getByRole("button", { name: "Open a private margin" }).click();
    assert.equal(await page.locator("[data-saved-margin]").count(), 0);
    await page.getByLabel("Your margin").fill("a different shore");
    await page.getByRole("button", { name: "Save margin" }).click();
    await page.getByLabel("Search my reflections").fill("");
    await page.getByRole("button", { name: "Search" }).click();
    assert.match(await page.locator("[role='status']").innerText(), /Enter a word or phrase/);
    assert.equal(await page.locator("[data-reflection-hit]").count(), 0);
    await page.getByLabel("Search my reflections").fill("Lantern");
    await page.getByRole("button", { name: "Search" }).click();
    const hits = await page.locator("[data-reflection-hit]").allInnerTexts();
    assert.equal(hits.length, 2);
    assert.equal(hits.some((item) => item.includes("deck 4")), true);
    assert.equal(hits.some((item) => item.includes("Pause question")), true);
    assert.equal(hits.join("\n").includes("Folded Secret"), false);
    assert.equal(hits.join("\n").includes("a different shore"), false);
    await page.getByLabel("Search my reflections").fill("CAFÉ");
    await page.getByRole("button", { name: "Search" }).click();
    assert.match((await page.locator("[data-reflection-hit]").allInnerTexts()).join("\n"), /café/);
    await page.getByRole("button", { name: "Other reader" }).click();
    assert.equal(await page.locator("[data-saved-margin]").count(), 0);
    assert.equal((await page.locator("body").innerText()).includes("a lantern"), false);
    await page.getByRole("button", { name: "Turn face down" }).click();
    assert.equal(await page.locator("[data-private-margin]").count(), 0);
    assert.equal((await page.locator("body").innerText()).includes("Folded Secret"), false);
    await page.goto("http://127.0.0.1:8123/__private-margin.html", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Open a private margin" }).click();
    assert.match(await page.locator("[data-saved-margin]").innerText(), /a lantern in the café/);
    await page.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function block(key, value) {
        if (String(key).includes("velomere-sandbox-margin")) throw new Error("quota");
        return set.call(this, key, value);
      };
    });
    await page.getByLabel("Your margin").fill("should not replace the lantern");
    await page.getByRole("button", { name: "Save margin" }).click();
    assert.match(await page.locator("[role='status']").innerText(), /Earlier reflections were left as they are/);
    assert.match(await page.locator("[data-saved-margin]").innerText(), /a lantern in the café/);
    assert.equal((await page.locator("[data-saved-margin]").innerText()).includes("should not replace"), false);
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
  } finally {
    await browser?.close();
    await server?.close();
  }
});
