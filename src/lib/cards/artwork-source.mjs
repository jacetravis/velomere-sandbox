/**
 * Read-only origin of the file on screen.
 * Companion requires the displayed URL to be the membership render for this card.
 * Usage is not a rights claim; nothing reviewed is stored on the asset.
 *
 * @param {{
 *   cardId?: string | number | null,
 *   shownUrl?: string | null,
 *   geometryUrl?: string | null,
 *   companionUrl?: string | null,
 *   companionCardId?: string | number | null,
 * }} input
 */
export function artworkUse(input) {
  const shown = clean(input.shownUrl);
  const geometry = clean(input.geometryUrl);
  const companion = clean(input.companionUrl);
  const origin = shown && geometry && shown === geometry
    ? { id: "procedural", label: "Preserved procedural geometry" }
    : shown && companion && shown === companion && sameId(input.cardId, input.companionCardId)
      ? { id: "companion", label: "Companion artwork" }
      : { id: "unknown", label: "Unknown" };
  return {
    origin: origin.id,
    originLabel: origin.label,
    usageLabel: "Usage is not recorded.",
    usageRecorded: false,
  };
}

/**
 * URL of the membership render when it is the card's current image.
 * Returns null unless both strings are the same authorized art path.
 * Does not return the render id on its own.
 *
 * @param {string | null | undefined} role
 * @param {string | null | undefined} renderId
 * @param {string | null | undefined} imageUrl
 */
export function companionAssetUrl(role, renderId, imageUrl) {
  if (role !== "companion") return null;
  const id = typeof renderId === "string" ? renderId.trim() : "";
  if (!id || id.length > 80 || /[^a-zA-Z0-9]/.test(id)) return null;
  const image = clean(imageUrl);
  const renderUrl = `/encounters/art/${id}`;
  return image === renderUrl ? renderUrl : null;
}

/**
 * @param {unknown} value
 */
function clean(value) {
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

/**
 * @param {unknown} left
 * @param {unknown} right
 */
function sameId(left, right) {
  if (left == null || right == null || left === "" || right === "") return false;
  return String(left) === String(right);
}
