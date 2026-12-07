import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ArtZoom } from "../src/components/art-zoom.tsx";
import { DeckGeometryDetails, useDeckCardGeometry } from "../src/components/deck-geometry.tsx";

type Row = {
  available: boolean;
  geometryUrl?: string | null;
  artRole?: string | null;
  artLabel?: string | null;
  sceneHash?: string | null;
  joins?: number | null;
};

const pending = new Map<number, (row: Row) => void>();
const calls: number[] = [];

function loader(input: { data: { cardId: number } }) {
  const id = input.data.cardId;
  calls.push(id);
  window.__geometryCalls = calls.slice();
  return new Promise<Row>((resolve) => {
    pending.set(id, resolve);
  });
}

window.__resolveGeometry = (id: number, row: Row) => {
  const resolve = pending.get(id);
  if (!resolve) throw new Error(`no geometry request for ${id}`);
  pending.delete(id);
  resolve(row);
};
window.__geometryCalls = [];
window.__geometryTrace = [];

const picture = (name: string, fill: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" id="${name}" width="20" height="30"><rect width="20" height="30" fill="${fill}"/></svg>`)}`;

const cards = {
  11: { id: 11, name: "Card A", imageUrl: picture("card-a", "#123456") },
  22: { id: 22, name: "Card B", imageUrl: picture("card-b", "#654321") },
};

function Harness() {
  const [cardId, setCardId] = useState<11 | 22>(11);
  const [zoom, setZoom] = useState<"bound" | "free" | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const card = cards[cardId];
  const geometry = useDeckCardGeometry(card, loader);
  window.__geometryTrace.push(`${card.id}|${geometry.face ?? ""}|${geometry.bound?.geometryUrl ?? ""}|${geometry.showing ? "on" : "off"}`);
  return (
    <main data-deck-geometry="wired">
      <p data-selected={card.id}>{card.name}</p>
      {geometry.face ? <img data-face={geometry.view.source} src={geometry.face} alt="" /> : <p data-face="none">No picture</p>}
      <DeckGeometryDetails
        record={geometry.bound}
        view={geometry.view}
        showing={geometry.showing}
        buttonRef={buttonRef}
        onToggle={() => geometry.setShowing(!geometry.showing)}
      />
      <button type="button" onClick={() => setCardId(11)}>Select A</button>
      <button type="button" onClick={() => setCardId(22)}>Select B</button>
      <button type="button" onClick={() => setZoom("bound")}>Open bound zoom</button>
      <button type="button" onClick={() => setZoom("free")}>Open free zoom</button>
      <button type="button" data-geometry-return="">Decoy return</button>
      {zoom ? (
        <ArtZoom
          card={{
            name: card.name,
            suit: "major",
            rank: "0",
            keywords: "",
            imageUrl: card.imageUrl,
            imageScale: 100,
            imageX: 0,
            imageY: 0,
            imageRadius: 2,
          }}
          orientation="reversed"
          geometryUrl={geometry.bound?.geometryUrl ?? null}
          artRole={geometry.bound?.artRole ?? null}
          showingGeometry={geometry.showing}
          onShowingGeometry={(next) => geometry.setShowing(next)}
          returnFocusRef={zoom === "bound" ? buttonRef : undefined}
          onClose={() => setZoom(null)}
        />
      ) : null}
    </main>
  );
}

declare global {
  interface Window {
    __geometryCalls: number[];
    __geometryTrace: string[];
    __resolveGeometry: (id: number, row: Row) => void;
  }
}

const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <QueryClientProvider client={client}>
      <Harness />
    </QueryClientProvider>,
  );
}
