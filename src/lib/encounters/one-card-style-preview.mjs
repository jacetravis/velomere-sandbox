/**
 * Read-only decision for one card and one style.
 * A picture is shown only when a staged job or an already-known local file
 * is bound to that exact collection, card, and style. Geometry and another
 * card's picture never count. This function does not generate or write.
 *
 * @param {{
 *   collectionId?: string | null,
 *   membershipId?: string | null,
 *   styleId?: string | null,
 *   currentUrl?: string | null,
 *   geometryUrl?: string | null,
 *   staged?: {
 *     collectionId?: string | null,
 *     jobId?: string | null,
 *     styleId?: string | null,
 *     candidates?: Array<{ membershipId?: string | null, imageUrl?: string | null, geometryUrl?: string | null }> | null,
 *   } | null,
 *   local?: { styleId?: string | null, imageUrl?: string | null, kind?: string | null } | null,
 * }} input
 */
export function oneCardStylePreview(input) {
  const collectionId = text(input.collectionId);
  const membershipId = text(input.membershipId);
  const styleId = text(input.styleId);
  const currentUrl = text(input.currentUrl);
  const geometryUrl = text(input.geometryUrl);
  /**
   * @param {string} reason
   */
  const none = (reason) => ({
    available: false,
    writes: false,
    source: null,
    reason,
    styleUrl: null,
    currentUrl: null,
    geometryUrl: null,
    jobId: null,
    styleCaption: null,
    currentCaption: "Current artwork stays as it is.",
    geometryCaption: "Original geometry stays as it is.",
  });
  if (!collectionId || !membershipId || !styleId) {
    return none("Choose one card and one style. This does not restyle the deck.");
  }
  const staged = input.staged;
  if (staged && text(staged.collectionId) === collectionId && text(staged.styleId) === styleId && text(staged.jobId)) {
    const candidates = Array.isArray(staged.candidates) ? staged.candidates : [];
    const matches = candidates.filter((item) => text(item?.membershipId) === membershipId);
    const others = candidates.filter((item) => text(item?.membershipId) && text(item?.membershipId) !== membershipId);
    if (matches.length === 1) {
      const image = text(matches[0]?.imageUrl);
      const stagedGeometry = text(matches[0]?.geometryUrl);
      const borrowed = others.some((item) => text(item?.imageUrl) && text(item?.imageUrl) === image);
      if (image && image !== stagedGeometry && image !== geometryUrl && image !== currentUrl && !borrowed) {
        return shown({
          source: "staged",
          styleUrl: image,
          currentUrl: currentUrl && currentUrl !== image && currentUrl !== geometryUrl ? currentUrl : null,
          geometryUrl: geometryUrl && geometryUrl !== image ? geometryUrl : null,
          jobId: text(staged.jobId),
          styleCaption: "Staged preview for this card and this style. Not the current artwork and not original geometry.",
        });
      }
    }
  }
  const local = input.local;
  if (local && local.kind === "local" && text(local.styleId) === styleId && text(local.imageUrl)) {
    const image = text(local.imageUrl);
    if (image !== geometryUrl && image !== currentUrl) {
      return shown({
        source: "local",
        styleUrl: image,
        currentUrl: currentUrl && currentUrl !== image && currentUrl !== geometryUrl ? currentUrl : null,
        geometryUrl: geometryUrl && geometryUrl !== image ? geometryUrl : null,
        jobId: null,
        styleCaption: "Already available artwork for this style. Not a new picture and not original geometry.",
      });
    }
  }
  return none("A one-card preview of this style is not available. Nothing was generated, and the deck was not restyled.");
}

/**
 * @param {{ source: "staged" | "local", styleUrl: string, currentUrl: string | null, geometryUrl: string | null, jobId: string | null, styleCaption: string }} view
 */
function shown(view) {
  return {
    available: true,
    writes: false,
    reason: null,
    currentCaption: view.currentUrl ? "Current artwork. Not this style preview." : "No separate current artwork.",
    geometryCaption: view.geometryUrl ? "Original geometry. This file is not the style preview." : "No original geometry file is attached.",
    ...view,
  };
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function text(value) {
  return typeof value === "string" && value.trim() ? value.trim() : "";
}
