import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { chromium } from "playwright";
import { createServer } from "vite";

test("deck browsing has no thumbnail variant and does not change detail or the table", () => {
  const list = readFileSync(new URL("../src/components/deck-suits.tsx", import.meta.url), "utf8");
  const detail = readFileSync(new URL("../src/components/deck-page.tsx", import.meta.url), "utf8");
  const zoom = readFileSync(new URL("../src/components/art-zoom.tsx", import.meta.url), "utf8");
  const table = readFileSync(new URL("../src/components/reading-table.tsx", import.meta.url), "utf8");
  assert.match(list, /data-browse-state/);
  assert.match(list, /typeof IntersectionObserver === "undefined"/);
  assert.match(list, /outsideClip/);
  assert.equal(list.includes("loading=\"lazy\""), false);
  assert.equal(list.includes("createImageBitmap"), false);
  assert.equal(list.includes("canvas"), false);
  assert.match(detail, /src=\{cardImageSrc\(deckGeometry\.face\)\}/);
  assert.equal(detail.includes("data-browse-state"), false);
  assert.equal(zoom.includes("BrowseCardImage"), false);
  assert.equal(table.includes("BrowseCardImage"), false);
  assert.equal(list.includes("__browse-art"), false);
});

test("expanded deck list defers offscreen full art until that card is revealed", { timeout: 120000 }, async () => {
  const root = new URL("../", import.meta.url).pathname;
  let server = null;
  let browser = null;
  const requested = [];
  const errors = [];
  try {
    server = await createServer({
      root,
      configFile: new URL("../vite.config.ts", import.meta.url).pathname,
      server: { host: "127.0.0.1", port: 8106, strictPort: true, cors: true },
    });
    server.middlewares.stack.unshift({
      route: "",
      handle(req, res, next) {
        const path = req.url?.split("?")[0] ?? "";
        if (path.startsWith("/__browse-art/")) {
          requested.push(path);
          res.setHeader("content-type", "image/svg+xml");
          res.setHeader("cache-control", "no-store");
          res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="20" height="30"><rect width="20" height="30" fill="#abcdef"/></svg>`);
          return;
        }
        if (path !== "/__deck-browse.html") return next();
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
</head><body><div id="root"></div><script type="module" src="/scripts/deck-browse-mount.tsx"></script></body></html>`);
      },
    });
    await server.listen();
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 360, height: 420 } });
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("request", (request) => {
      if (request.method() !== "GET") requested.push(`${request.method()} ${request.url()}`);
    });
    await page.goto("http://127.0.0.1:8106/__deck-browse.html", { waitUntil: "networkidle", timeout: 60000 });
    await page.getByRole("button", { name: /Cups/ }).waitFor();
    assert.equal(requested.filter((path) => String(path).includes("/__browse-art/")).length, 0);
    await page.getByRole("button", { name: /Cups/ }).focus();
    await page.keyboard.press("Enter");
    await page.locator("[data-browse-state='full']").first().waitFor();
    const first = await page.evaluate(() => {
      const height = window.innerHeight;
      return [...document.querySelectorAll("[data-browse-card]")].map((node) => {
        const rect = node.getBoundingClientRect();
        return {
          id: node.getAttribute("data-browse-card"),
          state: node.getAttribute("data-browse-state"),
          src: node.querySelector("img")?.getAttribute("src") ?? null,
          visible: rect.bottom > 0 && rect.top < height,
          below: rect.top >= height,
        };
      });
    });
    const visible = first.filter((row) => row.visible);
    const below = first.filter((row) => row.below);
    assert.ok(visible.length > 0);
    assert.ok(below.length > 0, "expected at least one card fully below the viewport");
    for (const row of visible) {
      assert.equal(row.state, "full");
      assert.equal(row.src, `/__browse-art/${row.id}.svg`);
    }
    for (const row of below) {
      assert.equal(row.state, "deferred");
      assert.equal(row.src, null);
      assert.equal(requested.includes(`/__browse-art/${row.id}.svg`), false);
    }
    assert.equal(requested.includes("/__browse-art/101.svg"), false);
    const target = below[0];
    await page.locator(`[data-browse-card="${target.id}"]`).scrollIntoViewIfNeeded();
    await page.locator(`[data-browse-card="${target.id}"][data-browse-state="full"]`).waitFor();
    assert.equal(requested.includes(`/__browse-art/${target.id}.svg`), true);
    const stillHidden = await page.evaluate(() => {
      const height = window.innerHeight;
      return [...document.querySelectorAll("[data-browse-state='deferred']")]
        .filter((node) => node.getBoundingClientRect().top >= height)
        .map((node) => node.getAttribute("data-browse-card"));
    });
    assert.ok(stillHidden.length > 0);
    for (const id of stillHidden) assert.equal(requested.includes(`/__browse-art/${id}.svg`), false);
    await page.getByRole("button", { name: `Preview Cup ${target.id}` }).focus();
    await page.keyboard.press("Enter");
    await page.locator("[data-detail]").waitFor();
    assert.equal(await page.locator("[data-detail]").getAttribute("data-detail"), target.id);
    assert.equal(await page.locator("[data-detail]").getAttribute("src"), `/__browse-art/${target.id}.svg`);
    assert.equal(requested.includes("/__browse-art/101.svg"), false);
    assert.equal(requested.some((path) => String(path).startsWith("POST")), false);
    assert.equal(errors.length, 0, errors.join(" | "));
  } finally {
    await browser?.close();
    await server?.close();
  }
});

function browseHtml(dropObserver) {
  const drop = dropObserver ? "<script>delete window.IntersectionObserver;</script>" : "";
  return `<!doctype html>
<html><head>
  ${drop}
  <script type="module">
    import RefreshRuntime from "/@react-refresh";
    RefreshRuntime.injectIntoGlobalHook(window);
    window.$RefreshReg$ = () => {};
    window.$RefreshSig$ = () => (type) => type;
    window.__vite_plugin_react_preamble_installed__ = true;
  </script>
</head><body><div id="root"></div><script type="module" src="/scripts/deck-browse-mount.tsx"></script></body></html>`;
}

async function browsePage({ port, html, viewport }) {
  const root = new URL("../", import.meta.url).pathname;
  const requested = [];
  const errors = [];
  const server = await createServer({
    root,
    configFile: new URL("../vite.config.ts", import.meta.url).pathname,
    server: { host: "127.0.0.1", port, strictPort: true, cors: true },
  });
  server.middlewares.stack.unshift({
    route: "",
    handle(req, res, next) {
      const path = req.url?.split("?")[0] ?? "";
      if (path.startsWith("/__browse-art/")) {
        requested.push(path);
        res.setHeader("content-type", "image/svg+xml");
        res.setHeader("cache-control", "no-store");
        res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="20" height="30"><rect width="20" height="30" fill="#abcdef"/></svg>`);
        return;
      }
      if (path !== "/__deck-browse.html") return next();
      res.setHeader("content-type", "text/html; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      res.end(html);
    },
  });
  await server.listen();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport });
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("request", (request) => {
    if (request.method() !== "GET") requested.push(`${request.method()} ${request.url()}`);
  });
  return { server, browser, page, requested, errors };
}

test("without IntersectionObserver an offscreen row still has its exact image", { timeout: 120000 }, async () => {
  let opened = null;
  try {
    opened = await browsePage({
      port: 8107,
      html: browseHtml(true),
      viewport: { width: 360, height: 420 },
    });
    const { page, requested, errors } = opened;
    await page.goto("http://127.0.0.1:8107/__deck-browse.html", { waitUntil: "domcontentloaded", timeout: 60000 });
    assert.equal(await page.evaluate(() => typeof IntersectionObserver), "undefined");
    await page.getByRole("button", { name: /Cups/ }).focus();
    await page.keyboard.press("Enter");
    await page.locator("[data-browse-state='fallback']").first().waitFor();
    const rows = await page.evaluate(() => {
      const height = window.innerHeight;
      return [...document.querySelectorAll("[data-browse-card]")].map((node) => {
        const rect = node.getBoundingClientRect();
        const img = node.querySelector("img");
        return {
          id: node.getAttribute("data-browse-card"),
          state: node.getAttribute("data-browse-state"),
          src: img?.getAttribute("src") ?? null,
          loading: img?.getAttribute("loading") ?? null,
          below: rect.top >= height,
        };
      });
    });
    const below = rows.filter((row) => row.below);
    assert.ok(below.length > 0);
    const target = below[0];
    assert.equal(target.state, "fallback");
    assert.equal(target.src, `/__browse-art/${target.id}.svg`);
    assert.ok(target.loading === "lazy" || target.loading === "eager");
    await page.locator(`[data-browse-card="${target.id}"]`).scrollIntoViewIfNeeded();
    await page.waitForFunction((id) => performance.getEntriesByType("resource").some((entry) => entry.name.includes(`/__browse-art/${id}.svg`)), target.id);
    assert.equal(requested.includes(`/__browse-art/${target.id}.svg`), true);
    await page.getByRole("button", { name: `Preview Cup ${target.id}` }).focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("[data-detail]").getAttribute("src"), `/__browse-art/${target.id}.svg`);
    assert.equal(requested.includes("/__browse-art/101.svg"), false);
    assert.equal(errors.length, 0, errors.join(" | "));
  } finally {
    await opened?.browser?.close();
    await opened?.server?.close();
  }
});

test("a clipped scroll container does not use the window rect as visibility", { timeout: 120000 }, async () => {
  let opened = null;
  try {
    opened = await browsePage({
      port: 8108,
      html: browseHtml(false),
      viewport: { width: 360, height: 900 },
    });
    const { page, requested, errors } = opened;
    await page.goto("http://127.0.0.1:8108/__deck-browse.html?clip=1", { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.getByRole("button", { name: /Cups/ }).focus();
    await page.keyboard.press("Enter");
    await page.locator("[data-browse-card]").first().waitFor();
    const hidden = await page.evaluate(() => {
      const clip = document.querySelector("[data-clip]")?.getBoundingClientRect();
      const height = window.innerHeight;
      if (!clip) return [];
      return [...document.querySelectorAll("[data-browse-card]")].filter((node) => {
        const rect = node.getBoundingClientRect();
        return rect.top >= clip.bottom && rect.top < height;
      }).map((node) => ({
        id: node.getAttribute("data-browse-card"),
        state: node.getAttribute("data-browse-state"),
        src: node.querySelector("img")?.getAttribute("src") ?? null,
      }));
    });
    assert.ok(hidden.length > 0, "expected a card inside the window but outside the clip");
    const target = hidden[0];
    assert.equal(target.state, "deferred");
    assert.equal(target.src, null);
    assert.equal(requested.includes(`/__browse-art/${target.id}.svg`), false);
    await page.locator(`[data-browse-card="${target.id}"]`).scrollIntoViewIfNeeded();
    await page.locator(`[data-browse-card="${target.id}"][data-browse-state="full"]`).waitFor();
    assert.equal(requested.includes(`/__browse-art/${target.id}.svg`), true);
    assert.equal(await page.locator(`[data-browse-card="${target.id}"] img`).getAttribute("src"), `/__browse-art/${target.id}.svg`);
    assert.equal(errors.length, 0, errors.join(" | "));
  } finally {
    await opened?.browser?.close();
    await opened?.server?.close();
  }
});

