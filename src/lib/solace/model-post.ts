import { runConsented } from "@/lib/ai/dispatch";

export const PRIMARY_MODEL = "grok-4.5";
export const FALLBACK_MODEL = "grok-4.3";

/** One primary attempt, then the same request on the fallback model only after 502 or 503. Consent is loaded again before that second post. */
export async function postConsentedModels<T extends { status: number }>(input: {
  loadConsent: () => Promise<{ state?: string } | null>;
  post: (model: string) => Promise<T>;
}): Promise<T> {
  const once = (model: string) => runConsented(input.loadConsent, () => input.post(model));
  const response = await once(PRIMARY_MODEL);
  if (response.status === 502 || response.status === 503) return once(FALLBACK_MODEL);
  return response;
}

/** The ordinary completion. Structured output is retried as text only when the caller asks, and only for that call. */
export async function completeSolace<T extends { status: number }>(input: {
  loadConsent: () => Promise<{ state?: string } | null>;
  post: (model: string, jsonMode: boolean) => Promise<T>;
  jsonMode: boolean;
  downgradeStructured?: boolean;
}): Promise<{ response: T; jsonMode: boolean }> {
  const run = async (jsonMode: boolean) => {
    await input.loadConsent();
    return postConsentedModels({
      loadConsent: input.loadConsent,
      post: (model) => input.post(model, jsonMode),
    });
  };
  let jsonMode = input.jsonMode;
  let response = await run(jsonMode);
  if (input.downgradeStructured && jsonMode && response.status === 400) {
    jsonMode = false;
    response = await run(false);
  }
  return { response, jsonMode };
}
