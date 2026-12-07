"use client";

import { artworkUse } from "@/lib/cards/artwork-source.mjs";
import { geometryView } from "@/lib/cards/geometry-view";

export function ArtworkSourceNote({
  cardId,
  artRole = null,
  cardImage = null,
  geometryUrl = null,
  showing = "artwork",
  failed = false,
  recordedOrigin = null,
  recordedUsage = null,
  className = "",
}: {
  cardId?: string | number | null;
  artRole?: string | null;
  cardImage?: string | null;
  geometryUrl?: string | null;
  showing?: "artwork" | "geometry";
  failed?: boolean;
  recordedOrigin?: { cardId?: string | number | null; url?: string | null; kind?: string | null } | null;
  recordedUsage?: { cardId?: string | number | null; url?: string | null; text?: string | null } | null;
  className?: string;
}) {
  const view = geometryView({
    cardImage,
    geometryUrl,
    artRole,
    showing,
    failed,
  });
  const shownUrl = view.source === "geometry" ? view.geometrySrc : view.source === "card" ? cardImage : null;
  const use = artworkUse({
    cardId,
    shownUrl,
    cardImage,
    geometryUrl,
    artRole,
    recordedOrigin,
    recordedUsage,
  });
  return (
    <div className={`grid gap-1 text-sm ${className}`} data-artwork-origin={use.origin} data-artwork-card={cardId ?? ""} data-artwork-usage={use.usageRecorded ? "recorded" : "unrecorded"}>
      <p>Artwork source <span>{use.originLabel}</span></p>
      <p>Usage <span>{use.usageLabel}</span></p>
      <p className="text-xs opacity-80">Artwork source is not permission to reuse this picture.</p>
    </div>
  );
}
