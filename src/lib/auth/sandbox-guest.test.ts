import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  guestMayClaimOrphanDecks,
  guestMayEnableAi,
  isGuestToken,
  isSandboxGuestId,
  selectGuestCredential,
} from "./sandbox-guest.ts";

describe("sandbox guests", () => {
  const guest = `guest_${"ab".repeat(16)}`;

  it("recognizes only a fresh guest id", () => {
    assert.equal(isSandboxGuestId(guest), true);
    assert.equal(isSandboxGuestId("dev-user"), false);
    assert.equal(isSandboxGuestId("user_123"), false);
    assert.equal(isSandboxGuestId(null), false);
  });

  it("does not let a guest turn on model calls or adopt existing decks", () => {
    assert.equal(guestMayEnableAi(guest), false);
    assert.equal(guestMayClaimOrphanDecks(guest), false);
    assert.equal(guestMayEnableAi("account-1"), true);
    assert.equal(guestMayClaimOrphanDecks("account-1"), true);
  });

  it("keeps the cookie when a second token is also presented", () => {
    const cookie = "a".repeat(43);
    const header = "b".repeat(43);
    assert.equal(isGuestToken(cookie), true);
    assert.equal(selectGuestCredential(cookie, header), cookie);
    assert.equal(selectGuestCredential(null, header), header);
    assert.equal(selectGuestCredential("short", header), header);
    assert.equal(selectGuestCredential("short", "also-short"), null);
  });
});
