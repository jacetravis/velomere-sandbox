/**
 * FIXTURE. This is not SolaceReferenceLayer.
 * It mounts the ordinary open, close, and dismiss controls on the real
 * reference surface and the real dialog. It does not import the live panel,
 * listCards, auth, the journal, or the physical deck.
 */
import { useRef, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "../src/components/ui/button.tsx";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../src/components/ui/dialog.tsx";
import { REFERENCE_ROLE_TEXT } from "../src/lib/solace/card-source.ts";
import { explicitAmbiguityReply } from "../src/lib/solace/reference-card.ts";
import {
  bindReferenceAccount,
  bindReferenceConversation,
  closeReferenceDetail,
  dismissReference,
  offerReference,
  openReferenceDetail,
  peekReference,
  restoreReferenceFocus,
  subscribeReference,
} from "../src/lib/solace/reference-surface.ts";

bindReferenceAccount("reader-panel");
bindReferenceConversation("talk-panel");

function Fixture() {
  const surface = useSyncExternalStore(subscribeReference, peekReference, peekReference);
  const [viewing, setViewing] = useState(false);
  const [moves, setMoves] = useState(0);
  const openRef = useRef<HTMLButtonElement>(null);
  const restoreOpener = useRef(true);
  const shown = surface.shown;
  const open = () => {
    if (!shown) return;
    restoreOpener.current = true;
    setViewing(true);
    openReferenceDetail();
  };
  const close = () => {
    setViewing(false);
    closeReferenceDetail();
  };
  const dismiss = () => {
    restoreOpener.current = false;
    setViewing(false);
    dismissReference();
  };
  return (
    <main data-component="fixture-not-solace-reference-layer">
      <button id="table-deliver" type="button" onClick={() => setMoves((value) => value + 1)}>Deliver the next card</button>
      <p data-moves={moves} data-uncertain="">{moves}</p>
      <button
        type="button"
        onClick={() => {
          const reply = explicitAmbiguityReply({
            cards: [],
            journals: [],
            ask: "More than one installed card matches this title. None was chosen. Which card do you mean?",
          });
          const held = reply !== null && reply.reference === null;
          const note = document.querySelector("[data-uncertain]");
          if (note) note.setAttribute("data-uncertain", held ? "no-overlay" : "offered");
        }}
      >
        Uncertain lookup
      </button>
      <button
        type="button"
        onClick={() => {
          offerReference({
            accountId: "reader-panel",
            conversationId: "talk-panel",
            replyKey: "reply-exact",
            deckId: "72",
            cardId: "7",
            deckName: "Glass Test",
            cardName: "Dawn",
            grounding: "provided",
            sources: [],
          });
        }}
      >
        Show exact reference
      </button>
      {shown ? (
        <div className="pointer-events-none fixed z-20" style={{ top: 70, right: 12 }}>
          <div className="pointer-events-auto w-[7.5rem]">
            <button
              ref={openRef}
              type="button"
              aria-label={`Solace reference, ${shown.cardName}, deck ${shown.deckId} ${shown.deckName}, card ${shown.cardId}. ${REFERENCE_ROLE_TEXT} Open the card.`}
              onClick={open}
            >
              {shown.cardName}
            </button>
            <button
              type="button"
              aria-label="Dismiss reference"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                dismiss();
              }}
            >
              Dismiss reference
            </button>
          </div>
        </div>
      ) : null}
      <Dialog open={viewing} onOpenChange={(next) => !next && close()}>
        <DialogContent onCloseAutoFocus={(event) => restoreReferenceFocus(event, openRef.current, restoreOpener.current)}>
          <DialogHeader>
            <DialogTitle>Dawn</DialogTitle>
            <DialogDescription>Solace reference. {REFERENCE_ROLE_TEXT}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={close}>Close</Button>
            <Button type="button" variant="secondary" onClick={dismiss}>Dismiss reference</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Fixture />);
