import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ArtworkSourceNote } from "../src/components/artwork-source-note.tsx";
import { GeometryControl } from "../src/components/geometry-control.tsx";
import { geometryView } from "../src/lib/cards/geometry-view.ts";

const geometry = "/encounters/art/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const render = "/encounters/art/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

function Fixture() {
  const [cardId, setCardId] = useState(1);
  const [image, setImage] = useState(render);
  const [showing, setShowing] = useState(false);
  const view = geometryView({
    cardImage: image,
    geometryUrl: geometry,
    artRole: "companion",
    showing: showing ? "geometry" : "artwork",
  });
  return (
    <main>
      <p>Moon</p>
      <button type="button" onClick={() => { setImage("/cards/owned/manual.png"); setShowing(false); }}>Replace art</button>
      <button type="button" onClick={() => { setCardId(2); setImage("/cards/owned/other.png"); setShowing(false); }}>Other card</button>
      <ArtworkSourceNote
        cardId={cardId}
        artRole="companion"
        cardImage={image}
        geometryUrl={geometry}
        companionUrl={render}
        companionCardId={1}
        showing={showing ? "geometry" : "artwork"}
      />
      <GeometryControl view={view} onToggle={() => setShowing((value) => !value)} />
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Fixture />);
