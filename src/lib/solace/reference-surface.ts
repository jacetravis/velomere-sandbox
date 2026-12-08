import { resetTableFaces } from "@/lib/solace/reference-edge";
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
  dismissed: Set<string>;
};

const listeners = new Set<() => void>();

function empty(accountId: string | null = null): Surface {
  return { accountId, conversationId: null, shown: null, pending: null, detail: false, edgeArmed: false, dismissed: new Set() };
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
  surface = { ...surface, conversationId, shown: null, pending: null, detail: false, edgeArmed: false };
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
  surface = { ...surface, shown: offer, pending: null, edgeArmed: false };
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
  surface = { ...surface, shown: pending ?? surface.shown, pending: null, detail: false, edgeArmed: pending ? false : surface.edgeArmed };
  emit();
}

export function dismissReference() {
  if (surface.shown) surface.dismissed.add(surface.shown.replyKey);
  if (surface.pending) surface.dismissed.add(surface.pending.replyKey);
  surface = { ...surface, shown: null, pending: null, detail: false, edgeArmed: false };
  emit();
}

/** Close returns to the opener. Dismiss does not move focus onto another control. */
export function restoreReferenceFocus(event: { preventDefault(): void }, opener: { focus(): void } | null, restore: boolean) {
  event.preventDefault();
  if (restore) opener?.focus();
}

export function clearReference() {
  surface = { ...surface, shown: null, pending: null, detail: false, edgeArmed: false };
  resetTableFaces();
  emit();
}

export function setReferenceEdge(armed: boolean) {
  if (!surface.shown) return;
  surface = { ...surface, edgeArmed: armed };
  emit();
}
