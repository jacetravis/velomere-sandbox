import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import test from "node:test";
import { createServer, type ViteDevServer } from "vite";
import { chromium, type Browser } from "playwright";

declare global {
  interface Window {
    __geometryCalls: number[];
    __geometryTrace: string[];
    __resolveGeometry: (id: number, row: {
      available: boolean;
      geometryUrl?: string | null;
      artRole?: string | null;
      artLabel?: string | null;
      sceneHash?: string | null;
      joins?: number | null;
    }) => void;
  }
}
import { boundGeometry, geometryView } from "./geometry-view.ts";

const COMPANION = "data:image/svg+xml,companion";
const GEOMETRY = "data:image/svg+xml,geometry";

test("geometry stays a distinct preserved file and does not relabel an ordinary picture", () => {
  const both = geometryView({ cardImage: COMPANION, geometryUrl: GEOMETRY, artRole: "companion" });
  assert.equal(both.source, "card");
  assert.equal(both.label, "Companion artwork");
  assert.equal(both.control, "Show Original Geometry");
  assert.equal(both.geometrySrc, null);
  const open = geometryView({ cardImage: COMPANION, geometryUrl: GEOMETRY, artRole: "companion", showing: "geometry" });
  assert.equal(open.source, "geometry");
  assert.equal(open.label, "Original geometry");
  assert.equal(open.geometrySrc, GEOMETRY);
  const same = geometryView({ cardImage: COMPANION, geometryUrl: COMPANION, artRole: "companion", showing: "geometry" });
  assert.equal(same.toggle, false);
  assert.equal(same.source, "card");
  assert.equal(same.geometrySrc, null);
  assert.match(same.note ?? "", /not kept/);
  const only = geometryView({ cardImage: GEOMETRY, geometryUrl: GEOMETRY, artRole: "geometry", showing: "geometry" });
  assert.equal(only.toggle, false);
  assert.equal(only.label, null);
  assert.equal(only.note, null);
  const missing = geometryView({ cardImage: COMPANION, geometryUrl: null, artRole: "legacy" });
  assert.equal(missing.toggle, false);
  assert.equal(missing.label, null);
  assert.match(missing.note ?? "", /not kept/);
  const imported = geometryView({ cardImage: COMPANION, geometryUrl: GEOMETRY, artRole: null, showing: "geometry" });
  assert.equal(imported.toggle, false);
  assert.equal(imported.label, null);
  assert.equal(imported.note, null);
  assert.equal(imported.source, "card");
  const failed = geometryView({ cardImage: COMPANION, geometryUrl: GEOMETRY, artRole: "companion", showing: "geometry", failed: true });
  assert.equal(failed.source, "none");
  assert.equal(failed.geometrySrc, null);
  assert.match(failed.note ?? "", /could not be opened/);
  assert.equal(failed.control, "Return to Artwork");
  const kept = { cardId: 22, geometryUrl: GEOMETRY };
  assert.equal(boundGeometry(22, kept), kept);
  assert.equal(boundGeometry(11, kept), null);
  assert.equal(boundGeometry(null, kept), null);
  const source = readFileSync(new URL("./geometry-view.ts", import.meta.url), "utf8");
  assert.equal(source.includes("localStorage"), false);
  assert.equal(source.includes("fetch("), false);
  assert.equal(source.includes("indexedDB"), false);
});

test("a narrow zoom can show the preserved geometry from the keyboard without writing", { timeout: 180000 }, async () => {
  const root = new URL("../../../", import.meta.url).pathname;
  const previewBefore = await portCode(8080);
  let server: ViteDevServer | null = null;
  let browser: Browser | null = null;
  const errors: string[] = [];
  const requests: string[] = [];
  try {
    server = await createServer({
      root,
      configFile: new URL("../../../vite.config.ts", import.meta.url).pathname,
      server: { host: "127.0.0.1", port: 8102, strictPort: true, cors: true },
    });
    if (server.config.server.port !== 8102) throw new Error(`refusing to listen on port ${server.config.server.port}`);
    server.middlewares.stack.unshift({
      route: "",
      handle(req: { url?: string }, res: { setHeader: (name: string, value: string) => void; end: (body: string) => void }, next: () => void) {
        const path = req.url?.split("?")[0];
        if (path !== "/__geometry-view.html") return next();
        res.setHeader("content-type", "text/html; charset=utf-8");
        res.setHeader("cache-control", "no-store");
        res.end(fixtureHtml());
      },
    });
    await server.listen();
    const address = server.httpServer?.address();
    const bound = typeof address === "object" && address ? address.port : 0;
    if (bound !== 8102) throw new Error(`isolated vite bound ${bound}, not 8102`);
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("request", (req) => requests.push(req.url()));
    await page.goto("http://127.0.0.1:8102/__geometry-view.html", { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForSelector("[data-geometry-fixture=synthetic]", { timeout: 20000 });
    const both = page.locator("[data-case=both]");
    assert.equal(await both.getAttribute("data-card-id"), "9");
    assert.equal(await both.getAttribute("data-facing"), "reversed");
    assert.match(await both.innerText(), /Companion artwork/);
    assert.match(await both.innerText(), /Show Original Geometry/);
    assert.equal(await both.locator("img").getAttribute("data-geometry-source"), "card");
    const missing = await page.locator("[data-case=missing]").innerText();
    assert.match(missing, /not kept/);
    assert.equal(missing.includes("Show Original Geometry"), false);
    assert.equal(missing.includes("Companion artwork"), false);
    const imported = await page.locator("[data-case=imported]").innerText();
    assert.equal(imported.includes("Original geometry"), false);
    assert.equal(imported.includes("Show Original Geometry"), false);
    assert.equal(imported.includes("Companion artwork"), false);
    await page.waitForFunction(() => document.querySelector("[data-case=failed] [data-geometry-source]")?.getAttribute("data-geometry-source") === "none");
    const failed = await page.locator("[data-case=failed]").innerText();
    assert.match(failed, /could not be opened/);
    assert.equal(await page.locator("[data-case=failed] img").count(), 0);
    const toggle = both.getByRole("button", { name: "Show Original Geometry" });
    const box = await toggle.boundingBox();
    assert.ok(box && box.width > 0 && box.x >= 0 && box.x + box.width <= 320);
    await toggle.focus();
    await page.keyboard.press("Enter");
    assert.equal(await both.locator("img").getAttribute("data-geometry-source"), "geometry");
    assert.match(await both.locator("img").getAttribute("src") ?? "", /abcdef/);
    assert.equal((await both.locator("img").getAttribute("src") ?? "").includes("123456"), false);
    assert.equal(await both.getAttribute("data-card-id"), "9");
    assert.equal(await both.getAttribute("data-facing"), "reversed");
    await both.getByRole("button", { name: "Return to Artwork" }).focus();
    await page.keyboard.press("Enter");
    assert.equal(await both.locator("img").getAttribute("data-geometry-source"), "card");
    await page.getByRole("button", { name: "Open zoom" }).focus();
    await page.keyboard.press("Enter");
    const overlay = page.locator("div.fixed");
    const order = await overlay.locator("button, input").evaluateAll((nodes) =>
      nodes.map((node) => node.textContent?.trim() || node.getAttribute("aria-label")),
    );
    assert.deepEqual(order, ["Close", "Show Original Geometry", "Zoom"]);
    await overlay.getByRole("button", { name: "Close" }).focus();
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => ({
      text: document.activeElement?.textContent?.trim() ?? "",
      inZoom: Boolean(document.activeElement?.closest(".fixed")),
    }));
    assert.deepEqual(focused, { text: "Show Original Geometry", inZoom: true });
    await page.keyboard.press("Enter");
    const zoomed = overlay.locator("[data-geometry-source=geometry]");
    assert.match(await zoomed.getAttribute("src") ?? "", /abcdef/);
    assert.match(await zoomed.getAttribute("style") ?? "", /rotate\(180deg\)/);
    await overlay.getByRole("button", { name: "Close" }).focus();
    await page.keyboard.press("Enter");
    await page.waitForSelector("div.fixed", { state: "detached" });
    assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), "Show Original Geometry");
    assert.equal(await page.evaluate(() => localStorage.length), 0);
    assert.equal(requests.some((url) => url.includes("/encounters/") || url.includes("example.invalid")), false);
    assert.equal(errors.length, 0, errors.join(" | "));
  } finally {
    await browser?.close();
    await server?.close();
  }
  assert.equal(await portCode(8102), 0);
  assert.equal(await portCode(8080), previewBefore);
});

test("deck geometry stays on the selected card through cache, late replies, zoom, and focus", { timeout: 180000 }, async () => {
  const root = new URL("../../../", import.meta.url).pathname;
  const previewBefore = await portCode(8080);
  const deck = readFileSync(new URL("../../components/deck-page.tsx", import.meta.url), "utf8");
  assert.equal(deck.includes("useDeckCardGeometry"), true);
  assert.equal(deck.includes("setGeometryMeta"), false);
  assert.equal(deck.includes("querySelector"), false);
  const zoom = readFileSync(new URL("../../components/art-zoom.tsx", import.meta.url), "utf8");
  assert.equal(zoom.includes("data-geometry-return"), false);
  assert.equal(zoom.includes("querySelector"), false);
  let server: ViteDevServer | null = null;
  let browser: Browser | null = null;
  const errors: string[] = [];
  try {
    server = await createServer({
      root,
      configFile: new URL("../../../vite.config.ts", import.meta.url).pathname,
      server: { host: "127.0.0.1", port: 8103, strictPort: true, cors: true },
    });
    if (server.config.server.port !== 8103) throw new Error(`refusing to listen on port ${server.config.server.port}`);
    server.middlewares.stack.unshift({
      route: "",
      handle(req: { url?: string }, res: { setHeader: (name: string, value: string) => void; end: (body: string) => void }, next: () => void) {
        const path = req.url?.split("?")[0];
        if (path !== "/__deck-geometry.html") return next();
        res.setHeader("content-type", "text/html; charset=utf-8");
        res.setHeader("cache-control", "no-store");
        res.end(wiringHtml());
      },
    });
    await server.listen();
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 320, height: 700 } });
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto("http://127.0.0.1:8103/__deck-geometry.html", { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForSelector("[data-deck-geometry=wired]", { timeout: 20000 });
    const row = (id: "a" | "b") => ({
      available: true,
      geometryUrl: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" id="geometry-${id}" width="20" height="30"><rect width="20" height="30" fill="#abcdef"/></svg>`)}`,
      artRole: "companion",
      artLabel: "Companion artwork",
      sceneHash: id === "a" ? "scene-a-1234567890" : "scene-b-1234567890",
      joins: id === "a" ? 3 : 5,
    });
    await page.waitForFunction(() => window.__geometryCalls.includes(11));
    await page.getByRole("button", { name: "Select B" }).click();
    await page.waitForFunction(() => window.__geometryCalls.includes(22));
    await page.evaluate(() => {
      window.__geometryTrace = [];
    });
    await page.evaluate((payload) => window.__resolveGeometry(11, payload), row("a"));
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 50)));
    const late = await page.evaluate(() => window.__geometryTrace.slice());
    assert.equal(late.some((line) => line.startsWith("22|") && line.includes("geometry-a")), false);
    assert.match(await page.locator("main img").getAttribute("src") ?? "", /card-b/);
    assert.equal(await page.evaluate(() => document.body.innerHTML.includes("geometry-a")), false);
    await page.evaluate((payload) => window.__resolveGeometry(22, payload), row("b"));
    await page.getByRole("button", { name: "Show Original Geometry" }).waitFor();
    assert.match(await page.locator("main").innerText(), /Explain Symbols/);
    assert.match(await page.locator("main img").getAttribute("src") ?? "", /card-b/);
    await page.getByRole("button", { name: "Select A" }).click();
    await page.waitForFunction(() => {
      const calls = window.__geometryCalls.filter((id) => id === 11).length;
      return document.body.innerText.includes("Show Original Geometry") || calls > 1;
    });
    if ((await page.evaluate(() => window.__geometryCalls.filter((id) => id === 11).length)) > 1) {
      await page.evaluate((payload) => window.__resolveGeometry(11, payload), row("a"));
    }
    await page.getByRole("button", { name: "Show Original Geometry" }).waitFor();
    await page.getByRole("button", { name: "Show Original Geometry" }).focus();
    await page.keyboard.press("Enter");
    assert.match(await page.locator("main img").getAttribute("src") ?? "", /geometry-a/);
    assert.match(await page.locator("main").innerText(), /Scene scene-a-12345678/);
    assert.match(await page.locator("main").innerText(), /Joins 3/);
    const callsBefore = await page.evaluate(() => window.__geometryCalls.filter((id) => id === 22).length);
    await page.evaluate(() => {
      window.__geometryTrace = [];
    });
    await page.getByRole("button", { name: "Select B" }).click();
    const cached = await page.evaluate(() => window.__geometryTrace.slice());
    assert.equal(cached.length > 0, true);
    assert.equal(cached.some((line) => line.includes("geometry-a")), false);
    assert.equal(cached.some((line) => line.startsWith("22|") && line.includes("card-b")), true);
    assert.match(await page.locator("main img").getAttribute("src") ?? "", /card-b/);
    assert.equal(await page.getByRole("button", { name: "Show Original Geometry" }).count(), 1);
    assert.equal(await page.evaluate(() => window.__geometryCalls.filter((id) => id === 22).length), callsBefore);
    await page.getByRole("button", { name: "Select A" }).click();
    await page.getByRole("button", { name: "Show Original Geometry" }).press("Enter");
    await page.getByRole("button", { name: "Open bound zoom" }).press("Enter");
    const overlay = page.locator("[data-art-zoom]");
    await overlay.waitFor();
    assert.match(await overlay.locator("img").getAttribute("src") ?? "", /geometry-a/);
    await page.evaluate(() => {
      const button = [...document.querySelectorAll("button")].find((item) => item.textContent === "Select B");
      button?.click();
    });
    assert.match(await overlay.locator("img").getAttribute("src") ?? "", /card-b/);
    assert.equal(((await overlay.locator("img").getAttribute("src")) ?? "").includes("geometry-a"), false);
    assert.equal(await page.locator("[data-selected]").getAttribute("data-selected"), "22");
    await overlay.getByRole("button", { name: "Close" }).press("Enter");
    await page.waitForSelector("[data-art-zoom]", { state: "detached" });
    assert.equal((await page.evaluate(() => document.activeElement?.textContent?.trim()))?.includes("Show Original Geometry"), true);
    await page.getByRole("button", { name: "Decoy return" }).focus();
    await page.getByRole("button", { name: "Open free zoom" }).press("Enter");
    await page.locator("[data-art-zoom]").getByRole("button", { name: "Close" }).press("Enter");
    await page.waitForSelector("[data-art-zoom]", { state: "detached" });
    const afterFree = await page.evaluate(() => {
      const active = document.activeElement;
      const text = active?.childElementCount ? "" : (active?.textContent?.trim() ?? "");
      return {
        decoy: active?.getAttribute("data-geometry-return") != null,
        geometry: text === "Show Original Geometry" || text === "Return to Artwork",
      };
    });
    assert.deepEqual(afterFree, { decoy: false, geometry: false });
    assert.equal(errors.length, 0, errors.join(" | "));
  } finally {
    await browser?.close();
    await server?.close();
  }
  assert.equal(await portCode(8103), 0);
  assert.equal(await portCode(8080), previewBefore);
});

test("the geometry fixture is not in the production build", { timeout: 180000 }, async () => {
  const root = new URL("../../../", import.meta.url).pathname;
  const out = join(tmpdir(), `geometry-view-build-${process.pid}`);
  const vercel = join(root, ".vercel");
  const hadVercel = existsSync(vercel);
  rmSync(out, { recursive: true, force: true });
  try {
    await viteBuild(root, out);
    const staticDir = join(vercel, "output");
    assert.equal(existsSync(staticDir), true, "production output was not written to .vercel/output");
    const files = walk(staticDir);
    if (existsSync(out)) files.push(...walk(out));
    assert.equal(files.some((file) => file.endsWith("geometry-view.html")), false);
    assert.equal(files.some((file) => file.includes("geometry-view-mount")), false);
    for (const file of files) {
      if (!/\.(html|js|mjs|css|txt|json)$/.test(file)) continue;
      const text = readFileSync(file, "utf8");
      assert.equal(text.includes("__geometry-view"), false, file);
      assert.equal(text.includes("__deck-geometry"), false, file);
      assert.equal(text.includes("Synthetic Lantern"), false, file);
      assert.equal(text.includes("deck-geometry-wiring"), false, file);
      assert.equal(text.includes("localStorage.clear"), false, file);
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
    if (!hadVercel) rmSync(vercel, { recursive: true, force: true });
  }
});

function wiringHtml() {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Deck geometry</title>
  <script type="module">
    import RefreshRuntime from "/@react-refresh";
    RefreshRuntime.injectIntoGlobalHook(window);
    window.$RefreshReg$ = () => {};
    window.$RefreshSig$ = () => (type) => type;
    window.__vite_plugin_react_preamble_installed__ = true;
  </script>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/scripts/deck-geometry-wiring.tsx"></script>
</body>
</html>`;
  assert.equal(html.includes("localStorage.clear"), false);
  return html;
}

function fixtureHtml() {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Geometry view</title>
  <script type="module">
    import RefreshRuntime from "/@react-refresh";
    RefreshRuntime.injectIntoGlobalHook(window);
    window.$RefreshReg$ = () => {};
    window.$RefreshSig$ = () => (type) => type;
    window.__vite_plugin_react_preamble_installed__ = true;
  </script>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/scripts/geometry-view-mount.tsx"></script>
</body>
</html>`;
  assert.equal(html.includes("localStorage.clear"), false);
  return html;
}

function portCode(port: number) {
  return fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(2000) })
    .then((res) => res.status)
    .catch(() => 0);
}

function walk(dir: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) found.push(...walk(path));
    else found.push(path);
  }
  return found;
}

function viteBuild(root: string, outDir: string) {
  const env = { ...process.env };
  try {
    const raw = JSON.parse(readFileSync(join(root, ".grok/app-env.json"), "utf8")) as Record<string, unknown>;
    for (const [key, value] of Object.entries(raw)) {
      if (key.startsWith("VITE_") && typeof value === "string" && env[key] == null) env[key] = value;
    }
  } catch {
    // A missing workspace env file leaves Vite's own defaults.
  }
  return new Promise<void>((resolve, reject) => {
    const child = spawn("npx", ["vite", "build", "--outDir", outDir, "--emptyOutDir"], {
      cwd: root,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let log = "";
    child.stdout?.on("data", (chunk) => {
      log += chunk;
    });
    child.stderr?.on("data", (chunk) => {
      log += chunk;
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`vite build exited ${code}\n${log.slice(-4000)}`));
    });
  });
}
