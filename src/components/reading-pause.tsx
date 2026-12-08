"use client";

import { useState } from "react";
import {
  appendStoredRevisit,
  createPause,
  loadPublicPauses,
  PAUSE_STORAGE_KEY,
  publicPause,
  revealStored,
  savePauseRecord,
  type PauseSeatInput,
  type PauseStorage,
  type PublicPause,
} from "@/lib/journal/reading-pause";

function storageOf(): PauseStorage | null {
  if (typeof window === "undefined") return null;
  return window.localStorage;
}

function seatLine(seat: PublicPause["seats"][number]) {
  return seat.sealed ? `Face down, ${seat.facing}` : `${seat.title ?? "Face up"}, ${seat.facing}`;
}

export function ReadingPause({
  spreadLabel,
  interpretation,
  seats,
}: {
  spreadLabel: string;
  interpretation: string;
  seats: readonly PauseSeatInput[];
}) {
  const [open, setOpen] = useState<"form" | "list" | null>(null);
  const [question, setQuestion] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("");
  const [pauses, setPauses] = useState<PublicPause[]>([]);
  const preview = publicPause(createPause({
    id: "preview",
    savedAt: "",
    spreadLabel,
    question,
    interpretation,
    seats,
  }));

  const refresh = () => {
    const storage = storageOf();
    setPauses(storage ? loadPublicPauses(storage) : []);
  };

  if (!open) {
    return (
      <div className="flex flex-wrap gap-3">
        <button type="button" className="text-left text-sm underline-offset-2 hover:underline" onClick={() => setOpen("form")}>
          Pause this reading
        </button>
        <button type="button" className="text-left text-sm underline-offset-2 hover:underline" onClick={() => { refresh(); setOpen("list"); }}>
          Paused readings
        </button>
      </div>
    );
  }

  if (open === "form") {
    return (
      <form
        className="grid gap-2 rounded-2xl border border-dashed border-fg/40 p-3"
        data-reading-pause="form"
        onSubmit={(event) => {
          event.preventDefault();
          const storage = storageOf();
          if (!storage) {
            setStatus("The pause could not be saved. The table was left as it is.");
            return;
          }
          const record = createPause({
            id: crypto.randomUUID(),
            savedAt: new Date().toISOString(),
            spreadLabel,
            question,
            interpretation,
            seats,
          });
          const saved = savePauseRecord(storage, record);
          if (!saved.ok) {
            setStatus("The pause could not be saved. The table was left as it is.");
            return;
          }
          setStatus("Paused. Nothing was sent.");
          setOpen("list");
          refresh();
        }}
      >
        <p className="font-display text-lg">Quiet pause</p>
        <p className="text-xs text-subtle">This does not call Solace, reveal a face-down card, or change the journal.</p>
        <label className="grid gap-1 text-sm">
          Carry-away question, optional
          <input className="rounded-lg border border-border bg-bg px-2 py-1" value={question} onChange={(event) => setQuestion(event.target.value)} />
        </label>
        <p className="text-sm">Interpretation: {interpretation.trim() || "None saved with this pause."}</p>
        <ul className="grid gap-1 text-sm">
          {preview.seats.length === 0 ? <li>Nothing is laid out.</li> : preview.seats.map((seat) => (
            <li key={seat.key}>{seat.order}. {seat.label}. {seatLine(seat)}</li>
          ))}
        </ul>
        <div className="flex gap-3">
          <button type="submit" className="text-sm underline-offset-2 hover:underline">Save pause</button>
          <button type="button" className="text-sm underline-offset-2 hover:underline" onClick={() => setOpen(null)}>Close</button>
        </div>
        {status ? <p role="status">{status}</p> : null}
      </form>
    );
  }

  return (
    <section className="grid gap-3 rounded-2xl border border-dashed border-fg/40 p-3" data-reading-pause="list" data-pause-key={PAUSE_STORAGE_KEY}>
      <p className="font-display text-lg">Paused readings</p>
      {pauses.length === 0 ? <p className="text-sm text-subtle">No paused reading.</p> : pauses.map((pause) => (
        <article key={pause.id} className="grid gap-2" data-pause-id={pause.id}>
          <p className="text-sm">{pause.spreadLabel}</p>
          <p className="text-sm">Question: {pause.question || "No question."}</p>
          <p className="text-sm">Interpretation: {pause.interpretation || "None."}</p>
          <ul className="grid gap-1">
            {pause.seats.map((seat) => (
              <li key={seat.key} className="text-sm">
                <span>{seat.order}. {seat.label}. {seatLine(seat)}</span>
                {seat.sealed ? (
                  <button
                    type="button"
                    className="ml-2 underline-offset-2 hover:underline"
                    onClick={() => {
                      const storage = storageOf();
                      if (!storage) return;
                      revealStored(storage, pause.id, seat.key);
                      refresh();
                    }}
                  >
                    Reveal the card at {seat.label}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          <ul className="grid gap-1">
            {pause.revisits.map((item) => (
              <li key={`${item.at}:${item.text}`} className="text-xs text-subtle">{item.at} · {item.text}</li>
            ))}
          </ul>
          <label className="grid gap-1 text-sm">
            Revisit note
            <input className="rounded-lg border border-border bg-bg px-2 py-1" value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
          <button
            type="button"
            className="text-left text-sm underline-offset-2 hover:underline"
            onClick={() => {
              const storage = storageOf();
              if (!storage) return;
              const saved = appendStoredRevisit(storage, pause.id, { at: new Date().toISOString(), text: note });
              if (!saved.ok) {
                setStatus("The note was not added.");
                return;
              }
              setNote("");
              refresh();
            }}
          >
            Add revisit note
          </button>
        </article>
      ))}
      <button type="button" className="text-left text-sm underline-offset-2 hover:underline" onClick={() => setOpen(null)}>Close</button>
      {status ? <p role="status">{status}</p> : null}
    </section>
  );
}
