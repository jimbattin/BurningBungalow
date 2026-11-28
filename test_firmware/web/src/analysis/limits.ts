// The audio test's pass/warn limits (docs/AUDIO_TEST.md "Limits"). Engineering defaults for a Seed codec behind the
// HotHouse buffers, not measured figures: retune them here.

export type Grade = "pass" | "warn" | "fail";

/** A metric's limits: at most `pass` passes, at most `warn` warns, anything above fails. */
export interface Limit {
  pass: number;
  warn: number;
}

export const LIMITS = {
  /** |gain| in dB. */
  gainDb: { pass: 6, warn: 12 },
  /** |gain L - gain R| in dB. */
  gainMismatchDb: { pass: 0.5, warn: 1.5 },
  thdnDb: { pass: -70, warn: -55 },
  crosstalkDb: { pass: -60, warn: -45 },
  idleNoiseDbfs: { pass: -85, warn: -75 },
  /** IDLE's baseline spurs: the loudest below pass passes, below warn warns. */
  baselineSpurDbfs: { pass: -110, warn: -90 },
  /** A stimulus condition's noise rise over IDLE, dB. */
  noiseDeltaDb: { pass: 1, warn: 3 },
  /** A stimulus condition's spurs: none passes; all below this warns; else fails. */
  interferenceSpurWarnDbfs: -100,
  /** |dc| above this warns (full scale 1). */
  dcWarn: 0.01,
  /** A tone level below this is no loopback (fail). */
  noLoopbackDbfs: -40,
  /** A peak at or above this is clipping (fail). */
  clipPeak: 0.99,
  /** ADC jitter: a stimulus condition's max-min above factor x IDLE's + offsetLsb warns. */
  adcJitter: { factor: 2, offsetLsb: 64 },
} as const;

export function grade(value: number, limit: Limit): Grade {
  if (!Number.isFinite(value)) return "fail";
  return value <= limit.pass ? "pass" : value <= limit.warn ? "warn" : "fail";
}

const RANK: Record<Grade, number> = { pass: 0, warn: 1, fail: 2 };

/** The worst of the grades; pass when there are none. */
export function worstGrade(grades: Iterable<Grade>): Grade {
  let w: Grade = "pass";
  for (const g of grades) if (RANK[g] > RANK[w]) w = g;
  return w;
}
