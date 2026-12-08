"use client";

import { useRef, useState } from "react";
import { CardMeaningBlocks } from "@/components/card-detail-text";
import { Button } from "@/components/ui/button";
import { compareCards, findCard, type ComparedCard } from "@/lib/cards/deck-disagree";

export function DeckComparison({
  left,
  decks,
  loadDeck,
}: {
  left: ComparedCard;
  decks: readonly { id: string; name: string }[];
  loadDeck: (deckId: string) => Promise<readonly ComparedCard[]>;
}) {
  const [open, setOpen] = useState(false);
  const [deckId, setDeckId] = useState(left.deckId);
  const [cards, setCards] = useState<readonly ComparedCard[]>([]);
  const [cardId, setCardId] = useState("");
  const [note, setNote] = useState("");
  const requested = useRef(left.deckId);
  const right = findCard(cards, deckId, cardId);
  const comparison = compareCards(left, cardId ? right : null);
  const chooseDeck = (next: string) => {
    requested.current = next;
    setDeckId(next);
    setCardId("");
    setNote("");
    setCards([]);
    void loadDeck(next).then(
      (rows) => {
        if (requested.current !== next) return;
        setCards(rows.filter((card) => card.deckId === next));
      },
      () => {
        if (requested.current === next) setNote("That deck is unavailable.");
      },
    );
  };
  return (
    <div className="grid gap-2">
      <Button type="button" variant="secondary" className="w-full" aria-expanded={open} onClick={() => {
        const next = !open;
        setOpen(next);
        if (next) chooseDeck(left.deckId);
      }}>
        {open ? "Close comparison" : "Compare two cards"}
      </Button>
      {open ? (
        <div className="grid gap-3 rounded-2xl border border-border p-3 text-sm" data-loaded-deck={deckId} data-loaded={cards.map((card) => `${card.deckId}:${card.cardId}`).join(",")}>
          <p className="text-subtle">Choose the other card by its deck and card id. A shared title is not treated as the same card.</p>
          <label className="grid gap-1" htmlFor="compare-deck">
            Other deck
            <select id="compare-deck" className="min-h-11 rounded-lg border border-border bg-bg px-2" value={deckId} onChange={(event) => chooseDeck(event.target.value)}>
              {decks.map((deck) => (
                <option key={deck.id} value={deck.id}>Deck {deck.id} · {deck.name}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1" htmlFor="compare-card">
            Other card
            <select id="compare-card" className="min-h-11 rounded-lg border border-border bg-bg px-2" value={cardId} onChange={(event) => setCardId(event.target.value)}>
              <option value="">Choose a card</option>
              {cards.map((card) => (
                <option key={`${card.deckId}:${card.cardId}`} value={card.cardId}>Card {card.cardId} · {card.name}</option>
              ))}
            </select>
          </label>
          {note ? <p>{note}</p> : null}
          {cardId && comparison.status === "unavailable" ? <p>That card is unavailable.</p> : null}
          {comparison.status === "same" ? <p>Choose a different card. These are the same deck and card id.</p> : null}
          {comparison.status === "ready" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {[comparison.left, comparison.right].map((card) => (
                <section key={`${card.deckId}:${card.cardId}`} className="grid gap-2">
                  <h3 className="font-display text-lg">{card.name}</h3>
                  <p className="text-xs text-subtle">Deck {card.deckId} · {card.deckName}</p>
                  <p className="text-xs text-subtle">Card {card.cardId}</p>
                  <p className="text-xs text-subtle">{card.source}</p>
                  <p className="text-xs tracking-[0.16em] text-subtle uppercase">Upright</p>
                  <CardMeaningBlocks text={card.upright} empty="No upright meaning stored." />
                  <p className="text-xs tracking-[0.16em] text-subtle uppercase">Reversed</p>
                  <CardMeaningBlocks text={card.reversed} empty="No reversed meaning stored." />
                </section>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
