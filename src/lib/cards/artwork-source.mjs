/**
 * Read-only artwork origin and usage for the exact file on screen.
 * Origin is not permission to reuse the picture. Usage is shown only when
 * a displayable string is recorded for that same card and file.
 *
 * @param {{
 *   cardId?: string | number | null,
 *   shownUrl?: string | null,
 *   cardImage?: string | null,
 *   geometryUrl?: string | null,
 *   artRole?: string | null,
 *   recordedOrigin?: { cardId?: string | number | null, url?: string | null, kind?: string | null } | null,
 *   recordedUsage?: { cardId?: string | number | null, url?: string | null, text?: string | null } | null,
 * }} input
 */
export function artworkUse(input) {
  const shown = clean(input.shownUrl);
  const cardImage = clean(input.cardImage);
  const geometry = clean(input.geometryUrl);
  const role = input.artRole === "companion" || input.artRole === "geometry" || input.artRole === "legacy" ? input.artRole : null;
  const origin = originFor({ shown, cardImage, geometry, role, cardId: input.cardId, recordedOrigin: input.recordedOrigin });
  const usage = usageFor(input.cardId, shown, input.recordedUsage);
  return {
    origin: origin.id,
    originLabel: origin.label,
    usageLabel: usage,
    usageRecorded: usage !== "Usage is not recorded.",
  };
}

/**
 * @param {{ shown: string, cardImage: string, geometry: string, role: string | null, cardId: string | number | null | undefined, recordedOrigin: { cardId?: string | number | null, url?: string | null, kind?: string | null } | null | undefined }} input
 */
function originFor(input) {
  if (!input.shown) return unknown();
  if (input.geometry && input.shown === input.geometry) {
    return { id: "procedural", label: "Preserved procedural geometry" };
  }
  if (input.role === "companion" && input.cardImage && input.shown === input.cardImage && input.shown !== input.geometry) {
    return { id: "companion", label: "Companion artwork" };
  }
  const recorded = input.recordedOrigin;
  if (
    recorded?.kind === "imported"
    && sameId(recorded.cardId, input.cardId)
    && clean(recorded.url) === input.shown
    && input.shown !== input.geometry
  ) {
    return { id: "imported", label: "Imported image" };
  }
  return unknown();
}

function unknown() {
  return { id: "unknown", label: "Unknown" };
}

/**
 * @param {string | number | null | undefined} cardId
 * @param {string} shown
 * @param {{ cardId?: string | number | null, url?: string | null, text?: string | null } | null | undefined} recorded
 */
function usageFor(cardId, shown, recorded) {
  const text = typeof recorded?.text === "string" ? recorded.text.trim() : "";
  if (!shown || !text || !sameId(recorded?.cardId, cardId) || clean(recorded?.url) !== shown) return "Usage is not recorded.";
  if (text.length > 240 || /https?:\/\//i.test(text) || text.includes("/") || text.includes("\\")) return "Usage is not recorded.";
  return text;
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
