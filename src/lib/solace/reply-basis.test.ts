import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { mayDispatchAi } from "../ai/consent.ts";
import { guestMayEnableAi } from "../auth/sandbox-guest.ts";
import { bindReferenceAccount, bindReferenceConversation, offerReference, peekReference, resetReferenceSurface } from "./reference-surface.ts";
import {
  describeJournalCitation,
  describeReplyBasis,
  locatedAfterReference,
  referenceRequestAllowed,
  settleModelReply,
  type OwnedCard,
} from "./reference-card.ts";

const cited: OwnedCard = {
  ownerId: "reader-a",
  deckId: "72",
  cardId: "7",
  deckName: "Glass Test",
  name: "Dawn",
  keywords: "patient guidance",
  upright: "UPRIGHT_PRIVATE",
  reversed: "REVERSED_PRIVATE",
};

const sharedOnly: OwnedCard = {
  ...cited,
  cardId: "8",
  name: "Lantern",
  upright: "HIDDEN_BODY",
};

test("a reply basis names only a recorded source", () => {
  const packet = {
    cards: [
      { ...cited, evidenceId: "c1" },
      { ...sharedOnly, evidenceId: "c2" },
    ],
    journals: [{ evidenceId: "j1", category: "card" as const, entryId: "entry-1", title: "Past", when: "2026-01-01", body: "JOURNAL_PRIVATE" }],
  };
  const settled = settleModelReply({
    raw: JSON.stringify({
      schema: "solace-reply/1",
      text: "Dawn suggests a departure. I used the lantern because of the dream.",
      showReference: { evidenceId: "c1" },
      sourceIds: ["c1", "j1", "not-real"],
    }),
    packet,
  });
  assert.equal(settled.reference?.grounding, "provided");
  assert.equal(settled.reference?.cardName, "Dawn");
  const basis = describeReplyBasis(settled.reference);
  assert.match(basis, /Installed card text supplied for this reply/);
  assert.match(basis, /Not drawn/);
  assert.match(basis, /not a record of why the reply was written/);
  assert.match(basis, /Other shared context was not recorded/);
  assert.equal(basis.includes("Lantern"), false);
  assert.equal(basis.includes("HIDDEN_BODY"), false);
  assert.equal(basis.includes("UPRIGHT_PRIVATE"), false);
  assert.equal(basis.includes("JOURNAL_PRIVATE"), false);
  assert.equal(basis.includes("c1"), false);
  assert.equal(basis.includes("because of the dream"), false);
  assert.equal(settled.reference?.sources.some((source) => source.kind === "card" && source.cardName === "Lantern"), false);

  const after = locatedAfterReference(sharedOnly);
  const shared = describeReplyBasis(after);
  assert.match(shared, /Not cited in the reply/);
  assert.match(shared, /Other shared context was not recorded/);
  assert.equal(shared.includes("HIDDEN_BODY"), false);

  assert.equal(describeReplyBasis(null), "A source for this reply was not recorded.");
  const ambiguous = settleModelReply({
    raw: "Which card do you mean?",
    packet: { cards: [], journals: [], ask: "Which card do you mean?" },
  });
  assert.equal(ambiguous.reference, null);
  assert.equal(describeReplyBasis(ambiguous.reference), "A source for this reply was not recorded.");

  assert.equal(referenceRequestAllowed({ ai: false, lookup: true, reference: true }), false);
  assert.equal(referenceRequestAllowed({ ai: true, lookup: false, reference: true }), false);
  assert.equal(referenceRequestAllowed({ ai: true, lookup: true, reference: false }), false);
  assert.equal(mayDispatchAi("disabled"), false);
  const guest = `guest_${"cd".repeat(16)}`;
  assert.equal(guestMayEnableAi(guest), false);
  const hidden = describeJournalCitation({
    source: { category: "card", entryId: "entry-1" },
    access: { card: false, dream: false, ritual: false, solace: false },
    guest: true,
    accountVerified: false,
    live: { id: "entry-1", title: "JOURNAL_PRIVATE", when: "" },
  });
  assert.equal(hidden.status, "unavailable");
  assert.equal(hidden.summary.includes("JOURNAL_PRIVATE"), false);

  resetReferenceSurface();
  bindReferenceAccount("reader-a");
  bindReferenceConversation("talk-a");
  assert.equal(offerReference({ ...settled.reference!, accountId: "reader-a", conversationId: "talk-a", replyKey: "reply-1" }), "shown");
  bindReferenceConversation("talk-b");
  assert.equal(peekReference().shown, null);
  bindReferenceAccount("reader-b");
  assert.equal(peekReference().shown, null);
  resetReferenceSurface();

  const ui = readFileSync(new URL("../../components/solace-reference.tsx", import.meta.url), "utf8");
  assert.equal(ui.includes("describeReplyBasis(offer)"), true);
  assert.equal(ui.includes("clearReference()"), true);
  assert.equal(ui.includes("because Solace"), false);
});
