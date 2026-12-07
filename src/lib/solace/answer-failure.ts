export type AnswerFailureKind = "ai-off" | "waiting" | "guest" | "unavailable" | "provider" | "unknown";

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
  status: "waiting" | "unavailable" | "unchosen" | "chosen" | "disabled" | "enabled";
  allowed: boolean;
  message?: unknown;
}): AnswerFailureKind {
  if (input.guest) return "guest";
  if (!input.allowed) {
    if (!input.accountId || input.status === "unavailable") return "unavailable";
    if (input.status === "waiting") return "waiting";
    return "ai-off";
  }
  const message = typeof input.message === "string" ? input.message : "";
  if (message === "AI is turned off for this account.") return "ai-off";
  if (UNAVAILABLE.has(message)) return "unavailable";
  if (PROVIDER.has(message)) return "provider";
  return "unknown";
}

export function describeAnswerFailure(kind: AnswerFailureKind): string {
  switch (kind) {
    case "ai-off":
      return "AI is turned off. Nothing was sent. Turn it on in settings if you want an answer.";
    case "waiting":
      return "AI permission is still loading. Nothing was sent.";
    case "guest":
      return "AI stays off on this link. Nothing was sent to a model.";
    case "unavailable":
      return "AI is not available for this account. Nothing was changed.";
    case "provider":
      return "Solace didn’t answer. You can retry this message. AI stays as it was.";
    case "unknown":
      return "Solace didn’t answer.";
  }
}
