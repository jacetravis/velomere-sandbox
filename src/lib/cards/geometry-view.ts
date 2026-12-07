/**
 * Read-only choice between a card's current picture and a preserved geometry file.
 * An ordinary picture is never labeled as original geometry.
 */

export type GeometryInput = {
  cardImage?: string | null;
  geometryUrl?: string | null;
  artRole?: string | null;
  showing?: "artwork" | "geometry";
  failed?: boolean;
};

export type GeometryView = {
  source: "card" | "geometry" | "none";
  toggle: boolean;
  label: "Companion artwork" | "Current artwork" | "Original geometry" | null;
  control: "Show Original Geometry" | "Return to Artwork" | null;
  note: string | null;
  /** The preserved geometry file when that view is open. Never the companion. */
  geometrySrc: string | null;
};

const MISSING = "Original geometry was not kept with this card.";
const FAILED = "The original geometry could not be opened.";

export function boundGeometry<T extends { cardId: number }>(selectedId: number | null, record: T | null | undefined) {
  if (selectedId == null || !record || record.cardId !== selectedId) return null;
  return record;
}

function clean(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const next = value.trim();
  return next ? next : null;
}

export function geometryView(input: GeometryInput): GeometryView {
  const card = clean(input.cardImage);
  const geometry = clean(input.geometryUrl);
  const role = input.artRole === "companion" || input.artRole === "legacy" || input.artRole === "geometry" ? input.artRole : null;
  const showing = input.showing === "geometry" ? "geometry" : "artwork";
  const distinct = Boolean(geometry && geometry !== card);
  const plain: GeometryView = { source: "card", toggle: false, label: null, control: null, note: null, geometrySrc: null };
  if (!role || !distinct || !geometry) {
    if (role === "companion" || role === "legacy") return { ...plain, note: MISSING };
    return plain;
  }
  if (showing === "artwork") {
    return {
      source: "card",
      toggle: true,
      label: role === "companion" ? "Companion artwork" : "Current artwork",
      control: "Show Original Geometry",
      note: null,
      geometrySrc: null,
    };
  }
  if (input.failed) {
    return {
      source: "none",
      toggle: true,
      label: "Original geometry",
      control: "Return to Artwork",
      note: FAILED,
      geometrySrc: null,
    };
  }
  return {
    source: "geometry",
    toggle: true,
    label: "Original geometry",
    control: "Return to Artwork",
    note: null,
    geometrySrc: geometry,
  };
}
