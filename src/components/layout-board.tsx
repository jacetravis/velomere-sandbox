"use client";

import { useEffect, useRef, useState } from "react";
import { clampLayout, nudgeLayout } from "@/lib/spreads/layout-first";
import { fittedCardWidth } from "@/lib/spreads/fit";
import type { SpreadPosition } from "@/lib/spreads/engine";

export function LayoutBoard({
  positions,
  selectedId,
  onSelect,
  onMove,
}: {
  positions: readonly SpreadPosition[];
  selectedId: string;
  onSelect: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
}) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const node = canvasRef.current;
    if (!node) return;
    const measure = () => setBox({ w: node.clientWidth, h: node.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const marker = box.w
    ? fittedCardWidth({ width: box.w, height: box.h, aspect: 0.62, positions: [...positions] })
    : 48;
  const selected = positions.find((item) => item.id === selectedId) ?? positions[0];
  const place = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!selected) return;
    const rect = event.currentTarget.getBoundingClientRect();
    onMove(
      selected.id,
      clampLayout((event.clientX - rect.left) / rect.width),
      clampLayout((event.clientY - rect.top) / rect.height),
    );
  };
  const shift = (position: SpreadPosition, x: -1 | 1 | 0, y: -1 | 1 | 0) => {
    onSelect(position.id);
    onMove(
      position.id,
      x === 0 ? position.x : nudgeLayout(position.x, x),
      y === 0 ? position.y : nudgeLayout(position.y, y),
    );
  };
  return (
    <div data-layout-board="">
      <div
        ref={canvasRef}
        className="relative mt-6 aspect-[3/4] w-full overflow-hidden rounded-2xl border border-border bg-bg"
        onPointerDown={place}
      >
        {positions.map((position) => (
          <button
            key={position.id}
            type="button"
            data-layout-name={position.name}
            data-layout-x={position.x}
            data-layout-y={position.y}
            aria-label={`${position.name}, position ${position.order}`}
            className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center overflow-hidden border px-1 text-[10px] leading-none ${position.id === selected?.id ? "border-fg bg-fg text-bg" : "border-accent/70 bg-surface text-fg"}`}
            style={{ left: `${position.x * 100}%`, top: `${position.y * 100}%`, width: marker, aspectRatio: "0.62", borderRadius: 4, rotate: `${position.rotationDeg}deg`, zIndex: position.zIndex }}
            onPointerDown={(event) => {
              event.stopPropagation();
              onSelect(position.id);
            }}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") shift(position, -1, 0);
              else if (event.key === "ArrowRight") shift(position, 1, 0);
              else if (event.key === "ArrowUp") shift(position, 0, -1);
              else if (event.key === "ArrowDown") shift(position, 0, 1);
              else return;
              event.preventDefault();
            }}
          >
            {position.name || `Position ${position.order}`}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="min-h-11 rounded-xl border border-border px-3 text-sm" style={{ minHeight: 44 }} onClick={() => selected && shift(selected, -1, 0)}>Move left</button>
        <button type="button" className="min-h-11 rounded-xl border border-border px-3 text-sm" style={{ minHeight: 44 }} onClick={() => selected && shift(selected, 1, 0)}>Move right</button>
        <button type="button" className="min-h-11 rounded-xl border border-border px-3 text-sm" style={{ minHeight: 44 }} onClick={() => selected && shift(selected, 0, -1)}>Move up</button>
        <button type="button" className="min-h-11 rounded-xl border border-border px-3 text-sm" style={{ minHeight: 44 }} onClick={() => selected && shift(selected, 0, 1)}>Move down</button>
      </div>
    </div>
  );
}
