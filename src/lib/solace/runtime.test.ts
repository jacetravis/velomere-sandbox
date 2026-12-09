import assert from "node:assert/strict";
import test from "node:test";
import { ambientAwareness } from "./awareness.ts";
import { ConversationRuntime, withoutTailTurn } from "./runtime.ts";

test("one conversation survives navigation, speaks once, and does not listen just because it opened", () => {
  const runtime = new ConversationRuntime();
  runtime.setAccount("reader");
  runtime.setSpeakReplies(true);
  runtime.setHandsFree(true);
  runtime.setDraft("unsent thought");
  assert.equal(runtime.setSurface("compact").mic, "none");
  assert.equal(runtime.presentationOpened(), "none");
  assert.equal(runtime.micStarts, 0);
  assert.equal(runtime.draft, "unsent thought");

  const ticket = runtime.beginSend("What is this card?", true, 2, "journal|Sitting");
  assert.ok(ticket);
  assert.equal(runtime.draft, "");
  runtime.setDraft("still writing");
  assert.equal(runtime.voiceOpen(), false);
  assert.equal(runtime.setSurface("none").voice, "stop");
  assert.equal(runtime.suspended, true);
  assert.equal(runtime.draft, "still writing");
  const first = runtime.finishSend({
    ticket: ticket!,
    liveGeneration: 2,
    allowed: true,
    accountId: "reader",
    conversationKey: "journal|Sitting",
    ok: true,
  });
  assert.equal(first, "commit");
  assert.equal(runtime.observeReply("reply-1"), "silent");
  assert.equal(runtime.unread, true);
  assert.equal(runtime.speechStarts, 0);
  assert.equal(runtime.observeReply("reply-1"), "ignore");
  const again = runtime.finishSend({
    ticket: ticket!,
    liveGeneration: 2,
    allowed: true,
    accountId: "reader",
    conversationKey: "journal|Sitting",
    ok: true,
  });
  assert.equal(again, "duplicate");

  assert.equal(runtime.setSurface("page").mic, "none");
  assert.equal(runtime.unread, false);
  assert.equal(runtime.micStarts, 0);
  assert.equal(runtime.draft, "still writing");
  assert.equal(runtime.requestMic(true), "started");
  assert.equal(runtime.requestMic(true), "denied");
  assert.equal(runtime.micStarts, 1);
  assert.equal(runtime.setSurface("compact").voice, "keep");
  assert.equal(runtime.hearing, true);
  assert.equal(runtime.setSurface("none").voice, "keep");
  assert.equal(runtime.hearing, true);
  assert.equal(runtime.observeReply("while-collapsed"), "speak");
  runtime.setSurface("compact");
  runtime.setHandsFree(false);
  assert.equal(runtime.setSurface("none").voice, "stop");
  assert.equal(runtime.hearing, false);
  assert.equal(runtime.setSurface("compact").mic, "none");
  assert.equal(runtime.micStarts, 1);
  assert.equal(runtime.allowResume(1, 1), false);
  const typed = runtime.beginSend("typed aside", true, 9, "journal|Sitting");
  assert.ok(typed);
  assert.equal(runtime.setSurface("none").voice, "stop");
  assert.equal(runtime.suspended, true);
  assert.equal(runtime.hearing, false);
  assert.equal(
    runtime.finishSend({ ticket: typed!, liveGeneration: 9, allowed: true, accountId: "reader", conversationKey: "journal|Sitting", ok: true }),
    "commit",
  );
  assert.equal(runtime.observeReply("typed-aside"), "silent");
  assert.equal(runtime.unread, true);
});

test("a reply is spoken once while visible, and a failed send can be retried without a second user turn", () => {
  const runtime = new ConversationRuntime();
  runtime.setAccount("reader");
  runtime.setSurface("page");
  const ticket = runtime.beginSend("again", true, 1, "key");
  assert.equal(
    runtime.finishSend({ ticket: ticket!, liveGeneration: 1, allowed: true, accountId: "reader", conversationKey: "key", ok: false }),
    "failed",
  );
  const messages = withoutTailTurn(
    [
      { id: "u", role: "user" as const, content: "again" },
    ],
    "u",
  );
  assert.equal(messages.length, 0);
  runtime.setDraft("again");
  const retry = runtime.beginSend("again", true, 1, "key");
  assert.ok(retry);
  assert.notEqual(retry?.op, ticket?.op);
  assert.equal(
    runtime.finishSend({ ticket: retry!, liveGeneration: 1, allowed: true, accountId: "reader", conversationKey: "key", ok: true }),
    "commit",
  );
  assert.equal(runtime.observeReply("a"), "speak");
  assert.equal(runtime.speechStarts, 1);
  assert.equal(runtime.observeReply("a"), "ignore");
});

test("account, consent, and conversation changes reject an older reply", () => {
  const runtime = new ConversationRuntime();
  runtime.setAccount("reader");
  runtime.setSurface("compact");
  const ticket = runtime.beginSend("hello", true, 4, "one");
  runtime.setAccount("other");
  assert.equal(
    runtime.finishSend({ ticket: ticket!, liveGeneration: 4, allowed: true, accountId: "other", conversationKey: "one", ok: true }),
    "stale",
  );
  runtime.setAccount("reader");
  runtime.setSurface("page");
  const live = runtime.beginSend("stay", true, 5, "one");
  assert.equal(
    runtime.finishSend({ ticket: live!, liveGeneration: 6, allowed: true, accountId: "reader", conversationKey: "one", ok: true }),
    "stale",
  );
  const next = runtime.beginSend("stay", true, 6, "one");
  runtime.retarget();
  assert.equal(
    runtime.finishSend({ ticket: next!, liveGeneration: 6, allowed: true, accountId: "reader", conversationKey: "two", ok: true }),
    "stale",
  );
  assert.equal(ambientAwareness().table, null);
});

test("quiet table keeps explicit one-at-a-time sends without automatic voice or resuming", () => {
  const runtime = new ConversationRuntime();
  runtime.setAccount("reader");
  runtime.setSurface("page");
  runtime.setHandsFree(true);
  runtime.setSpeakReplies(true);
  runtime.setQuietTable(true);

  // Changing the stored speech preference while quiet must not activate it.
  runtime.setSpeakReplies(true);
  assert.equal(runtime.handsFree, false);
  assert.equal(runtime.speakReplies, false);
  assert.equal(runtime.requestMic(true), "started", "manual dictation stays available");
  const ticket = runtime.beginSend("One question", true, 1, "reading");
  assert.ok(ticket);
  assert.equal(runtime.beginSend("Duplicate", true, 1, "reading"), null);
  assert.equal(runtime.finishSend({ ticket, liveGeneration: 1, allowed: true, accountId: "reader", conversationKey: "reading", ok: true }), "commit");
  assert.equal(runtime.observeReply("quiet-reply"), "ignore");
  assert.equal(runtime.allowResume(9, 9), false);
  assert.equal(runtime.speechStarts, 0);

  runtime.setQuietTable(false);
  assert.equal(runtime.handsFree, true);
  assert.equal(runtime.speakReplies, true);
  assert.equal(runtime.observeReply("quiet-reply"), "ignore", "no retrospective playback");
  assert.equal(runtime.observeReply("new-reply"), "speak");
});
