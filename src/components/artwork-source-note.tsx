"use client";

import { artworkUse } from "@/lib/cards/artwork-source.mjs";
import { geometryView } from "@/lib/cards/geometry-view";

export function ArtworkSourceNote({
  cardId,
  artRole = null,
  cardImage = null,
  geometryUrl = null,
  companionUrl = null,
  companionCardId = null,
  showing = "artwork",
  failed = false,
  className = "",
}: {
  cardId?: string | number | null;
  artRole?: string | null;
  cardImage?: string | null;
  geometryUrl?: string | null;
  companionUrl?: string | null;
  companionCardId?: string | number | null;
  showing?: "artwork" | "geometry";
  failed?: boolean;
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
    geometryUrl,
    companionUrl,
    companionCardId,
  });
  return (
    <div className={`grid gap-1 text-sm ${className}`} data-artwork-origin={use.origin} data-artwork-card={cardId ?? ""}>
      <p>Artwork source <span>{use.originLabel}</span></p>
      <p>Usage <span>{use.usageLabel}</span></p>
      <p className="text-xs opacity-80">Artwork source is not permission to reuse this picture.</p>
    </div>
  );
}
