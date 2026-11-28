// The audio test's metrics and verdicts from the six captures' power spectra (docs/AUDIO_TEST.md is the method).
// Pure TypeScript: shared by the web UI and tools/bbtest.ts.

import type { CaptureDone } from "../link/frames";
import { CONDITION, CONDITION_NAMES, type ConditionName } from "../link/protocol";
import { type Grade, grade, LIMITS, worstGrade } from "./limits";
import { sourceLabels } from "./sources";

export const SAMPLE_RATE = 48000;
export const FFT = 4096;
export const TONE_BIN = 85;
/** The tone's level re a full-scale sine: 20 log10(0.25) = -12.04 dB. */
export const TONE_DBFS = 20 * Math.log10(0.25);
/** The analysis band: 46.9 Hz to 19.99 kHz. */
export const K_LO = 4;
export const K_HI = 1706;

export const fBin = (k: number): number => (k * SAMPLE_RATE) / FFT;
/** dB re a full-scale sine's power (0.5). */
export const dbfs = (p: number): number => 10 * Math.log10(p / 0.5);

export const ADC_NAMES = ["KNOB 1", "KNOB 2", "KNOB 3", "KNOB 4", "KNOB 5", "KNOB 6", "EXP"] as const;
const CH_NAMES = ["L", "R"] as const;
export type ChannelName = (typeof CH_NAMES)[number];

export interface AudioCapture {
  done: CaptureDone;
  /** Power spectra, L then R, 2049 bins each. */
  spec: [Float32Array, Float32Array];
}

export interface Metric {
  value: number;
  verdict: Grade;
}

export interface ToneReport {
  /** The driven channel. */
  channel: ChannelName;
  levelDbfs: number;
  gain: Metric;
  thdn: Metric;
  /** Informational. */
  thdDb: number;
  crosstalk: Metric;
  dc: Metric;
  peak: number;
  noLoopback: boolean;
  clipping: boolean;
  /** Why it failed beyond the metrics (no loopback, clipping). */
  notes: string[];
  verdict: Grade;
}

export interface Spur {
  condition: ConditionName;
  channel: ChannelName;
  bin: number;
  freq: number;
  dbfs: number;
  /** IDLE spurs: dB above the local median; interference spurs: dB above IDLE in the same bin. */
  riseDb: number;
  labels: string[];
}

export interface IdleReport {
  noise: [Metric, Metric];
  dc: [Metric, Metric];
  spurs: Spur[];
  spurVerdict: Grade;
  verdict: Grade;
}

export interface InterferenceReport {
  condition: ConditionName;
  noiseDbfs: [number, number];
  noiseDelta: [Metric, Metric];
  spurs: Spur[];
  spurVerdict: Grade;
  /** ADC channels whose spread exceeds IDLE's (warnings). */
  adcJitter: string[];
  verdict: Grade;
}

export interface AudioReport {
  tone: [ToneReport, ToneReport];
  gainMismatch: Metric;
  idle: IdleReport;
  interference: InterferenceReport[];
  /** The checklist's four audio items. */
  items: {
    audio_l: { verdict: Grade; detail: string };
    audio_r: { verdict: Grade; detail: string };
    audio_noise: { verdict: Grade; detail: string };
    audio_interference: { verdict: Grade; detail: string };
  };
}

const sum = (p: Float32Array, lo: number, hi: number): number => {
  let s = 0;
  for (let k = lo; k <= hi; k++) s += p[k]!;
  return s;
};

const dcMetric = (dc: number): Metric => ({ value: dc, verdict: Math.abs(dc) > LIMITS.dcWarn ? "warn" : "pass" });

/** In-band noise power in dBFS: the band's sum over the window's ENBW. */
export function noiseDbfs(p: Float32Array, enbw: number): number {
  return dbfs(sum(p, K_LO, K_HI) / enbw);
}

function tone(c: AudioCapture, d: 0 | 1): ToneReport {
  const pd = c.spec[d];
  const po = c.spec[1 - d]!;
  const signal = pd[TONE_BIN]!;
  const levelDbfs = dbfs(signal);
  const gainDb = levelDbfs - TONE_DBFS;
  const thdnDb = 10 * Math.log10((sum(pd, K_LO, K_HI) - signal) / signal);
  let harmonics = 0;
  for (let n = 2; n <= 20; n++) harmonics += pd[TONE_BIN * n]!;
  const thdDb = 10 * Math.log10(harmonics / signal);
  const crosstalkDb = dbfs(po[TONE_BIN]!) - levelDbfs;
  const peak = c.done.channel[d].peak;
  const noLoopback = !(levelDbfs >= LIMITS.noLoopbackDbfs);
  const clipping = peak >= LIMITS.clipPeak;
  const notes: string[] = [];
  if (noLoopback) notes.push("no loopback: connect a stereo TRS cable OUT→IN");
  if (clipping) notes.push(`clipping: peak ${peak.toFixed(3)}`);
  const r = {
    channel: CH_NAMES[d],
    levelDbfs,
    gain: { value: gainDb, verdict: grade(Math.abs(gainDb), LIMITS.gainDb) },
    thdn: { value: thdnDb, verdict: grade(thdnDb, LIMITS.thdnDb) },
    thdDb,
    crosstalk: { value: crosstalkDb, verdict: grade(crosstalkDb, LIMITS.crosstalkDb) },
    dc: dcMetric(c.done.channel[d].dc),
    peak,
    noLoopback,
    clipping,
    notes,
  };
  const verdict: Grade =
    noLoopback || clipping ? "fail" : worstGrade([r.gain.verdict, r.thdn.verdict, r.crosstalk.verdict, r.dc.verdict]);
  return { ...r, verdict };
}

/** p[k] is at least every bin within ±2. */
function localMax(p: Float32Array, k: number): boolean {
  for (let j = k - 2; j <= k + 2; j++) if (j !== k && j >= 0 && j < p.length && p[j]! > p[k]!) return false;
  return true;
}

function median(values: number[]): number {
  const s = values.sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function spur(condition: ConditionName, ch: 0 | 1, k: number, p: number, riseDb: number): Spur {
  const freq = fBin(k);
  const labels = sourceLabels(freq);
  return {
    condition,
    channel: CH_NAMES[ch],
    bin: k,
    freq,
    dbfs: dbfs(p),
    riseDb,
    labels: labels.length > 0 ? labels : ["unknown"],
  };
}

/** IDLE's spurs: local maxima at least 10 dB above the median of the 65 bins around them. */
export function baselineSpurs(p: Float32Array, ch: 0 | 1): Spur[] {
  const out: Spur[] = [];
  for (let k = K_LO; k <= K_HI; k++) {
    if (!localMax(p, k)) continue;
    const around = Array.from(p.subarray(Math.max(0, k - 32), Math.min(p.length, k + 33)));
    const rise = 10 * Math.log10(p[k]! / median(around));
    if (rise >= 10) out.push(spur("IDLE", ch, k, p[k]!, rise));
  }
  return out;
}

/** A stimulus condition's spurs: local maxima at least 6 dB above IDLE's same bin and at least -140 dBFS. */
export function interferenceSpurs(condition: ConditionName, pc: Float32Array, pidle: Float32Array, ch: 0 | 1): Spur[] {
  const out: Spur[] = [];
  for (let k = K_LO; k <= K_HI; k++) {
    if (!localMax(pc, k)) continue;
    const level = dbfs(pc[k]!);
    const rise = level - dbfs(pidle[k]!);
    if (rise >= 6 && level >= -140) out.push(spur(condition, ch, k, pc[k]!, rise));
  }
  return out;
}

const fmt = (x: number, digits = 1): string => (Number.isFinite(x) ? x.toFixed(digits) : String(x));

/** results[c] is condition c's capture (CONDITION order: TONE_L, TONE_R, IDLE, MIDI_TX, LED_PWM, USB). */
export function analyzeAudio(results: readonly AudioCapture[]): AudioReport {
  if (results.length !== CONDITION_NAMES.length) throw new Error(`analyzeAudio: ${results.length} captures, need 6`);
  const toneL = tone(results[CONDITION.toneL]!, 0);
  const toneR = tone(results[CONDITION.toneR]!, 1);
  const mismatch = Math.abs(toneL.gain.value - toneR.gain.value);
  const gainMismatch: Metric = {
    value: mismatch,
    verdict: toneL.noLoopback || toneR.noLoopback ? "fail" : grade(mismatch, LIMITS.gainMismatchDb),
  };

  const idleCap = results[CONDITION.idle]!;
  const idleNoise = [0, 1].map((ch) => noiseDbfs(idleCap.spec[ch]!, idleCap.done.enbw)) as [number, number];
  const idleSpurs = [...baselineSpurs(idleCap.spec[0], 0), ...baselineSpurs(idleCap.spec[1], 1)];
  const loudest = Math.max(-Infinity, ...idleSpurs.map((s) => s.dbfs));
  const spurVerdict: Grade =
    loudest < LIMITS.baselineSpurDbfs.pass ? "pass" : loudest < LIMITS.baselineSpurDbfs.warn ? "warn" : "fail";
  const idleNoiseM = idleNoise.map((n) => ({ value: n, verdict: grade(n, LIMITS.idleNoiseDbfs) })) as [Metric, Metric];
  const idleDc = [0, 1].map((ch) => dcMetric(idleCap.done.channel[ch]!.dc)) as [Metric, Metric];
  const idle: IdleReport = {
    noise: idleNoiseM,
    dc: idleDc,
    spurs: idleSpurs,
    spurVerdict,
    verdict: worstGrade([...idleNoiseM.map((m) => m.verdict), ...idleDc.map((m) => m.verdict), spurVerdict]),
  };

  const interference = [CONDITION.midiTx, CONDITION.ledPwm, CONDITION.usb].map((c): InterferenceReport => {
    const cap = results[c]!;
    const name = CONDITION_NAMES[c]!;
    const noise = [0, 1].map((ch) => noiseDbfs(cap.spec[ch]!, cap.done.enbw)) as [number, number];
    const noiseDelta = noise.map((n, ch) => {
      const d = n - idleNoise[ch]!;
      return { value: d, verdict: grade(d, LIMITS.noiseDeltaDb) };
    }) as [Metric, Metric];
    const spurs = [
      ...interferenceSpurs(name, cap.spec[0], idleCap.spec[0], 0),
      ...interferenceSpurs(name, cap.spec[1], idleCap.spec[1], 1),
    ];
    const spurVerdict: Grade =
      spurs.length === 0 ? "pass" : spurs.every((s) => s.dbfs < LIMITS.interferenceSpurWarnDbfs) ? "warn" : "fail";
    const adcJitter: string[] = [];
    cap.done.adc.forEach((a, i) => {
      const base = idleCap.done.adc[i]!;
      const limit = LIMITS.adcJitter.factor * (base.max - base.min) + LIMITS.adcJitter.offsetLsb;
      if (a.max - a.min > limit)
        adcJitter.push(
          `${ADC_NAMES[i]}: spread ${a.max - a.min} LSB in ${name} against ${base.max - base.min} in IDLE`,
        );
    });
    const verdict = worstGrade([
      ...noiseDelta.map((m) => m.verdict),
      spurVerdict,
      adcJitter.length > 0 ? "warn" : "pass",
    ]);
    return { condition: name, noiseDbfs: noise, noiseDelta, spurs, spurVerdict, adcJitter, verdict };
  });

  const toneDetail = (t: ToneReport): string =>
    t.noLoopback
      ? t.notes.join("; ")
      : [
          `gain ${fmt(t.gain.value)} dB`,
          `THD+N ${fmt(t.thdn.value)} dB`,
          `crosstalk ${fmt(t.crosstalk.value)} dB`,
          `L/R mismatch ${fmt(mismatch, 2)} dB`,
          ...t.notes,
        ].join(", ");
  const items: AudioReport["items"] = {
    audio_l: { verdict: worstGrade([toneL.verdict, gainMismatch.verdict]), detail: toneDetail(toneL) },
    audio_r: { verdict: worstGrade([toneR.verdict, gainMismatch.verdict]), detail: toneDetail(toneR) },
    audio_noise: {
      verdict: idle.verdict,
      detail: `noise L ${fmt(idleNoise[0])} R ${fmt(idleNoise[1])} dBFS, ${idleSpurs.length} spur(s)${
        idleSpurs.length > 0 ? `, loudest ${fmt(loudest)} dBFS` : ""
      }`,
    },
    audio_interference: {
      verdict: worstGrade(interference.map((r) => r.verdict)),
      detail: interference
        .map(
          (r) =>
            `${r.condition}: Δ ${fmt(r.noiseDelta[0].value)}/${fmt(r.noiseDelta[1].value)} dB, ${r.spurs.length} spur(s)${
              r.adcJitter.length > 0 ? `, ADC jitter ${r.adcJitter.length}` : ""
            }`,
        )
        .join("; "),
    },
  };
  return { tone: [toneL, toneR], gainMismatch, idle, interference, items };
}
