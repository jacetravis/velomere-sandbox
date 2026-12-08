/**
 * FIXTURE. Synthetic geometry, comparison, and edge. Not the signed-in table.
 */
import { useEffect, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { DeckComparison } from "../src/components/deck-comparison.tsx";
import { GeometryFeatureList } from "../src/components/deck-geometry.tsx";
import { ReferenceEdgeControl } from "../src/components/reference-edge-control.tsx";
import type { ComparedCard } from "../src/lib/cards/deck-disagree.ts";
import { peekTableFaces, publishTableFaces, referenceEdge, resetTableFaces, subscribeTableFaces } from "../src/lib/solace/reference-edge.ts";
import { bindReferenceAccount, bindReferenceConversation, clearReference, offerReference, peekReference, resetReferenceSurface, subscribeReference } from "../src/lib/solace/reference-surface.ts";

const GEOMETRY = {
  roots: [{ id: "host", name: "The Star", points: [{ x: 1, y: 2 }, { x: 3, y: 4 }] }],
  branches: [{ id: "branch-0", parentRole: "spine", points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }],
  joins: [{ id: "host-join", role: "shared", points: [{ x: 1, y: 1 }, { x: 2, y: 2 }] }, { id: "stem", x: 4, y: 5 }],
};

const LEFT: ComparedCard = {
  deckId: "1",
  cardId: "10",
  deckName: "Glass",
  source: "Stored card text",
  name: "The Star",
  upright: "hope in glass",
  reversed: "dim glass",
};
const SAME_TITLE: ComparedCard = {
  deckId: "2",
  cardId: "10",
  deckName: "Copper",
  source: "Stored card text",
  name: "The Star",
  upright: "hope in copper",
  reversed: "dim copper",
};

const REFERENCE = {
  accountId: "fixture",
  conversationId: "fixture",
  replyKey: "reply",
  deckId: "1",
  cardId: "10",
  deckName: "Glass",
  cardName: "The Star",
  grounding: "provided" as const,
  sources: [],
};

function publish(cards: { deckId: string; cardId: string; face: "up" | "down"; location: "table" }[]) {
  publishTableFaces(cards);
}

function EdgeTable() {
  const surface = useSyncExternalStore(subscribeReference, peekReference, peekReference);
  const faces = useSyncExternalStore(subscribeTableFaces, peekTableFaces, peekTableFaces);
  const decision = referenceEdge(surface.shown, faces, surface.edgeArmed);
  const published = faces.map((card) => `${card.deckId}:${card.cardId}:${card.face}`).join(",");
  return (
    <div data-edge-region="">
      <ReferenceEdgeControl />
      <p data-table-order={published} data-edge-status={decision.status}>Synthetic table</p>
      <ul>
        {faces.map((card, index) => {
          const marked = decision.status === "mark" && card.face === "up" && card.deckId === decision.deckId && card.cardId === decision.cardId;
          return (
            <li key={`${index}:${card.deckId}:${card.cardId}:${card.face}`}>
              <button
                type="button"
                data-table-card=""
                data-face={card.face}
                data-reference-edge={marked ? "true" : undefined}
                style={marked ? { boxShadow: "0 0 0 2px currentColor" } : undefined}
              >
                {card.face === "up" ? `Face up ${card.deckId} ${card.cardId}` : "Face down"}
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={() => publish([{ deckId: "1", cardId: "10", face: "up", location: "table" }])}>Show one face-up match</button>
      <button type="button" onClick={() => publish([
        { deckId: "1", cardId: "10", face: "down", location: "table" },
        { deckId: "9", cardId: "4", face: "up", location: "table" },
      ])}>Show a concealed card</button>
      <button type="button" onClick={() => publish([
        { deckId: "1", cardId: "10", face: "up", location: "table" },
        { deckId: "1", cardId: "10", face: "up", location: "table" },
      ])}>Show two face-up matches</button>
      <button type="button" onClick={() => publish([{ deckId: "9", cardId: "4", face: "up", location: "table" }])}>Show a different deck</button>
      <button type="button" onClick={() => clearReference()}>Clear the reference</button>
    </div>
  );
}

function Fixture() {
  useEffect(() => {
    resetReferenceSurface();
    resetTableFaces();
    bindReferenceAccount("fixture");
    bindReferenceConversation("fixture");
    offerReference(REFERENCE);
    publishTableFaces([{ deckId: "1", cardId: "10", face: "up", location: "table" }]);
    return () => {
      resetReferenceSurface();
      resetTableFaces();
    };
  }, []);
  return (
    <main data-component="fixture-wishlist-e">
      <p>FIXTURE. Not the signed-in table. AI is off. Nothing is generated.</p>
      <img alt="" data-geometry-art="kept" src="data:image/svg+xml,kept" />
      <pre data-geometry-json>{JSON.stringify(GEOMETRY)}</pre>
      <GeometryFeatureList
        open
        read={{
          status: "ready",
          features: [
            { id: "branch-0", kind: "line", role: "spine" },
            { id: "host", kind: "line", role: null },
            { id: "host-join", kind: "junction", role: "shared" },
            { id: "stem", kind: "junction", role: null },
          ],
        }}
      />
      <GeometryFeatureList open read={{ status: "unavailable", note: "Feature roles are unavailable for this geometry." }} />
      <DeckComparison
        left={LEFT}
        decks={[
          { id: "1", name: "Glass" },
          { id: "2", name: "Copper" },
          { id: "3", name: "Missing" },
        ]}
        loadDeck={async (id) => {
          if (id === "1") return [LEFT];
          if (id === "2") return [SAME_TITLE];
          return [];
        }}
      />
      <EdgeTable />
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<Fixture />);
