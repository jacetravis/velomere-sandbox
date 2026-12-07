/**
 * Read-only labels for one staged companion. This does not approve, cancel, or write.
 * @param {{ draftUrl?: string | null, currentUrl?: string | null, geometryUrl?: string | null }} input
 */
export function draftComparison({ draftUrl = null, currentUrl = null, geometryUrl = null }) {
  const draft = typeof draftUrl === "string" && draftUrl.trim() ? draftUrl : null;
  const geometry = typeof geometryUrl === "string" && geometryUrl.trim() ? geometryUrl : null;
  const current = typeof currentUrl === "string" && currentUrl.trim() ? currentUrl : null;
  const distinctCurrent = Boolean(current && current !== geometry && current !== draft);
  return {
    draftLabel: "Draft",
    currentLabel: distinctCurrent ? "Current artwork" : null,
    geometryLabel: geometry ? "Original geometry" : null,
    draftUrl: draft,
    currentUrl: distinctCurrent ? current : null,
    geometryUrl: geometry,
    writes: false,
  };
}
