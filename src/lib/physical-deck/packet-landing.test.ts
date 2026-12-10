import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  armHoldLanding,
  dropPacketLanding,
  holdSettleCue,
  landingAdvanceWait,
  landingAdvanceWindow,
  landingSurface,
  playHoldLanding,
  primePacketLanding,
  resetPacketLandingForTests,
  startPacketLanding,
  startReleasedHoldSound,
  type LandingContext,
} from "./packet-landing.ts";

const table = readFileSync(new URL("../../components/reading-table.tsx", import.meta.url), "utf8");
const motion = readFileSync(new URL("../../components/physical-shuffle-motion.tsx", import.meta.url), "utf8");
const source = readFileSync(new URL("./packet-landing.ts", import.meta.url), "utf8");

function fakeContext(state = "running"): LandingContext & { events: string[]; frequencies: number[] } {
  const events: string[] = [];
  const frequencies: number[] = [];
  const node = () => ({
    connect(target: unknown) {
      events.push("connect");
      return target;
    },
    start(when?: number) {
      events.push(`start:${when}`);
    },
    stop(when?: number) {
      events.push(`stop:${when}`);
    },
    frequency: { value: 0 },
    gain: {
      value: 0,
      setValueAtTime() {
        events.push("gain");
      },
      exponentialRampToValueAtTime() {
        events.push("ramp");
      },
    },
    type: "",
    Q: { value: 0 },
    buffer: null as unknown,
  });
  return {
    events,
    frequencies,
    state,
    sampleRate: 8000,
    currentTime: 2,
    destination: { destination: true },
    createOscillator() {
      const made = node();
      events.push("oscillator");
      return new Proxy(made, {
        set(target, key, value) {
          if (key === "frequency") return false;
          target[key as "type"] = value;
          return true;
        },
        get(target, key) {
          if (key === "frequency") {
            return {
              set value(next: number) {
                frequencies.push(next);
              },
            };
          }
          return target[key as "type"];
        },
      }) as unknown as ReturnType<LandingContext["createOscillator"]>;
    },
    createGain: () => node(),
    createBuffer(_channels: number, length: number) {
      events.push(`buffer:${length}`);
      return { length, getChannelData: () => new Float32Array(length) };
    },
    createBufferSource: () => node(),
    createBiquadFilter() {
      events.push("filter");
      return node();
    },
  };
}

test("a hold settle plays one tick only when this session opted in", () => {
  const context = fakeContext();
  resetPacketLandingForTests(context);
  primePacketLanding(false);
  armHoldLanding(false, 4);
  assert.equal(playHoldLanding(false, 4), "skipped");
  assert.equal(context.events.includes("oscillator"), false);
  assert.equal(holdSettleCue({ enabled: false, mode: "hold", holding: false, generationMatches: true }), false);
  assert.equal(holdSettleCue({ enabled: true, mode: "hold", holding: true, generationMatches: true }), false);
  assert.equal(holdSettleCue({ enabled: true, mode: "count", holding: false, generationMatches: true }), false);
  assert.equal(holdSettleCue({ enabled: true, mode: "cut", holding: false, generationMatches: true }), false);
  assert.equal(holdSettleCue({ enabled: true, mode: "hold", holding: false, generationMatches: false }), false);

  armHoldLanding(true, 4);
  dropPacketLanding();
  assert.equal(playHoldLanding(true, 4), "skipped");

  armHoldLanding(true, 4);
  assert.equal(holdSettleCue({ enabled: true, mode: "hold", holding: false, generationMatches: true }), true);
  assert.equal(playHoldLanding(true, 4), "played");
  assert.equal(playHoldLanding(true, 4), "skipped");
  assert.equal(context.events.filter((event) => event === "oscillator").length, 1);
  assert.equal(context.events.includes("stop:2.08"), true);
  assert.equal(context.events.includes("stop:2.05"), true);
  assert.equal(context.events.includes("buffer:320"), true);
  assert.equal(context.events.includes("filter"), true);
  assert.deepEqual(context.frequencies, [110]);
});

test("a blocked context does not throw or replay, and cancel or boot drops the cue", () => {
  const blocked = fakeContext("suspended");
  resetPacketLandingForTests(blocked);
  armHoldLanding(true, 8);
  assert.equal(playHoldLanding(true, 8), "unavailable");
  assert.equal(playHoldLanding(true, 8), "skipped");
  assert.equal(blocked.events.includes("oscillator"), false);

  resetPacketLandingForTests(fakeContext());
  assert.equal(playHoldLanding(true, 1), "skipped");
  armHoldLanding(true, 2);
  dropPacketLanding();
  assert.equal(playHoldLanding(true, 2), "skipped");
});

test("the tick is a short paper tap and the table wires it only to a released hold", () => {
  const context = fakeContext();
  startPacketLanding(context);
  assert.deepEqual(context.frequencies, [110]);
  assert.equal(context.events.includes("buffer:320"), true);
  assert.equal(source.includes("localStorage"), false);
  assert.equal(source.includes("vibrate"), false);
  assert.equal(source.includes("fetch"), false);
  assert.equal(/https?:|\.mp3|\.wav|new Audio/.test(source), false);

  const finish = table.slice(table.indexOf("const finishScene"), table.indexOf("const releaseHoldTimers"));
  assert.match(finish, /if \(generation !== motionGen\.current\) return;/);
  assert.ok(finish.indexOf("generation !== motionGen.current") < finish.indexOf("playHoldLanding"));
  assert.equal(finish.slice(finish.indexOf('pass.mode === "count"')).includes("playHoldLanding"), false);
  assert.equal(finish.slice(finish.indexOf("runHoldPass")).includes("playHoldLanding"), false);
  assert.equal(table.split("playHoldLanding(").length, 2);
  assert.match(table, /const beginHold = \(\) => \{[\s\S]*?armHoldLanding\(packetLandingRef\.current \|\| packetHapticRef\.current, token\)/);
  assert.match(table, /onPointerDown=\{[\s\S]*?primePacketLanding\(packetLandingRef\.current\)/);
  assert.match(table, /primePacketLanding\(packetLandingRef\.current\);\s*beginHold\(\)/);
  assert.match(table, /abandonPicture = \(\) => \{\s*dropPacketLanding\(\)/);
  assert.match(table, /bootKey\.current = identity;\s*motionGen\.current \+= 1;\s*dropPacketLanding\(\)/);
  assert.match(table, /return \(\) => \{\s*dropPacketLanding\(\);\s*noteTableReturnUnmounted\(\)/);
  assert.match(motion, /closed = true;[\s\S]*?animation\.cancel\(\)/);
  assert.match(finish, /haptic: packetHapticRef\.current && !prefersReducedMotion\(\)/);
  assert.equal(table.split("navigator.vibrate?.(").length, 2);
  assert.equal(table.includes('useState(false);\n  const packetLandingRef'), true);
});

test("room profiles differ; opting into haptic does not open audio or replay", () => {
  assert.equal(landingSurface("firmament"), "paper");
  assert.equal(landingSurface("scriptorium"), "wood");
  assert.equal(landingSurface("rite"), "stone");
  const audio = fakeContext();
  resetPacketLandingForTests(audio);
  const pulses: number[] = [];
  const haptic = { surface: "stone" as const, haptic: true, pulse: (ms: number) => Boolean(pulses.push(ms)) };
  armHoldLanding(true, 42);
  assert.equal(playHoldLanding(false, 42, haptic), "played");
  assert.deepEqual(pulses, [20]);
  assert.equal(audio.events.length, 0);
  assert.equal(playHoldLanding(false, 42, haptic), "skipped");
  armHoldLanding(true, 43);
  dropPacketLanding();
  assert.equal(playHoldLanding(false, 43, haptic), "skipped");
  assert.deepEqual(pulses, [20]);
  armHoldLanding(true, 44);
  assert.equal(playHoldLanding(true, 44, { surface: "wood" }), "played");
  assert.deepEqual(audio.frequencies, [160]);
  assert.deepEqual(pulses, [20]);
  armHoldLanding(true, 45);
  assert.equal(playHoldLanding(true, 45, { ...haptic, pulse: () => { throw new Error("blocked"); } }), "played");
  assert.deepEqual(audio.frequencies, [160, 88]);
});

test("sound can lead a released hold without consuming or duplicating impact vibration", () => {
  const context = fakeContext();
  resetPacketLandingForTests(context);
  const pulses: number[] = [];
  armHoldLanding(true, 97);
  assert.equal(startReleasedHoldSound(true, 97, "stone"), "played");
  assert.equal(startReleasedHoldSound(true, 97, "stone"), "skipped");
  assert.deepEqual(context.frequencies, [88]);
  assert.equal(pulses.length, 0);
  const options = { surface: "stone" as const, haptic: true, pulse: (ms: number) => Boolean(pulses.push(ms)) };
  assert.equal(playHoldLanding(true, 97, options), "played");
  assert.equal(playHoldLanding(true, 97, options), "skipped");
  assert.deepEqual(context.frequencies, [88]);
  assert.deepEqual(pulses, [20]);

  armHoldLanding(true, 98);
  dropPacketLanding();
  assert.equal(startReleasedHoldSound(true, 98, "paper"), "skipped");
  assert.equal(playHoldLanding(true, 98, options), "skipped");
  assert.deepEqual(pulses, [20]);
});

test("the table unlocks the optional audio on real release and drops cues on interruption", () => {
  assert.match(table, /parkThickness\("release", true\)/);
  assert.match(table, /parkThickness\("key", event.key !== "Escape"\)/);
  const park = table.slice(table.indexOf("const parkThickness"), table.indexOf("const moveThickness"));
  assert.match(park, /explicitRelease && holding\.current && !document\.hidden/);
  assert.match(park, /primePacketLanding\(packetLandingRef\.current\)/);
  assert.match(park, /else if \(active\) \{\s*dropPacketLanding\(\)/);
});

test("advance measures the existing motion and never adds a fixed animation pause", () => {
  for (const value of [null, -10, 0, 50, Infinity, NaN, 1801]) assert.equal(landingAdvanceWait(value), null);
  assert.equal(landingAdvanceWait(120), 0);
  assert.equal(landingAdvanceWait(460), 10);
  assert.equal(landingAdvanceWait(1100), 650);
  assert.equal(landingAdvanceWindow(null), false);
  assert.equal(landingAdvanceWindow(30), false);
  assert.equal(landingAdvanceWindow(510), false);
  assert.equal(landingAdvanceWindow(350), true);
  assert.match(motion, /if \(closed \|\| reduced \|\| expected !== generation\) return null;/);
  assert.match(table, /const \[advanceLanding, setAdvanceLanding\] = useState\(false\)/);
  const schedule = table.slice(table.indexOf("const scheduleLandingAdvance"), table.indexOf("const moveThickness"));
  assert.match(schedule, /pass\?\.mode !== "hold"/);
  assert.match(schedule, /passRef\.current !== pass/);
  assert.match(schedule, /prefersReducedMotion\(\)/);
  assert.doesNotMatch(schedule, /setPlayback|commitMotion|setOrder/);
});
