/**
 * What a single-card companion draft review is allowed to do.
 * A missing, stale, mismatched, locked, or multi-card preview cannot replace the current picture.
 */

/**
 * @param {{
 *   selectedId: string | null,
 *   candidate: {
 *     membershipId?: string,
 *     renderId?: string | null,
 *     imageUrl?: string | null,
 *     geometryUrl?: string | null,
 *     presentationVersion?: number | null,
 *     sceneHash?: string | null,
 *   } | null,
 *   card: {
 *     membershipId?: string,
 *     imageUrl?: string | null,
 *     geometryUrl?: string | null,
 *     locked?: boolean,
 *     presentationVersion?: number | null,
 *     sceneHash?: string | null,
 *   } | null,
 *   jobSize: number,
 * }} input
 */
export function companionDraftReview({ selectedId, candidate, card, jobSize }) {
  const geometryUrl = candidate?.geometryUrl || card?.geometryUrl || null;
  const draftUrl = candidate?.imageUrl || null;
  const currentUrl = card?.imageUrl || null;
  const distinctCurrent = Boolean(currentUrl && currentUrl !== geometryUrl);
  const review = {
    draftLabel: "Draft",
    currentLabel: distinctCurrent ? "Current artwork" : null,
    geometryLabel: geometryUrl ? "Original geometry" : null,
    draftUrl,
    currentUrl: distinctCurrent ? currentUrl : null,
    geometryUrl,
    approve: false,
    reject: false,
    reason: "Nothing was replaced.",
  };
  if (!selectedId || !candidate || candidate.membershipId !== selectedId) {
    return { ...review, reason: "Choose the card this draft belongs to. Nothing was replaced." };
  }
  if (!card || card.membershipId !== selectedId) {
    return { ...review, reason: "That card is not the selected one. Nothing was replaced." };
  }
  if (jobSize !== 1) {
    return { ...review, reason: "This preview includes more than the selected card. Nothing was replaced." };
  }
  if (card.locked) {
    return { ...review, reason: "This card is locked. Nothing was replaced." };
  }
  if (!candidate.renderId || !draftUrl) {
    return { ...review, reason: "That draft is missing. Nothing was replaced." };
  }
  if (draftUrl === geometryUrl) {
    return { ...review, reason: "This picture is not a separate companion draft. Nothing was replaced." };
  }
  if (
    card.presentationVersion != null &&
    candidate.presentationVersion != null &&
    Number(card.presentationVersion) !== Number(candidate.presentationVersion)
  ) {
    return { ...review, reason: "This draft is stale. Nothing was replaced." };
  }
  if (card.sceneHash && candidate.sceneHash && card.sceneHash !== candidate.sceneHash) {
    return { ...review, reason: "This draft does not match the selected card. Nothing was replaced." };
  }
  return { ...review, approve: true, reject: true, reason: "Nothing is replaced until you approve this draft." };
}

/**
 * @param {{
 *   membershipId: string | null,
 *   renderId: string | null,
 *   candidates: Array<{ membershipId?: string, renderId?: string | null }> | null,
 *   locked: boolean,
 * }} input
 * @returns {string | null}
 */
export function companionDraftGate({ membershipId, renderId, candidates, locked }) {
  if (!membershipId || !renderId) return "Choose the card and the draft. Nothing was replaced.";
  if (!Array.isArray(candidates) || candidates.length !== 1) return "This preview is not one card. Nothing was replaced.";
  const only = candidates[0];
  if (!only || only.membershipId !== membershipId || only.renderId !== renderId) {
    return "That draft does not match the selected card. Nothing was replaced.";
  }
  if (locked) return "This card is locked. Nothing was replaced.";
  return null;
}
