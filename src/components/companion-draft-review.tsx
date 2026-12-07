"use client";

import { Button } from "@/components/ui/button";
import { draftComparison } from "@/lib/encounters/companion-draft-review.mjs";

export function CompanionDraftReview({
  draftUrl,
  currentUrl,
  geometryUrl,
  onClose,
}: {
  draftUrl?: string | null;
  currentUrl?: string | null;
  geometryUrl?: string | null;
  onClose: () => void;
}) {
  const view = draftComparison({ draftUrl, currentUrl, geometryUrl });
  return (
    <section className="col-span-2 grid gap-3" aria-label="Draft comparison">
      <h3 className="font-display text-xl">Draft</h3>
      <p className="text-sm text-subtle">This is a draft, not the current artwork. Closing this comparison does not save, cancel, or replace anything.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <figure>
          {view.geometryUrl ? <img src={view.geometryUrl} alt="" className="w-full rounded-xl" /> : <div className="aspect-[3.5/5.75] rounded-xl bg-bg" />}
          <figcaption className="mt-1 text-xs text-subtle">Original geometry. This file is not replaced.</figcaption>
        </figure>
        <figure>
          {view.currentUrl ? <img src={view.currentUrl} alt="" className="w-full rounded-xl" /> : <div className="aspect-[3.5/5.75] rounded-xl bg-bg" />}
          <figcaption className="mt-1 text-xs text-subtle">{view.currentLabel ?? "No separate current artwork. The saved picture stays as it is."}</figcaption>
        </figure>
        <figure>
          {view.draftUrl ? <img src={view.draftUrl} alt="" className="w-full rounded-xl" /> : <div className="aspect-[3.5/5.75] rounded-xl bg-bg" />}
          <figcaption className="mt-1 text-xs text-subtle">Draft. Not the current artwork.</figcaption>
        </figure>
      </div>
      <Button type="button" variant="secondary" onClick={onClose}>Close comparison</Button>
    </section>
  );
}
