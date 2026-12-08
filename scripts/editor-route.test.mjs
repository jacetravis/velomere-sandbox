/**
 * Real local app, disposable browser. Not a signed-in account and not a device.
 * External model hosts are blocked. The app's own local server is allowed.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import test from "node:test";
import { chromium } from "playwright";

const PORT = 8126;
const root = new URL("../", import.meta.url).pathname;

function startApp() {
  return spawn("node", ["scripts/with-app-env.mjs", "vite", "dev", "--host", "127.0.0.1", "--port", String(PORT)], {
    cwd: root,
    env: { ...process.env, PATH: `${root}node_modules/.bin:${process.env.PATH}`, DATABASE_URL: "" },
    stdio: "ignore",
  });
}

test("the local app opens the table, saves a layout, and keeps a pause", { timeout: 180000 }, async () => {
  const child = startApp();
  let browser = null;
  const ai = [];
  const errors = [];
  try {
    const ready = await new Promise((resolve) => {
      const started = Date.now();
      const tick = async () => {
        if (Date.now() - started > 40000) return resolve(false);
        try {
          const response = await fetch(`http://127.0.0.1:${PORT}/`);
          if (response.ok) return resolve(true);
        } catch {
          /* the server is still starting */
        }
        setTimeout(tick, 400);
      };
      tick();
    });
    assert.equal(ready, true);
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.on("pageerror", (err) => errors.push(err.message));
    await page.route("**/*", (route) => {
      const url = route.request().url();
      if (/x\.ai|api\.openai|anthropic|generativelanguage/.test(url)) {
        ai.push(url);
        return route.abort();
      }
      return route.continue();
    });
    await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.getByRole("button", { name: "Cut the deck" }).waitFor({ timeout: 30000 });
    const opened = await page.locator("body").innerText();
    assert.equal(opened.includes("Continue with"), false);
    assert.equal(page.url().includes("/solace"), false);
    const pile = page.getByRole("button", { name: /Draw pile, 78 cards/ });
    await pile.scrollIntoViewIfNeeded();
    await pile.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "View Current Description" }).waitFor({ timeout: 15000 });
    await page.getByRole("button", { name: "View Current Description" }).click();
    await page.getByRole("button", { name: "Open a private margin" }).waitFor({ timeout: 10000 });
    await page.getByRole("button", { name: "Open a private margin" }).click();
    await page.getByLabel("Your margin").fill("a lantern on the table");
    await page.getByRole("button", { name: "Save margin" }).click();
    await page.goto(`http://127.0.0.1:${PORT}/deck/spreads/new/edit`, { waitUntil: "domcontentloaded" });
    await page.getByText("Place the positions first").waitFor({ timeout: 20000 });
    assert.equal(await page.locator("#pos-x").getAttribute("min"), "0.08");
    assert.equal(await page.locator("#pos-x").getAttribute("max"), "0.92");
    await page.getByRole("button", { name: "Move right" }).click();
    assert.equal(await page.locator("[data-layout-name='Position 1']").getAttribute("data-layout-x"), "0.54");
    await page.locator("#spread-name").fill("Harbor layout");
    await page.getByRole("button", { name: "Save" }).click();
    await page.waitForURL((url) => !url.pathname.endsWith("/new/edit"), { timeout: 20000 });
    assert.equal(await page.getByText("Place the positions first").count(), 0);
    assert.equal(await page.getByRole("button", { name: "Undo" }).isDisabled(), true);
    assert.equal(await page.locator("#pos-x").getAttribute("min"), "0");
    assert.equal(await page.locator("#pos-x").getAttribute("max"), "1");
    await page.locator("#pos-x").fill("0");
    await page.locator("#pos-x").blur();
    assert.equal(await page.locator("#pos-x").inputValue(), "0");
    await page.getByRole("button", { name: "Add position" }).click();
    const added = await page.locator("[data-layout-name='Position 2']");
    assert.equal(await added.getAttribute("data-layout-x"), "0.5");
    assert.equal(await added.getAttribute("data-layout-y"), "0.5");
    await page.locator("#spread-name").fill("Harbor layout dirty");
    await page.getByRole("link", { name: "Cancel" }).click();
    await page.getByText("Save these spread edits before leaving?").waitFor();
    await page.getByRole("button", { name: "Stay" }).click();
    assert.equal(await page.locator("#spread-name").inputValue(), "Harbor layout dirty");
    await page.getByRole("link", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "Discard" }).click();
    await page.waitForURL((url) => !url.pathname.endsWith("/edit"), { timeout: 20000 });
    const left = await page.locator("body").innerText();
    assert.equal(left.includes("Harbor layout dirty"), false);
    await page.goto(`http://127.0.0.1:${PORT}/deck/spreads`, { waitUntil: "domcontentloaded" });
    await page.getByRole("checkbox", { name: "Make Harbor layout the active spread" }).waitFor({ timeout: 20000 });
    const library = await page.locator("body").innerText();
    assert.equal(library.includes("Harbor layout"), true);
    assert.equal(library.includes("Harbor layout dirty"), false);
    await page.getByRole("checkbox", { name: "Make Harbor layout the active spread" }).check();
    await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: "domcontentloaded" });
    await page.getByText("Harbor layout").first().waitFor({ timeout: 30000 });
    await page.getByRole("button", { name: "Pause this reading" }).click();
    await page.getByLabel("Carry-away question, optional").fill("What stays");
    await page.getByRole("button", { name: "Save pause" }).click();
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Saved snapshots" }).waitFor({ timeout: 30000 });
    await page.getByRole("button", { name: "Saved snapshots" }).click();
    assert.match(await page.locator("[data-reading-pause='list']").innerText(), /What stays/);
    await page.getByRole("button", { name: "View Current Description" }).click();
    await page.getByRole("button", { name: "Open a private margin" }).click();
    assert.match(await page.locator("[data-saved-margin]").innerText(), /a lantern on the table/);
    assert.deepEqual(ai, []);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    child.kill("SIGTERM");
  }
});
