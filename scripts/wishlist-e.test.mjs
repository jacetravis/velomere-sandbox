/**
 * Mounted fixture only. Synthetic geometry, comparison, and edge. Not a signed-in table.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";
import { createServer } from "vite";

test("geometry marks, separate decks, and an optional edge stay local", { timeout: 120000 }, async () => {
  const root = new URL("../", import.meta.url).pathname;
  let server = null;
  let browser = null;
  const requests = [];
  const errors = [];
  try {
    server = await createServer({
      root,
      configFile: new URL("../vite.config.ts", import.meta.url).pathname,
      server: { host: "127.0.0.1", port: 8127, strictPort: true, cors: true },
    });
    server.middlewares.stack.unshift({
      route: "",
      handle(req, res, next) {
        const path = req.url?.split("?")[0] ?? "";
        if (path !== "/__wishlist-e.html") return next();
        res.setHeader("content-type", "text/html; charset=utf-8");
        res.end(`<!doctype html><html><head>
          <script type="module">
            import RefreshRuntime from "/@react-refresh";
            RefreshRuntime.injectIntoGlobalHook(window);
            window.$RefreshReg$ = () => {};
            window.$RefreshSig$ = () => (type) => type;
            window.__vite_plugin_react_preamble_installed__ = true;
          </script>
        </head><body><div id="root"></div><script type="module" src="/scripts/wishlist-e-fixture.tsx"></script></body></html>`);
      },
    });
    await server.listen();
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.emulateMedia({ reducedMotion: "reduce" });
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("request", (request) => {
      const url = request.url();
      if (/x\.ai|openai|anthropic|generativelanguage/i.test(url) || request.method() !== "GET") requests.push(`${request.method()} ${url}`);
    });
    await page.goto("http://127.0.0.1:8127/__wishlist-e.html", { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.locator("[data-component='fixture-wishlist-e']").waitFor();
    const geometry = await page.locator("[data-geometry-json]").innerText();
    const art = await page.locator("[data-geometry-art='kept']").getAttribute("src");
    const line = page.getByRole("button", { name: "Line branch-0" });
    await line.focus();
    await page.keyboard.press("Enter");
    assert.equal(await line.getAttribute("aria-pressed"), "true");
    assert.match(await page.locator("body").innerText(), /Documented role: spine\./);
    await page.getByRole("button", { name: "Line host" }).click();
    assert.match(await page.locator("body").innerText(), /A documented role is not available for this mark/);
    await page.getByRole("button", { name: "Junction host-join" }).click();
    assert.match(await page.locator("body").innerText(), /Documented role: shared\./);
    await page.getByRole("button", { name: "Junction stem" }).click();
    assert.match(await page.locator("body").innerText(), /A documented role is not available for this mark/);
    assert.match(await page.locator("body").innerText(), /Feature roles are unavailable for this geometry/);
    assert.equal(await page.locator("[data-geometry-json]").innerText(), geometry);
    assert.equal(await page.locator("[data-geometry-art='kept']").getAttribute("src"), art);

    await page.getByRole("button", { name: "Compare two cards" }).click();
    await page.locator("#compare-deck").selectOption("1");
    await page.locator("[data-loaded-deck='1'][data-loaded='1:10']").waitFor();
    await page.locator("#compare-card").selectOption("10");
    assert.match(await page.locator("body").innerText(), /Choose a different card/);
    await page.locator("#compare-deck").selectOption("2");
    await page.locator("[data-loaded-deck='2'][data-loaded='2:10']").waitFor();
    await page.locator("#compare-card").selectOption("10");
    const columns = page.locator("section");
    assert.equal(await columns.count(), 2);
    assert.match(await columns.nth(0).innerText(), /Deck 1 · Glass/);
    assert.match(await columns.nth(0).innerText(), /hope in glass/);
    assert.match(await columns.nth(1).innerText(), /Deck 2 · Copper/);
    assert.match(await columns.nth(1).innerText(), /hope in copper/);
    assert.equal((await columns.nth(0).innerText()).includes("hope in copper"), false);
    await page.locator("#compare-deck").selectOption("3");
    await page.locator("[data-loaded-deck='3'][data-loaded='']").waitFor();
    assert.equal(await page.locator("#compare-card option").count(), 1);

    const order = await page.locator("[data-table-order]").getAttribute("data-table-order");
    assert.equal(order, "1:10:up");
    const mark = page.getByRole("button", { name: "Mark the matching card" });
    await mark.focus();
    await page.keyboard.press("Enter");
    const outlined = page.locator("[data-reference-edge='true']");
    assert.equal(await outlined.count(), 1);
    assert.equal(await outlined.getAttribute("data-face"), "up");
    assert.match(await outlined.getAttribute("style") ?? "", /box-shadow:[^;]*2px/i);
    assert.equal((await outlined.getAttribute("style") ?? "").includes("transition"), false);
    assert.match(await page.locator("[data-edge-note]").innerText(), /The matching face-up card is outlined/);
    assert.equal(await page.evaluate(() => document.activeElement?.textContent ?? ""), "Hide the matching edge");
    assert.equal(await page.locator("[data-table-order]").getAttribute("data-table-order"), order);
    await page.getByRole("button", { name: "Hide the matching edge" }).click();
    assert.equal(await page.locator("[data-reference-edge='true']").count(), 0);
    assert.equal(await page.locator("[data-edge-note]").count(), 0);
    assert.equal(await page.getByRole("button", { name: "Mark the matching card" }).getAttribute("aria-pressed"), "false");
    assert.equal(await page.locator("[data-table-order]").getAttribute("data-table-order"), "1:10:up");
    await page.getByRole("button", { name: "Mark the matching card" }).click();
    const cue = async () => ({
      note: await page.locator("[data-edge-note]").innerText(),
      published: await page.locator("[data-table-order]").getAttribute("data-table-order"),
      status: await page.locator("[data-edge-status]").getAttribute("data-edge-status"),
      outlined: await page.locator("[data-reference-edge='true']").count(),
      pressed: await page.getByRole("button", { name: "Hide the matching edge" }).getAttribute("aria-pressed"),
    });
    await page.getByRole("button", { name: "Show a concealed card" }).click();
    const concealed = await cue();
    assert.equal(concealed.published, "9:4:up");
    assert.equal(String(concealed.published).includes("1:10"), false);
    assert.equal(await page.getByRole("button", { name: "Face down" }).count(), 0);
    await page.getByRole("button", { name: "Show a different deck" }).click();
    const absent = await cue();
    assert.deepEqual(concealed, absent);
    assert.match(concealed.note, /stays beside the table/);
    assert.equal(concealed.note.includes("face down"), false);
    assert.equal(concealed.note.includes("sealed"), false);
    await page.getByRole("button", { name: "Show two face-up matches" }).click();
    assert.equal(await page.locator("[data-reference-edge='true']").count(), 0);
    assert.match(await page.locator("[data-edge-note]").innerText(), /None is outlined/);
    assert.equal(await page.locator("[data-table-card]").count(), 2);
    assert.equal(await page.locator("[data-table-order]").getAttribute("data-table-order"), "1:10:up,1:10:up");
    await page.getByRole("button", { name: "Clear the reference" }).click();
    assert.equal(await page.getByRole("button", { name: /Mark the matching card|Hide the matching edge/ }).count(), 0);
    assert.equal(await page.locator("[data-table-order]").getAttribute("data-table-order"), "");
    assert.equal(await page.locator("[data-edge-status]").getAttribute("data-edge-status"), "off");
    assert.equal(await page.locator("[data-reference-edge='true']").count(), 0);
    assert.equal(await page.locator("[data-edge-note]").count(), 0);
    assert.deepEqual(requests, []);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    await server?.close();
  }
});
