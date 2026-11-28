// The tester's view of the pedal and of the bench test: what the pedal's messages, the sync and the operator's
// confirmations leave behind (useTester's reducer). Every checklist verdict is derived from it by report.ts.
import type { AudioCapture, AudioReport } from "./analysis/audio";
import type { Status } from "./components/StatusLine";
import { decodeToggle, type KnobTrack, type LeverPosition, type ToggleRecord, trackKnob } from "./controls";
import { hex } from "./format";
import type { ControlsFrame, LoopResult } from "./link/frames";
import { CMD_NAMES, type IdentityMessage, type PedalMessage, RESULT, RESULT_NAMES } from "./link/protocol";
import { BOOT_LINE } from "./link/session";
import { type LinkSnapshot, NO_LINK } from "./midi";
import { describe, isTimingNoise, type MidiMessage } from "./midi/parse";
import type { OptionalCheck } from "./report";

const LOG_LINES = 1000;
const MIDI_ROWS = 1000;

export interface LogLine {
  t: number;
  text: string;
}

/** The boot line's fields (HELLO's answer). */
export interface BootInfo {
  seed: string;
  sysclkMhz: number;
  audioHz: number;
  block: number;
  build: string;
}

export type MidiDir = "IN" | "OUT";
export interface MidiRow {
  id: number;
  /** ms since the pedal booted. */
  tMs: number;
  dir: MidiDir;
  hex: string;
  text: string;
}

/** A condition's progress through the audio test. */
export type StepState = "pending" | "capturing" | "reading" | "done" | "failed";

export interface AudioRun {
  running: boolean;
  steps: StepState[];
  /** The captures so far, in condition order. */
  captures: AudioCapture[];
  report: AudioReport | null;
  error: string | null;
}

export interface State {
  link: LinkSnapshot;
  identity: IdentityMessage | null;
  boot: BootInfo | null;
  /** Identity, HELLO, RESET_COUNTS and WATCH done since the last (re)link or boot line. */
  synced: boolean;
  /** The last sync's failure, shown until the next sync succeeds. */
  syncError: string | null;
  frame: ControlsFrame | null;
  /** Knobs 1-6, then EXP: the travel seen since the last reset. */
  knobs: (KnobTrack | null)[];
  toggles: [ToggleRecord, ToggleRecord, ToggleRecord];
  ledConfirmed: [boolean, boolean];
  notFitted: Record<OptionalCheck, boolean>;
  midiInSeen: boolean;
  midiOutHeard: boolean;
  /** Hide Clock and Active Sensing rows, counting them instead. */
  hideTiming: boolean;
  midiRows: MidiRow[];
  /** Hidden timing messages by "IN Clock" etc. */
  timingCounts: Record<string, number>;
  nextMidiId: number;
  log: LogLine[];
  audio: AudioRun;
  loop: LoopResult | null;
  loopRunning: boolean;
  /** The status bar: the last test event, red when it failed. */
  status: Status;
}

export type Action =
  | { type: "link"; snap: LinkSnapshot; now: number }
  | { type: "msg"; msg: PedalMessage; now: number }
  | { type: "midi"; dir: MidiDir; msgs: MidiMessage[] }
  | { type: "identity"; identity: IdentityMessage }
  | { type: "synced" }
  | { type: "syncError"; text: string }
  /** A test event: logged and shown in the status bar. */
  | { type: "event"; text: string; error?: boolean; now: number }
  | { type: "lever"; sw: number; pos: LeverPosition }
  | { type: "ledConfirmed"; led: number; on: boolean }
  | { type: "notFitted"; id: OptionalCheck; on: boolean }
  | { type: "midiOutHeard"; on: boolean }
  | { type: "hideTiming"; on: boolean }
  | { type: "clearMidi" }
  | { type: "resetChecks" }
  | { type: "audioStart" }
  | { type: "audioStep"; condition: number; step: StepState }
  | { type: "audioCapture"; capture: AudioCapture }
  | { type: "audioDone"; report: AudioReport | null; error: string | null }
  | { type: "loopStart" }
  | { type: "loopDone"; result: LoopResult | null };

const CONDITIONS = 6;
const NO_AUDIO: AudioRun = {
  running: false,
  steps: Array<StepState>(CONDITIONS).fill("pending"),
  captures: [],
  report: null,
  error: null,
};
const NO_KNOBS: (KnobTrack | null)[] = Array(7).fill(null);

export const initial: State = {
  link: NO_LINK,
  identity: null,
  boot: null,
  synced: false,
  syncError: null,
  frame: null,
  knobs: NO_KNOBS,
  toggles: [{}, {}, {}],
  ledConfirmed: [false, false],
  notFitted: { exp: false, midi_in: false, midi_out: false },
  midiInSeen: false,
  midiOutHeard: false,
  hideTiming: true,
  midiRows: [],
  timingCounts: {},
  nextMidiId: 0,
  log: [],
  audio: NO_AUDIO,
  loop: null,
  loopRunning: false,
  status: { text: "", error: false },
};

const addLog = (s: State, now: number, text: string): State => ({
  ...s,
  log: [...s.log, { t: now, text }].slice(-LOG_LINES),
});

export function parseBoot(line: string): BootInfo | null {
  const m = BOOT_LINE.exec(line);
  if (!m) return null;
  return { seed: m[1]!, sysclkMhz: Number(m[2]), audioHz: Number(m[3]), block: Number(m[4]), build: m[5]! };
}

function applyMessage(s: State, m: PedalMessage, now: number): State {
  switch (m.type) {
    case "log": {
      const boot = parseBoot(m.text);
      return addLog(boot ? { ...s, boot } : s, now, m.text);
    }
    case "controls": {
      const f = m.frame;
      return { ...s, frame: f, knobs: s.knobs.map((t, i) => trackKnob(t, f.adcMin[i]!, f.adcMax[i]!)) };
    }
    case "result":
      return m.code === RESULT.ok
        ? s
        : addLog(s, now, `result ${CMD_NAMES[m.cmd] ?? m.cmd}: ${RESULT_NAMES[m.code] ?? m.code}`);
    default:
      return s; // the session's replies: the sync and the actions dispatch their results; midiRx/midiTx come as "midi"
  }
}

function applyMidi(s: State, dir: MidiDir, msgs: MidiMessage[]): State {
  if (msgs.length === 0) return s;
  let id = s.nextMidiId;
  const rows: MidiRow[] = [];
  let counts = s.timingCounts;
  for (const m of msgs) {
    const text = describe(m);
    if (s.hideTiming && isTimingNoise(m)) {
      const key = `${dir} ${text}`;
      counts = { ...counts, [key]: (counts[key] ?? 0) + 1 };
      continue;
    }
    rows.push({ id: id++, tMs: m.tMs, dir, hex: hex(m.bytes) + (m.truncated ? " …" : ""), text });
  }
  return {
    ...s,
    midiInSeen: s.midiInSeen || dir === "IN",
    midiRows: rows.length ? [...s.midiRows, ...rows].slice(-MIDI_ROWS) : s.midiRows,
    timingCounts: counts,
    nextMidiId: id,
  };
}

export function reducer(s: State, a: Action): State {
  switch (a.type) {
    case "link": {
      // Offline the page keeps its last values; a new link syncs again.
      const next = a.snap.linked ? { ...s, link: a.snap } : { ...s, link: a.snap, synced: false };
      return a.snap.status === s.link.status ? next : addLog(next, a.now, `link: ${a.snap.status}`);
    }
    case "msg":
      return applyMessage(s, a.msg, a.now);
    case "midi":
      return applyMidi(s, a.dir, a.msgs);
    case "identity":
      return { ...s, identity: a.identity };
    case "synced":
      return { ...s, synced: true, syncError: null };
    case "syncError":
      return { ...s, syncError: a.text };
    case "event":
      return { ...addLog(s, a.now, a.text), status: { text: a.text, error: a.error ?? false } };
    case "lever": {
      if (!s.frame) return s;
      const toggles = [...s.toggles] as State["toggles"];
      toggles[a.sw] = { ...toggles[a.sw], [a.pos]: decodeToggle(s.frame.togglePins[a.sw]!) };
      return { ...s, toggles };
    }
    case "ledConfirmed": {
      const ledConfirmed = [...s.ledConfirmed] as State["ledConfirmed"];
      ledConfirmed[a.led] = a.on;
      return { ...s, ledConfirmed };
    }
    case "notFitted":
      return { ...s, notFitted: { ...s.notFitted, [a.id]: a.on } };
    case "midiOutHeard":
      return { ...s, midiOutHeard: a.on };
    case "hideTiming":
      return { ...s, hideTiming: a.on };
    case "clearMidi":
      return { ...s, midiRows: [], timingCounts: {} };
    case "resetChecks":
      // The next board: every piece of evidence goes; the pedal's counters are zeroed by RESET_COUNTS alongside.
      return {
        ...s,
        knobs: NO_KNOBS,
        toggles: [{}, {}, {}],
        ledConfirmed: [false, false],
        midiInSeen: false,
        midiOutHeard: false,
        audio: NO_AUDIO,
        loop: null,
      };
    case "audioStart":
      return { ...s, audio: { ...NO_AUDIO, running: true } };
    case "audioStep": {
      const steps = s.audio.steps.slice();
      steps[a.condition] = a.step;
      return { ...s, audio: { ...s.audio, steps } };
    }
    case "audioCapture":
      return { ...s, audio: { ...s.audio, captures: [...s.audio.captures, a.capture] } };
    case "audioDone":
      return { ...s, audio: { ...s.audio, running: false, report: a.report, error: a.error } };
    case "loopStart":
      return { ...s, loopRunning: true };
    case "loopDone":
      return { ...s, loopRunning: false, loop: a.result ?? s.loop };
  }
}
