import { useState } from "react";
import { createRoot } from "react-dom/client";
import { DeckSuits } from "../src/components/deck-suits.tsx";
import { cardImageSrc } from "../src/components/tarot-card.tsx";

function card(id: number, suit: string, name: string) {
  return {
    id,
    name,
    suit,
    rank: String(id),
    keywords: name,
    imageUrl: `/__browse-art/${id}.svg`,
    imageScale: 100,
    imageX: 0,
    imageY: 0,
    imageScaleX: null,
  };
}

const cards = [
  ...Array.from({ length: 12 }, (_, index) => card(index + 1, "cups", `Cup ${index + 1}`)),
  card(101, "swords", "Sword"),
];

function Fixture() {
  const [detail, setDetail] = useState<typeof cards[number] | null>(null);
  const clip = new URLSearchParams(window.location.search).has("clip");
  const list = (
    <DeckSuits
      cards={cards}
      customSuits={[]}
      suitOrder={[]}
      arrange={false}
      locked={false}
      focusSuit={null}
      onCards={() => {}}
      onSuitOrder={() => {}}
      onPreview={setDetail}
      onEdit={() => {}}
      onDelete={() => {}}
    />
  );
  return (
    <main>
      {clip ? (
        <div data-clip="true" style={{ height: 160, overflow: "auto" }}>{list}</div>
      ) : list}
      {detail?.imageUrl ? <img data-detail={detail.id} src={cardImageSrc(detail.imageUrl)} alt="" /> : <p>No card open.</p>}
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Fixture />);
