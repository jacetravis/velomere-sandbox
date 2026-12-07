/**
 * FIXTURE harness. It mounts the real QuietNoteRows.
 * It does not import SolaceSession, auth, listCards, or the physical deck.
 */
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { QuietNoteRows } from "../src/components/solace-quiet-notes.tsx";

const NOTE = "Lantern and Dawn share “patient guidance”. A local parallel, not a message sent to Solace.";
const QUESTION = "Would a clarifier help distinguish these two possibilities?";

function Harness() {
  const [note, setNote] = useState<string | null>(NOTE);
  const [suggestion, setSuggestion] = useState<string | null>(QUESTION);
  const [draft, setDraft] = useState("");
  const [moves, setMoves] = useState(0);
  return (
    <main data-component="fixture-quiet-note-rows">
      <button id="table-deliver" type="button" onClick={() => setMoves((value) => value + 1)}>Deliver the next card</button>
      <p data-draft={draft}>{draft}</p>
      <p data-moves={moves}>{moves}</p>
      <button type="button" onClick={() => { setNote(null); setSuggestion(null); }}>Hide notes</button>
      <QuietNoteRows
        note={note}
        suggestion={suggestion}
        onAsk={() => { if (note) setDraft(note); }}
        onDismiss={() => setNote(null)}
        onUse={() => { if (suggestion) setDraft(suggestion); }}
      />
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Harness />);
