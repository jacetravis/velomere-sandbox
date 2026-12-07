import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";
import { createServer } from "vite";

const NOTE = "Lantern and Dawn share “patient guidance”. A local parallel, not a message sent to Solace.";
const QUESTION = "Would a clarifier help distinguish these two possibilities?";

test("quiet note rows show the distinction and keep the button names", { timeout: 120000 }, async () => {
  const root = new URL("../", import.meta.url).pathname;
  let server = null;
  let browser = null;
  const requests = [];
  const errors = [];
  try {
    server = await createServer({
      root,
      configFile: new URL("../vite.config.ts", import.meta.url).pathname,
      server: { host: "127.0.0.1", port: 8114, strictPort: true, cors: true },
    });
    server.middlewares.stack.unshift({
      route: "",
      handle(req, res, next) {
        const path = req.url?.split("?")[0] ?? "";
        if (path !== "/__quiet-note.html") return next();
        res.setHeader("content-type", "text/html; charset=utf-8");
        res.end(`<!doctype html><html><head>
          <script type="module">
            import RefreshRuntime from "/@react-refresh";
            RefreshRuntime.injectIntoGlobalHook(window);
            window.$RefreshReg$ = () => {};
            window.$RefreshSig$ = () => (type) => type;
            window.__vite_plugin_react_preamble_installed__ = true;
          </script>
        </head><body><div id="root"></div><script type="module" src="/scripts/quiet-note-fixture.tsx"></script></body></html>`);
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
    await page.goto("http://127.0.0.1:8114/__quiet-note.html", { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.locator("[data-component='fixture-quiet-note-rows']").waitFor();
    const quiet = page.locator("[data-solace-quiet]");
    const text = await quiet.evaluate((node) => node.textContent ?? "");
    assert.match(text, /Noticed\./);
    assert.match(text, /Suggested question\./);
    assert.equal(text.includes(NOTE), true);
    assert.equal(text.includes(QUESTION), true);
    const paragraphs = quiet.locator("p");
    assert.equal(await paragraphs.nth(0).getAttribute("aria-label"), null);
    assert.equal(await paragraphs.nth(1).getAttribute("aria-label"), null);
    const ask = page.getByRole("button", { name: "Ask", exact: true });
    const dismiss = page.getByRole("button", { name: "Dismiss", exact: true });
    const use = page.getByRole("button", { name: "Use this question", exact: true });
    assert.equal(await ask.getAttribute("aria-label"), null);
    assert.equal(await dismiss.getAttribute("aria-label"), null);
    assert.equal(await use.getAttribute("aria-label"), null);
    assert.equal(await page.locator("#solace-notice-context").innerText(), "This did not change the table.");
    assert.equal(await page.locator("#solace-suggest-context").innerText(), "Optional and not applied. It only fills the draft.");
    assert.equal(await ask.getAttribute("aria-describedby"), "solace-notice-context");
    assert.equal(await use.getAttribute("aria-describedby"), "solace-suggest-context");
    await ask.click();
    assert.equal(await page.locator("[data-draft]").innerText(), NOTE);
    assert.equal(await page.locator("[data-moves]").innerText(), "0");
    await use.click();
    assert.equal(await page.locator("[data-draft]").innerText(), QUESTION);
    assert.equal(await page.locator("[data-moves]").innerText(), "0");
    await dismiss.click();
    const afterDismiss = await quiet.evaluate((node) => node.textContent ?? "");
    assert.equal(afterDismiss.includes("Noticed."), false);
    assert.equal(afterDismiss.includes(QUESTION), true);
    assert.equal(await page.locator("[data-moves]").innerText(), "0");
    await page.locator("#table-deliver").click();
    assert.equal(await page.locator("[data-moves]").innerText(), "1");
    await page.getByRole("button", { name: "Hide notes" }).click();
    assert.equal(await page.locator("[data-solace-quiet]").count(), 0);
    assert.deepEqual(requests, []);
    assert.equal(errors.length, 0, errors.join(" | "));
  } finally {
    await browser?.close();
    await server?.close();
  }
});
