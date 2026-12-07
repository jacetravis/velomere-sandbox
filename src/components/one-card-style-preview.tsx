"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { oneCardStylePreview } from "@/lib/encounters/one-card-style-preview.mjs";

type CardRef = {
  membershipId: string;
  name?: string | null;
  imageUrl?: string | null;
  geometryUrl?: string | null;
};

type StagedJob = {
  collectionId: string;
  jobId: string;
  styleId: string;
  candidates: Array<{ membershipId: string; imageUrl?: string | null; geometryUrl?: string | null }>;
};

export function OneCardStylePreview({
  collectionId,
  styleId,
  styleLabel,
  cards,
  staged = null,
  local = null,
}: {
  collectionId: string;
  styleId: string;
  styleLabel: string;
  cards: CardRef[];
  staged?: StagedJob | null;
  local?: { styleId: string; imageUrl: string; kind: "local" } | null;
}) {
  const [membershipId, setMembershipId] = useState("");
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const card = cards.find((item) => item.membershipId === membershipId) ?? null;
  const view = oneCardStylePreview({
    collectionId,
    membershipId,
    styleId,
    currentUrl: card?.imageUrl,
    geometryUrl: card?.geometryUrl,
    staged,
    local,
  });
  return (
    <div className="grid gap-2 rounded-xl border border-border p-3">
      <h3 className="font-display text-xl">Preview one card</h3>
      <p className="text-sm text-subtle">Looks at this card only. It does not stylize the deck, generate a picture, or save anything.</p>
      <label className="text-sm" htmlFor="one-card-style-card">Card</label>
      <select
        id="one-card-style-card"
        className="rounded-xl border border-border bg-bg px-3 py-3"
        value={membershipId}
        onChange={(event) => setMembershipId(event.target.value)}
      >
        <option value="">Choose a card</option>
        {cards.map((item, index) => (
          <option key={item.membershipId} value={item.membershipId}>{item.name?.trim() || `Card ${index + 1}`}</option>
        ))}
      </select>
      <Button
        type="button"
        variant="ghost"
        className="justify-self-start"
        ref={opener}
        onClick={() => setOpen(true)}
      >
        Preview this card only
      </Button>
      {open ? (
        <section
          className="grid gap-3"
          aria-label="One-card style preview"
          data-available={view.available ? "yes" : "no"}
          data-collection={collectionId}
          data-card={membershipId}
          data-style={styleId}
          data-job={view.jobId ?? ""}
          data-writes="0"
        >
          <p className="text-sm" aria-live="polite">
            {view.available
              ? `${styleLabel}. ${view.styleCaption}`
              : view.reason}
          </p>
          {view.available && view.styleUrl ? (
            <figure>
              <img src={view.styleUrl} alt="" className="w-full max-w-xs rounded-xl" />
              <figcaption className="mt-1 text-xs text-subtle">{view.styleCaption}</figcaption>
            </figure>
          ) : null}
          <p className="text-xs text-subtle">{view.currentCaption}</p>
          {view.available && view.currentUrl ? (
            <figure>
              <img src={view.currentUrl} alt="" className="w-full max-w-xs rounded-xl" />
              <figcaption className="mt-1 text-xs text-subtle">{view.currentCaption}</figcaption>
            </figure>
          ) : null}
          <p className="text-xs text-subtle">{view.geometryCaption}</p>
          {view.available && view.geometryUrl ? (
            <figure>
              <img src={view.geometryUrl} alt="" className="w-full max-w-xs rounded-xl" />
              <figcaption className="mt-1 text-xs text-subtle">{view.geometryCaption}</figcaption>
            </figure>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setOpen(false);
              window.setTimeout(() => opener.current?.focus(), 0);
            }}
          >
            Close preview
          </Button>
        </section>
      ) : null}
    </div>
  );
}
