import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { dismissGhost, openGhostRehearsal, rehearseGhost, seatsFromVisible } from "./ghost-table.ts";

const table = readFileSync(new URL("../../components/reading-table.tsx", import.meta.url), "utf8");
const view = readFileSync(new URL("../../components/ghost-rehearsal.tsx", import.meta.url), "utf8");
const source = readFileSync(new URL("./ghost-table.ts", import.meta.url), "utf8");

function checksum(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

test("a rehearsal copies visible labels only and leaves the synthetic table unchanged", () => {
  const physical = { pile: [11, 27, 90], zones: { table: ["near"], waiting: [90] }, revision: 4 };
  const journal = [{ id: "reading-1", text: "kept note" }];
  const before = checksum({ physical, journal });
  const raw = [
    { key: "near", label: "Near", order: 1, visual: "revealed_face_up" as const, title: "Harbor", angle: 0 },
    { key: "far", label: "Far", order: 2, visual: "first_face_down" as const, title: "Folded Secret", angle: 180 },
    { key: "wait", label: "Wait", order: 3, visual: "ghost" as const, title: "Unplaced", angle: null },
  ];
  const visible = seatsFromVisible({ spreadLabel: "Two harbors", projected: raw, single: { label: "The card", name: "Hidden drawn", reversed: true, faceUp: false } });
  assert.equal(JSON.stringify(visible).includes("Folded Secret"), false);
  assert.equal(JSON.stringify(visible).includes("Unplaced"), false);
  assert.equal(JSON.stringify(visible).includes("Hidden drawn"), false);
  assert.equal(raw[1]?.title, "Folded Secret");
  const opened = openGhostRehearsal({ watch: "deck-41:spread-1:2", spreadLabel: visible.spreadLabel, seats: visible.seats });
  const picked = rehearseGhost(opened, { type: "pick", key: "near" });
  assert.ok(picked);
  const moved = rehearseGhost(picked, { type: "place", from: "near", to: "far" });
  assert.ok(moved);
  assert.equal(moved.seats.find((seat) => seat.key === "far")?.title, "Harbor");
  assert.equal(moved.seats.find((seat) => seat.key === "far")?.label, "Far");
  assert.equal(moved.seats.find((seat) => seat.key === "near")?.facing, "face-down");
  assert.equal(moved.seats.find((seat) => seat.key === "near")?.title, null);
  assert.equal(moved.seats.find((seat) => seat.key === "near")?.label, "Near");
  const stepped = rehearseGhost({ ...moved, picked: "far" }, { type: "step", direction: "next" });
  assert.equal(stepped?.seats.find((seat) => seat.key === "wait")?.title, "Harbor");
  assert.equal(stepped?.seats.find((seat) => seat.key === "wait")?.label, "Wait");
  assert.equal(rehearseGhost(stepped!, { type: "discard" }), null);
  assert.equal(dismissGhost(stepped, "deck-42:spread-1:2"), null);
  assert.equal(dismissGhost(stepped, stepped!.watch), stepped);
  assert.equal(checksum({ physical, journal }), before);
  assert.equal(checksum(physical), checksum({ pile: [11, 27, 90], zones: { table: ["near"], waiting: [90] }, revision: 4 }));
});

test("an empty table opens with nothing to move, and a face-up single card keeps its name", () => {
  const empty = seatsFromVisible({ spreadLabel: "Table", projected: null, single: null });
  const opened = openGhostRehearsal({ watch: "none", spreadLabel: empty.spreadLabel, seats: empty.seats });
  assert.deepEqual(opened.seats, []);
  assert.equal(rehearseGhost(opened, { type: "pick", key: "missing" }).picked, null);
  const single = seatsFromVisible({
    spreadLabel: "One card",
    projected: null,
    single: { label: "The card", name: "Harbor", reversed: false, faceUp: true },
  });
  assert.equal(single.seats[0]?.title, "Harbor");
  assert.equal(single.seats[0]?.facing, "upright");
  const down = seatsFromVisible({
    spreadLabel: "One card",
    projected: null,
    single: { label: "The card", name: "Harbor", reversed: false, faceUp: false },
  });
  assert.equal(down.seats[0]?.title, null);
  assert.equal(down.seats[0]?.facing, "face-down");
});

test("the reader entry calls the rehearsal actions, and this file does not mount a browser", () => {
  const opened = openGhostRehearsal({
    watch: "deck-41",
    spreadLabel: "Two harbors",
    seats: seatsFromVisible({
      spreadLabel: "Two harbors",
      projected: [
        { key: "near", label: "Near", order: 1, visual: "revealed_face_up", title: "Harbor", angle: 0 },
        { key: "far", label: "Far", order: 2, visual: "first_face_down", title: "Folded Secret", angle: null },
      ],
      single: null,
    }).seats,
  });
  const picked = rehearseGhost(opened, { type: "pick", key: "near" });
  assert.equal(picked?.picked, "near");
  assert.equal(JSON.stringify(picked).includes("Folded Secret"), false);
  assert.match(view, /Rehearse this spread/);
  assert.match(view, /Discard/);
  assert.match(view, /data-rehearsal="ghost"/);
  assert.match(view, /type: "pick"/);
  assert.match(view, /type: "step"/);
  assert.match(view, /type: "cancel"/);
  assert.match(view, /if \(watch !== seenWatch\)/);
  assert.match(view, /setRehearsal\(dismissGhost\(rehearsal, watch\)\)/);
  assert.match(view, /rehearsal && rehearsal\.watch === watch/);
  assert.equal(view.includes("skipClick"), false);
  assert.equal(view.includes("onPointerDown"), false);
  assert.equal(view.includes("elementFromPoint"), false);
  assert.equal(view.includes("useEffect"), false);
  assert.match(table, /<GhostRehearsal watch=\{ghostWatch\}/);
  assert.match(table, /name: flipped \? drawn\.card\.name : ""/);
  assert.equal(view.includes("Apply"), false);
  assert.equal(view.includes("localStorage"), false);
  assert.equal(view.includes("fixed"), false);
  assert.equal(view.includes("solace-dock"), false);
  assert.equal(source.includes("localStorage"), false);
  assert.equal(source.includes("fetch"), false);
  assert.equal(/applyPhysical|useJournal|useSolace/.test(source + view), false);
});
