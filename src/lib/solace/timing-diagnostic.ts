/**
 * Developer-only timing notes for one speech decision.
 * Disabled unless `enabled` is exactly true. Kept in memory for this object only.
 * Stages, results, and counts are fixed. This records no text, ids, or addresses.
 */

export const SPEECH_TIMING_STAGES = ["start", "activity", "decision", "end"] as const;
export const SPEECH_TIMING_RESULTS = ["cancel", "wait", "send", "idle", "none"] as const;

export type SpeechTimingStage = (typeof SPEECH_TIMING_STAGES)[number];
export type SpeechTimingResult = (typeof SPEECH_TIMING_RESULTS)[number];

export type SpeechTimingRow = {
  stage: SpeechTimingStage;
  elapsedMs: number;
  result: SpeechTimingResult;
  count: number;
};

const MAX_ROWS = 8;
const MAX_COUNT = 99;
const MAX_ELAPSED_MS = 600_000;

const STAGES = new Set<string>(SPEECH_TIMING_STAGES);
const RESULTS = new Set<string>(SPEECH_TIMING_RESULTS);

export function createSpeechTimingDiagnostic(options?: { enabled?: boolean; now?: () => number }) {
  const enabled = options?.enabled === true;
  const now = options?.now ?? (() => 0);
  const rows: SpeechTimingRow[] = [];
  let origin = 0;
  let open = false;

  const mark = (stage: string, result: string, count: number) => {
    if (!enabled || !open) return;
    if (!STAGES.has(stage) || stage === "start") return;
    if (!RESULTS.has(result)) return;
    const elapsed = Math.round(now() - origin);
    if (!Number.isFinite(elapsed)) return;
    rows.push({
      stage: stage as SpeechTimingStage,
      elapsedMs: Math.min(MAX_ELAPSED_MS, Math.max(0, elapsed)),
      result: result as SpeechTimingResult,
      count: Math.min(MAX_COUNT, Math.max(0, Math.trunc(count))),
    });
    if (rows.length > MAX_ROWS) rows.shift();
  };

  return {
    enabled,
    start() {
      if (!enabled) return;
      origin = now();
      open = true;
      rows.length = 0;
      rows.push({ stage: "start", elapsedMs: 0, result: "none", count: 0 });
    },
    mark,
    read(): readonly SpeechTimingRow[] {
      if (!enabled) return [];
      return rows.map((row) => ({ ...row }));
    },
  };
}
