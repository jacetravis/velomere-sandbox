export type AnswerFailureKind = "ai-off" | "waiting" | "not-ready" | "guest" | "unavailable" | "provider" | "unknown";
export type AnswerPhase = "preflight" | "attempted";

const PROVIDER = new Set([
  "Couldn’t answer just now. Try again.",
  "The reply was quiet. Try again.",
  "Solace can’t be reached from here yet.",
]);

const UNAVAILABLE = new Set([
  "This conversation is no longer signed in to that account.",
  "AI stays off for this browser. Model calls are not available on this link.",
]);

/** A permission or a failed answer, from client state and an exact first-party sentence. A network body is never a permission. */
export function answerFailureKind(input: {
  guest: boolean;
  accountId: string | null;
  status: "waiting" | "unavailable" | "unchosen" | "chosen" | "disabled" | "unsaved" | "enabled";
  allowed: boolean;
  message?: unknown;
}): AnswerFailureKind {
  if (input.guest) return "guest";
  if (!input.allowed) {
    if (!input.accountId || input.status === "unavailable") return "unavailable";
    if (input.status === "waiting") return "waiting";
    if (input.status === "unchosen" || input.status === "unsaved") return "not-ready";
    return "ai-off";
  }
  const message = typeof input.message === "string" ? input.message : "";
  if (message === "AI is turned off for this account.") return "ai-off";
  if (UNAVAILABLE.has(message)) return "unavailable";
  if (PROVIDER.has(message)) return "provider";
  return "unknown";
}

export function describeAnswerFailure(kind: AnswerFailureKind, phase: AnswerPhase): string {
  const local = phase === "preflight" ? " Nothing was sent." : "";
  switch (kind) {
    case "ai-off":
      return `AI is turned off.${local} Turn it on in settings if you want an answer.`;
    case "waiting":
      return `AI permission is still loading.${local}`;
    case "not-ready":
      return `AI permission is not ready.${local}`;
    case "guest":
      return phase === "preflight" ? "AI stays off on this link. Nothing was sent to a model." : "AI stays off on this link.";
    case "unavailable":
      return `AI is not available for this account.${local}`;
    case "provider":
      return "Solace didn’t answer. You can retry this message.";
    case "unknown":
      return "Solace didn’t answer.";
  }
}
