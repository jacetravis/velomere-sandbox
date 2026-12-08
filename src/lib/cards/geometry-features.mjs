/** Read-only line and junction notes. This does not draw or change a geometry file. */

/**
 * @param {unknown} value
 * @returns {string | null}
 */
function roleOf(value) {
  if (typeof value !== "string") return null;
  const role = value.trim();
  if (!role || role.length > 80) return null;
  return role;
}

/**
 * @param {unknown} item
 * @returns {{ id: string, kind: "line", role: string | null } | null}
 */
function lineOf(item) {
  if (!item || typeof item !== "object") return null;
  const row = /** @type {Record<string, unknown>} */ (item);
  const id = typeof row.id === "string" ? row.id.trim() : "";
  if (!id || !Array.isArray(row.points) || row.points.length < 2) return null;
  const parent = roleOf(row.parentRole);
  const pointRoles = row.points
    .map((point) => (point && typeof point === "object" ? roleOf(/** @type {{ role?: unknown }} */ (point).role) : null))
    .filter((role) => role != null);
  const unique = [...new Set(pointRoles)];
  return { id, kind: "line", role: parent ?? (unique.length === 1 ? unique[0] : null) };
}

/**
 * @param {unknown} item
 * @returns {{ id: string, kind: "junction", role: string | null } | null}
 */
function junctionOf(item) {
  if (!item || typeof item !== "object") return null;
  const row = /** @type {Record<string, unknown>} */ (item);
  const id = typeof row.id === "string" ? row.id.trim() : "";
  const points = Array.isArray(row.points) && row.points.length >= 2;
  const spot = typeof row.x === "number" && typeof row.y === "number";
  if (!id || (!points && !spot)) return null;
  return { id, kind: "junction", role: roleOf(row.role) };
}

/**
 * @param {unknown} geometry
 * @returns {{ status: "unavailable", note: string } | { status: "ready", features: Array<{ id: string, kind: "line" | "junction", role: string | null }> }}
 */
export function geometryFeatures(geometry) {
  const unavailable = { status: "unavailable", note: "Feature roles are unavailable for this geometry." };
  if (!geometry || typeof geometry !== "object") return unavailable;
  const row = /** @type {Record<string, unknown>} */ (geometry);
  const lines = [...(Array.isArray(row.roots) ? row.roots : []), ...(Array.isArray(row.branches) ? row.branches : [])];
  const features = [];
  for (const item of lines) {
    const feature = lineOf(item);
    if (feature) features.push(feature);
  }
  for (const item of Array.isArray(row.joins) ? row.joins : []) {
    const feature = junctionOf(item);
    if (feature) features.push(feature);
  }
  if (!features.length) return unavailable;
  return { status: "ready", features };
}
