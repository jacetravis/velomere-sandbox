"use client";

import { useSyncExternalStore } from "react";
import { peekTableFaces, referenceEdge, subscribeTableFaces, type EdgeDecision } from "@/lib/solace/reference-edge";
import { peekReference, setReferenceEdge, subscribeReference } from "@/lib/solace/reference-surface";

export function referenceEdgeNote(status: EdgeDecision["status"]) {
  if (status === "mark") return "The matching face-up card is outlined.";
  if (status === "sealed") return "That card is face down. It stays sealed.";
  if (status === "ambiguous") return "More than one face-up card matches. None is outlined.";
  if (status === "beside") return "That card is not face up on this table. It stays beside the table.";
  return "";
}

/** Optional outline request. It does not focus, flip, or move a card. */
export function ReferenceEdgeControl() {
  const surface = useSyncExternalStore(subscribeReference, peekReference, peekReference);
  const faces = useSyncExternalStore(subscribeTableFaces, peekTableFaces, peekTableFaces);
  if (!surface.shown) return null;
  const decision = referenceEdge(surface.shown, faces, surface.edgeArmed);
  const note = surface.edgeArmed ? referenceEdgeNote(decision.status) : "";
  return (
    <div className="grid gap-1">
      <button
        type="button"
        className="min-h-11 rounded-md border border-border px-2 text-left text-xs"
        aria-pressed={surface.edgeArmed}
        onClick={() => setReferenceEdge(!surface.edgeArmed)}
      >
        {surface.edgeArmed ? "Hide the matching edge" : "Mark the matching card"}
      </button>
      {note ? <p className="text-[10px] leading-tight text-subtle">{note}</p> : null}
    </div>
  );
}
