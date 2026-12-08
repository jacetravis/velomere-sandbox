"use client";

import { useEffect, useRef, useState } from "react";
import { dismissGhost, openGhostRehearsal, rehearseGhost, type GhostRehearsal, type GhostSeat } from "@/lib/spreads/ghost-table";

function seatText(seat: GhostSeat) {
  if (seat.facing === "empty") return "Empty";
  if (seat.facing === "face-down") return "Face down";
  if (seat.title) return `${seat.title}, ${seat.facing}`;
  return seat.facing;
}

export function GhostRehearsalOpen({
  rehearsal,
  onRehearse,
  onDiscard,
}: {
  rehearsal: GhostRehearsal;
  onRehearse: (next: GhostRehearsal | null) => void;
  onDiscard: () => void;
}) {
  const drag = useRef<{ key: string; x: number; y: number } | null>(null);
  const skipClick = useRef(false);
  const picked = rehearsal.seats.find((seat) => seat.key === rehearsal.picked) ?? null;
  return (
    <section
      aria-label="Rehearsal table. Not the real table."
      data-rehearsal="ghost"
      className="relative z-10 w-full rounded-2xl border border-dashed border-fg/40 bg-bg p-3"
      onKeyDown={(event) => {
        if (event.key === "Escape") onRehearse(rehearseGhost(rehearsal, { type: "cancel" }));
        if (!rehearsal.picked) return;
        if (event.key === "ArrowRight" || event.key === "ArrowDown") {
          event.preventDefault();
          onRehearse(rehearseGhost(rehearsal, { type: "step", direction: "next" }));
        }
        if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
          event.preventDefault();
          onRehearse(rehearseGhost(rehearsal, { type: "step", direction: "prev" }));
        }
      }}
    >
      <p className="font-display text-lg">Rehearsal copy. Not the table.</p>
      <p className="mt-1 text-xs text-subtle">{rehearsal.spreadLabel}. Discard leaves the real table unchanged.</p>
      <p className="mt-2 text-sm" role="status">
        {picked ? `Picked up ${picked.label}. Choose another position, or use an arrow key.` : "Choose a position to pick up."}
      </p>
      {rehearsal.seats.length === 0 ? (
        <p className="mt-3 text-sm text-subtle">Nothing visible is on the table. Face-down cards stay hidden.</p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {rehearsal.seats.map((seat) => (
            <li key={seat.key}>
              <button
                type="button"
                data-ghost-seat={seat.key}
                aria-pressed={rehearsal.picked === seat.key}
                className="w-full rounded-xl border border-dashed border-fg/30 px-3 py-2 text-left text-sm"
                onPointerDown={(event) => {
                  if (event.button !== 0) return;
                  drag.current = { key: seat.key, x: event.clientX, y: event.clientY };
                }}
                onPointerUp={(event) => {
                  const from = drag.current;
                  drag.current = null;
                  if (!from || Math.hypot(event.clientX - from.x, event.clientY - from.y) <= 8) return;
                  const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-ghost-seat]");
                  const to = hit?.getAttribute("data-ghost-seat");
                  if (!to || to === from.key) return;
                  skipClick.current = true;
                  onRehearse(rehearseGhost(rehearsal, { type: "place", from: from.key, to }));
                }}
                onClick={() => {
                  if (skipClick.current) {
                    skipClick.current = false;
                    return;
                  }
                  onRehearse(rehearseGhost(rehearsal, { type: "pick", key: seat.key }));
                }}
              >
                <span className="block text-xs text-subtle">{seat.order}. {seat.label}</span>
                <span className="block">{seatText(seat)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="mt-3 text-sm underline-offset-2 hover:underline" onClick={onDiscard}>
        Discard
      </button>
    </section>
  );
}

export function GhostRehearsal({
  watch,
  spreadLabel,
  seats,
}: {
  watch: string;
  spreadLabel: string;
  seats: readonly GhostSeat[];
}) {
  const [rehearsal, setRehearsal] = useState<GhostRehearsal | null>(null);
  useEffect(() => {
    setRehearsal((current) => dismissGhost(current, watch));
  }, [watch]);
  if (!rehearsal) {
    return (
      <button
        type="button"
        className="text-left text-sm underline-offset-2 hover:underline"
        onClick={() => setRehearsal(openGhostRehearsal({ watch, spreadLabel, seats }))}
      >
        Rehearse this spread
      </button>
    );
  }
  return (
    <GhostRehearsalOpen
      rehearsal={rehearsal}
      onRehearse={setRehearsal}
      onDiscard={() => setRehearsal(null)}
    />
  );
}
