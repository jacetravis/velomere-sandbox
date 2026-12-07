"use client";

import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { GeometryControl } from "@/components/geometry-control";
import { geometryView } from "@/lib/cards/geometry-view";
import { readEncounterGeometry } from "@/lib/encounters/server";

export function DeckGeometryButton({
  cardId,
  cardImage,
  showing,
  failed,
  onShowing,
  onMeta,
}: {
  cardId: number;
  cardImage?: string | null;
  showing: boolean;
  failed: boolean;
  onShowing: (showing: boolean) => void;
  onMeta: (meta: { url: string | null; role: string | null } | null) => void;
}) {
  const metaRef = useRef(onMeta);
  const showingRef = useRef(onShowing);
  metaRef.current = onMeta;
  showingRef.current = onShowing;
  const query = useQuery({
    queryKey: ["encounter-geometry", cardId],
    queryFn: () => readEncounterGeometry({ data: { cardId } }),
    enabled: Number.isInteger(cardId) && cardId > 0,
  });
  useEffect(() => {
    showingRef.current(false);
  }, [cardId]);
  useEffect(() => {
    const geo = query.data;
    if (!geo?.artRole && !geo?.geometryUrl) {
      metaRef.current(null);
      return;
    }
    metaRef.current({ url: geo.geometryUrl ?? null, role: geo.artRole ?? null });
  }, [query.data]);
  const view = geometryView({
    cardImage,
    geometryUrl: query.data?.geometryUrl,
    artRole: query.data?.artRole,
    showing: showing ? "geometry" : "artwork",
    failed,
  });
  return <GeometryControl view={view} restoreFocus onToggle={() => onShowing(!showing)} />;
}
