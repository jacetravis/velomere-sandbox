"use client";

import { useEffect, useReducer, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cardNoteKey, cardNoteOptions, type CardNoteFace } from "@/lib/cards/card-note";
import { sharedNotes, twoReaderStep, TWO_NOTE_LIMIT } from "@/lib/cards/table-for-two";

export function TableForTwo({ faces }: { faces: readonly CardNoteFace[] }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const [draft, setDraft] = useState("");
  const [state, dispatch] = useReducer(twoReaderStep, { phase: "first" });
  const options = cardNoteOptions(faces);
  const selectedCard = options.find((card) => cardNoteKey(card) === selected);
  const notes = selectedCard ? sharedNotes(state) : null;
  useEffect(() => {
    if (!selected || selectedCard) return;
    setOpen(false);
    setSelected("");
    setDraft("");
    dispatch({ type: "reset" });
  }, [selected, selectedCard]);
  const writePhase = state.phase === "first" || state.phase === "second";
  const close = () => {
    setOpen(false);
    setSelected("");
    setDraft("");
    dispatch({ type: "reset" });
  };
  const seal = () => {
    if (!selectedCard || !writePhase || !draft.trim() || draft.trim().length > TWO_NOTE_LIMIT) return;
    dispatch({ type: "seal", reader: state.phase === "first" ? 1 : 2, note: draft, consent: true });
    setDraft("");
  };
  if (!options.length) return null;
  return (
    <Dialog open={open} onOpenChange={(next) => next ? setOpen(true) : close()}>
      <DialogTrigger asChild>
        <button type="button" className="text-xs text-subtle underline-offset-2 hover:underline">Table for two</button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Table for two</DialogTitle>
          <DialogDescription>
            Pass this device back and forth. Notes stay off-screen until both readers agree, then disappear when this closes. This isn’t a secure private room.
          </DialogDescription>
        </DialogHeader>
        {state.phase === "first" ? (
          <label className="grid gap-1 text-sm">
            Choose one face-up card together
            <select className="rounded border border-border bg-bg p-2" value={selectedCard ? selected : ""} onChange={(event) => setSelected(event.target.value)}>
              <option value="">Choose a face-up card</option>
              {options.map((card) => <option key={cardNoteKey(card)} value={cardNoteKey(card)}>{card.cardName}{card.deckName ? ` · ${card.deckName}` : ""}</option>)}
            </select>
          </label>
        ) : selectedCard ? (
          <p className="text-sm text-subtle">{selectedCard.cardName}{selectedCard.deckName ? ` · ${selectedCard.deckName}` : ""}</p>
        ) : null}
        {selectedCard && writePhase ? (
          <label className="grid gap-1 text-sm">
            {state.phase === "first" ? "Reader 1’s note" : "Reader 2’s note"}
            <textarea rows={3} autoComplete="off" maxLength={TWO_NOTE_LIMIT} className="rounded border border-border bg-bg p-2" value={draft} onChange={(event) => setDraft(event.target.value)} />
          </label>
        ) : null}
        {selectedCard && state.phase === "handoff" ? <p role="status">Reader 1’s note is hidden. Pass the device to Reader 2.</p> : null}
        {selectedCard && state.phase === "ready" ? <p role="status">Both readers agreed to show their notes. Reveal when you’re both looking.</p> : null}
        {!selectedCard && state.phase !== "first" ? <p role="status">That card is no longer available. Close to discard this session.</p> : null}
        {notes ? (
          <div className="grid gap-3" aria-label="Shared notes">
            {notes.map((note, index) => (
              <section key={index} className="rounded border border-border p-3">
                <h3 className="mb-1 text-xs text-subtle">Reader {index + 1}</h3>
                <p className="whitespace-pre-wrap break-words text-sm">{note}</p>
              </section>
            ))}
          </div>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={close}>{notes ? "Close and clear" : "Leave without sharing"}</Button>
          {selectedCard && writePhase ? <Button type="button" disabled={!draft.trim()} onClick={seal}>Set aside my note and agree to share</Button> : null}
          {selectedCard && state.phase === "handoff" ? <Button type="button" onClick={() => dispatch({ type: "accept-device" })}>I’m Reader 2</Button> : null}
          {selectedCard && state.phase === "ready" ? <Button type="button" onClick={() => dispatch({ type: "reveal" })}>Reveal both notes</Button> : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
