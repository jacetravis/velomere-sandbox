import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import test from "node:test";
import { createServer, type ViteDevServer } from "vite";
import { chromium, type Browser } from "playwright";
import { geometryView } from "./geometry-view.ts";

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
      assert.equal(text.includes("Synthetic Lantern"), false, file);
      assert.equal(text.includes("localStorage.clear"), false, file);
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
    if (!hadVercel) rmSync(vercel, { recursive: true, force: true });
  }
});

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
