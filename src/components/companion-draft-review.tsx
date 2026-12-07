"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { companionDraftReview } from "@/lib/encounters/companion-draft-review.mjs";

export type DraftCandidate = {
  membershipId: string;
  renderId?: string | null;
  imageUrl?: string | null;
  geometryUrl?: string | null;
  presentationVersion?: number | null;
  sceneHash?: string | null;
};

export type DraftCard = {
  membershipId: string;
  name?: string | null;
  imageUrl?: string | null;
  geometryUrl?: string | null;
  artRole?: string | null;
  locked?: boolean;
  presentationVersion?: number | null;
  sceneHash?: string | null;
};

export function CompanionDraftReview({
  candidates,
  cards,
  onKeep,
  onApprove,
}: {
  candidates: DraftCandidate[];
  cards: DraftCard[];
  onKeep: (exact: boolean) => void;
  onApprove: (candidate: DraftCandidate) => void;
}) {
  const onlyId = candidates.length === 1 ? candidates[0]?.membershipId ?? null : null;
  const [picked, setPicked] = useState<string | null>(null);
  const selectedId = onlyId ?? picked;
  const candidate = candidates.find((item) => item.membershipId === selectedId) ?? null;
  const card = cards.find((item) => item.membershipId === selectedId) ?? null;
  const review = companionDraftReview({
    selectedId,
    candidate,
    card,
    jobSize: candidates.length,
  });
  return (
    <section className="grid gap-3" aria-label="Draft review">
      <h2 className="font-display text-2xl">Draft</h2>
      <p className="text-sm text-subtle">This is a draft, not the current artwork. Closing this review does not replace anything. Keep current is the default.</p>
      {candidates.length > 1 ? (
        <div className="flex flex-wrap gap-2">
          {candidates.map((item) => {
            const named = cards.find((card) => card.membershipId === item.membershipId);
            const label = named?.name ? `Review draft for ${named.name}` : "Review this draft";
            return (
              <Button key={item.membershipId} type="button" variant={item.membershipId === selectedId ? "secondary" : "ghost"} aria-pressed={item.membershipId === selectedId} onClick={() => setPicked(item.membershipId)}>
                {label}
              </Button>
            );
          })}
        </div>
      ) : null}
      {candidate ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <figure>
            {review.geometryUrl ? <img src={review.geometryUrl} alt="" className="w-full rounded-xl" /> : <div className="aspect-[3.5/5.75] rounded-xl bg-bg" />}
            <figcaption className="mt-1 text-xs text-subtle">Original geometry. This file is not replaced.</figcaption>
          </figure>
          <figure>
            {review.currentUrl ? <img src={review.currentUrl} alt="" className="w-full rounded-xl" /> : <div className="aspect-[3.5/5.75] rounded-xl bg-bg" />}
            <figcaption className="mt-1 text-xs text-subtle">{review.currentLabel ?? "No separate current artwork. The saved picture stays as it is."}</figcaption>
          </figure>
          <figure>
            {review.draftUrl ? <img src={review.draftUrl} alt="" className="w-full rounded-xl" /> : <div className="aspect-[3.5/5.75] rounded-xl bg-bg" />}
            <figcaption className="mt-1 text-xs text-subtle">Draft. Not the current artwork.</figcaption>
          </figure>
        </div>
      ) : (
        <p className="text-sm text-subtle">No draft is selected. The current artwork is unchanged.</p>
      )}
      <p className="text-sm text-subtle">{review.reason}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={() => onKeep(review.reject)}>Keep current</Button>
        {review.approve && candidate ? (
          <Button type="button" onClick={() => onApprove(candidate)}>Approve this draft</Button>
        ) : null}
      </div>
    </section>
  );
}
