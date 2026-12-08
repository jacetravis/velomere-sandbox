/**
 * FIXTURE harness. Synthetic face-up card. It does not import the reading table or a provider.
 */
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { PrivateMargin } from "../src/components/private-margin.tsx";
import { pauseStorageKey } from "../src/lib/journal/reading-pause.ts";

window.localStorage.setItem(pauseStorageKey("fixture-reader"), JSON.stringify({
  version: 1,
  pauses: [{
    version: 1,
    id: "pause-fixture",
    savedAt: "2026-12-08T00:00:00.000Z",
    spreadLabel: "Two harbors",
    question: "the lantern again",
    interpretation: "",
    seats: [{ key: "far", order: 2, label: "Far", facing: "reversed", face: "down", title: "Folded Secret" }],
    revisits: [],
  }],
}));

function Fixture() {
  const [reader, setReader] = useState("fixture-reader");
  const [face, setFace] = useState<"up" | "down">("up");
  const [deck, setDeck] = useState(4);
  return (
    <main data-component="fixture-private-margin">
      <button type="button" onClick={() => setDeck(4)}>Deck 4</button>
      <button type="button" onClick={() => setDeck(9)}>Deck 9</button>
      <button type="button" onClick={() => setFace("down")}>Turn face down</button>
      <button type="button" onClick={() => setFace("up")}>Turn face up</button>
      <button type="button" onClick={() => setReader("other-reader")}>Other reader</button>
      <p data-fixture-face={face}>Card text stays Harbor.</p>
      <PrivateMargin
        readerId={reader}
        face={face}
        deckId={deck}
        cardId={7}
        cardTitle={face === "up" ? "Harbor" : "Folded Secret"}
      />
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Fixture />);
