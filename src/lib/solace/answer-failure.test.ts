import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { mayDispatchAi } from "../ai/consent.ts";
import { guestMayEnableAi } from "../auth/sandbox-guest.ts";
import { answerFailureKind, describeAnswerFailure } from "./answer-failure.ts";

const enabled = { guest: false, accountId: "reader-58", status: "enabled" as const, allowed: true };

test("a preflight block is not the message for an attempted send", () => {
  const off = describeAnswerFailure(answerFailureKind({ guest: false, accountId: "reader-58", status: "disabled", allowed: false }), "preflight");
  const waiting = describeAnswerFailure(answerFailureKind({ guest: false, accountId: "reader-58", status: "waiting", allowed: false }), "preflight");
  const unchosen = describeAnswerFailure(answerFailureKind({ guest: false, accountId: "reader-58", status: "unchosen", allowed: false }), "preflight");
  const unsaved = describeAnswerFailure(answerFailureKind({ guest: false, accountId: "reader-58", status: "unsaved", allowed: false }), "preflight");
  const guest = describeAnswerFailure(answerFailureKind({
    guest: true,
    accountId: `guest_${"ab".repeat(16)}`,
    status: "disabled",
    allowed: false,
    message: "Couldn’t answer just now. Try again.",
  }), "preflight");
  const provider = describeAnswerFailure(answerFailureKind({ ...enabled, message: "Couldn’t answer just now. Try again." }), "attempted");
  const quiet = describeAnswerFailure(answerFailureKind({ ...enabled, message: "The reply was quiet. Try again." }), "attempted");
  const missing = describeAnswerFailure(answerFailureKind({ ...enabled, message: "Solace can’t be reached from here yet." }), "attempted");
  const leaked = "Bearer sk-live request failed at https://api.x.ai/v1/chat/completions {\"error\":\"model\"}";
  const unknown = describeAnswerFailure(answerFailureKind({ ...enabled, message: leaked }), "attempted");
  const signedOut = describeAnswerFailure(answerFailureKind({ ...enabled, message: "This conversation is no longer signed in to that account." }), "attempted");
  const deniedAfter = describeAnswerFailure(answerFailureKind({ guest: false, accountId: "reader-58", status: "disabled", allowed: false, message: "Couldn’t answer just now. Try again." }), "attempted");
  const unselectedAfter = describeAnswerFailure(answerFailureKind({ guest: false, accountId: "reader-58", status: "unchosen", allowed: false }), "attempted");
  const unsavedAfter = describeAnswerFailure(answerFailureKind({ guest: false, accountId: "reader-58", status: "unsaved", allowed: false, message: leaked }), "attempted");

  assert.match(off, /AI is turned off/);
  assert.match(off, /Nothing was sent/);
  assert.match(off, /settings/);
  assert.match(waiting, /still loading/);
  assert.match(waiting, /Nothing was sent/);
  assert.equal(waiting.includes("turned off"), false);
  assert.match(unchosen, /not ready/);
  assert.equal(unchosen.includes("turned off"), false);
  assert.match(unsaved, /not ready/);
  assert.equal(unsaved.includes("turned off"), false);
  assert.match(guest, /this link/);
  assert.match(guest, /Nothing was sent to a model/);
  assert.equal(guest.includes("retry"), false);
  assert.match(provider, /retry this message/);
  assert.equal(provider.includes("Nothing was sent"), false);
  assert.equal(provider.includes("AI stays as it was"), false);
  assert.equal(quiet, provider);
  assert.equal(missing, provider);
  assert.equal(unknown, "Solace didn’t answer.");
  assert.equal(unknown.includes("api.x.ai"), false);
  assert.equal(unknown.includes("sk-live"), false);
  assert.equal(unknown.includes("Bearer"), false);
  assert.equal(unknown.includes("Nothing was sent"), false);
  assert.match(signedOut, /not available/);
  assert.equal(signedOut.includes("Nothing was sent"), false);
  assert.match(deniedAfter, /AI is turned off/);
  assert.equal(deniedAfter.includes("Nothing was sent"), false);
  assert.equal(deniedAfter.includes("Couldn’t"), false);
  assert.match(unselectedAfter, /not ready/);
  assert.equal(unselectedAfter.includes("turned off"), false);
  assert.equal(unselectedAfter.includes("Nothing was sent"), false);
  assert.match(unsavedAfter, /not ready/);
  assert.equal(unsavedAfter.includes("turned off"), false);
  assert.equal(unsavedAfter.includes("Nothing was sent"), false);
  assert.equal(unsavedAfter.includes("sk-live"), false);
  assert.equal(answerFailureKind({ ...enabled, message: "AI is turned off because the token failed" }), "unknown");
  assert.equal(mayDispatchAi("disabled"), false);
  assert.equal(mayDispatchAi("waiting"), false);
  assert.equal(guestMayEnableAi(`guest_${"ab".repeat(16)}`), false);

  const session = readFileSync(new URL("../../components/solace-session.tsx", import.meta.url), "utf8");
  const send = session.slice(session.indexOf("const send = async"), session.indexOf("const replaceFrom"));
  assert.match(send, /toast\(answerFailureCopy\("preflight", false\)\)/);
  assert.match(send, /toast\(answerFailureCopy\("attempted", aiDispatchAllowed\(\), error instanceof Error \? error\.message : undefined\)\)/);
  assert.equal(send.includes("toast(error"), false);
  assert.equal(session.includes("setAiConsent"), false);
  assert.match(session, /savedOff \? "disabled" : "unsaved"|savedOff\n\s+\? "disabled"\n\s+: "unsaved"/);
  const voice = session.slice(session.indexOf("const openEar"), session.indexOf("const answerFailureCopy"));
  assert.match(voice, /void send\(combined\)/);
  assert.equal(voice.includes("answerFailureCopy"), false);
});
