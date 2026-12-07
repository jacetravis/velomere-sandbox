import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { mayDispatchAi } from "../ai/consent.ts";
import { guestMayEnableAi } from "../auth/sandbox-guest.ts";
import { FALLBACK_MODEL, PRIMARY_MODEL, completeSolace, postConsentedModels } from "./model-post.ts";

const enabled = async () => ({ state: "enabled" as const });

test("a fallback model uses the same consent gate and the same request", async () => {
  assert.equal(PRIMARY_MODEL, "grok-4.5");
  assert.equal(FALLBACK_MODEL, "grok-4.3");
  const messages = [{ role: "user", content: "What is in front of me?" }];
  const hidden = "HIDDEN_JOURNAL_BODY";

  const primaryCalls: string[] = [];
  const primary = await completeSolace({
    loadConsent: enabled,
    jsonMode: false,
    post: async (model, jsonMode) => {
      primaryCalls.push(model);
      assert.equal(jsonMode, false);
      assert.equal(JSON.stringify({ model, jsonMode, messages }).includes(hidden), false);
      return { status: 200, text: "A short answer.", secret: "provider-body" };
    },
  });
  assert.deepEqual(primaryCalls, [PRIMARY_MODEL]);
  assert.equal(primary.jsonMode, false);
  assert.equal(primary.response.text, "A short answer.");
  assert.equal(JSON.stringify(primary.response).includes("HIDDEN"), false);

  const fallbackCalls: Array<{ model: string; jsonMode: boolean }> = [];
  let fallbackLoads = 0;
  const fallback = await completeSolace({
    loadConsent: async () => {
      fallbackLoads += 1;
      return { state: "enabled" };
    },
    jsonMode: true,
    post: async (model, jsonMode) => {
      fallbackCalls.push({ model, jsonMode });
      return { status: fallbackCalls.length === 1 ? 503 : 200, text: "From the same gate." };
    },
  });
  assert.deepEqual(fallbackCalls, [
    { model: PRIMARY_MODEL, jsonMode: true },
    { model: FALLBACK_MODEL, jsonMode: true },
  ]);
  assert.equal(fallbackLoads, 3);
  assert.equal(fallback.response.status, 200);
  assert.equal(fallback.jsonMode, true);

  const revoked: string[] = [];
  let revokeLoads = 0;
  await assert.rejects(
    () => completeSolace({
      loadConsent: async () => {
        revokeLoads += 1;
        return { state: revokeLoads >= 3 ? "disabled" : "enabled" };
      },
      jsonMode: false,
      post: async (model) => {
        revoked.push(model);
        return { status: 502 };
      },
    }),
    /turned off/,
  );
  assert.deepEqual(revoked, [PRIMARY_MODEL]);
  assert.equal(revokeLoads, 3);

  const both: string[] = [];
  const failed = await postConsentedModels({
    loadConsent: enabled,
    post: async (model) => {
      both.push(model);
      return { status: model === PRIMARY_MODEL ? 502 : 503 };
    },
  });
  assert.deepEqual(both, [PRIMARY_MODEL, FALLBACK_MODEL]);
  assert.equal(failed.status, 503);

  for (const status of [400, 401, 429, 500]) {
    const calls: string[] = [];
    const response = await postConsentedModels({
      loadConsent: enabled,
      post: async (model) => {
        calls.push(model);
        return { status };
      },
    });
    assert.deepEqual(calls, [PRIMARY_MODEL]);
    assert.equal(response.status, status);
  }

  const downgrade: Array<{ model: string; jsonMode: boolean }> = [];
  const plain = await completeSolace({
    loadConsent: enabled,
    jsonMode: true,
    downgradeStructured: true,
    post: async (model, jsonMode) => {
      downgrade.push({ model, jsonMode });
      return { status: downgrade.length === 1 ? 400 : 200, text: "Plain text." };
    },
  });
  assert.deepEqual(downgrade, [
    { model: PRIMARY_MODEL, jsonMode: true },
    { model: PRIMARY_MODEL, jsonMode: false },
  ]);
  assert.equal(plain.jsonMode, false);
  assert.equal(plain.response.text, "Plain text.");

  const followUp: Array<{ model: string; jsonMode: boolean }> = [];
  let followLoads = 0;
  const follow = await completeSolace({
    loadConsent: async () => {
      followLoads += 1;
      return { state: "enabled" };
    },
    jsonMode: true,
    post: async (model, jsonMode) => {
      followUp.push({ model, jsonMode });
      return { status: followUp.length === 1 ? 503 : 400 };
    },
  });
  assert.deepEqual(followUp, [
    { model: PRIMARY_MODEL, jsonMode: true },
    { model: FALLBACK_MODEL, jsonMode: true },
  ]);
  assert.equal(followLoads, 3);
  assert.equal(follow.response.status, 400);
  assert.equal(follow.jsonMode, true);

  const stuck: Array<{ model: string; jsonMode: boolean }> = [];
  const held = await completeSolace({
    loadConsent: enabled,
    jsonMode: true,
    post: async (model, jsonMode) => {
      stuck.push({ model, jsonMode });
      return { status: 400 };
    },
  });
  assert.deepEqual(stuck, [{ model: PRIMARY_MODEL, jsonMode: true }]);
  assert.equal(held.response.status, 400);
  assert.equal(held.jsonMode, true);

  let blockedPosts = 0;
  await assert.rejects(
    () => completeSolace({
      loadConsent: async () => {
        throw new Error("AI is turned off for this account.");
      },
      jsonMode: true,
      post: async () => {
        blockedPosts += 1;
        return { status: 200 };
      },
    }),
    /turned off/,
  );
  await assert.rejects(
    () => postConsentedModels({
      loadConsent: async () => null,
      post: async () => {
        blockedPosts += 1;
        return { status: 200 };
      },
    }),
    /turned off/,
  );
  assert.equal(blockedPosts, 0);
  assert.equal(mayDispatchAi("disabled"), false);
  assert.equal(guestMayEnableAi(`guest_${"ab".repeat(16)}`), false);

  const server = readFileSync(new URL("./server.ts", import.meta.url), "utf8");
  assert.match(server, /postConsentedModels\(/);
  assert.match(server, /completeSolace\(/);
  assert.match(server, /downgradeStructured/);
  assert.match(server, /complete\(thread\(evidenceText\), jsonMode, true\)/);
  assert.match(server, /complete\(thread\(grounded\), jsonMode\)/);
  assert.equal(server.includes("complete(thread(grounded), jsonMode, true)"), false);
  assert.match(server, /JSON\.stringify\(\{ \.\.\.body, model \}\)/);
  assert.match(server, /Couldn’t answer just now\. Try again\./);
  assert.equal(server.includes("grok-4.3"), false);
  assert.equal(server.includes("grok-4.5"), false);
});
