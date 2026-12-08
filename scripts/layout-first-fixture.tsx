/**
 * FIXTURE. Synthetic guest table, not the signed-in app and not the physical deck.
 */
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { LayoutBoard } from "../src/components/layout-board.tsx";
import { PrivateMargin } from "../src/components/private-margin.tsx";
import { ReadingPause } from "../src/components/reading-pause.tsx";
import { newCustomSpread, useSpreads } from "../src/lib/spreads/store.ts";
import type { SpreadDefinition } from "../src/lib/spreads/engine.ts";

const READER = "guest_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

function Fixture() {
  const [revealed, setRevealed] = useState(false);
  const [draft, setDraft] = useState<SpreadDefinition | null>(null);
  const [selected, setSelected] = useState("");
  const saved = useSpreads((state) => state.custom.map((item) => `${item.name}:${item.positions[0]?.x ?? ""}`).join("|"));
  useEffect(() => {
    const seed = () => {
      const current = useSpreads.getState();
      if (current.custom.some((item) => item.name === "Kept layout")) return;
      const kept = newCustomSpread();
      kept.name = "Kept layout";
      kept.positions[0] = { ...kept.positions[0], x: 0.2 };
      useSpreads.setState({
        custom: [...current.custom, kept],
        customOrder: [...current.customOrder, kept.id],
      });
    };
    if (useSpreads.persist.hasHydrated()) seed();
    else return useSpreads.persist.onFinishHydration(seed);
  }, []);
  return (
    <main data-component="fixture-layout-first">
      <p>FIXTURE. AI is off here. Nothing is generated.</p>
      <section>
        <h1>Table</h1>
        {revealed ? <p>Harbor, upright</p> : <p>Face down</p>}
        {revealed ? null : <button type="button" onClick={() => setRevealed(true)}>Reveal</button>}
      </section>
      <p data-saved-spreads="">{saved}</p>
      <button
        type="button"
        onClick={() => {
          const next = newCustomSpread();
          setDraft(next);
          setSelected(next.positions[0]?.id ?? "");
        }}
      >
        Arrange a layout
      </button>
      {draft ? (
        <section data-layout-draft="">
          <LayoutBoard
            positions={draft.positions}
            selectedId={selected}
            onSelect={setSelected}
            onMove={(id, x, y) => {
              setDraft((current) => current && ({
                ...current,
                positions: current.positions.map((item) => (item.id === id ? { ...item, x, y } : item)),
              }));
            }}
          />
          <label className="grid gap-1 text-sm">
            Name
            <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
          </label>
          <button type="button" onClick={() => setDraft(null)}>Cancel layout</button>
          <button
            type="button"
            onClick={() => {
              const result = useSpreads.getState().saveCustom(draft);
              if (result.status === "saved") setDraft(null);
            }}
          >
            Save layout
          </button>
        </section>
      ) : null}
      {revealed ? (
        <>
          <PrivateMargin readerId={READER} face="up" deckId={4} cardId={7} cardTitle="Harbor" />
          <ReadingPause
            readerId={READER}
            spreadLabel="Drawn first"
            interpretation=""
            seats={[{ key: "near", order: 1, label: "Near", facing: "upright", face: "up", title: "Harbor" }]}
          />
        </>
      ) : null}
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Fixture />);
