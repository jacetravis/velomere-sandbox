import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { decideVoice } from "./voice-timing.ts";
import { createSpeechTimingDiagnostic, SPEECH_TIMING_RESULTS, SPEECH_TIMING_STAGES } from "./timing-diagnostic.ts";

const source = readFileSync(new URL("./timing-diagnostic.ts", import.meta.url), "utf8");
const speech = readFileSync(new URL("./speech.ts", import.meta.url), "utf8");
const session = readFileSync(new URL("../../components/solace-session.tsx", import.meta.url), "utf8");

function coarse(action: string) {
  if (action === "wait-for-activity-end" || action === "wait") return "wait";
  if (action === "cancel" || action === "send" || action === "idle") return action;
  return "dropped";
}

test("speech timing stays empty unless explicitly enabled", () => {
  let clock = 0;
  const quiet = createSpeechTimingDiagnostic({ now: () => clock });
  assert.equal(quiet.enabled, false);
  quiet.start();
  quiet.mark("decision", "send", 1);
  assert.deepEqual(quiet.read(), []);

  const on = createSpeechTimingDiagnostic({ enabled: true, now: () => clock });
  on.mark("decision", "send", 1);
  assert.deepEqual(on.read(), []);
  clock = 40;
  on.start();
  clock = 125.4;
  const decision = decideVoice({ now: clock, startedAt: 0, hasTranscript: true, lastActivityAt: 0, silenceMs: 100 });
  assert.equal(decision.action, "send");
  on.mark("activity", "none", 1);
  on.mark("decision", coarse(decision.action), 1);
  clock = 130;
  on.mark("end", "none", 1);
  const rows = on.read();
  assert.deepEqual(rows.map((row) => row.stage), ["start", "activity", "decision", "end"]);
  assert.deepEqual(rows.map((row) => row.result), ["none", "none", "send", "none"]);
  assert.deepEqual(rows.map((row) => row.elapsedMs), [0, 85, 85, 90]);
  assert.deepEqual(rows.map((row) => row.count), [0, 1, 1, 1]);
  for (const row of rows) {
    assert.deepEqual(Object.keys(row).sort(), ["count", "elapsedMs", "result", "stage"]);
    assert.ok(SPEECH_TIMING_STAGES.includes(row.stage));
    assert.ok(SPEECH_TIMING_RESULTS.includes(row.result));
    assert.equal(Number.isInteger(row.elapsedMs), true);
  }
  assert.equal(JSON.stringify(rows).includes("What is this card"), false);
});

test("speech timing drops unknown labels and keeps only a short list", () => {
  let clock = 0;
  const on = createSpeechTimingDiagnostic({ enabled: true, now: () => clock });
  on.start();
  on.mark("decision", "Bearer sk-live https://api.example/v1", 1);
  on.mark("prompt", "send", 1);
  assert.deepEqual(on.read().map((row) => row.stage), ["start"]);
  for (let index = 0; index < 12; index += 1) {
    clock = (index + 1) * 10;
    on.mark("activity", "none", index + 100);
  }
  const rows = on.read();
  assert.equal(rows.length, 8);
  assert.equal(rows[0]?.stage, "activity");
  assert.equal(rows.every((row) => row.count <= 99), true);
  assert.equal(rows.at(-1)?.elapsedMs, 120);
  clock = 9_999_999;
  on.mark("end", "none", 1.9);
  assert.equal(on.read().at(-1)?.elapsedMs, 600_000);
  assert.equal(on.read().at(-1)?.count, 1);
  assert.equal(source.includes("localStorage"), false);
  assert.equal(source.includes("fetch"), false);
  assert.equal(/https?:/.test(source), false);
  assert.equal(speech.includes("timing-diagnostic"), false);
  assert.equal(session.includes("timing-diagnostic"), false);
});
