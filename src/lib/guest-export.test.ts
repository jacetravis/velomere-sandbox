import assert from "node:assert/strict";
import test from "node:test";
import { strToU8, zipSync } from "fflate";
import { GUEST_COOKIE_MAX_AGE_SECONDS } from "./auth/sandbox-guest.ts";
import { assertGuestArchive, decideGuestExport, guestStorageCopy } from "./guest-export.ts";

const selfId = `guest_${"ab".repeat(16)}`;
const otherId = `guest_${"cd".repeat(16)}`;

function zip(files: Record<string, string>) {
  const packed: Record<string, Uint8Array> = {};
  for (const [name, text] of Object.entries(files)) packed[name] = strToU8(text);
  return zipSync(packed);
}

test("guest storage copy does not promise a lifetime the browser can break", () => {
  const copy = guestStorageCopy();
  assert.equal(copy.cookieMaxAgeSeconds, GUEST_COOKIE_MAX_AGE_SECONDS);
  assert.equal(copy.cookieMaxAgeSeconds, 60 * 60 * 24 * 400);
  assert.match(copy.summary, /this browser/i);
  assert.match(copy.summary, /not an account/i);
  assert.match(copy.summary, /clear site data/i);
  assert.doesNotMatch(`${copy.summary}\n${copy.scope}`, /400 days|forever|permanent|guaranteed|never expires|never be deleted/i);
  assert.match(copy.scope, /credential/);
  assert.match(copy.scope, /cookies/);
  assert.match(copy.scope, /physical shuffle/);
  assert.match(copy.scope, /another browser/);
  assert.match(copy.scope, /nothing already stored is changed/i);
});

test("a synthetic guest export keeps that guest's reading and no secret fields", () => {
  const library = {
    readings: [{ id: "reading-kept", cardName: "Kept Stone", notes: "synthetic-reading-keep-7f3a" }],
  };
  const decks = [{ id: 3, name: "Synthetic", locked: false, ownerId: selfId }];
  const decision = decideGuestExport({ userId: selfId, library, decks });
  assert.equal(decision.ok, true);
  assert.equal(decision.library, library);
  const packed = JSON.stringify(decision);
  assert.match(packed, /synthetic-reading-keep-7f3a/);
  assert.doesNotMatch(packed, /solace-sandbox-guest-token|solace_sandbox_guest|DATABASE_URL|PRIVATE KEY|solace-physical-v1:/);
  const bytes = zip({
    "manifest.json": JSON.stringify({ kind: "solace-archive", version: 1, decks: [{ id: 3, name: "Synthetic" }] }),
    "library.json": JSON.stringify(library),
  });
  assert.doesNotThrow(() => assertGuestArchive(bytes, selfId));
});

test("another guest, a secret, or a broken file is not exported and stored data stays put", () => {
  const library = { readings: [{ notes: "synthetic-reading-keep-7f3a" }] };
  const before = JSON.stringify(library);
  const foreignDecks = [{ id: 9, name: "Not mine", locked: false, ownerId: otherId }];
  const foreign = decideGuestExport({ userId: selfId, library, decks: foreignDecks });
  assert.equal(foreign.ok, false);
  assert.equal(foreign.reason, "This export is not available.");
  assert.equal(foreign.library, library);
  assert.equal(foreign.decks, foreignDecks);
  assert.equal(JSON.stringify(library), before);

  const leaked = { readings: library.readings, leak: "solace-sandbox-guest-token" };
  const secret = decideGuestExport({ userId: selfId, library: leaked, decks: [] });
  assert.equal(secret.ok, false);
  assert.equal(secret.library, leaked);

  const otherBrowser = decideGuestExport({
    userId: selfId,
    library,
    decks: [],
    text: JSON.stringify({ note: otherId }),
  });
  assert.equal(otherBrowser.ok, false);
  assert.equal(otherBrowser.library, library);

  assert.throws(() => assertGuestArchive(new Uint8Array([1, 2, 3, 4]), selfId), /not available/);
  assert.equal(JSON.stringify(library), before);
  assert.throws(
    () => assertGuestArchive(zip({ "library.json": JSON.stringify({ readings: [], token: "solace_sandbox_guest" }) }), selfId),
    /not available/,
  );
  assert.equal(JSON.stringify(library), before);
});
