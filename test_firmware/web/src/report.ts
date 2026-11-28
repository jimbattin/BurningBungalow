// The checklist's verdicts and the JSON report the web UI saves and tools/bbtest.ts audio --json writes.

import type { AudioReport } from "./analysis/audio";
import { type FsCounts, fsVerdict, type KnobTrack, knobVerdict, type ToggleRecord, toggleCheck } from "./controls";
import type { LoopResult } from "./link/frames";

export type Verdict = "pass" | "warn" | "fail" | "skip" | "untested";

export const CHECK_IDS = [
  "fs1",
  "fs2",
  "led1",
  "led2",
  "sw1",
  "sw2",
  "sw3",
  "knob1",
  "knob2",
  "knob3",
  "knob4",
  "knob5",
  "knob6",
  "exp",
  "audio_l",
  "audio_r",
  "audio_noise",
  "audio_interference",
  "midi_in",
  "midi_out",
] as const;
export type CheckId = (typeof CHECK_IDS)[number];

export const CHECK_LABELS: Readonly<Record<CheckId, string>> = {
  fs1: "FS1",
  fs2: "FS2",
  led1: "LED1",
  led2: "LED2",
  sw1: "SW1",
  sw2: "SW2",
  sw3: "SW3",
  knob1: "Knob 1",
  knob2: "Knob 2",
  knob3: "Knob 3",
  knob4: "Knob 4",
  knob5: "Knob 5",
  knob6: "Knob 6",
  exp: "Expression",
  audio_l: "Audio L",
  audio_r: "Audio R",
  audio_noise: "Noise floor",
  audio_interference: "Interference",
  midi_in: "MIDI IN",
  midi_out: "MIDI OUT",
};

/** Checks the operator may mark as not fitted on this board. */
export const OPTIONAL_CHECKS = ["exp", "midi_in", "midi_out"] as const;
export type OptionalCheck = (typeof OPTIONAL_CHECKS)[number];

export interface CheckItem {
  verdict: Verdict;
  detail: string;
}

export interface Report {
  tool: "bbtest";
  version: 1;
  date: string;
  firmware: { build: string; seed: string } | null;
  items: Record<CheckId, CheckItem>;
  audio: AudioReport | null;
  midiLoop: LoopResult | null;
}

export interface ReportInput {
  date: Date;
  firmware: { build: string; seed: string } | null;
  fs: [FsCounts, FsCounts] | null;
  /** The operator saw each LED's brightness track the slider. */
  ledConfirmed: [boolean, boolean];
  toggles: [ToggleRecord, ToggleRecord, ToggleRecord];
  /** Knobs 1-6, then EXP. */
  knobs: (KnobTrack | null)[];
  notFitted: Readonly<Record<OptionalCheck, boolean>>;
  /** Any MIDI IN message seen outside the loop test. */
  midiInSeen: boolean;
  /** The operator heard the chimes on an external device. */
  midiOutHeard: boolean;
  midiLoop: LoopResult | null;
  audio: AudioReport | null;
}

const RANK: Record<Verdict, number> = { skip: 0, pass: 1, untested: 2, warn: 3, fail: 4 };

/** The worst verdict: fail > warn > untested > pass > skip; skip when there are none. */
export function worst(verdicts: Iterable<Verdict>): Verdict {
  let w: Verdict = "skip";
  for (const v of verdicts) if (RANK[v] > RANK[w]) w = v;
  return w;
}

export const loopPassed = (r: LoopResult | null): boolean =>
  r !== null && r.firstMismatch === -1 && r.received === r.sent;

function midiItems(i: ReportInput): Pick<Record<CheckId, CheckItem>, "midi_in" | "midi_out"> {
  const r = i.midiLoop;
  if (loopPassed(r)) {
    const detail = `loop test: ${r!.received}/${r!.sent} bytes match`;
    return { midi_in: { verdict: "pass", detail }, midi_out: { verdict: "pass", detail } };
  }
  // Bytes came back but differ: the cable is in and the data is corrupted.
  const corrupt = r !== null && r.received > 0;
  const loopDetail =
    r === null
      ? ""
      : `loop test: ${r.received}/${r.sent} bytes${r.firstMismatch >= 0 ? `, first mismatch at ${r.firstMismatch}` : ""}`;
  const item = (ok: boolean, okDetail: string, none: string): CheckItem =>
    ok ? { verdict: "pass", detail: okDetail } : { verdict: corrupt ? "fail" : "untested", detail: loopDetail || none };
  return {
    midi_in: item(i.midiInSeen, "external MIDI IN message received", "run the loop test or send MIDI in"),
    midi_out: item(i.midiOutHeard, "chimes heard on an external device", "run the loop test or play the chimes"),
  };
}

export function buildReport(i: ReportInput): Report {
  const items = {} as Record<CheckId, CheckItem>;
  for (let f = 0; f < 2; f++) {
    const c = i.fs?.[f];
    items[`fs${f + 1}` as CheckId] = c ? fsVerdict(c) : { verdict: "untested", detail: "no reading yet" };
  }
  for (let l = 0; l < 2; l++)
    items[`led${l + 1}` as CheckId] = i.ledConfirmed[l]
      ? { verdict: "pass", detail: "brightness tracks the slider" }
      : { verdict: "untested", detail: "confirm the brightness tracks the slider" };
  for (let s = 0; s < 3; s++) items[`sw${s + 1}` as CheckId] = toggleCheck(s + 1, i.toggles[s]!);
  for (let k = 0; k < 6; k++) {
    const v = knobVerdict(i.knobs[k] ?? null, false);
    items[`knob${k + 1}` as CheckId] = v;
  }
  items.exp = knobVerdict(i.knobs[6] ?? null, true);
  const audioKeys = ["audio_l", "audio_r", "audio_noise", "audio_interference"] as const;
  for (const k of audioKeys)
    items[k] = i.audio ? { ...i.audio.items[k] } : { verdict: "untested", detail: "run the audio test" };
  Object.assign(items, midiItems(i));
  for (const k of OPTIONAL_CHECKS) if (i.notFitted[k]) items[k] = { verdict: "skip", detail: "not fitted" };
  return {
    tool: "bbtest",
    version: 1,
    date: i.date.toISOString(),
    firmware: i.firmware,
    items,
    audio: i.audio,
    midiLoop: i.midiLoop,
  };
}
