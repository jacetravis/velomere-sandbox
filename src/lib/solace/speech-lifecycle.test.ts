import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

class FakeUtterance {
  text: string;
  rate = 1;
  pitch = 1;
  volume = 1;
  lang = "";
  voice: { name?: string; voiceURI?: string; lang?: string } | null = null;
  onend: (() => void) | null = null;
  onerror: ((event?: { error?: string }) => void) | null = null;
  onboundary: ((event: { charIndex?: number; charLength?: number; name?: string }) => void) | null = null;
  onstart: (() => void) | null = null;

  constructor(text: string) {
    this.text = text;
  }
}

const spoken: FakeUtterance[] = [];

function installBrowser() {
  spoken.length = 0;
  globalThis.SpeechSynthesisUtterance = FakeUtterance as unknown as typeof SpeechSynthesisUtterance;
  Object.defineProperty(globalThis.navigator, "userAgent", { value: "node-test", configurable: true });
  globalThis.window = {
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    speechSynthesis: {
      getVoices: () => [],
      cancel() {},
      speak(utterance: FakeUtterance) {
        spoken.push(utterance);
      },
      paused: false,
      resume() {},
    },
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
    dispatchEvent() {},
  } as unknown as Window & typeof globalThis;
}

installBrowser();

const { speakAloud, stopSpeaking, SPOKEN_RATE_DEFAULT } = await import("./speech.ts");

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

test("a late speech event does not revive a stopped utterance", async () => {
  // Fake SpeechSynthesis only. This does not open real audio hardware.
  installBrowser();
  let ended = 0;
  let marks = 0;
  speakAloud("The old turn.", () => {
    ended += 1;
  }, () => {
    marks += 1;
  });
  await wait(180);
  const old = spoken[0];
  assert.ok(old);
  assert.equal(old.rate, SPOKEN_RATE_DEFAULT);
  assert.equal(SPOKEN_RATE_DEFAULT, 1.1);
  assert.equal(old.onstart, null);
  ended = 0;
  marks = 0;
  stopSpeaking();
  old.onboundary?.({ charIndex: 0, charLength: 3, name: "word" });
  old.onend?.();
  old.onerror?.({ error: "interrupted" });
  assert.equal(ended, 0);
  assert.equal(marks, 0);

  let nextEnded = 0;
  let nextMarks = 0;
  speakAloud("The new turn.", () => {
    nextEnded += 1;
  }, () => {
    nextMarks += 1;
  });
  await wait(180);
  const next = spoken.at(-1);
  assert.ok(next);
  assert.notEqual(next, old);
  assert.equal(next.rate, 1.1);
  next.onboundary?.({ charIndex: 0, charLength: 3, name: "word" });
  next.onend?.();
  assert.equal(nextMarks, 1);
  assert.equal(nextEnded, 1);
  old.onboundary?.({ charIndex: 4, charLength: 3, name: "word" });
  old.onend?.();
  old.onerror?.({ error: "canceled" });
  assert.equal(ended, 0);
  assert.equal(marks, 0);
  assert.equal(nextEnded, 1);
  assert.equal(nextMarks, 1);

  const session = readFileSync(new URL("../../components/solace-session.tsx", import.meta.url), "utf8");
  const reply = session.slice(session.indexOf("speakAloud(\n      last.content"), session.indexOf("const reportSave"));
  assert.match(reply, /if \(voiceGen\.current !== token\) return;\n\s+setVoicing\(false\)/);
  assert.match(reply, /if \(voiceGen\.current !== token\) return;\n\s+setSpokenMark\(mark\)/);
  assert.match(session, /const cancelSpeech = \(\) => \{\n\s+voiceGen\.current \+= 1;/);
  assert.match(session, /onClick=\{\(\) => cancelSpeech\(\)\}/);
  assert.equal(reply.includes("resumeListening(token)"), true);
});
