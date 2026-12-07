"use client";

type QuietNoteRowsProps = {
  note: string | null;
  suggestion: string | null;
  onAsk: () => void;
  onDismiss: () => void;
  onUse: () => void;
};

export function QuietNoteRows({ note, suggestion, onAsk, onDismiss, onUse }: QuietNoteRowsProps) {
  if (!note && !suggestion) return null;
  return (
    <div className="grid gap-1" data-solace-quiet="true">
      {note ? (
        <p className="text-xs leading-snug text-subtle">
          Noticed. {note}{" "}
          <button type="button" className="underline underline-offset-2" aria-describedby="solace-notice-context" onClick={onAsk}>Ask</button>
          {" "}
          <button type="button" className="underline underline-offset-2" aria-describedby="solace-notice-context" onClick={onDismiss}>Dismiss</button>
        </p>
      ) : null}
      {note ? <span id="solace-notice-context" className="sr-only">This did not change the table.</span> : null}
      {suggestion ? (
        <p className="text-xs leading-snug text-subtle">
          Suggested question. {suggestion}{" "}
          <button type="button" className="underline underline-offset-2" aria-describedby="solace-suggest-context" onClick={onUse}>Use this question</button>
        </p>
      ) : null}
      {suggestion ? <span id="solace-suggest-context" className="sr-only">Optional and not applied. It only fills the draft.</span> : null}
    </div>
  );
}
