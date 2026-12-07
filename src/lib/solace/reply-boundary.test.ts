import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { guestMayEnableAi } from "../auth/sandbox-guest.ts";
import { assignEvidence, explicitAmbiguityReply, ordinaryReferenceDecision, proposalEvidence, referenceRequestAllowed, selectReferenceCards, settleModelReply, type OwnedCard } from "./reference-card.ts";
import { prepareSolaceOutbound } from "./resonance.ts";

const LIBRARY: OwnedCard[] = [
  { ownerId: "reader-a", deckId: "72", deckName: "Glass Test", cardId: "7", name: "Dawn", upright: "FOCUS_MEANING" },
  { ownerId: "reader-a", deckId: "72", deckName: "Glass Test", cardId: "8", name: "Dawn" },
  { ownerId: "reader-a", deckId: "73", deckName: "Copper Test", cardId: "7", name: "Dawn" },
  { ownerId: "reader-a", deckId: "80", deckName: "Glass Copy", cardId: "3", name: "Lantern" },
  { ownerId: "reader-a", deckId: "81", deckName: "Thought Tarot", cardId: "8", name: "Eight of Disks" },
  { ownerId: "reader-b", deckId: "99", deckName: "Private Test", cardId: "7", name: "Dawn", upright: "HIDDEN_READING" },
];

function reply(text: string, extra: Record<string, unknown> = {}) {
  return JSON.stringify({ schema: "solace-reply/1", text, ...extra });
}

test("an explicit ambiguity stays a question, and an exact or consented card still shows", () => {
  let calls = 0;
  const previous = globalThis.fetch;
  globalThis.fetch = (() => {
    calls += 1;
    return Promise.resolve(new Response(""));
  }) as typeof fetch;
  const before = JSON.stringify(LIBRARY);

  const named = selectReferenceCards({
    accountId: "reader-a",
    cards: LIBRARY,
    focus: [{ deckId: "72", cardId: "7" }],
    message: 'Tell me about "Dawn"',
  });
  const focused = assignEvidence(named.cards, []);
  const ambiguousFocus = { ...focused, ask: named.ask };
  const claim = "I'll use the Glass Test Dawn, card 7.";
  const shownFocus = settleModelReply({
    raw: reply(claim, { showReference: { evidenceId: "c1" }, proposeReference: { deckName: "Glass Test", cardName: "Dawn" } }),
    packet: ambiguousFocus,
  });
  const focusDecision = ordinaryReferenceDecision({ packet: ambiguousFocus, settled: shownFocus });
  const early = explicitAmbiguityReply(ambiguousFocus);
  assert.deepEqual(early, { text: named.ask, reference: null });
  assert.equal(shownFocus.reference, null);
  assert.equal(shownFocus.propose, null);
  assert.equal(focusDecision.text, named.ask);
  assert.equal(focusDecision.reference, null);
  assert.equal(focusDecision.followProposal, false);
  assert.equal(focusDecision.text.includes(claim), false);
  assert.equal(focusDecision.text.includes("Glass"), false);
  assert.equal(focusDecision.text.includes("Dawn"), false);
  assert.equal(focusDecision.text.includes("card 7"), false);
  assert.equal(focusDecision.text.includes("FOCUS_MEANING"), false);
  assert.equal(focusDecision.text.includes("HIDDEN_READING"), false);
  assert.equal(focusDecision.text.includes("Private"), false);
  assert.equal(JSON.stringify(focusDecision).includes("72"), false);
  const repeated = ordinaryReferenceDecision({ packet: ambiguousFocus, settled: { ...shownFocus, text: focusDecision.text } });
  assert.equal(repeated.text, focusDecision.text);

  const same = selectReferenceCards({
    accountId: "reader-a",
    cards: LIBRARY,
    focus: [{ deckId: "72", cardId: "8" }],
    message: 'Tell me about "Dawn" from my Glass Test deck',
  });
  const samePacket = { ...assignEvidence(same.cards, []), ask: same.ask };
  const sameShown = settleModelReply({
    raw: reply("I'll use card 8, the other Dawn.", { showReference: { evidenceId: "c1" } }),
    packet: samePacket,
  });
  const sameDecision = ordinaryReferenceDecision({ packet: samePacket, settled: sameShown });
  assert.equal(same.resolution, "ambiguous");
  assert.equal(sameDecision.text, same.ask);
  assert.equal(sameDecision.reference, null);
  assert.equal(sameDecision.followProposal, false);
  assert.match(sameDecision.text, /Which card do you mean/);
  assert.equal(sameDecision.text.includes("72"), false);
  assert.equal(sameDecision.text.includes("card 7"), false);
  assert.equal(sameDecision.text.includes("card 8"), false);
  assert.equal(sameDecision.text.includes("Dawn"), false);
  assert.equal(sameDecision.text.includes("HIDDEN_READING"), false);

  const competingProposal = { deckName: "Thought Tarot", cardName: "Eight of Disks" };
  const competingPacket = proposalEvidence(LIBRARY, "reader-a", competingProposal);
  assert.equal(competingPacket.cards.length, 1);
  assert.equal(competingPacket.cards[0]?.deckId, "81");
  const competing = settleModelReply({
    raw: reply("Then the other.", {
      showReference: { evidenceId: "c1" },
      proposeReference: competingProposal,
    }),
    packet: ambiguousFocus,
  });
  const competingDecision = ordinaryReferenceDecision({
    packet: ambiguousFocus,
    settled: competing,
    proposalPacket: competingPacket,
  });
  assert.equal(competing.propose, null);
  assert.equal(competing.reference, null);
  assert.equal(competingDecision.followProposal, false);
  assert.equal(competingDecision.reference, null);
  assert.equal(competingDecision.text, named.ask);
  assert.equal(competingDecision.text.includes("Then the other"), false);
  assert.equal(competingDecision.text.includes("Eight of Disks"), false);
  assert.equal(competingDecision.text.includes("81"), false);

  const open = { cards: [], journals: [] };
  const modelOnly = { deckName: "Glass Test", cardName: "Dawn" };
  const modelSettled = settleModelReply({
    raw: reply("I'll use the Glass Test Dawn.", { proposeReference: modelOnly }),
    packet: open,
  });
  const modelPacket = proposalEvidence(LIBRARY, "reader-a", modelOnly);
  const modelDecision = ordinaryReferenceDecision({ packet: open, settled: modelSettled, proposalPacket: modelPacket });
  assert.equal(modelPacket.cards.length, 0);
  assert.equal(modelPacket.ask, "More than one installed card matches this title. None was chosen. Which card do you mean?");
  assert.equal(/\d/.test(modelPacket.ask ?? ""), false);
  assert.equal((modelPacket.ask ?? "").includes("HIDDEN_READING"), false);
  assert.equal((modelPacket.ask ?? "").includes("Private"), false);
  assert.equal(modelDecision.text, modelPacket.ask);
  assert.equal(modelDecision.text.includes("Glass"), false);
  assert.equal(modelDecision.text.includes("Dawn"), false);
  assert.equal(modelDecision.reference, null);
  assert.equal(modelDecision.followProposal, false);
  const quiet = settleModelReply({
    raw: reply("The evening was quiet.", { proposeReference: modelOnly }),
    packet: open,
  });
  const quietDecision = ordinaryReferenceDecision({ packet: open, settled: quiet, proposalPacket: modelPacket });
  assert.equal(quietDecision.text, "The evening was quiet.");
  assert.equal(quietDecision.reference, null);
  assert.equal(quietDecision.followProposal, false);
  const vagueDeck = proposalEvidence(LIBRARY, "reader-a", { deckName: "Glass", cardName: "Dawn" });
  assert.equal(vagueDeck.cards.length, 0);
  assert.match(vagueDeck.ask ?? "", /Ask again with the deck's full name/);
  assert.equal((vagueDeck.ask ?? "").includes("99"), false);
  const vagueDecision = ordinaryReferenceDecision({
    packet: open,
    settled: modelSettled,
    proposalPacket: vagueDeck,
  });
  assert.equal(vagueDecision.text, vagueDeck.ask);
  assert.equal(vagueDecision.text?.includes("Glass"), false);
  assert.equal(vagueDecision.reference, null);
  assert.equal(vagueDecision.followProposal, false);

  const copper = selectReferenceCards({
    accountId: "reader-a",
    cards: LIBRARY,
    message: 'Tell me about "Dawn" from my Copper deck',
  });
  const copperPacket = assignEvidence(copper.cards, []);
  const copperSettled = settleModelReply({
    raw: reply("Copper dawn.", { showReference: { evidenceId: "c1" } }),
    packet: copperPacket,
  });
  const copperDecision = ordinaryReferenceDecision({ packet: copperPacket, settled: copperSettled });
  assert.equal(copper.ask, "");
  assert.equal(explicitAmbiguityReply(copperPacket), null);
  assert.equal(copperDecision.reference?.deckId, "73");
  assert.equal(copperDecision.reference?.cardId, "7");
  assert.equal(copperDecision.followProposal, false);
  assert.equal(copperDecision.text, "Copper dawn.");

  const consented = selectReferenceCards({
    accountId: "reader-a",
    cards: LIBRARY,
    focus: [{ deckId: "72", cardId: "7" }],
    message: "What about this card?",
  });
  const consentedPacket = assignEvidence(consented.cards, []);
  const consentedSettled = settleModelReply({
    raw: reply("This one.", { showReference: { evidenceId: "c1" } }),
    packet: consentedPacket,
  });
  const consentedDecision = ordinaryReferenceDecision({ packet: consentedPacket, settled: consentedSettled });
  assert.equal(consented.ask, "");
  assert.equal(explicitAmbiguityReply(consentedPacket), null);
  assert.equal(consentedDecision.reference?.deckId, "72");
  assert.equal(consentedDecision.reference?.cardId, "7");
  assert.equal(consentedDecision.followProposal, false);
  assert.equal(consentedDecision.text, "This one.");

  const unique = proposalEvidence(LIBRARY, "reader-a", competingProposal);
  const uniqueSettled = settleModelReply({
    raw: reply("The work.", { proposeReference: competingProposal }),
    packet: open,
  });
  const uniqueDecision = ordinaryReferenceDecision({ packet: open, settled: uniqueSettled, proposalPacket: unique });
  assert.equal(uniqueDecision.followProposal, true);
  assert.equal(uniqueDecision.reference, null);
  const grounded = settleModelReply({
    raw: "The work, attended.",
    packet: unique,
    groundedProposal: unique.cards[0],
  });
  const groundedDecision = ordinaryReferenceDecision({ packet: unique, settled: grounded });
  assert.equal(groundedDecision.reference?.deckId, "81");
  assert.equal(groundedDecision.reference?.cardId, "8");

  assert.equal(referenceRequestAllowed({ ai: false, lookup: true, reference: true }), false);
  assert.equal(referenceRequestAllowed({ ai: true, lookup: true, reference: false }), false);
  assert.equal(prepareSolaceOutbound({ ai: false, lookup: true, reference: true, message: 'Tell me about "Dawn"', revealed: null, reading: null }), null);
  assert.equal(guestMayEnableAi(`guest_${"ab".repeat(16)}`), false);
  const server = readFileSync(new URL("./server.ts", import.meta.url), "utf8");
  const authorized = server.indexOf("await requireAiEnabled(context.userId)");
  const lookup = server.indexOf("packet = await referencePacketFor");
  const earlyReturn = server.indexOf("explicitAmbiguityReply(packet)");
  const completion = server.indexOf("await complete(");
  assert.ok(authorized !== -1 && authorized < lookup && lookup < earlyReturn && earlyReturn < completion);
  assert.equal(server.includes("if (early) return { text: early.text.slice(0, 4000), reference: null }"), true);
  assert.equal(server.includes("ordinaryReferenceDecision"), true);
  assert.equal(server.includes("proposalEvidence"), true);
  assert.equal(server.includes("isSandboxGuestId(userId)"), true);
  assert.equal(server.includes("referenceOn ? reference : null"), true);
  assert.equal(server.includes("peekFaceUp"), false);
  assert.equal(JSON.stringify(LIBRARY), before);
  assert.equal(calls, 0);
  globalThis.fetch = previous;
});
