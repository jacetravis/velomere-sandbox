/**
 * One optional sound and/or haptic when a Hold to Shuffle picture settles.
 * Off unless this session turns it on. Nothing is stored.
 * A missing or blocked audio context does not change the shuffle.
 */

export type LandingContext = {
  state: string;
  sampleRate: number;
  currentTime: number;
  destination: unknown;
  createOscillator: () => LandingNode;
  createGain: () => LandingNode;
  createBuffer: (channels: number, length: number, sampleRate: number) => { length: number; getChannelData: (channel: number) => Float32Array };
  createBufferSource: () => LandingNode & { buffer: unknown };
  createBiquadFilter: () => LandingNode;
};

type LandingNode = {
  connect: (target: unknown) => unknown;
  start: (when?: number) => void;
  stop: (when?: number) => void;
  frequency: { value: number };
  gain: {
    value: number;
    setValueAtTime: (value: number, when: number) => void;
    exponentialRampToValueAtTime: (value: number, when: number) => void;
  };
  type: string;
  Q: { value: number };
  buffer?: unknown;
};

export type LandingSurface = "paper" | "wood" | "stone";

export function landingSurface(roomId: string): LandingSurface {
  if (roomId === "scriptorium" || roomId === "atelier") return "wood";
  if (["threshold", "moonwell", "glasshouse", "rite", "numen"].includes(roomId)) return "stone";
  return "paper";
}

const surfaces = {
  paper: { tone: 110, impact: 0.04, texture: 1400, brush: 0.10, pulse: 12 },
  wood: { tone: 160, impact: 0.034, texture: 1050, brush: 0.075, pulse: 16 },
  stone: { tone: 88, impact: 0.045, texture: 1750, brush: 0.055, pulse: 20 },
} satisfies Record<LandingSurface, { tone: number; impact: number; texture: number; brush: number; pulse: number }>;

export type LandingResult = "played" | "skipped" | "unavailable";

let armed: number | null = null;
let played: number | null = null;
let sounded: number | null = null;
let started: number | null = null;
let context: LandingContext | null = null;

export function resetPacketLandingForTests(next: LandingContext | null = null) {
  armed = null;
  played = null;
  sounded = null;
  started = null;
  context = next;
}

export function holdSettleCue(input: { enabled: boolean; mode: "hold" | "count" | "cut"; holding: boolean; generationMatches: boolean }) {
  return input.enabled === true && input.mode === "hold" && input.generationMatches === true && input.holding === false;
}

/** Opt-in lead using time left in the existing visual pass, never a motion delay. */
export function landingAdvanceWait(remainingMs: number | null): number | null {
  if (remainingMs === null || !Number.isFinite(remainingMs) || remainingMs < 90 || remainingMs > 1800) return null;
  return Math.max(0, remainingMs - 450);
}

/** Reject stale estimates if a rate change or a stalled timer moved the window. */
export function landingAdvanceWindow(remainingMs: number | null): boolean {
  return remainingMs !== null && Number.isFinite(remainingMs) && remainingMs >= 65 && remainingMs <= 500;
}

export function primePacketLanding(enabled: boolean) {
  if (enabled !== true) return;
  try {
    if (!context) {
      const host = globalThis as unknown as { AudioContext?: new () => LandingContext; webkitAudioContext?: new () => LandingContext };
      const Factory = host.AudioContext ?? host.webkitAudioContext;
      if (!Factory) return;
      context = new Factory();
    }
    const running = context as LandingContext & { resume?: () => Promise<unknown> };
    void running.resume?.().catch(() => {});
    const buffer = context.createBuffer(1, 1, context.sampleRate || 8000);
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = 0;
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(context.destination);
    source.start();
  } catch {
    // The gesture could not open audio. The shuffle still proceeds.
  }
}

export function armHoldLanding(enabled: boolean, token: number) {
  if (enabled !== true) {
    armed = null;
    return;
  }
  if (armed !== token) {
    played = null;
    sounded = null;
    started = null;
  }
  armed = token;
}

export function dropPacketLanding() {
  armed = null;
}

/** Start the optional sound without consuming the still-pending landing haptic. */
export function startReleasedHoldSound(enabled: boolean, token: number, surface: LandingSurface): LandingResult {
  if (!enabled || armed !== token || played === token || sounded === token) return "skipped";
  if (context?.state !== "running") return "unavailable";
  // Claim the cue before constructing its nodes; partial Web Audio failure must
  // not make a later callback repeat a partly started sound.
  sounded = token;
  try {
    startPacketLanding(context, context.currentTime, surface);
    started = token;
    return "played";
  } catch {
    return "unavailable";
  }
}

export function playHoldLanding(
  enabled: boolean,
  token: number,
  options: { surface?: LandingSurface; haptic?: boolean; pulse?: (duration: number) => boolean } = {},
): LandingResult {
  if ((!enabled && !options.haptic) || armed !== token || played === token) return "skipped";
  const surface = options.surface ?? "paper";
  const soundResult = startReleasedHoldSound(enabled, token, surface);
  played = token;
  armed = null;
  let playedCue = soundResult === "played" || started === token;
  if (options.haptic && options.pulse) {
    try {
      playedCue = options.pulse(surfaces[surface].pulse) || playedCue;
    } catch {
      // Vibration is optional and may be blocked by the device.
    }
  }
  return playedCue ? "played" : "unavailable";
}

export function startPacketLanding(target: LandingContext, now = target.currentTime, surface: LandingSurface = "paper") {
  const profile = surfaces[surface];
  const tap = target.createOscillator();
  const tapGain = target.createGain();
  tap.type = "sine";
  tap.frequency.value = profile.tone;
  tapGain.gain.setValueAtTime(0.0001, now);
  tapGain.gain.exponentialRampToValueAtTime(profile.impact, now + 0.006);
  tapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
  tap.connect(tapGain);
  tapGain.connect(target.destination);
  tap.start(now);
  tap.stop(now + 0.08);

  const length = Math.max(1, Math.floor((target.sampleRate || 8000) * 0.04));
  const buffer = target.createBuffer(1, length, target.sampleRate || 8000);
  const data = buffer.getChannelData(0);
  let seed = 0x5a17;
  for (let index = 0; index < data.length; index += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const env = Math.sin((Math.PI * index) / data.length);
    data[index] = ((seed / 4294967296) * 2 - 1) * env * 0.22;
  }
  const paper = target.createBufferSource();
  const filter = target.createBiquadFilter();
  const paperGain = target.createGain();
  paper.buffer = buffer;
  filter.type = "bandpass";
  filter.frequency.value = profile.texture;
  filter.Q.value = 0.6;
  paperGain.gain.setValueAtTime(profile.brush, now);
  paperGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
  paper.connect(filter);
  filter.connect(paperGain);
  paperGain.connect(target.destination);
  paper.start(now);
  paper.stop(now + 0.05);
}
