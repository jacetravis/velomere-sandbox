import assert from "node:assert/strict";
import test from "node:test";
import { strFromU8, unzipSync } from "fflate";
import { GUEST_COOKIE_MAX_AGE_SECONDS } from "./auth/sandbox-guest.ts";
import { GUEST_ARCHIVE_KIND, GUEST_EXPORT_INCLUDES, buildGuestArchive, guestStorageCopy } from "./guest-export.ts";

const selfId = `guest_${"ab".repeat(16)}`;
const otherId = `guest_${"cd".repeat(16)}`;

const reading = {
  id: "reading-kept",
  cardName: "Kept Stone",
  suit: "cups",
  rank: "ace",
  orientation: "upright",
  notes: "synthetic-reading-keep-7f3a",
  question: "synthetic question",
  pulledAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  deckName: "Synthetic",
  manual: true,
  image: "data:image/png;base64,SECRET",
  token: "solace-sandbox-guest-token",
};

function archiveOf(input: Parameters<typeof buildGuestArchive>[0]) {
  const bytes = buildGuestArchive(input);
  const files = unzipSync(bytes);
  return {
    bytes,
    names: Object.keys(files).sort(),
    manifest: JSON.parse(strFromU8(files["manifest.json"])) as {
      kind: string;
      ownerId: string;
      includes: string[];
      omits: string[];
      decks: { id: number; name: string; locked: boolean; active: boolean }[];
    },
    library: JSON.parse(strFromU8(files["library.json"])) as {
      readings: Record<string, unknown>[];
      dreams: unknown[];
      rituals: unknown[];
      conversations: unknown[];
      labels: unknown[];
    },
  };
}

test("guest storage copy matches the allowlist and does not promise a lifetime", () => {
  const copy = guestStorageCopy();
  assert.equal(copy.cookieMaxAgeSeconds, GUEST_COOKIE_MAX_AGE_SECONDS);
  assert.equal(copy.cookieMaxAgeSeconds, 60 * 60 * 24 * 400);
  assert.match(copy.summary, /this browser/i);
  assert.match(copy.summary, /not an account/i);
  assert.match(copy.summary, /clear site data/i);
  assert.match(copy.summary, /same browser again/i);
  assert.match(copy.summary, /private window, another browser or device/i);
  assert.match(copy.summary, /Unsaved drafts and Undo are not kept/i);
  assert.match(copy.summary, /nothing is synced/i);
  assert.match(copy.scope, /readings, dreams, rituals, conversation text, labels, and deck names/);
  assert.match(copy.scope, /private journal entries/);
  assert.match(copy.scope, /Anyone with the file can read that text/);
  assert.match(copy.scope, /custom spreads, table card order, saved preferences, Undo/);
  assert.match(copy.scope, /browser-local file is library-only and cannot be restored/);
  assert.match(copy.scope, /does not sync/);
  assert.doesNotMatch(`${copy.summary}\n${copy.scope}`, /400 days|forever|permanent|guaranteed|never expires|never be deleted|unlocked deck cards|table settings/i);
});

test("a guest archive copies only allowlisted fields from that guest", () => {
  const readings = [reading];
  const decks = [{ id: 3, name: "Synthetic", locked: false, active: true, ownerId: selfId, imageUrl: "/secret" }];
  const before = JSON.stringify({ readings, decks });
  const archive = archiveOf({
    userId: selfId,
    readings,
    dreams: [],
    rituals: [],
    conversations: [{ id: "c1", savedAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", turns: [{ role: "user", content: "hello" }], secret: "no" }],
    labels: [{ id: "l1", name: "Stone", color: "#111", extra: true }],
    decks,
  });
  assert.deepEqual(archive.names, ["library.json", "manifest.json"]);
  assert.equal(archive.manifest.kind, GUEST_ARCHIVE_KIND);
  assert.equal(archive.manifest.ownerId, selfId);
  assert.deepEqual(archive.manifest.includes, [...GUEST_EXPORT_INCLUDES]);
  assert.deepEqual(archive.manifest.decks, [{ id: 3, name: "Synthetic", locked: false, active: true }]);
  assert.deepEqual(Object.keys(archive.library).sort(), ["conversations", "dreams", "labels", "readings", "rituals"]);
  assert.equal(archive.library.readings[0]?.notes, "synthetic-reading-keep-7f3a");
  assert.equal(archive.library.readings[0]?.cardName, "Kept Stone");
  assert.equal("image" in archive.library.readings[0], false);
  assert.equal("token" in archive.library.readings[0], false);
  const packed = Buffer.from(archive.bytes).toString("utf8");
  assert.doesNotMatch(packed, /solace-sandbox-guest-token|DATABASE_URL|solace-physical-v1:|data:image/);
  assert.equal(JSON.stringify({ readings, decks }), before);
});

test("another guest, a secret in an included field, or a non-guest does not export and leaves inputs in place", () => {
  const readings = [{ ...reading }];
  const foreignDecks = [{ id: 9, name: "Not mine", locked: false, active: false, ownerId: otherId }];
  const before = JSON.stringify({ readings, foreignDecks });
  assert.throws(() => buildGuestArchive({
    userId: selfId,
    readings,
    dreams: [],
    rituals: [],
    conversations: [],
    labels: [],
    decks: foreignDecks,
  }), /not available/);
  assert.throws(() => buildGuestArchive({
    userId: selfId,
    readings: [{ ...reading, notes: `see ${otherId}` }],
    dreams: [],
    rituals: [],
    conversations: [],
    labels: [],
    decks: [],
  }), /not available/);
  assert.throws(() => buildGuestArchive({
    userId: selfId,
    readings: [{ ...reading, notes: "solace_sandbox_guest" }],
    dreams: [],
    rituals: [],
    conversations: [],
    labels: [],
    decks: [],
  }), /not available/);
  assert.throws(() => buildGuestArchive({
    userId: "account-1",
    readings,
    dreams: [],
    rituals: [],
    conversations: [],
    labels: [],
    decks: [],
  }), /not available/);
  assert.equal(JSON.stringify({ readings, foreignDecks }), before);
});
