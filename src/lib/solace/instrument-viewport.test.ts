/**
 * Synthetic dock fixture. It uses the real stylesheets and the live class names.
 * It does not mount Solace, and it does not measure the live bubble coordinates.
 * Pixel alignment and a physical device stay manual.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { chromium, type Page } from "playwright";

const css = `:root{--ease-smooth-out:cubic-bezier(0.22,1,0.36,1);--ease-keyboard-in:cubic-bezier(0.82,0,1,1);--ease-keyboard-on:cubic-bezier(0.12,0.8,0.2,1)}
` + readFileSync(new URL("../../styles.css", import.meta.url), "utf8")
  .replace('@import "tailwindcss";', "")
  .replace('@import "tw-animate-css";', "")
  .replace('@import "./instruments.css";', readFileSync(new URL("../../instruments.css", import.meta.url), "utf8"));

const NARROW = { width: 390, height: 844 };
const WIDE = { width: 1280, height: 800 };

function housing(instrument: "obsidian" | "folio") {
  if (instrument === "obsidian") {
    return `<div class="obsidian" aria-hidden="true"><span class="obsidian__wall obsidian__wall--left"></span><span class="obsidian__wall obsidian__wall--right"></span><div class="obsidian__body"><div class="obsidian__plane"></div><div class="obsidian__aperture"><span class="obsidian__core"></span></div><div class="obsidian__spill"></div><div class="obsidian__face"></div><div class="obsidian__socket"></div></div></div>`;
  }
  return `<div class="instrument instrument--folio" data-instrument="folio" aria-hidden="true"><span class="instrument__wall instrument__wall--left"></span><span class="instrument__wall instrument__wall--right"></span><div class="instrument__shell"><span class="instrument__body"></span><span class="instrument__shoulder"></span><span class="instrument__aperture"></span><span class="instrument__core"></span><span class="instrument__bed"></span><span class="instrument__seat"></span><span class="instrument__fold"></span></div></div>`;
}

function pageHtml(input: { instrument: "obsidian" | "folio"; open: boolean; width: number; height: number; speaking?: boolean }) {
  const dockHeight = Math.round(Math.min(input.height * 0.32, input.height - 72));
  const dockWidth = input.width < 720 ? input.width : Math.min(384, input.width - 24);
  const dockLeft = input.width < 720 ? 0 : input.width - 12 - dockWidth;
  const dockTop = input.width < 720 ? input.height - dockHeight : input.height - 12 - Math.min(544, input.height - 104);
  const room = input.instrument === "folio" ? ` data-collection="room" data-lens="room"` : "";
  const dock = input.open
    ? `<section class="solace-dock solace-dock--anchored" data-live="true" data-bar="${input.instrument}" data-edge="right" data-focus="table" data-locked="false"${input.instrument === "folio" ? ' data-collection="room"' : ""} style="left:${dockLeft}px;width:${dockWidth}px;top:${dockTop}px;height:${input.width < 720 ? dockHeight : Math.min(544, input.height - 104)}px;right:auto;bottom:auto">
        <div class="solace-dock__thread" style="flex:1"></div>
        <form class="solace-dock__composer">
          ${housing(input.instrument)}
          <div class="solace-dock__cradle" aria-hidden="true"></div>
          <div class="solace-dock__controls" style="display:flex;align-items:center;gap:8px;position:relative;z-index:1">
            <button type="button" data-hit="speak" aria-label="Speak">Speak</button>
            <textarea data-hit="chat" aria-label="Chat" style="flex:1;min-width:0;min-height:40px"></textarea>
            <button type="button" data-hit="send" aria-label="Send">Send</button>
          </div>
        </form>
      </section>
      <button type="button" class="solace-launcher" data-housing="${input.instrument}"${room} data-presence="${input.speaking ? "speaking" : "idle"}" data-hit="close" aria-label="Collapse Solace" style="transform:translate3d(${dockLeft + dockWidth - 56}px, ${dockTop + 8}px, 0)"></button>`
    : `<button type="button" class="solace-launcher" data-housing="${input.instrument}" data-hit="open" aria-label="Open Solace" style="transform:translate3d(${input.width - 56}px, ${input.height - 56}px, 0)"></button>`;
  return `<!doctype html><html><head><style>${css}</style></head><body data-fixture="instrument-viewport" style="margin:0">
    <button id="table" type="button" data-hit="table" style="position:fixed;inset:0;z-index:1">Table</button>
    ${dock}
  </body></html>`;
}

async function targetAt(page: Page, x: number, y: number) {
  return page.evaluate(({ x, y }) => {
    const node = document.elementFromPoint(x, y);
    const hit = node?.closest("[data-hit]")?.getAttribute("data-hit") ?? null;
    const box = node?.getBoundingClientRect();
    return { hit, tag: node?.tagName ?? null, top: box?.top ?? null };
  }, { x, y });
}

async function control(page: Page, hit: string, viewport: { width: number; height: number }) {
  const box = await page.locator(`[data-hit="${hit}"]`).boundingBox();
  assert.ok(box, hit);
  assert.ok(box.width > 8 && box.height > 8, hit);
  assert.ok(box.x >= -1 && box.y >= -1, `${hit} origin`);
  assert.ok(box.x + box.width <= viewport.width + 1, `${hit} right`);
  assert.ok(box.y + box.height <= viewport.height + 1, `${hit} bottom`);
  const found = await targetAt(page, box.x + box.width / 2, box.y + box.height / 2);
  assert.equal(found.hit, hit, `${hit} covered by ${found.hit ?? found.tag}`);
}

test("a narrow and a wide dock keep the composer and close control reachable", async () => {
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /\.solace-dock\.solace-dock--anchored \{\s*transition:\s*none/);
  const browser = await chromium.launch({ headless: true });
  try {
    for (const viewport of [NARROW, WIDE]) {
      for (const instrument of ["obsidian", "folio"] as const) {
        const context = await browser.newContext({ viewport, reducedMotion: "no-preference" });
        const page = await context.newPage();
        await page.setContent(pageHtml({ instrument, open: true, ...viewport }));
        assert.equal(await page.locator("body").getAttribute("data-fixture"), "instrument-viewport");
        assert.equal(await page.locator(".solace-dock").getAttribute("data-bar"), instrument);
        await control(page, "chat", viewport);
        await control(page, "close", viewport);
        const above = await targetAt(page, 24, 24);
        assert.equal(above.hit, "table");
        const motion = await page.evaluate(() => getComputedStyle(document.querySelector(".solace-dock")!).transitionDuration);
        assert.match(motion, /0\.28s|280ms/);
        await context.close();

        const reduced = await browser.newContext({ viewport, reducedMotion: "reduce" });
        const still = await reduced.newPage();
        await still.setContent(pageHtml({ instrument, open: true, speaking: true, ...viewport }));
        const quiet = await still.evaluate(() => {
          const dock = getComputedStyle(document.querySelector(".solace-dock")!);
          const mark = getComputedStyle(document.querySelector(".solace-launcher")!);
          return { dock: dock.transitionDuration, dockProperty: dock.transitionProperty, launcher: mark.animationDuration };
        });
        assert.equal(quiet.dockProperty, "none");
        for (const duration of [quiet.dock, quiet.launcher]) {
          assert.ok(duration === "0s" || duration === "0.01ms" || duration === "1e-05s", duration);
        }
        await reduced.close();
      }

      const closed = await browser.newContext({ viewport });
      const page = await closed.newPage();
      await page.setContent(pageHtml({ instrument: "obsidian", open: false, ...viewport }));
      assert.equal(await page.locator(".solace-dock").count(), 0);
      await control(page, "open", viewport);
      const lower = await targetAt(page, Math.round(viewport.width / 2), viewport.height - 24);
      assert.equal(lower.hit, "table");
      await page.mouse.click(Math.round(viewport.width / 2), viewport.height - 24);
      assert.equal(await page.locator("#table").evaluate((node) => document.activeElement === node), true);
      await closed.close();
    }
  } finally {
    await browser.close();
  }
});
