"use client";

import { useSyncExternalStore } from "react";
import { peekTableFaces, referenceEdge, subscribeTableFaces, type EdgeDecision } from "@/lib/solace/reference-edge";
import { aiDispatchAllowed, aiSnapshot } from "@/lib/ai/client";
import { referenceCardsEnabled, resonanceLookupEnabled } from "@/lib/solace/capabilities";
import { useSolace } from "@/lib/solace/store";
import { correctReferenceEdge, peekReference, setReferenceEdge, subscribeReference } from "@/lib/solace/reference-surface";

export function referenceEdgeNote(status: EdgeDecision["status"]) {
  if (status === "mark") return "The matching face-up card is outlined.";
  if (status === "ambiguous") return "More than one face-up card matches. None is outlined.";
  if (status === "beside") return "That card is not face up on this table. It stays beside the table.";
  return "";
}

/** Optional outline request. It does not focus, flip, or move a card. */
export function ReferenceEdgeControl({ allowCorrection = false }: { allowCorrection?: boolean }) {
  const surface = useSyncExternalStore(subscribeReference, peekReference, peekReference);
  const faces = useSyncExternalStore(subscribeTableFaces, peekTableFaces, peekTableFaces);
  const shown = surface.shown;
  if (!shown) return null;
  const decision = referenceEdge(surface.correctedEdge ?? shown, faces, surface.edgeArmed);
  const choices = allowCorrection ? faces.filter((face) =>
    face.cardName && (face.deckId !== shown.deckId || face.cardId !== shown.cardId) &&
    referenceEdge(face, faces, true).status === "mark"
  ) : [];
  const correct = (target: { deckId: string; cardId: string } | null) => {
    if (aiDispatchAllowed() && aiSnapshot().userId === shown.accountId && useSolace.getState().conversationId === shown.conversationId &&
        referenceCardsEnabled(shown.accountId) && resonanceLookupEnabled(shown.accountId)) {
      correctReferenceEdge(shown, target);
    }
  };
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
      {note ? <p data-edge-note="" className="text-[10px] leading-tight text-subtle">{note}</p> : null}
      {surface.correctedEdge ? <p className="text-[10px] text-subtle">Your table marker. Solace’s citation is unchanged.</p> : null}
      {allowCorrection && (choices.length > 0 || surface.correctedEdge) ? (
        <details className="text-xs">
          <summary className="cursor-pointer py-2">Point at a different card</summary>
          <p className="text-subtle">Only changes the table marker, not the reply or its source.</p>
          <ul className="grid gap-1 pt-1">
            {choices.map((face) => (
              <li key={JSON.stringify([face.deckId, face.cardId])}>
                <button type="button" className="min-h-10 text-left underline underline-offset-2"
                  aria-pressed={surface.correctedEdge?.deckId === face.deckId && surface.correctedEdge?.cardId === face.cardId}
                  onClick={() => correct(face)}>
                  {face.cardName} (deck {face.deckId} · card {face.cardId})
                </button>
              </li>
            ))}
          </ul>
          {surface.correctedEdge ? <button type="button" className="min-h-10 underline" onClick={() => correct(null)}>Restore Solace’s marker</button> : null}
        </details>
      ) : null}
    </div>
  );
}
