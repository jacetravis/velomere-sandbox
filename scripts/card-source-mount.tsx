import { useState } from "react";
import { createRoot } from "react-dom/client";
import { referenceRoleText, type FaceUpCard } from "../src/lib/solace/card-source.ts";

const face: FaceUpCard = { deckKey: "4", cardKey: "4:9", name: "The Moon", position: "Center", orientation: "reversed", visible: true, committed: true };

function Fixture() {
  const [share, setShare] = useState(true);
  const [which, setWhich] = useState<"table" | "other" | "missing">("table");
  const identity = which === "table" ? { deckId: "4", cardId: "9", deckName: "Velomere" } : which === "other" ? { deckId: "8", cardId: "9", deckName: "Other" } : { deckId: "", cardId: "", deckName: "" };
  const text = which === "missing"
    ? "Unclassified. Not placed in the spread."
    : referenceRoleText({ deckId: identity.deckId, cardId: identity.cardId, share, faceUp: [face] });
  const role = text.includes("also face up") ? "both" : which === "missing" ? "unclassified" : "reference";
  return (
    <main>
      <button type="button" onClick={() => setWhich("other")}>Other deck</button>
      <button type="button" onClick={() => setWhich("missing")}>Missing identity</button>
      <button type="button" onClick={() => setShare(false)}>Share off</button>
      <button
        type="button"
        data-source-role={role}
        aria-label={`Solace reference, The Moon, deck ${identity.deckId} ${identity.deckName}, card ${identity.cardId}. ${text} Open the card.`}
      >
        The Moon
      </button>
      <p className="sr-only">{text}</p>
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Fixture />);
