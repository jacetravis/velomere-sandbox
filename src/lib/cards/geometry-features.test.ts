import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { geometryFeatures } from "./geometry-features.mjs";

const note = "Feature roles are unavailable for this geometry.";

test("geometry features list stored lines and joins without inventing a role", () => {
  const geometry = {
    version: "velomere-geometry/17",
    roots: [
      { id: "host", name: "The Star", points: [{ x: 1, y: 2, role: "host" }, { x: 3, y: 4, role: "guest" }] },
      { id: "guest", points: [{ x: 1, y: 2 }] },
    ],
    branches: [
      { id: "branch-0", parentRole: "host", points: [{ x: 1, y: 1, role: "guest" }, { x: 2, y: 2, role: "guest" }] },
      { id: "  ", points: [{ x: 1, y: 1 }, { x: 2, y: 2 }] },
    ],
    joins: [
      { id: "host-join", role: "shared", points: [{ x: 1, y: 1 }, { x: 2, y: 2 }] },
      { id: "stem", role: "  ", x: 4, y: 5 },
      { id: "loose", role: "shared" },
    ],
  };
  const before = JSON.stringify(geometry);
  const read = geometryFeatures(geometry);
  assert.equal(JSON.stringify(geometry), before);
  assert.equal(read.status, "ready");
  if (read.status !== "ready") return;
  assert.deepEqual(read.features.map((feature) => [feature.kind, feature.id, feature.role]), [
    ["line", "host", null],
    ["line", "branch-0", "host"],
    ["junction", "host-join", "shared"],
    ["junction", "stem", null],
  ]);
  assert.equal(JSON.stringify(read.features).includes("The Star"), false);
  assert.equal(JSON.stringify(read.features).includes('"x"'), false);
});

test("geometry with no line or junction metadata stays unavailable", () => {
  assert.deepEqual(geometryFeatures(null), { status: "unavailable", note });
  assert.deepEqual(geometryFeatures({ geometryUrl: "data:image/svg+xml,art", joins: 3 }), { status: "unavailable", note });
  assert.deepEqual(geometryFeatures({ roots: [], branches: [], joins: [] }), { status: "unavailable", note });
  const art = readFileSync(new URL("../../components/deck-geometry.tsx", import.meta.url), "utf8");
  assert.match(art, /Show Original Geometry|GeometryControl/);
  assert.match(art, /Feature roles are unavailable for this geometry/);
  assert.match(art, /Documented role:/);
  assert.match(art, /A documented role is not available for this mark/);
  const store = readFileSync(new URL("../encounters/store.mjs", import.meta.url), "utf8");
  assert.match(store, /features: geometryFeatures\(snapshot\.geometry\)/);
  const geometryReturn = store.slice(store.indexOf("export async function geometryForDeckCard"), store.indexOf("export async function cancelStyle"));
  assert.equal(geometryReturn.includes("snapshot.geometry ="), false);
  assert.equal(geometryReturn.includes("update "), false);
});
