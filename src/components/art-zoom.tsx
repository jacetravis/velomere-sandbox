"use client";

import { DismissableLayerBranch } from "@radix-ui/react-dismissable-layer";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TarotCardFace, VelomereBorder, cardImageSrc, placedArtStyle } from "@/components/tarot-card";
import { ArtworkSourceNote } from "@/components/artwork-source-note";
import { GeometryControl } from "@/components/geometry-control";
import { geometryView } from "@/lib/cards/geometry-view";
import type { Card } from "@/lib/cards/types";
import type { Orientation } from "@/lib/journal/store";

type ZoomCard = Pick<
  Card,
  "name" | "suit" | "rank" | "keywords" | "imageUrl" | "imageScale" | "imageScaleX" | "imageX" | "imageY" | "imageRadius"
>;

export function ArtZoom({
  card,
  orientation,
  angle = 0,
  onClose,
  onStep,
  geometryUrl = null,
  artRole = null,
  cardId = null,
  showingGeometry = false,
  onShowingGeometry,
  returnFocusRef,
}: {
  card: ZoomCard;
  orientation: Orientation;
  angle?: number;
  onClose: () => void;
  onStep?: (delta: number) => boolean;
  geometryUrl?: string | null;
  artRole?: string | null;
  cardId?: string | number | null;
  showingGeometry?: boolean;
  onShowingGeometry?: (showing: boolean) => void;
  returnFocusRef?: { current: HTMLElement | null };
}) {
  const [zoom, setZoom] = useState(100);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [ratio, setRatio] = useState(2 / 3);
  const [failed, setFailed] = useState(false);
  const [localShowing, setLocalShowing] = useState(false);
  const showing = onShowingGeometry ? showingGeometry : localShowing;
  const cardRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; px: number; py: number; t: number; onCard: boolean } | null>(null);
  const closing = useRef(false);
  const requestClose = () => {
    if (closing.current) return;
    closing.current = true;
    const opener = returnFocusRef?.current ?? null;
    window.setTimeout(() => {
      onClose();
      if (opener?.isConnected) opener.focus();
    }, 0);
  };
  useEffect(() => {
    setPan({ x: 0, y: 0 });
    setFailed(false);
  }, [card.imageUrl, card.name, geometryUrl, showing]);
  const view = geometryView({
    cardImage: card.imageUrl,
    geometryUrl,
    artRole,
    showing: showing ? "geometry" : "artwork",
    failed,
  });
  const face = view.source === "geometry" ? view.geometrySrc : view.source === "card" ? card.imageUrl : null;
  if (typeof document === "undefined") return null;
  return createPortal(
    <DismissableLayerBranch
      data-art-zoom=""
      className="pointer-events-auto fixed inset-0 z-[80] flex flex-col bg-[#120f0c]"
      onPointerDown={(event) => {
        event.stopPropagation();
      }}
    >
      <div className="relative z-20 flex items-center justify-between gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <button
          type="button"
          className="text-sm text-[#f7f3ea]"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            requestClose();
          }}
        >
          Close
        </button>
        <p className="truncate text-sm text-[#f7f3ea]/80">{card.name}</p>
      </div>
      <div
        className="relative min-h-0 flex-1 touch-none overflow-hidden"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = {
            x: pan.x,
            y: pan.y,
            px: event.clientX,
            py: event.clientY,
            t: performance.now(),
            onCard: cardRef.current?.contains(event.target as Node) ?? false,
          };
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
          setPan({
            x: start.x + event.clientX - start.px,
            y: start.y + event.clientY - start.py,
          });
        }}
        onPointerUp={(event) => {
          const start = drag.current;
          drag.current = null;
          if (!start) return;
          const dx = event.clientX - start.px;
          const dy = event.clientY - start.py;
          const dt = Math.max(1, performance.now() - start.t);
          const flick =
            dt <= 280 &&
            Math.abs(dx) >= 64 &&
            Math.abs(dx) > Math.abs(dy) * 1.35 &&
            Math.abs(dx) / dt >= 0.55;
          if (flick && onStep?.(dx < 0 ? 1 : -1)) {
            setPan({ x: 0, y: 0 });
            return;
          }
          const moved = Math.hypot(dx, dy) > 8;
          if (!moved && start.onCard) {
            event.preventDefault();
            event.stopPropagation();
            requestClose();
          }
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        <div
          ref={cardRef}
          className="absolute top-1/2 left-1/2 overflow-hidden bg-[#f7f3ea]"
          style={{
            aspectRatio: ratio,
            width: `min(86vw, calc(70vh * ${ratio}))`,
            borderRadius: `${card.imageRadius ?? 2}px`,
            transform: `translate(-50%, -50%) translate(${pan.x}px, ${pan.y}px) rotate(${angle}deg) scale(${zoom / 100})`,
          }}
        >
          {face ? (
            <div className="relative h-full w-full">
              <img
                src={cardImageSrc(face)}
                alt=""
                draggable={false}
                data-geometry-source={view.source}
                className="h-full w-full object-contain"
                onError={() => {
                  if (view.source === "geometry") setFailed(true);
                }}
                onLoad={(event) => {
                  const image = event.currentTarget;
                  if (image.naturalWidth > 0 && image.naturalHeight > 0) {
                    setRatio(image.naturalWidth / image.naturalHeight);
                  }
                }}
                style={
                  view.source === "geometry"
                    ? { transform: orientation === "reversed" ? "rotate(180deg)" : undefined }
                    : {
                        ...placedArtStyle(card.imageScale ?? 100, card.imageX ?? 0, card.imageY ?? 0, card.imageScaleX),
                        transform: [
                          placedArtStyle(card.imageScale ?? 100, card.imageX ?? 0, card.imageY ?? 0, card.imageScaleX).transform,
                          orientation === "reversed" ? "rotate(180deg)" : "",
                        ].filter(Boolean).join(" ") || undefined,
                      }
                }
              />
              <VelomereBorder src={face} suit={card.suit} className={orientation === "reversed" ? "rotate-180" : undefined} />
            </div>
          ) : view.source === "none" ? null : (
            <TarotCardFace card={card} orientation={orientation} />
          )}
        </div>
      </div>
      <div className="relative z-20 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <ArtworkSourceNote
          cardId={cardId}
          artRole={artRole}
          cardImage={card.imageUrl}
          geometryUrl={geometryUrl}
          showing={showing ? "geometry" : "artwork"}
          failed={failed}
          className="mb-3 text-[#f7f3ea]"
        />
        <GeometryControl
          view={view}
          tone="paper"
          onToggle={() => {
            if (onShowingGeometry) onShowingGeometry(!showingGeometry);
            else setLocalShowing((value) => !value);
          }}
        />
        <label>
        <span className="mb-2 flex items-baseline justify-between text-xs tracking-[0.16em] text-[#f7f3ea]/70 uppercase">
          Zoom
          <span className="font-display text-sm tracking-normal text-[#f7f3ea] tabular-nums">{zoom}</span>
        </span>
        <input
          type="range"
          min={100}
          max={400}
          value={zoom}
          aria-label="Zoom"
          onChange={(event) => setZoom(Number(event.target.value))}
          className="edge-range w-full"
        />
        </label>
      </div>
    </DismissableLayerBranch>,
    document.body,
  );
}
