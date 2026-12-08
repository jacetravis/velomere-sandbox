"use client";

import { useState, type Ref } from "react";
import { useQuery } from "@tanstack/react-query";
import { ExplainSymbols } from "@/components/explain-symbols";
import { GeometryControl } from "@/components/geometry-control";
import { boundGeometry, geometryView, type GeometryView } from "@/lib/cards/geometry-view";
import { readEncounterGeometry } from "@/lib/encounters/server";

export type GeometryFeature = { id: string; kind: "line" | "junction"; role: string | null };

export type GeometryFeatureRead =
  | { status: "unavailable"; note: string }
  | { status: "ready"; features: GeometryFeature[] };

export type DeckGeometryRecord = {
  cardId: number;
  available: boolean;
  geometryUrl: string | null;
  artRole: string | null;
  artLabel: string | null;
  companionUrl: string | null;
  sceneHash: string | null;
  joins: number | null;
  features?: GeometryFeatureRead;
};

type GeometryLoader = (input: { data: { cardId: number } }) => Promise<unknown>;

function readFeatures(value: unknown): GeometryFeatureRead | undefined {
  if (!value || typeof value !== "object") return undefined;
  const row = value as { status?: unknown; note?: unknown; features?: unknown };
  if (row.status === "unavailable") {
    return { status: "unavailable", note: typeof row.note === "string" ? row.note : "Feature roles are unavailable for this geometry." };
  }
  if (row.status !== "ready" || !Array.isArray(row.features)) return undefined;
  const features = row.features.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const feature = item as { id?: unknown; kind?: unknown; role?: unknown };
    if ((feature.kind !== "line" && feature.kind !== "junction") || typeof feature.id !== "string" || !feature.id.trim()) return [];
    return [{ id: feature.id, kind: feature.kind, role: typeof feature.role === "string" && feature.role.trim() ? feature.role : null }];
  });
  if (!features.length) return { status: "unavailable", note: "Feature roles are unavailable for this geometry." };
  return { status: "ready", features };
}

function normalizeGeometry(cardId: number, row: unknown): DeckGeometryRecord {
  const raw = row && typeof row === "object" ? (row as Record<string, unknown>) : {};
  const geometryUrl = typeof raw.geometryUrl === "string" && raw.geometryUrl.trim() ? raw.geometryUrl.trim() : null;
  return {
    cardId,
    available: raw.available === true || Boolean(geometryUrl),
    geometryUrl,
    artRole: typeof raw.artRole === "string" ? raw.artRole : null,
    artLabel: typeof raw.artLabel === "string" ? raw.artLabel : null,
    companionUrl: typeof raw.companionUrl === "string" && raw.companionUrl.trim() ? raw.companionUrl.trim() : null,
    sceneHash: typeof raw.sceneHash === "string" ? raw.sceneHash : null,
    joins: typeof raw.joins === "number" ? raw.joins : null,
    features: readFeatures(raw.features),
  };
}

export function useBoundDeckGeometry(cardId: number | null, loader?: GeometryLoader) {
  const load = loader ?? readEncounterGeometry;
  const query = useQuery({
    queryKey: ["encounter-geometry", cardId],
    enabled: cardId != null && cardId > 0,
    queryFn: async ({ queryKey }) => {
      const requested = Number(queryKey[1]);
      const row = await load({ data: { cardId: requested } });
      return normalizeGeometry(requested, row);
    },
  });
  return boundGeometry(cardId, query.data);
}

export function useDeckCardGeometry(
  card: { id: number; imageUrl?: string | null } | null,
  loader?: GeometryLoader,
) {
  const cardId = card && Number.isInteger(card.id) && card.id > 0 ? card.id : null;
  const [focusId, setFocusId] = useState<number | null>(cardId);
  const [on, setOn] = useState(false);
  const [failed, setFailed] = useState(false);
  if (focusId !== cardId) {
    setFocusId(cardId);
    setOn(false);
    setFailed(false);
  }
  const bound = useBoundDeckGeometry(cardId, loader);
  const showing = focusId === cardId && on;
  const view = geometryView({
    cardImage: card?.imageUrl,
    geometryUrl: bound?.geometryUrl,
    artRole: bound?.artRole,
    showing: showing ? "geometry" : "artwork",
    failed: focusId === cardId && failed,
  });
  const face = view.source === "geometry" ? view.geometrySrc : view.source === "none" ? null : (card?.imageUrl ?? null);
  return {
    bound,
    view,
    face,
    showing,
    setShowing: (next: boolean) => {
      setFailed(false);
      setOn(next);
    },
    fail: () => setFailed(true),
  };
}

export function GeometryFeatureList({ read, open }: { read: GeometryFeatureRead | undefined; open: boolean }) {
  const [selected, setSelected] = useState("");
  if (!open) return null;
  const shown = read ?? { status: "unavailable" as const, note: "Feature roles are unavailable for this geometry." };
  if (shown.status === "unavailable") return <p className="max-w-sm text-center text-xs text-subtle">{shown.note}</p>;
  const current = shown.features.find((feature) => `${feature.kind}:${feature.id}` === selected) ?? null;
  return (
    <div className="grid max-w-sm gap-2 text-left">
      <p className="text-xs text-subtle">Marks in this geometry. A role is shown only when the renderer recorded one.</p>
      <ul className="grid gap-1">
        {shown.features.map((feature) => (
          <li key={`${feature.kind}-${feature.id}`}>
            <button
              type="button"
              className="min-h-11 w-full rounded-lg border border-border px-3 text-left text-sm"
              aria-pressed={selected === `${feature.kind}:${feature.id}`}
              onClick={() => setSelected(`${feature.kind}:${feature.id}`)}
            >
              {feature.kind === "line" ? "Line" : "Junction"} {feature.id}
            </button>
          </li>
        ))}
      </ul>
      {current ? (
        <p className="text-sm text-subtle">
          {current.role ? `Documented role: ${current.role}.` : "A documented role is not available for this mark."}
        </p>
      ) : null}
    </div>
  );
}

export function DeckGeometryDetails({
  record,
  view,
  showing,
  onToggle,
  buttonRef,
}: {
  record: DeckGeometryRecord | null;
  view: GeometryView;
  showing: boolean;
  onToggle: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  const score = record?.available && record.geometryUrl ? record : null;
  if (!view.toggle && !view.label && !view.note && !score) return null;
  const revealScore = Boolean(score && (showing || !view.toggle));
  return (
    <div className="grid justify-items-center gap-1">
      <GeometryControl view={view} buttonRef={buttonRef} onToggle={onToggle} />
      {showing ? <GeometryFeatureList read={record?.features} open /> : null}
      {revealScore ? (
        <p className="max-w-sm text-center text-xs text-subtle">
          About this geometry. Scene {String(score?.sceneHash || "").slice(0, 16)}. Joins {score?.joins ?? "—"}. This score stays after companion artwork is saved.
        </p>
      ) : null}
      {score ? <ExplainSymbols deckCardId={score.cardId} /> : null}
    </div>
  );
}
