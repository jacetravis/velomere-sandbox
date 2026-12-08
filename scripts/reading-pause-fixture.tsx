/**
 * FIXTURE harness. It mounts ReadingPause with invented seats.
 * It does not import the reading table, auth, listCards, or the physical deck.
 */
import { createRoot } from "react-dom/client";
import { ReadingPause } from "../src/components/reading-pause.tsx";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <main data-component="fixture-reading-pause">
      <ReadingPause
        readerId="fixture-reader"
        spreadLabel="Two harbors"
        interpretation="Already written"
        seats={[
          { key: "near", order: 1, label: "Near", facing: "upright", face: "up", title: "Harbor", x: 0.25, y: 0.4 },
          { key: "far", order: 2, label: "Far", facing: "reversed", face: "down", title: "Folded Secret", x: 0.72, y: 0.62 },
        ]}
      />
    </main>,
  );
}
