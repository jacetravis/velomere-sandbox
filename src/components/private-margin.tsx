"use client";

import { useState } from "react";
import {
  browserMarginStorage,
  createMargin,
  deleteMargin,
  loadMargins,
  reflectionsFor,
  saveMargin,
  type MarginFailure,
  type MarginNote,
  type ReflectionHit,
} from "@/lib/journal/private-margin";

function failureText(reason: MarginFailure) {
  if (reason === "unreadable") return "Saved reflections could not be read. They were left as they are.";
  if (reason === "quota") return "This browser did not store the change. Earlier reflections were left as they are.";
  if (reason === "missing") return "That reflection was not found. Nothing was changed.";
  if (reason === "limit") return "That note is too long. Nothing was changed.";
  if (reason === "unchanged") return "Nothing was saved.";
  return "This browser could not open saved reflections. Nothing was changed.";
}

export function PrivateMargin({
  readerId,
  face,
  deckId,
  cardId,
  cardTitle,
}: {
  readerId: string;
  face: "up" | "down";
  deckId: number;
  cardId: number;
  cardTitle: string;
}) {
  const scope = `${readerId}:${face}:${deckId}:${cardId}`;
  const [seen, setSeen] = useState(scope);
  const [open, setOpen] = useState(false);
  const [margin, setMargin] = useState("");
  const [counter, setCounter] = useState("");
  const [saved, setSaved] = useState<MarginNote | null>(null);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<ReflectionHit[] | null>(null);
  const [status, setStatus] = useState("");
  if (scope !== seen) {
    setSeen(scope);
    setOpen(false);
    setMargin("");
    setCounter("");
    setSaved(null);
    setQuery("");
    setHits(null);
    setStatus("");
  }
  if (face !== "up") return null;

  const loadSaved = () => {
    const storage = browserMarginStorage();
    if (!storage) {
      setStatus(failureText("unavailable"));
      setSaved(null);
      return;
    }
    const read = loadMargins(storage, readerId);
    if (!read.ok) {
      setStatus(failureText(read.reason));
      setSaved(null);
      return;
    }
    const mine = read.notes.find((item) => item.deckId === deckId && item.cardId === cardId) ?? null;
    setSaved(mine);
    setMargin(mine?.margin ?? "");
    setCounter(mine?.counterreading ?? "");
  };

  if (!open) {
    return (
      <div className="mt-4 text-left" data-private-margin="closed">
        <button type="button" className="text-sm underline-offset-2 hover:underline" onClick={() => { loadSaved(); setOpen(true); }}>
          Open a private margin
        </button>
      </div>
    );
  }

  return (
    <section className="mt-4 grid gap-3 text-left" data-private-margin="open" data-margin-place={`${deckId}:${cardId}`}>
      <p className="font-display text-lg">Your margin</p>
      <p className="text-xs text-subtle">Your words, separate from the card text. Saved in this browser only, for this reader. Someone with this browser profile can read it. It is not synced or sent.</p>
      {saved ? (
        <div data-saved-margin="">
          <p className="text-xs tracking-[0.16em] text-subtle uppercase">Your margin</p>
          <p className="text-sm">{saved.margin || "None."}</p>
          <p className="mt-2 text-xs tracking-[0.16em] text-subtle uppercase">Counterreading</p>
          <p className="text-sm">{saved.counterreading || "None."}</p>
        </div>
      ) : null}
      <label className="grid gap-1 text-sm">
        Your margin
        <textarea className="rounded-lg border border-border bg-bg px-2 py-1" value={margin} onChange={(event) => setMargin(event.target.value)} />
      </label>
      <label className="grid gap-1 text-sm">
        Counterreading, optional
        <input className="rounded-lg border border-border bg-bg px-2 py-1" value={counter} onChange={(event) => setCounter(event.target.value)} />
      </label>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="text-sm underline-offset-2 hover:underline"
          onClick={() => {
            const storage = browserMarginStorage();
            if (!storage) {
              setStatus(failureText("unavailable"));
              return;
            }
            const tooLong = margin.trim().length > 4000 || counter.trim().length > 120;
            const note = createMargin({
              id: saved?.id ?? crypto.randomUUID(),
              deckId,
              cardId,
              cardTitle,
              margin,
              counterreading: counter,
              updatedAt: new Date().toISOString(),
            });
            if (!note) {
              setStatus(failureText(tooLong ? "limit" : "unchanged"));
              return;
            }
            const wrote = saveMargin(storage, readerId, note);
            if (!wrote.ok) {
              setStatus(failureText(wrote.reason));
              return;
            }
            setSaved(note);
            setMargin(note.margin);
            setCounter(note.counterreading);
            setStatus("Saved in this browser.");
          }}
        >
          Save margin
        </button>
        {saved ? (
          <button
            type="button"
            className="text-sm underline-offset-2 hover:underline"
            onClick={() => {
              const storage = browserMarginStorage();
              if (!storage) {
                setStatus(failureText("unavailable"));
                return;
              }
              const removed = deleteMargin(storage, readerId, saved.id);
              if (!removed.ok) {
                setStatus(failureText(removed.reason));
                return;
              }
              setSaved(null);
              setMargin("");
              setCounter("");
              setStatus("Deleted from this browser.");
            }}
          >
            Delete this margin
          </button>
        ) : null}
        <button type="button" className="text-sm underline-offset-2 hover:underline" onClick={() => setOpen(false)}>
          Close
        </button>
      </div>
      <form
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!query.trim()) {
            setHits([]);
            setStatus("Enter a word or phrase.");
            return;
          }
          const storage = browserMarginStorage();
          if (!storage) {
            setStatus(failureText("unavailable"));
            return;
          }
          const found = reflectionsFor(storage, readerId, query);
          if (!found.ok) {
            setHits(null);
            setStatus(failureText(found.reason));
            return;
          }
          setHits(found.hits);
          setStatus(found.hits.length ? "" : "No matching reflection.");
        }}
      >
        <label className="grid gap-1 text-sm">
          Search my reflections
          <input className="rounded-lg border border-border bg-bg px-2 py-1" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <button type="submit" className="text-left text-sm underline-offset-2 hover:underline">Search</button>
      </form>
      {hits && hits.length ? (
        <ul className="grid gap-2">
          {hits.map((hit) => (
            <li key={hit.id} data-reflection-hit="">
              <p className="text-xs text-subtle">{hit.place}</p>
              <p className="text-sm">{hit.excerpt}</p>
            </li>
          ))}
        </ul>
      ) : null}
      {status ? <p role="status">{status}</p> : null}
    </section>
  );
}
