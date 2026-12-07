import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArtZoom } from "../src/components/art-zoom.tsx";
import { GeometryControl } from "../src/components/geometry-control.tsx";
import { geometryView } from "../src/lib/cards/geometry-view.ts";

const companion = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="30"><rect width="20" height="30" fill="#123456"/></svg>')}`;
const geometry = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="30"><rect width="20" height="30" fill="#abcdef"/></svg>')}`;
const broken = "data:image/png;base64,%%%";

function Case({
  name,
  cardImage,
  geometryUrl,
  artRole,
  open = false,
  buttonRef,
}: {
  name: string;
  cardImage: string | null;
  geometryUrl?: string | null;
  artRole?: string | null;
  open?: boolean;
  buttonRef?: { current: HTMLButtonElement | null };
}) {
  const [showing, setShowing] = useState(open);
  const [failed, setFailed] = useState(false);
  const view = geometryView({
    cardImage,
    geometryUrl,
    artRole,
    showing: showing ? "geometry" : "artwork",
    failed,
  });
  const src = view.source === "geometry" ? view.geometrySrc : view.source === "none" ? null : cardImage;
  return (
    <section data-case={name} data-card-id="9" data-facing="reversed">
      {src ? (
        <img
          src={src}
          alt=""
          data-geometry-source={view.source}
          onError={() => {
            if (view.source === "geometry") setFailed(true);
          }}
        />
      ) : (
        <p data-geometry-source="none">No geometry picture</p>
      )}
      <GeometryControl
        view={view}
        buttonRef={buttonRef}
        onToggle={() => {
          setFailed(false);
          setShowing((value) => !value);
        }}
      />
    </section>
  );
}

function Fixture() {
  const [zoom, setZoom] = useState(false);
  const [showing, setShowing] = useState(false);
  const geometryButton = useRef<HTMLButtonElement>(null);
  return (
    <main data-geometry-fixture="synthetic">
      <Case name="both" cardImage={companion} geometryUrl={geometry} artRole="companion" buttonRef={geometryButton} />
      <Case name="missing" cardImage={companion} geometryUrl={null} artRole="companion" />
      <Case name="imported" cardImage={companion} geometryUrl={geometry} artRole={null} />
      <Case name="failed" cardImage={companion} geometryUrl={broken} artRole="companion" open />
      <button type="button" onClick={() => setZoom(true)}>Open zoom</button>
      {zoom ? (
        <ArtZoom
          card={{
            name: "Synthetic Lantern",
            suit: "major",
            rank: "0",
            keywords: "",
            imageUrl: companion,
            imageScale: 140,
            imageX: 12,
            imageY: 8,
            imageRadius: 2,
          }}
          orientation="reversed"
          geometryUrl={geometry}
          artRole="companion"
          showingGeometry={showing}
          onShowingGeometry={setShowing}
          returnFocusRef={geometryButton}
          onClose={() => setZoom(false)}
        />
      ) : null}
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Fixture />);
