// MIDI byte streams (MIDI IN as the pedal reports it, MIDI OUT as it sends it) into messages, and their text.

export interface MidiMessage {
  tMs: number;
  /** The message's bytes; a SysEx's first SYSEX_KEEP bytes only. */
  bytes: Uint8Array;
  /** A SysEx longer than SYSEX_KEEP bytes (or cut off): bytes holds its start only. */
  truncated: boolean;
  /** A SysEx cut off by another status byte before its F7. */
  aborted: boolean;
  /** A SysEx's full length in bytes (bytes.length otherwise). */
  length: number;
}

export const SYSEX_KEEP = 32;

/** Data bytes after a status byte; undefined for SysEx and realtime. */
function dataBytes(status: number): number {
  if (status < 0xf0) return (status & 0xe0) === 0xc0 ? 1 : 2;
  if (status === 0xf1 || status === 0xf3) return 1;
  if (status === 0xf2) return 2;
  return 0;
}

/**
 * Running status, realtime bytes interleaved anywhere (emitted on their own), SysEx kept to SYSEX_KEEP bytes. One
 * parser per stream: it holds the partial message between feeds.
 */
export class MidiParser {
  private running = 0;
  private msg: number[] = [];
  private need = 0;
  private sysex: number[] | null = null;
  private sysexLength = 0;
  private sysexT = 0;

  feed(bytes: ArrayLike<number>, tMs: number): MidiMessage[] {
    const out: MidiMessage[] = [];
    const emit = (b: number[], truncated = false, length = b.length, t = tMs, aborted = false) =>
      out.push({ tMs: t, bytes: Uint8Array.from(b), truncated, aborted, length });
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i]!;
      if (b >= 0xf8) {
        emit([b]);
        continue;
      }
      if (this.sysex !== null) {
        if (b < 0x80 || b === 0xf7) {
          this.sysexLength++;
          if (this.sysex.length < SYSEX_KEEP) this.sysex.push(b);
          if (b !== 0xf7) continue;
          emit(this.sysex, this.sysexLength > SYSEX_KEEP, this.sysexLength, this.sysexT);
          this.sysex = null;
          continue;
        }
        emit(this.sysex, true, this.sysexLength, this.sysexT, true);
        this.sysex = null;
      }
      if (b === 0xf0) {
        this.sysex = [b];
        this.sysexLength = 1;
        this.sysexT = tMs;
        this.running = 0;
        continue;
      }
      if (b >= 0x80) {
        this.running = b < 0xf0 ? b : 0;
        this.msg = [b];
        this.need = dataBytes(b);
        if (this.need === 0) {
          if (b !== 0xf7) emit(this.msg);
          this.msg = [];
        }
        continue;
      }
      if (this.msg.length === 0) {
        if (this.running === 0) continue; // a stray data byte
        this.msg = [this.running];
        this.need = dataBytes(this.running);
      }
      this.msg.push(b);
      if (this.msg.length === this.need + 1) {
        emit(this.msg);
        this.msg = [];
      }
    }
    return out;
  }
}

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
export const noteName = (n: number): string => `${NOTE_NAMES[n % 12]}${Math.floor(n / 12) - 1}`;

const REALTIME: Readonly<Record<number, string>> = {
  248: "Clock",
  250: "Start",
  251: "Continue",
  252: "Stop",
  254: "Active Sensing",
  255: "Reset",
};

/** "Note On ch 1 E4 vel 100", "Control Change ch 1 #7 = 64", "Clock", "SysEx (n bytes)", ... */
export function describe(m: MidiMessage): string {
  const b = m.bytes;
  const s = b[0]!;
  if (s === 0xf0) return `SysEx (${m.length} bytes${m.aborted ? ", cut off" : ""})`;
  const rt = REALTIME[s];
  if (rt !== undefined) return rt;
  const ch = (s & 0x0f) + 1;
  const d1 = b[1] ?? 0;
  const d2 = b[2] ?? 0;
  switch (s & 0xf0) {
    case 0x80:
      return `Note Off ch ${ch} ${noteName(d1)} vel ${d2}`;
    case 0x90:
      return `Note On ch ${ch} ${noteName(d1)} vel ${d2}`;
    case 0xa0:
      return `Poly Aftertouch ch ${ch} ${noteName(d1)} = ${d2}`;
    case 0xb0:
      return `Control Change ch ${ch} #${d1} = ${d2}`;
    case 0xc0:
      return `Program Change ch ${ch} #${d1}`;
    case 0xd0:
      return `Channel Pressure ch ${ch} = ${d1}`;
    case 0xe0: {
      const v = (d2 << 7) + d1 - 8192;
      return `Pitch Bend ch ${ch} ${v >= 0 ? "+" : ""}${v}`;
    }
  }
  switch (s) {
    case 0xf1:
      return `MTC Quarter Frame ${d1}`;
    case 0xf2:
      return `Song Position ${(d2 << 7) + d1}`;
    case 0xf3:
      return `Song Select ${d1}`;
    case 0xf6:
      return "Tune Request";
  }
  return `Status ${s.toString(16).toUpperCase()}`;
}

/** Clock and Active Sensing: the log hides them by default. */
export const isTimingNoise = (m: MidiMessage): boolean => m.bytes[0] === 0xf8 || m.bytes[0] === 0xfe;
