import { useState } from "react";
import { createRoot } from "react-dom/client";
import { OneCardStylePreview } from "../src/components/one-card-style-preview.tsx";

const svg = (name: string, fill: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" id="${name}" width="20" height="30"><rect width="20" height="30" fill="${fill}"/></svg>`)}`;

const STYLE = "veiled_luminescence";
const OTHER = "living_matter";
const CARD_A = "a".repeat(32);
const CARD_B = "b".repeat(32);
const COLLECTION = "c".repeat(32);
const JOB = "d".repeat(32);
const stagedForA = {
  collectionId: COLLECTION,
  jobId: JOB,
  styleId: STYLE,
  candidates: [
    { membershipId: CARD_A, imageUrl: svg("style-a", "#abcdef"), geometryUrl: svg("geo-a", "#111111") },
  ],
};

function Fixture() {
  const [styleId, setStyleId] = useState(STYLE);
  const [staged, setStaged] = useState(stagedForA);
  return (
    <main data-current="kept">
      <button type="button" onClick={() => setStyleId(OTHER)}>Request another style</button>
      <button type="button" onClick={() => setStyleId(STYLE)}>Request the staged style</button>
      <button
        type="button"
        onClick={() => setStaged({
          collectionId: COLLECTION,
          jobId: "e".repeat(32),
          styleId: STYLE,
          candidates: [{ membershipId: CARD_B, imageUrl: svg("late-b", "#999999"), geometryUrl: svg("geo-b", "#222222") }],
        })}
      >
        Late other card
      </button>
      <OneCardStylePreview
        collectionId={COLLECTION}
        styleId={styleId}
        styleLabel={styleId === STYLE ? "Veiled Luminescence" : "Living Matter"}
        cards={[
          { membershipId: CARD_A, name: "Alpha", imageUrl: svg("current-a", "#123456"), geometryUrl: svg("geo-a", "#111111") },
          { membershipId: CARD_B, name: "Beta", imageUrl: svg("current-b", "#654321"), geometryUrl: svg("geo-b", "#222222") },
        ]}
        staged={staged}
      />
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Fixture />);
