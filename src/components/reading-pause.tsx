"use client";

import { useState } from "react";
import {
  appendStoredRevisit,
  browserPauseStorage,
  createPause,
  loadPublicPauses,
  publicPause,
  revealStored,
  savePauseRecord,
  type PauseFailure,
  type PauseSeatInput,
  type PublicPause,
} from "@/lib/journal/reading-pause";

function seatLine(seat: PublicPause["seats"][number]) {
  return seat.sealed ? `Face down, ${seat.facing}` : `${seat.title ?? "Face up"}, ${seat.facing}`;
}

function failureText(reason: PauseFailure) {
  if (reason === "unreadable") return "The saved snapshots could not be read. They were left as they are.";
  if (reason === "quota") return "This browser did not store the change. Earlier snapshots were left as they are.";
  if (reason === "missing") return "That saved snapshot was not found. Nothing was changed.";
  if (reason === "unchanged") return "Nothing needed to change.";
  return "This browser could not open saved snapshots. Nothing was changed.";
}

function placed(seat: PublicPause["seats"][number]) {
  const x = Math.min(1, Math.max(0, seat.x ?? 0));
  const y = Math.min(1, Math.max(0, seat.y ?? 0));
  return { left: `${x * 100}%`, top: `${y * 100}%` };
}

export function ReadingPause({
  readerId,
  spreadLabel,
  interpretation,
  seats,
}: {
  readerId: string;
  spreadLabel: string;
  interpretation: string;
  seats: readonly PauseSeatInput[];
}) {
  const [open, setOpen] = useState<"form" | "list" | null>(null);
  const [seenReader, setSeenReader] = useState(readerId);
  const [question, setQuestion] = useState("");
  const [interpretationDraft, setInterpretationDraft] = useState(interpretation);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [status, setStatus] = useState("");
  const [pauses, setPauses] = useState<PublicPause[]>([]);
  const [readFailure, setReadFailure] = useState<PauseFailure | null>(null);
  if (readerId !== seenReader) {
    setSeenReader(readerId);
    setOpen(null);
    setQuestion("");
    setInterpretationDraft(interpretation);
    setNotes({});
    setStatus("");
    setPauses([]);
    setReadFailure(null);
  }
  const preview = publicPause(createPause({
    id: "preview",
    savedAt: "",
    spreadLabel,
    question,
    interpretation: interpretationDraft,
    seats,
  }));
  const spatial = preview.seats.length > 0 && preview.seats.every((seat) => typeof seat.x === "number" && typeof seat.y === "number");

  const refresh = () => {
    const storage = browserPauseStorage();
    if (!storage) {
      setPauses([]);
      setReadFailure("unavailable");
      setStatus(failureText("unavailable"));
      return;
    }
    const read = loadPublicPauses(storage, readerId);
    if (!read.ok) {
      setPauses([]);
      setReadFailure(read.reason);
      setStatus(failureText(read.reason));
      return;
    }
    setPauses(read.pauses);
    setReadFailure(null);
  };

  if (!open) {
    return (
      <div className="flex flex-wrap gap-3">
        <button type="button" className="text-left text-sm underline-offset-2 hover:underline" onClick={() => setOpen("form")}>
          Pause this reading
        </button>
        <button type="button" className="text-left text-sm underline-offset-2 hover:underline" onClick={() => { refresh(); setOpen("list"); }}>
          Saved snapshots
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
          const storage = browserPauseStorage();
          if (!storage) {
            setStatus(failureText("unavailable"));
            return;
          }
          const record = createPause({
            id: crypto.randomUUID(),
            savedAt: new Date().toISOString(),
            spreadLabel,
            question,
            interpretation: interpretationDraft,
            seats,
          });
          const saved = savePauseRecord(storage, readerId, record);
          if (!saved.ok) {
            setStatus(failureText(saved.reason));
            return;
          }
          setQuestion("");
          setInterpretationDraft("");
          setStatus("Saved a snapshot in this browser. Nothing was sent, and the live table was not changed.");
          setOpen("list");
          refresh();
        }}
      >
        <p className="font-display text-lg">Quiet pause</p>
        <p className="text-xs text-subtle">Saved in this browser only, for this reader. This is a snapshot, not the live table. It does not call Solace or change the journal.</p>
        <label className="grid gap-1 text-sm">
          Carry-away question, optional
          <input className="rounded-lg border border-border bg-bg px-2 py-1" value={question} onChange={(event) => setQuestion(event.target.value)} />
        </label>
        <label className="grid gap-1 text-sm">
          Interpretation, optional
          <textarea className="rounded-lg border border-border bg-bg px-2 py-1" value={interpretationDraft} onChange={(event) => setInterpretationDraft(event.target.value)} />
        </label>
        {spatial ? (
          <div className="pointer-events-none relative aspect-[1.65] w-full rounded-xl border border-dashed border-fg/30" data-pause-space="snapshot">
            {preview.seats.map((seat) => (
              <p key={seat.key} className="absolute max-w-24 -translate-x-1/2 -translate-y-1/2 text-xs" style={placed(seat)}>
                {seat.label}. {seat.sealed ? "Face down" : seat.title ?? "Face up"}
              </p>
            ))}
          </div>
        ) : null}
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
    <section className="grid gap-3 rounded-2xl border border-dashed border-fg/40 p-3" data-reading-pause="list" data-pause-store="browser-local">
      <p className="font-display text-lg">Saved snapshots</p>
      <p className="text-xs text-subtle">Saved in this browser only, for this reader. Reopening a snapshot does not restore the live table.</p>
      {readFailure ? <p className="text-sm">{failureText(readFailure)}</p> : null}
      {!readFailure && pauses.length === 0 ? <p className="text-sm text-subtle">No saved snapshot.</p> : null}
      {pauses.map((pause) => {
        const placedSeats = pause.seats.length > 0 && pause.seats.every((seat) => typeof seat.x === "number" && typeof seat.y === "number");
        return (
          <article key={pause.id} className="grid gap-2" data-pause-id={pause.id}>
            <p className="text-sm">{pause.spreadLabel}</p>
            <p className="text-sm">Question: {pause.question || "No question."}</p>
            <p className="text-sm">Interpretation: {pause.interpretation || "None."}</p>
            {placedSeats ? (
              <div className="pointer-events-none relative aspect-[1.65] w-full rounded-xl border border-dashed border-fg/30" data-pause-space="snapshot">
                {pause.seats.map((seat) => (
                  <p key={seat.key} className="absolute max-w-24 -translate-x-1/2 -translate-y-1/2 text-xs" style={placed(seat)}>
                    {seat.label}. {seat.sealed ? "Face down" : seat.title ?? "Face up"}
                  </p>
                ))}
              </div>
            ) : null}
            <ul className="grid gap-1">
              {pause.seats.map((seat) => (
                <li key={seat.key} className="text-sm">
                  <span>{seat.order}. {seat.label}. {seatLine(seat)}</span>
                  {seat.sealed ? (
                    <button
                      type="button"
                      className="ml-2 underline-offset-2 hover:underline"
                      onClick={() => {
                        const storage = browserPauseStorage();
                        if (!storage) {
                          setStatus(failureText("unavailable"));
                          return;
                        }
                        const result = revealStored(storage, readerId, pause.id, seat.key);
                        if (!result.ok) {
                          setStatus(failureText(result.reason));
                          return;
                        }
                        setStatus("");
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
              <input
                className="rounded-lg border border-border bg-bg px-2 py-1"
                value={notes[pause.id] ?? ""}
                onChange={(event) => setNotes((current) => ({ ...current, [pause.id]: event.target.value }))}
              />
            </label>
            <button
              type="button"
              className="text-left text-sm underline-offset-2 hover:underline"
              onClick={() => {
                const storage = browserPauseStorage();
                if (!storage) {
                  setStatus(failureText("unavailable"));
                  return;
                }
                const saved = appendStoredRevisit(storage, readerId, pause.id, { at: new Date().toISOString(), text: notes[pause.id] ?? "" });
                if (!saved.ok) {
                  setStatus(failureText(saved.reason));
                  return;
                }
                setNotes((current) => ({ ...current, [pause.id]: "" }));
                setStatus("");
                refresh();
              }}
            >
              Add revisit note
            </button>
          </article>
        );
      })}
      <button type="button" className="text-left text-sm underline-offset-2 hover:underline" onClick={() => setOpen(null)}>Close</button>
      {status ? <p role="status">{status}</p> : null}
    </section>
  );
}
