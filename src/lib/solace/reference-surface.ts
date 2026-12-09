import { peekTableFaces, referenceEdge, resetTableFaces, subscribeTableFaces } from "@/lib/solace/reference-edge";
import type { AcceptedReference } from "@/lib/solace/reference-card";

export type ReferenceOffer = AcceptedReference & {
  accountId: string;
  conversationId: string;
  replyKey: string;
};

type Surface = {
  accountId: string | null;
  conversationId: string | null;
  shown: ReferenceOffer | null;
  pending: ReferenceOffer | null;
  detail: boolean;
  edgeArmed: boolean;
  correctedEdge: { deckId: string; cardId: string } | null;
  dismissed: Set<string>;
};

const listeners = new Set<() => void>();

function empty(accountId: string | null = null): Surface {
  return { accountId, conversationId: null, shown: null, pending: null, detail: false, edgeArmed: false, correctedEdge: null, dismissed: new Set() };
}

let surface: Surface = empty();

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeReference(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function peekReference() {
  return surface;
}

export function resetReferenceSurface() {
  surface = empty();
  resetTableFaces();
  emit();
}

export function bindReferenceAccount(accountId: string | null) {
  if (surface.accountId === accountId) return;
  surface = empty(accountId);
  resetTableFaces();
  emit();
}

export function bindReferenceConversation(conversationId: string | null) {
  if (surface.conversationId === conversationId) return;
  surface = { ...surface, conversationId, shown: null, pending: null, detail: false, edgeArmed: false, correctedEdge: null };
  resetTableFaces();
  emit();
}

function current(offer: ReferenceOffer) {
  return offer.accountId === surface.accountId && offer.conversationId === surface.conversationId && !surface.dismissed.has(offer.replyKey);
}

export function offerReference(offer: ReferenceOffer) {
  if (!current(offer)) return "rejected" as const;
  if (surface.detail && surface.shown && surface.shown.replyKey !== offer.replyKey) {
    surface = { ...surface, pending: offer };
    emit();
    return "deferred" as const;
  }
  surface = { ...surface, shown: offer, pending: null, edgeArmed: false, correctedEdge: null };
  emit();
  return "shown" as const;
}

export function openReferenceDetail() {
  if (!surface.shown) return;
  surface = { ...surface, detail: true };
  emit();
}

export function closeReferenceDetail() {
  const pending = surface.pending && current(surface.pending) ? surface.pending : null;
  surface = { ...surface, shown: pending ?? surface.shown, pending: null, detail: false, edgeArmed: pending ? false : surface.edgeArmed, correctedEdge: pending ? null : surface.correctedEdge };
  emit();
}

export function dismissReference() {
  if (surface.shown) surface.dismissed.add(surface.shown.replyKey);
  if (surface.pending) surface.dismissed.add(surface.pending.replyKey);
  surface = { ...surface, shown: null, pending: null, detail: false, edgeArmed: false, correctedEdge: null };
  emit();
}

/** Close returns to the opener. Dismiss does not move focus onto another control. */
export function restoreReferenceFocus(event: { preventDefault(): void }, opener: { focus(): void } | null, restore: boolean) {
  event.preventDefault();
  if (restore) opener?.focus();
}

export function clearReference() {
  surface = { ...surface, shown: null, pending: null, detail: false, edgeArmed: false, correctedEdge: null };
  resetTableFaces();
  emit();
}

export function setReferenceEdge(armed: boolean) {
  if (!surface.shown) return;
  surface = { ...surface, edgeArmed: armed };
  emit();
}

/** The reader may correct the visual target, not Solace's original citation or reply. */
export function correctReferenceEdge(expected: ReferenceOffer, target: { deckId: string; cardId: string } | null) {
  if (surface.shown !== expected || !current(expected)) return false;
  if (target && referenceEdge(target, peekTableFaces(), true).status !== "mark") return false;
  surface = {
    ...surface,
    correctedEdge: target && { deckId: target.deckId, cardId: target.cardId },
    edgeArmed: Boolean(target) || surface.edgeArmed,
  };
  emit();
  return true;
}

subscribeTableFaces(() => {
  if (!surface.correctedEdge || referenceEdge(surface.correctedEdge, peekTableFaces(), true).status === "mark") return;
  surface = { ...surface, correctedEdge: null, edgeArmed: false };
  emit();
});
