"use client";

import type { Ref } from "react";
import type { GeometryView } from "@/lib/cards/geometry-view";

export function GeometryControl({
  view,
  onToggle,
  tone = "ink",
  buttonRef,
}: {
  view: GeometryView;
  onToggle: () => void;
  tone?: "ink" | "paper";
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  if (!view.toggle && !view.label && !view.note) return null;
  const text = tone === "paper" ? "text-[#f7f3ea]" : "text-subtle";
  return (
    <div className="grid justify-items-center gap-1">
      {view.label ? <p className={`text-center text-xs ${text}`}>{view.label}</p> : null}
      {view.toggle && view.control ? (
        <button
          ref={buttonRef}
          type="button"
          className={`min-h-11 max-w-full px-3 text-center text-sm underline ${text}`}
          aria-pressed={view.control === "Return to Artwork"}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onToggle();
          }}
        >
          {view.control}
        </button>
      ) : null}
      {view.note ? <p className={`max-w-sm text-center text-xs ${text}`}>{view.note}</p> : null}
    </div>
  );
}
