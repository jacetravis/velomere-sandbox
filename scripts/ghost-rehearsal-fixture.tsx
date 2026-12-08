/**
 * FIXTURE harness. It mounts GhostRehearsal with invented seats.
 * It does not import the reading table, auth, listCards, or the physical deck.
 */
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { GhostRehearsal } from "../src/components/ghost-rehearsal.tsx";
import type { GhostSeat } from "../src/lib/spreads/ghost-table.ts";

const first: GhostSeat[] = [
  { key: "near", label: "Near", order: 1, facing: "upright", title: "Harbor" },
  { key: "far", label: "Far", order: 2, facing: "face-down", title: null },
];
const later: GhostSeat[] = [
  { key: "only", label: "Only", order: 1, facing: "upright", title: "Wick" },
];

function Harness() {
  const [watch, setWatch] = useState("deck-a");
  useEffect(() => {
    const root = document.querySelector("[data-component='fixture-ghost-rehearsal']");
    if (!root) return;
    const flashes: string[] = [];
    const observer = new MutationObserver(() => {
      const current = root.querySelector("[data-watch]")?.textContent ?? "";
      const text = root.textContent ?? "";
      if (current === "deck-b" && text.includes("Harbor")) flashes.push("stale");
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    (window as unknown as { __ghostFlashes?: string[] }).__ghostFlashes = flashes;
    return () => observer.disconnect();
  }, []);
  return (
    <main data-component="fixture-ghost-rehearsal">
      <p data-watch={watch}>{watch}</p>
      <button type="button" onClick={() => setWatch("deck-b")}>Switch deck</button>
      <GhostRehearsal
        watch={watch}
        spreadLabel={watch === "deck-a" ? "Two harbors" : "Later"}
        seats={watch === "deck-a" ? first : later}
      />
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Harness />);
