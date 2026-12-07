/**
 * Connection interruption, using the existing helpers only.
 * Not covered here: the mounted table or chat, airplane mode, a service worker, or a device.
 * Nothing in this file is a new offline mode.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { markInterrupted, prepareOutgoing, recoverFailedDraft, classifySendFailure } from "./continuity.ts";
import { ConversationRuntime } from "./runtime.ts";
import {
  applyDrawWaiting,
  bootPhysical,
  physicalOutbox,
  physicalState,
  resetPhysicalForTests,
  retryPhysicalSync,
  setPhysicalLookupForTests,
  setPhysicalTransportForTests,
  settlePhysicalForTests,
} from "../physical-deck/runtime.ts";

const KEY = "solace-physical-v1:interrupt-reader:6501";
const IDS = [11, 22, 33, 44, 55];

function storage() {
  const current = globalThis.localStorage;
  if (current && typeof current.getItem === "function" && typeof current.removeItem === "function") return current;
  const memory = new Map<string, string>();
  const created = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, String(value));
    },
    removeItem: (key: string) => {
      memory.delete(key);
    },
    clear: () => memory.clear(),
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: created });
  return created;
}

test("a local reading survives a failed fetch and a restart, and a failed send is not replayed", async () => {
  storage().removeItem(KEY);
  resetPhysicalForTests();
  const opened = bootPhysical("interrupt-reader", 6501, IDS);
  assert.ok(opened);
  const drawn = applyDrawWaiting();
  const pile = [...drawn.drawPile];
  const waiting = [...drawn.waitingStack];
  assert.equal(waiting.length, 1);
  assert.equal(pile.length, IDS.length - 1);

  let failedFetches = 0;
  setPhysicalTransportForTests(async () => {
    failedFetches += 1;
    throw new Error("offline");
  });
  await settlePhysicalForTests();
  assert.ok(failedFetches >= 1);
  assert.deepEqual(physicalState()?.drawPile, pile);
  assert.deepEqual(physicalState()?.waitingStack, waiting);
  assert.ok(physicalOutbox().length >= 1);

  resetPhysicalForTests();
  const restored = bootPhysical("interrupt-reader", 6501, IDS);
  assert.ok(restored);
  assert.deepEqual(restored.drawPile, pile);
  assert.deepEqual(restored.waitingStack, waiting);
  assert.equal(restored.revision, drawn.revision);
  const pending = physicalOutbox().map((item) => item.operation.id);
  assert.deepEqual(pending, JSON.parse(storage().getItem(KEY) ?? "{}").outbox.map((item: { operation: { id: string } }) => item.operation.id));

  const prompt = "What is this card?";
  const runtime = new ConversationRuntime();
  runtime.setAccount("interrupt-reader");
  const prepared = prepareOutgoing([], prompt, () => "turn-1");
  const ticket = runtime.beginSend(prompt, true, 1, "conv-1");
  assert.ok(ticket);
  assert.equal(classifySendFailure({
    ticket: { ...ticket, revision: drawn.revision },
    live: {
      op: ticket.op,
      generation: 1,
      accountId: "interrupt-reader",
      conversationId: "conv-1",
      revision: drawn.revision,
      permitted: true,
    },
  }), "failed");
  assert.equal(runtime.finishSend({
    ticket,
    liveGeneration: 1,
    allowed: true,
    accountId: "interrupt-reader",
    conversationKey: "conv-1",
    ok: false,
  }), "failed");
  const turns = markInterrupted(prepared.messages, prepared.turnId);
  assert.equal(turns.some((turn) => turn.role === "assistant"), false);
  assert.equal(turns[0]?.state, "interrupted");
  assert.equal(recoverFailedDraft("", prompt), prompt);
  assert.equal(runtime.speechStarts, 0);
  assert.equal(runtime.beginSend(prompt, false, 2, "conv-1"), null);

  const bodies: string[] = [];
  setPhysicalLookupForTests(async () => ({ status: "unavailable", snapshot: null, spread: null }));
  setPhysicalTransportForTests(async (input) => {
    bodies.push(JSON.stringify(input));
    throw new Error("offline");
  });
  await retryPhysicalSync();
  assert.equal(runtime.speechStarts, 0);
  assert.equal(turns.some((turn) => turn.role === "assistant"), false);
  assert.equal(bodies.some((body) => body.includes(prompt)), false);
  assert.deepEqual(physicalState()?.drawPile, pile);
  assert.deepEqual(physicalState()?.waitingStack, waiting);
  assert.deepEqual(physicalOutbox().map((item) => item.operation.id), pending);

  const session = readFileSync(new URL("../../components/solace-session.tsx", import.meta.url), "utf8");
  const deck = readFileSync(new URL("../physical-deck/runtime.ts", import.meta.url), "utf8");
  assert.equal(session.includes('addEventListener("online"'), false);
  const online = deck.slice(deck.indexOf('addEventListener("online"'), deck.indexOf("export function observeExternalJournal"));
  assert.match(online, /queueReconcile/);
  assert.equal(online.includes("askSolace"), false);
  const caught = session.slice(session.indexOf("} catch (error) {"), session.indexOf("} finally {"));
  assert.equal(caught.includes("askSolace"), false);
  assert.equal(caught.includes("failTurn"), true);
});
