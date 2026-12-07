import { useState } from "react";
import { createRoot } from "react-dom/client";
import { CompanionDraftReview } from "../src/components/companion-draft-review.tsx";

const svg = (name: string, fill: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" id="${name}" width="20" height="30"><rect width="20" height="30" fill="${fill}"/></svg>`)}`;

declare global {
  interface Window {
    __draftLog: string[];
  }
}

window.__draftLog = [];

function Fixture() {
  const [open, setOpen] = useState(true);
  const current = "current-art";
  return (
    <main data-current={current}>
      {open ? (
        <CompanionDraftReview
          draftUrl={svg("draft-art", "#abcdef")}
          currentUrl={svg("current-art", "#123456")}
          geometryUrl={svg("geometry-art", "#654321")}
          onClose={() => {
            window.__draftLog.push("close");
            setOpen(false);
          }}
        />
      ) : (
        <p>Comparison closed.</p>
      )}
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Fixture />);
