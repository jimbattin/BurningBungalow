// The link's packed little-endian structs (daisy/src/link.h; docs/PROTOCOL.md "Structs"), decoded from their
// unpack7'd bytes. Each decoder returns null on a length other than the struct's.

export interface ControlsFrame {
  uptimeMs: number;
  /** Knobs 1-6, then EXP; 0-65535. */
  adc: number[];
  /** The 20 ms window's extremes. */
  adcMin: number[];
  adcMax: number[];
  /** SW1-SW3: bit 0 up pin low, bit 1 down pin low. */
  togglePins: number[];
  /** Debounced: bit 0 FS1, bit 1 FS2. */
  fsDown: number;
  presses: number[];
  releases: number[];
  edges: number[];
  ledDuty: number[];
  /** null when idle. */
  chimeStep: number | null;
  captureBusy: boolean;
  loopBusy: boolean;
  midiRxBytes: number;
  midiTxBytes: number;
}

export interface ChannelStats {
  rms: number;
  peak: number;
  dc: number;
}
export interface AdcStats {
  min: number;
  max: number;
  mean: number;
  stddev: number;
}
export interface CaptureDone {
  condition: number;
  /** 0 rect, 1 Blackman-Harris 4-term. */
  window: number;
  segments: number;
  fft: number;
  settleMs: number;
  enbw: number;
  channel: [ChannelStats, ChannelStats];
  adc: AdcStats[];
  midiTxBytes: number;
  midiRxBytes: number;
  usbFillBytes: number;
}

export interface LoopResult {
  sent: number;
  received: number;
  /** -1: equal and complete. */
  firstMismatch: number;
  expected: number;
  got: number;
  elapsedUs: number;
}

export const CONTROLS_BYTES = 74;
export const CAPTURE_DONE_BYTES = 132;
export const LOOP_RESULT_BYTES = 12;

const view = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);
const u16s = (v: DataView, at: number, n: number): number[] =>
  Array.from({ length: n }, (_, i) => v.getUint16(at + 2 * i, true));

export function decodeControls(b: Uint8Array): ControlsFrame | null {
  if (b.length !== CONTROLS_BYTES) return null;
  const v = view(b);
  const flags = v.getUint8(65);
  const step = v.getUint8(64);
  return {
    uptimeMs: v.getUint32(0, true),
    adc: u16s(v, 4, 7),
    adcMin: u16s(v, 18, 7),
    adcMax: u16s(v, 32, 7),
    togglePins: [v.getUint8(46), v.getUint8(47), v.getUint8(48)],
    fsDown: v.getUint8(49),
    presses: u16s(v, 50, 2),
    releases: u16s(v, 54, 2),
    edges: u16s(v, 58, 2),
    ledDuty: [v.getUint8(62), v.getUint8(63)],
    chimeStep: step === 0xff ? null : step,
    captureBusy: (flags & 1) !== 0,
    loopBusy: (flags & 2) !== 0,
    midiRxBytes: v.getUint32(66, true),
    midiTxBytes: v.getUint32(70, true),
  };
}

export function decodeCaptureDone(b: Uint8Array): CaptureDone | null {
  if (b.length !== CAPTURE_DONE_BYTES) return null;
  const v = view(b);
  const channel = (at: number): ChannelStats => ({
    rms: v.getFloat32(at, true),
    peak: v.getFloat32(at + 4, true),
    dc: v.getFloat32(at + 8, true),
  });
  return {
    condition: v.getUint8(0),
    window: v.getUint8(1),
    segments: v.getUint16(2, true),
    fft: v.getUint16(4, true),
    settleMs: v.getUint16(6, true),
    enbw: v.getFloat32(8, true),
    channel: [channel(12), channel(24)],
    adc: Array.from({ length: 7 }, (_, i) => {
      const at = 36 + 12 * i;
      return {
        min: v.getUint16(at, true),
        max: v.getUint16(at + 2, true),
        mean: v.getFloat32(at + 4, true),
        stddev: v.getFloat32(at + 8, true),
      };
    }),
    midiTxBytes: v.getUint32(120, true),
    midiRxBytes: v.getUint32(124, true),
    usbFillBytes: v.getUint32(128, true),
  };
}

export function decodeLoopResult(b: Uint8Array): LoopResult | null {
  if (b.length !== LOOP_RESULT_BYTES) return null;
  const v = view(b);
  return {
    sent: v.getUint16(0, true),
    received: v.getUint16(2, true),
    firstMismatch: v.getInt16(4, true),
    expected: v.getUint8(6),
    got: v.getUint8(7),
    elapsedUs: v.getUint32(8, true),
  };
}
