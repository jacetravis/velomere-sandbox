"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CARD_NOTE_LIMIT, cardNoteKey, cardNoteOptions, cardNoteText, type CardNoteFace } from "@/lib/cards/card-note";

export function CardNoteExport({ faces }: { faces: readonly CardNoteFace[] }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const [sentence, setSentence] = useState("");
  const [status, setStatus] = useState("");
  const options = cardNoteOptions(faces);
  const payload = cardNoteText(faces, selected, sentence);
  const close = () => {
    setOpen(false);
    setSelected("");
    setSentence("");
    setStatus("");
  };
  const copy = async () => {
    if (!payload) return;
    try {
      await navigator.clipboard.writeText(payload);
      setStatus("Copied. Nothing was sent.");
    } catch {
      setStatus("Clipboard unavailable. You can select and copy the preview.");
    }
  };
  return (
    <>
      {options.length ? (
        <button type="button" className="text-xs text-subtle underline-offset-2 hover:underline" onClick={() => setOpen(true)}>
          Make a card note
        </button>
      ) : null}
      <Dialog open={open} onOpenChange={(next) => !next && close()}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Make a card note</DialogTitle>
            <DialogDescription>Copy one face-up card’s name and one sentence. No art, spread, journal, or conversation is included.</DialogDescription>
          </DialogHeader>
          <label className="grid gap-1 text-sm">
            Card
            <select className="rounded border border-border bg-bg p-2" value={options.some((card) => cardNoteKey(card) === selected) ? selected : ""} onChange={(event) => { setSelected(event.target.value); setStatus(""); }}>
              <option value="">Choose a face-up card</option>
              {options.map((card) => <option key={cardNoteKey(card)} value={cardNoteKey(card)}>{card.cardName}{card.deckName ? ` · ${card.deckName}` : ""}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Your sentence
            <input className="rounded border border-border bg-bg p-2" type="text" maxLength={CARD_NOTE_LIMIT} value={sentence} onChange={(event) => { setSentence(event.target.value); setStatus(""); }} />
          </label>
          {payload ? <pre aria-label="Exact copy preview" className="select-text whitespace-pre-wrap break-words rounded border border-border p-3 font-sans text-sm">{payload}</pre> : null}
          <p role="status" className="text-xs text-subtle">{status}</p>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={close}>Close</Button>
            <Button type="button" disabled={!payload} onClick={() => void copy()}>Copy note</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
