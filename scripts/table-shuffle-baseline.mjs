/**
 * Repeatable startup and shuffle baseline.
 * Times the in-memory deck only. It does not open the app, mint a guest, or set a pass/fail time.
 * A Node run and desktop Chromium are not a physical Android result.
 */
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { platform, release, arch } from "node:os";
import { chromium } from "playwright";

const SAMPLES = 9;
const DECK_SIZE = 78;
const OWNER = "baseline-synthetic";
const DECK_ID = 64064;
const IDS = Array.from({ length: DECK_SIZE }, (_, index) => 5001 + index);
const STYLE = "riffle_bridge";
const SEED = 64;

const memory = new Map();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => {
      memory.set(key, String(value));
    },
    removeItem: (key) => {
      memory.delete(key);
    },
    clear: () => memory.clear(),
  },
});

const { applyPhysicalMotionShuffle, bootPhysical, resetPhysicalForTests } = await import(
  "../src/lib/physical-deck/runtime.ts"
);

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function range(values) {
  return { min: Math.min(...values), max: Math.max(...values) };
}

function ms(value) {
  return `${value.toFixed(2)} ms`;
}

function sample() {
  memory.clear();
  resetPhysicalForTests();
  const bootStart = performance.now();
  const opened = bootPhysical(OWNER, DECK_ID, IDS);
  const bootMs = performance.now() - bootStart;
  if (!opened || opened.mode !== "ready" || opened.drawPile.length !== DECK_SIZE) {
    throw new Error("The synthetic deck did not become ready.");
  }
  if (opened.operations[0]?.kind !== "legacy_shuffle_realized") {
    throw new Error("Boot did not record the initial preparation.");
  }
  const before = opened.drawPile;
  const shuffleStart = performance.now();
  const shuffled = applyPhysicalMotionShuffle({
    before,
    style: STYLE,
    ratio: 0.5,
    turn: 1,
    thickness: 0.5,
    seed: SEED,
  });
  const shuffleMs = performance.now() - shuffleStart;
  const operation = shuffled.operations.at(-1);
  const events = operation?.meta.motion?.events.length ?? 0;
  if (operation?.kind !== "motion_shuffle" || events < 1 || shuffled.drawPile.length !== DECK_SIZE) {
    throw new Error("The shuffle did not record a movement.");
  }
  return { bootMs, shuffleMs, events };
}

const samples = Array.from({ length: SAMPLES }, () => sample());
const boot = samples.map((item) => item.bootMs);
const shuffle = samples.map((item) => item.shuffleMs);
const bootRange = range(boot);
const shuffleRange = range(shuffle);
const warmBoot = boot.slice(1);
const warmShuffle = shuffle.slice(1);

let chromiumVersion = "not launched";
try {
  const browser = await chromium.launch({ headless: true });
  chromiumVersion = browser.version();
  await browser.close();
} catch (error) {
  chromiumVersion = `launch failed: ${error instanceof Error ? error.message : "unknown"}`;
}

const evidence = `# Table and shuffle baseline

Measured ${new Date().toISOString()} by \`npm run baseline:table\`.

This is not a physical Android result. It is a Node ${process.version} run on ${platform()} ${release()} ${arch()}. Playwright Chromium ${chromiumVersion} was launched only to read its version. No page was opened, and no viewport was used. The numbers are not pass/fail limits.

## What was measured

A fresh in-memory deck of ${DECK_SIZE} synthetic ids (5001–${5000 + DECK_SIZE}), deck ${DECK_ID}. No account, journal, or saved reading.

${SAMPLES} samples. Each sample clears that memory, boots the deck, then runs one reader shuffle.

- Boot boundary: \`bootPhysical\` returns. The pile is ready and still has ${DECK_SIZE} cards. That return includes the system initial-preparation shuffle.
- Shuffle boundary: \`applyPhysicalMotionShuffle\` returns. The new operation is \`motion_shuffle\`, style \`${STYLE}\`, seed ${SEED}, ratio 0.5, thickness 0.5. The pile still has ${DECK_SIZE} cards. Sample event counts were ${samples.map((item) => item.events).join(", ")}.

The painted table, the Hold to Shuffle control, and picture playback were not measured. A fresh visit to the local app would mint a sandbox guest, so this run did not open it.

## Results

| | Samples | Median | Range | First sample | Median of the later ${SAMPLES - 1} |
|---|---:|---:|---:|---:|---:|
| Boot to a ready pile | ${SAMPLES} | ${ms(median(boot))} | ${ms(bootRange.min)} – ${ms(bootRange.max)} | ${ms(boot[0])} | ${ms(median(warmBoot))} |
| One ${STYLE} shuffle | ${SAMPLES} | ${ms(median(shuffle))} | ${ms(shuffleRange.min)} – ${ms(shuffleRange.max)} | ${ms(shuffle[0])} | ${ms(median(warmShuffle))} |

The first sample is the cold call. The later median is only a warm comparison in the same process. Temporary directory for this machine was ${tmpdir()}, and it was not used as a browser profile.
`;

writeFileSync(new URL("./table-shuffle-baseline.md", import.meta.url), evidence);
process.stdout.write(evidence);
process.exitCode = 0;
