import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { mayDispatchAi } from "../ai/consent.ts";
import { guestMayEnableAi } from "../auth/sandbox-guest.ts";
import { answerFailureKind, describeAnswerFailure } from "./answer-failure.ts";

const enabled = { guest: false, accountId: "reader-58", status: "enabled" as const, allowed: true };

test("an AI setting is not the same as a failed answer", () => {
  const off = describeAnswerFailure(answerFailureKind({ guest: false, accountId: "reader-58", status: "disabled", allowed: false }));
  const waiting = describeAnswerFailure(answerFailureKind({ guest: false, accountId: "reader-58", status: "waiting", allowed: false }));
  const guest = describeAnswerFailure(answerFailureKind({
    guest: true,
    accountId: `guest_${"ab".repeat(16)}`,
    status: "disabled",
    allowed: false,
    message: "Couldn’t answer just now. Try again.",
  }));
  const provider = describeAnswerFailure(answerFailureKind({ ...enabled, message: "Couldn’t answer just now. Try again." }));
  const quiet = describeAnswerFailure(answerFailureKind({ ...enabled, message: "The reply was quiet. Try again." }));
  const missing = describeAnswerFailure(answerFailureKind({ ...enabled, message: "Solace can’t be reached from here yet." }));
  const leaked = "Bearer sk-live request failed at https://api.x.ai/v1/chat/completions {\"error\":\"model\"}";
  const unknown = describeAnswerFailure(answerFailureKind({ ...enabled, message: leaked }));
  const signedOut = describeAnswerFailure(answerFailureKind({ ...enabled, message: "This conversation is no longer signed in to that account." }));

  assert.match(off, /AI is turned off/);
  assert.match(off, /settings/);
  assert.equal(off.includes("retry"), false);
  assert.match(waiting, /still loading/);
  assert.equal(waiting.includes("turned off"), false);
  assert.match(guest, /this link/);
  assert.equal(guest.includes("retry"), false);
  assert.equal(guest.includes("Couldn’t"), false);
  assert.match(provider, /retry this message/);
  assert.match(provider, /AI stays as it was/);
  assert.equal(quiet, provider);
  assert.equal(missing, provider);
  assert.equal(unknown, "Solace didn’t answer.");
  assert.equal(unknown.includes("api.x.ai"), false);
  assert.equal(unknown.includes("sk-live"), false);
  assert.equal(unknown.includes("Bearer"), false);
  assert.equal(unknown.includes("turned off"), false);
  assert.match(signedOut, /not available/);
  assert.equal(answerFailureKind({ ...enabled, message: "AI is turned off because the token failed" }), "unknown");
  assert.equal(mayDispatchAi("disabled"), false);
  assert.equal(mayDispatchAi("waiting"), false);
  assert.equal(guestMayEnableAi(`guest_${"ab".repeat(16)}`), false);

  const session = readFileSync(new URL("../../components/solace-session.tsx", import.meta.url), "utf8");
  const send = session.slice(session.indexOf("const send = async"), session.indexOf("const replaceFrom"));
  assert.match(send, /void send\(combined\)|answerFailureCopy/);
  assert.match(send, /toast\(answerFailureCopy\(false\)\)/);
  assert.match(send, /toast\(answerFailureCopy\(aiDispatchAllowed\(\), error instanceof Error \? error\.message : undefined\)\)/);
  assert.equal(send.includes("error instanceof Error ? error.message :"), true);
  assert.equal(send.includes("toast(error"), false);
  assert.equal(session.includes("setAiConsent"), false);
  const voice = session.slice(session.indexOf("const openEar"), session.indexOf("const answerFailureCopy"));
  assert.match(voice, /void send\(combined\)/);
  assert.equal(voice.includes("answerFailureCopy"), false);
});
