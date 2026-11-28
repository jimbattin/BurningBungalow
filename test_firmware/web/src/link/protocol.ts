// The test firmware's SysEx link (daisy/src/link.h; docs/PROTOCOL.md is the reference): message builders, the septet
// and Pack7 codecs, SysEx reassembly and parsing. Pure TypeScript (no DOM, no Bun APIs): shared by the web UI and
// tools/bbtest.ts.

import {
  type CaptureDone,
  type ControlsFrame,
  decodeCaptureDone,
  decodeControls,
  decodeLoopResult,
  type LoopResult,
} from "./frames";

export const DEVICE = 0x2b;
export const HEADER = [0xf0, 0x7d, DEVICE, 0x01] as const;

/** Command codes (link.h). */
export const CMD = {
  hello: 0x01,
  dfu: 0x06,
  watch: 0x07,
  resetCounts: 0x08,
  led: 0x20,
  chimes: 0x21,
  midiLoop: 0x22,
  capture: 0x23,
  spectrumRead: 0x24,
  log: 0x12,
  result: 0x14,
  controls: 0x15,
  midiRx: 0x16,
  midiTx: 0x17,
  loopResult: 0x18,
  captureDone: 0x19,
  spectrum: 0x1a,
  fill: 0x3f,
} as const;

export const CMD_NAMES: Readonly<Record<number, string>> = {
  [CMD.hello]: "HELLO",
  [CMD.dfu]: "DFU",
  [CMD.watch]: "WATCH",
  [CMD.resetCounts]: "RESET_COUNTS",
  [CMD.led]: "LED",
  [CMD.chimes]: "CHIMES",
  [CMD.midiLoop]: "MIDI_LOOP",
  [CMD.capture]: "CAPTURE",
  [CMD.spectrumRead]: "SPECTRUM_READ",
};

/** RESULT codes; the index is the code. */
export const RESULT_NAMES = ["ok", "badRequest", "busy", "noData"] as const;
export const RESULT = { ok: 0, badRequest: 1, busy: 2, noData: 3 } as const;

/** CAPTURE's conditions (docs/AUDIO_TEST.md); the index is the code. */
export const CONDITION_NAMES = ["TONE_L", "TONE_R", "IDLE", "MIDI_TX", "LED_PWM", "USB"] as const;
export const CONDITION = { toneL: 0, toneR: 1, idle: 2, midiTx: 3, ledPwm: 4, usb: 5 } as const;
export type ConditionName = (typeof CONDITION_NAMES)[number];

export const BINS = 2049;
/** A SPECTRUM_READ's count, at most (one data byte). */
export const MAX_SPECTRUM_BINS = 127;
/** CHIMES's "all channels". */
export const ALL_CHANNELS = 16;

/** The Identity Reply's board byte. */
export const BOARD_HOTHOUSE = 1;

/** v as n 7-bit bytes, most significant first. */
export function septets(v: number, n: number): number[] {
  const out: number[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(Math.floor(v / 2 ** (7 * i)) & 0x7f);
  return out;
}

/** The n septets at p[at]. */
export function fromSeptets(p: Uint8Array, at: number, n: number): number {
  let v = 0;
  for (let i = 0; i < n; i++) v = v * 128 + (p[at + i]! & 0x7f);
  return v;
}

/** Each group of up to 7 bytes: a header byte (bit i = the MSB of the group's byte i), then the bytes' low 7 bits. */
export function pack7(data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length + Math.ceil(data.length / 7));
  let m = 0;
  for (let g = 0; g < data.length; g += 7) {
    const k = Math.min(7, data.length - g);
    let head = 0;
    for (let i = 0; i < k; i++) head |= (data[g + i]! >> 7) << i;
    out[m++] = head;
    for (let i = 0; i < k; i++) out[m++] = data[g + i]! & 0x7f;
  }
  return out;
}

/** pack7's inverse; null when a group has no data byte or a byte is >= 0x80. */
export function unpack7(packed: Uint8Array): Uint8Array | null {
  if (packed.length % 8 === 1 || packed.some((b) => b >= 0x80)) return null;
  const out = new Uint8Array(packed.length - Math.ceil(packed.length / 8));
  let n = 0;
  for (let g = 0; g < packed.length; g += 8) {
    const head = packed[g]!;
    for (let i = 1; i < 8 && g + i < packed.length; i++) out[n++] = packed[g + i]! | (((head >> (i - 1)) & 1) << 7);
  }
  return out;
}

/** F0 7D 2B 01 <cmd> <payload> F7. */
export function pedalMsg(cmd: number, payload: ArrayLike<number> = []): Uint8Array {
  const out = new Uint8Array(HEADER.length + 2 + payload.length);
  out.set(HEADER);
  out[HEADER.length] = cmd;
  out.set(payload, HEADER.length + 1);
  out[out.length - 1] = 0xf7;
  return out;
}

export const identityRequest = (): Uint8Array => Uint8Array.of(0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7);
export const helloMsg = (): Uint8Array => pedalMsg(CMD.hello);
export const dfuMsg = (): Uint8Array => pedalMsg(CMD.dfu);
export const watchMsg = (on: boolean): Uint8Array => pedalMsg(CMD.watch, [on ? 1 : 0]);
export const resetCountsMsg = (): Uint8Array => pedalMsg(CMD.resetCounts);
/** led 0/1 (LED1/LED2), duty 0-255. */
export const ledMsg = (led: number, duty: number): Uint8Array => pedalMsg(CMD.led, [led, ...septets(duty, 2)]);
/** channel 0-15, or ALL_CHANNELS. */
export const chimesMsg = (play: boolean, channel: number): Uint8Array => pedalMsg(CMD.chimes, [play ? 1 : 0, channel]);
export const midiLoopMsg = (): Uint8Array => pedalMsg(CMD.midiLoop);
export const captureMsg = (condition: number): Uint8Array => pedalMsg(CMD.capture, [condition]);
export const spectrumReadMsg = (ch: number, offset: number, count: number): Uint8Array =>
  pedalMsg(CMD.spectrumRead, [ch, ...septets(offset, 2), count]);

/**
 * The DFU frames tools/bbtest.ts flash sends, in order: this firmware's, then switcharoo's catalog
 * (../switcharoo/src/catalog.ts). Any of these firmwares restarts into the Daisy bootloader's DFU mode on its frame.
 */
export const DFU_FRAMES: readonly { name: string; bytes: readonly number[] }[] = [
  { name: "bbtest", bytes: [0xf0, 0x7d, 0x2b, 0x01, 0x06, 0xf7] },
  { name: "deco", bytes: [0xf0, 0x7d, 0x17, 0x01, 0x06, 0xf7] },
  { name: "ducky", bytes: [0xf0, 0x7d, 0x64, 0x01, 0x06, 0xf7] },
  { name: "badtape", bytes: [0xf0, 0x7d, 0x62, 0x02, 0x06, 0xf7] },
  { name: "bypass", bytes: [0xf0, 0x7d, 0x0b, 0x01, 0x06, 0xf7] },
  { name: "pcm70", bytes: [0xf0, 0x7d, 0x70, 0x01, 0x06, 0xf7] },
  { name: "h3000se", bytes: [0xf0, 0x7d, 0x33, 0x01, 0x13, 0xf7] },
  { name: "dp4", bytes: [0xf0, 0x7d, 0x44, 0x01, 0x06, 0xf7] },
  { name: "lex224xl", bytes: [0xf0, 0x7d, 0x42, 0x01, 0x0c, 0xf7] },
  { name: "lex480l", bytes: [0xf0, 0x7d, 0x48, 0x01, 0x06, 0xf7] },
  { name: "rmx16", bytes: [0xf0, 0x7d, 0x16, 0x01, 0x06, 0xf7] },
  { name: "tc2290", bytes: [0xf0, 0x7d, 0x29, 0x01, 0x70, 0x44, 0x46, 0x55, 0xf7] },
  { name: "spx90", bytes: [0xf0, 0x7d, 0x5a, 0x01, 0x06, 0xf7] },
  { name: "computerroom", bytes: [0xf0, 0x7d, 0x43, 0x53, 0x08, 0xf7] },
];

/**
 * Reassembles SysEx messages from a MIDI byte stream (link.h SysExAssembler): realtime bytes are ignored, F0 restarts,
 * any other status byte aborts, a message longer than max bytes is dropped.
 */
export class SysExAssembler {
  private buf: number[] = [];
  private inMsg = false;

  constructor(private readonly max = 4096) {}

  feed(bytes: Uint8Array): Uint8Array[] {
    const out: Uint8Array[] = [];
    for (const b of bytes) {
      if (b >= 0xf8) continue;
      if (b === 0xf0) {
        this.buf = [b];
        this.inMsg = true;
        continue;
      }
      if (!this.inMsg) continue;
      if ((b >= 0x80 && b !== 0xf7) || this.buf.length === this.max) {
        this.inMsg = false;
        continue;
      }
      this.buf.push(b);
      if (b === 0xf7) {
        this.inMsg = false;
        out.push(Uint8Array.from(this.buf));
      }
    }
    return out;
  }
}

export interface IdentityMessage {
  type: "identity";
  device: number;
  board: number;
  build: string;
}
export interface LogMessage {
  type: "log";
  text: string;
}
export interface ResultMessage {
  type: "result";
  cmd: number;
  code: number;
}
export interface ControlsMessage {
  type: "controls";
  frame: ControlsFrame;
}
export interface MidiBytesMessage {
  type: "midiRx" | "midiTx";
  /** ms since the pedal booted, wrapping at 2^28. */
  tMs: number;
  bytes: Uint8Array;
}
export interface LoopResultMessage {
  type: "loopResult";
  result: LoopResult;
}
export interface CaptureDoneMessage {
  type: "captureDone";
  done: CaptureDone;
}
export interface SpectrumMessage {
  type: "spectrum";
  ch: number;
  offset: number;
  bins: Float32Array;
}
export interface FillMessage {
  type: "fill";
}
export interface UnknownMessage {
  type: "unknown";
  bytes: Uint8Array;
}
export type PedalMessage =
  | IdentityMessage
  | LogMessage
  | ResultMessage
  | ControlsMessage
  | MidiBytesMessage
  | LoopResultMessage
  | CaptureDoneMessage
  | SpectrumMessage
  | FillMessage
  | UnknownMessage;

const ascii = (bytes: Uint8Array): string => String.fromCharCode(...bytes);

/** A complete F0 ... F7 message; `unknown` for anything this device does not send (or a malformed one). */
export function parseMessage(msg: Uint8Array): PedalMessage {
  const unknown: UnknownMessage = { type: "unknown", bytes: msg };
  const n = msg.length;
  if (n < 2 || msg[0] !== 0xf0 || msg[n - 1] !== 0xf7) return unknown;
  if (n >= 15 && msg[1] === 0x7e && msg[3] === 0x06 && msg[4] === 0x02 && msg[5] === 0x7d)
    return { type: "identity", device: msg[6]!, board: msg[8]!, build: ascii(msg.subarray(14, n - 1)) };
  if (n < 6 || HEADER.some((b, i) => msg[i] !== b)) return unknown;
  const p = msg.subarray(5, n - 1);
  switch (msg[4]) {
    case CMD.log:
      return { type: "log", text: ascii(p) };
    case CMD.result:
      return p.length === 2 ? { type: "result", cmd: p[0]!, code: p[1]! } : unknown;
    case CMD.controls: {
      const raw = unpack7(p);
      const frame = raw && decodeControls(raw);
      return frame ? { type: "controls", frame } : unknown;
    }
    case CMD.midiRx:
    case CMD.midiTx: {
      if (p.length < 6) return unknown;
      const bytes = unpack7(p.subarray(4));
      if (bytes === null || bytes.length === 0) return unknown;
      return { type: msg[4] === CMD.midiRx ? "midiRx" : "midiTx", tMs: fromSeptets(p, 0, 4), bytes };
    }
    case CMD.loopResult: {
      const raw = unpack7(p);
      const result = raw && decodeLoopResult(raw);
      return result ? { type: "loopResult", result } : unknown;
    }
    case CMD.captureDone: {
      const raw = unpack7(p);
      const done = raw && decodeCaptureDone(raw);
      return done ? { type: "captureDone", done } : unknown;
    }
    case CMD.spectrum: {
      if (p.length < 5) return unknown;
      const count = p[3]!;
      const raw = unpack7(p.subarray(4));
      if (raw === null || count === 0 || raw.length !== 4 * count) return unknown;
      const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
      const bins = new Float32Array(count);
      for (let i = 0; i < count; i++) bins[i] = view.getFloat32(4 * i, true);
      return { type: "spectrum", ch: p[0]!, offset: fromSeptets(p, 1, 2), bins };
    }
    case CMD.fill:
      return { type: "fill" };
    default:
      return unknown;
  }
}
