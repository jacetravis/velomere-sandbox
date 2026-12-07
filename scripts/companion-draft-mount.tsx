import { useState } from "react";
import { createRoot } from "react-dom/client";
import { CompanionDraftReview, type DraftCandidate, type DraftCard } from "../src/components/companion-draft-review.tsx";

const svg = (name: string, fill: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" id="${name}" width="20" height="30"><rect width="20" height="30" fill="${fill}"/></svg>`)}`;

const card: DraftCard = {
  membershipId: "a".repeat(32),
  name: "Lantern",
  imageUrl: svg("current-art", "#123456"),
  geometryUrl: svg("geometry-art", "#654321"),
  artRole: "companion",
  locked: false,
  presentationVersion: 2,
  sceneHash: "scene-a",
};
const other: DraftCard = { ...card, membershipId: "c".repeat(32), name: "Other", imageUrl: svg("other-art", "#111111") };
const draft: DraftCandidate = {
  membershipId: card.membershipId,
  renderId: "b".repeat(32),
  imageUrl: svg("draft-art", "#abcdef"),
  geometryUrl: card.geometryUrl,
  presentationVersion: 2,
  sceneHash: "scene-a",
};

declare global {
  interface Window {
    __draftLog: string[];
  }
}

window.__draftLog = [];

function Fixture() {
  const [mode, setMode] = useState<"many" | "one" | "stale" | "closed">("many");
  const current = "current-art";
  if (mode === "closed") return <p data-current={current}>Review closed. Current artwork unchanged.</p>;
  const candidates = mode === "many"
    ? [draft, { ...draft, membershipId: other.membershipId, renderId: "d".repeat(32), imageUrl: svg("other-draft", "#222222") }]
    : [{ ...draft, presentationVersion: mode === "stale" ? 1 : 2 }];
  return (
    <main data-current={current}>
      <CompanionDraftReview
        candidates={candidates}
        cards={[card, other]}
        onKeep={() => {
          window.__draftLog.push("keep");
        }}
        onApprove={(candidate) => {
          if (candidate.membershipId === card.membershipId && candidate.renderId === draft.renderId) window.__draftLog.push("approve");
        }}
      />
      <button type="button" onClick={() => setMode("one")}>Show supported draft</button>
      <button type="button" onClick={() => setMode("stale")}>Show stale draft</button>
      <button type="button" onClick={() => setMode("closed")}>Close review</button>
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Fixture />);
