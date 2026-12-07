import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ArtworkSourceNote } from "../src/components/artwork-source-note.tsx";
import { GeometryControl } from "../src/components/geometry-control.tsx";
import { geometryView } from "../src/lib/cards/geometry-view.ts";

const cards = {
  a: { id: 1, name: "Moon", image: "/art/companion-a.png", geometry: "/art/geometry-a.png", role: "companion" as const },
  b: { id: 2, name: "Moon", image: "/art/other-b.png", geometry: null, role: null },
};

function Fixture() {
  const [key, setKey] = useState<"a" | "b">("a");
  const [showing, setShowing] = useState(false);
  const card = cards[key];
  const view = geometryView({
    cardImage: card.image,
    geometryUrl: card.geometry,
    artRole: card.role,
    showing: showing ? "geometry" : "artwork",
  });
  return (
    <main>
      <p>{card.name}</p>
      <button type="button" onClick={() => { setKey((current) => current === "a" ? "b" : "a"); setShowing(false); }}>Other card</button>
      <ArtworkSourceNote
        cardId={card.id}
        artRole={card.role}
        cardImage={card.image}
        geometryUrl={card.geometry}
        showing={showing ? "geometry" : "artwork"}
        recordedUsage={{ cardId: 1, url: "/art/companion-a.png", text: "Personal copy" }}
        recordedOrigin={{ cardId: 2, url: "/art/other-b.png", kind: "imported" }}
      />
      <GeometryControl view={view} onToggle={() => setShowing((value) => !value)} />
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Fixture />);
