// A request/reply session with the test firmware over any SysEx transport (docs/PROTOCOL.md). Messages that are not
// the awaited reply go to onEvent, never dropped. Pure TypeScript: the transport supplies the I/O.

import type { CaptureDone, LoopResult } from "./frames";
import {
  BINS,
  CMD,
  CMD_NAMES,
  captureMsg,
  chimesMsg,
  DEVICE,
  helloMsg,
  type IdentityMessage,
  identityRequest,
  ledMsg,
  MAX_SPECTRUM_BINS,
  midiLoopMsg,
  type PedalMessage,
  parseMessage,
  RESULT,
  RESULT_NAMES,
  resetCountsMsg,
  spectrumReadMsg,
  watchMsg,
} from "./protocol";

/** Complete SysEx messages both ways. */
export interface Transport {
  send(msg: Uint8Array): Promise<void>;
  /** The next complete message, or null when none arrives within timeoutMs. */
  receive(timeoutMs: number): Promise<Uint8Array | null>;
}

export class LinkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LinkError";
  }
}

export interface SessionOptions {
  /** Identity, HELLO, WATCH, RESET_COUNTS, LED, CHIMES and each SPECTRUM_READ. */
  replyTimeoutMs?: number;
  midiLoopTimeoutMs?: number;
  captureTimeoutMs?: number;
  /** Tries of one SPECTRUM_READ chunk. */
  spectrumTries?: number;
  /** Every message that is not the awaited reply. */
  onEvent?: (m: PedalMessage) => void;
}

/** The boot line HELLO answers with. */
export const BOOT_LINE = /^bbtest hothouse seed (\S+) sysclk (\d+) MHz audio (\d+) Hz block (\d+) build (\S+)$/;

export class TesterSession {
  private readonly replyTimeoutMs: number;
  private readonly midiLoopTimeoutMs: number;
  private readonly captureTimeoutMs: number;
  private readonly spectrumTries: number;
  onEvent: ((m: PedalMessage) => void) | undefined;

  constructor(
    private readonly transport: Transport,
    options: SessionOptions = {},
  ) {
    this.replyTimeoutMs = options.replyTimeoutMs ?? 1000;
    this.midiLoopTimeoutMs = options.midiLoopTimeoutMs ?? 2000;
    this.captureTimeoutMs = options.captureTimeoutMs ?? 8000;
    this.spectrumTries = options.spectrumTries ?? 3;
    this.onEvent = options.onEvent;
  }

  /** The next message from the pedal, or null after timeoutMs. */
  async next(timeoutMs: number): Promise<PedalMessage | null> {
    const raw = await this.transport.receive(Math.max(0, timeoutMs));
    return raw === null ? null : parseMessage(raw);
  }

  /** The Identity Reply; LinkError when none arrives or it is not the test firmware's. */
  async identity(): Promise<IdentityMessage> {
    const m = await this.exchange(identityRequest(), this.replyTimeoutMs, (m) =>
      m.type === "identity" ? m : undefined,
    );
    if (m === null) throw new LinkError("Identity: no reply");
    if (m.device !== DEVICE) throw new LinkError(`Identity: device ${m.device.toString(16)}, not bbtest`);
    return m;
  }

  /** HELLO; the boot line. */
  async hello(): Promise<string> {
    const m = await this.exchange(helloMsg(), this.replyTimeoutMs, (m) =>
      m.type === "log" && BOOT_LINE.test(m.text) ? m.text : undefined,
    );
    if (m === null) throw new LinkError("HELLO: no boot line");
    return m;
  }

  watch(on: boolean): Promise<void> {
    return this.request(watchMsg(on), CMD.watch);
  }
  resetCounts(): Promise<void> {
    return this.request(resetCountsMsg(), CMD.resetCounts);
  }
  /** led 0/1, duty 0-255. */
  led(led: number, duty: number): Promise<void> {
    if (led !== 0 && led !== 1) throw new LinkError(`LED: led ${led}: must be 0 or 1`);
    if (!Number.isInteger(duty) || duty < 0 || duty > 255) throw new LinkError(`LED: duty ${duty}: must be 0-255`);
    return this.request(ledMsg(led, duty), CMD.led);
  }
  /** channel 0-15, or 16 for all. */
  chimes(play: boolean, channel: number): Promise<void> {
    return this.request(chimesMsg(play, channel), CMD.chimes);
  }

  /** The MIDI OUT -> IN loopback test's result. */
  async midiLoop(): Promise<LoopResult> {
    return this.awaitStruct(midiLoopMsg(), CMD.midiLoop, this.midiLoopTimeoutMs, (m) =>
      m.type === "loopResult" ? m.result : undefined,
    );
  }

  /** Runs condition's capture (about 2.7 s); its summary. The spectra are then readable with readSpectrum. */
  async capture(condition: number): Promise<CaptureDone> {
    return this.awaitStruct(captureMsg(condition), CMD.capture, this.captureTimeoutMs, (m) =>
      m.type === "captureDone" && m.done.condition === condition ? m.done : undefined,
    );
  }

  /** The last capture's power spectrum of channel ch (0 L, 1 R): 2049 bins, each chunk tried up to spectrumTries. */
  async readSpectrum(ch: number): Promise<Float32Array> {
    const out = new Float32Array(BINS);
    for (let offset = 0; offset < BINS; offset += MAX_SPECTRUM_BINS) {
      const count = Math.min(MAX_SPECTRUM_BINS, BINS - offset);
      let bins: Float32Array | null = null;
      for (let t = 0; t < this.spectrumTries && bins === null; t++) {
        bins = await this.exchange(spectrumReadMsg(ch, offset, count), this.replyTimeoutMs, (m) => {
          if (m.type === "spectrum" && m.ch === ch && m.offset === offset && m.bins.length === count) return m.bins;
          if (m.type === "result" && m.cmd === CMD.spectrumRead) throw resultError(m.cmd, m.code);
          return undefined;
        });
      }
      if (bins === null) throw new LinkError(`SPECTRUM_READ ch ${ch} offset ${offset}: no reply`);
      out.set(bins, offset);
    }
    return out;
  }

  private async request(msg: Uint8Array, cmd: number): Promise<void> {
    const code = await this.exchange(msg, this.replyTimeoutMs, (m) =>
      m.type === "result" && m.cmd === cmd ? m.code : undefined,
    );
    if (code === null) throw new LinkError(`${CMD_NAMES[cmd]}: no reply`);
    if (code !== RESULT.ok) throw resultError(cmd, code);
  }

  /** A request whose reply is a struct, or a RESULT on failure. */
  private async awaitStruct<T>(
    msg: Uint8Array,
    cmd: number,
    timeoutMs: number,
    match: (m: PedalMessage) => T | undefined,
  ): Promise<T> {
    const r = await this.exchange(msg, timeoutMs, (m) => {
      if (m.type === "result" && m.cmd === cmd) throw resultError(cmd, m.code);
      return match(m);
    });
    if (r === null) throw new LinkError(`${CMD_NAMES[cmd]}: no reply`);
    return r;
  }

  /** Sends msg; match's first defined value, or null after timeoutMs. Other messages go to onEvent. */
  private async exchange<T>(
    msg: Uint8Array,
    timeoutMs: number,
    match: (m: PedalMessage) => T | undefined,
  ): Promise<T | null> {
    await this.transport.send(msg);
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const left = deadline - Date.now();
      if (left <= 0) return null;
      const m = await this.next(left);
      if (m === null) return null;
      const v = match(m);
      if (v !== undefined) return v;
      this.onEvent?.(m);
    }
  }
}

function resultError(cmd: number, code: number): LinkError {
  return new LinkError(`${CMD_NAMES[cmd] ?? cmd}: ${RESULT_NAMES[code] ?? `result ${code}`}`);
}
