import { useState } from "react";
import { createRoot } from "react-dom/client";
import { REFERENCE_ROLE_TEXT } from "../src/lib/solace/card-source.ts";

function Fixture() {
  const [which, setWhich] = useState("this-reading");
  return (
    <main>
      <button type="button" onClick={() => setWhich("other-account")}>Other account</button>
      <button type="button" onClick={() => setWhich("other-reading")}>Other reading</button>
      <button type="button" onClick={() => setWhich("share-off")}>Share off</button>
      <button type="button" data-source-role="reference" data-which={which} aria-label={`Solace reference, The Moon, deck 4 Velomere, card 9. ${REFERENCE_ROLE_TEXT} Open the card.`}>
        The Moon
      </button>
      <p className="sr-only">{REFERENCE_ROLE_TEXT}</p>
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Fixture />);
