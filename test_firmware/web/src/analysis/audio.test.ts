import { expect, test } from "bun:test";
import type { CaptureDone } from "../link/frames";
import { type AudioCapture, analyzeAudio, dbfs, fBin, K_HI, K_LO, noiseDbfs, TONE_BIN } from "./audio";

const BINS = 2049;
const BH4_ENBW = 2.0044;

/** Power of a sine at dBFS (re a full-scale sine). */
const power = (db: number): number => 0.5 * 10 ** (db / 10);

function done(condition: number, opts: Partial<{ peak: number; dc: number; adcSpread: number }> = {}): CaptureDone {
  const ch = { rms: 0.1, peak: opts.peak ?? 0.25, dc: opts.dc ?? 0 };
  return {
    condition,
    window: condition < 2 ? 0 : 1,
    segments: 47,
    fft: 4096,
    settleMs: 500,
    enbw: condition < 2 ? 1 : BH4_ENBW,
    channel: [{ ...ch }, { ...ch }],
    adc: Array.from({ length: 7 }, () => ({ min: 1000, max: 1000 + (opts.adcSpread ?? 20), mean: 1010, stddev: 3 })),
    midiTxBytes: 0,
    midiRxBytes: 0,
    usbFillBytes: 0,
  };
}

/** A flat floor whose in-band noise reads floorDbfs with the window's ENBW. */
function floor(floorDbfs: number, enbw: number): Float32Array {
  const p = new Float32Array(BINS);
  p.fill((power(floorDbfs) * enbw) / (K_HI - K_LO + 1));
  return p;
}

function toneCapture(driven: 0 | 1, extra?: (p: Float32Array) => void): AudioCapture {
  const d = floor(-120, 1);
  d[TONE_BIN] = power(-12.04);
  extra?.(d);
  const o = floor(-120, 1);
  o[TONE_BIN] = power(-12.04 - 80);
  return { done: done(driven), spec: driven === 0 ? [d, o] : [o, d] };
}

const silent = (condition: number, f = -120): AudioCapture => ({
  done: done(condition),
  spec: [floor(f, BH4_ENBW), floor(f, BH4_ENBW)],
});

function captures(over: Partial<Record<number, AudioCapture>> = {}): AudioCapture[] {
  return [toneCapture(0), toneCapture(1), silent(2), silent(3), silent(4), silent(5)].map((c, i) => over[i] ?? c);
}

test("a -90 dBFS 2nd harmonic reads THD -77.96 dB", () => {
  const r = analyzeAudio(
    captures({
      0: toneCapture(0, (p) => {
        p[2 * TONE_BIN] = power(-90);
      }),
    }),
  );
  expect(r.tone[0].thdDb).toBeCloseTo(-77.96, 1);
  expect(r.tone[0].gain.value).toBeCloseTo(0, 1);
  expect(r.tone[0].crosstalk.value).toBeCloseTo(-80, 3);
  expect(r.tone[0].verdict).toBe("pass");
  expect(r.items.audio_l.verdict).toBe("pass");
});

test("white-noise floor math", () => {
  const p = floor(-100, BH4_ENBW);
  expect(noiseDbfs(p, BH4_ENBW)).toBeCloseTo(-100, 6);
  const r = analyzeAudio(captures());
  expect(r.idle.noise[0].value).toBeCloseTo(-120, 6);
  expect(r.idle.noise[0].verdict).toBe("pass");
  expect(r.idle.spurs).toEqual([]);
  expect(r.items.audio_noise.verdict).toBe("pass");
});

test("a 3125 Hz spur in MIDI_TX is labelled MIDI byte rate", () => {
  const k = Math.round(3125 / fBin(1)); // 267
  const midi = silent(3);
  midi.spec[0][k] = power(-95);
  const r = analyzeAudio(captures({ 3: midi }));
  const m = r.interference.find((x) => x.condition === "MIDI_TX")!;
  expect(m.spurs).toHaveLength(1);
  expect(m.spurs[0]!.bin).toBe(k);
  expect(m.spurs[0]!.channel).toBe("L");
  expect(m.spurs[0]!.labels).toContain("MIDI byte rate 3125 Hz ×1");
  expect(m.spurs[0]!.dbfs).toBeCloseTo(-95, 6);
  expect(m.spurVerdict).toBe("fail");
  expect(r.items.audio_interference.verdict).toBe("fail");
  expect(r.interference.find((x) => x.condition === "USB")!.verdict).toBe("pass");
});

test("a quiet interference spur only warns", () => {
  const led = silent(4);
  led.spec[1][1000] = power(-105);
  const r = analyzeAudio(captures({ 4: led }));
  expect(r.interference.find((x) => x.condition === "LED_PWM")!.spurVerdict).toBe("warn");
});

test("no loopback fails with the cable hint", () => {
  const none = (c: number): AudioCapture => ({ done: done(c), spec: [floor(-130, 1), floor(-130, 1)] });
  const r = analyzeAudio(captures({ 0: none(0), 1: none(1) }));
  expect(r.tone[0].noLoopback).toBe(true);
  expect(r.tone[0].verdict).toBe("fail");
  expect(r.items.audio_l.verdict).toBe("fail");
  expect(r.items.audio_l.detail).toContain("connect a stereo TRS cable OUT→IN");
  expect(r.items.audio_r.verdict).toBe("fail");
});

test("clipping fails; DC warns; ADC jitter warns", () => {
  const clip = toneCapture(1);
  clip.done.channel[1].peak = 0.995;
  const idle = silent(2);
  idle.done.channel[0].dc = 0.02;
  const usb = silent(5);
  usb.done.adc[6] = { min: 900, max: 1200, mean: 1000, stddev: 40 };
  const r = analyzeAudio(captures({ 1: clip, 2: idle, 5: usb }));
  expect(r.tone[1].clipping).toBe(true);
  expect(r.tone[1].verdict).toBe("fail");
  expect(r.idle.dc[0].verdict).toBe("warn");
  const u = r.interference.find((x) => x.condition === "USB")!;
  expect(u.adcJitter).toHaveLength(1);
  expect(u.adcJitter[0]).toStartWith("EXP:");
  expect(u.verdict).toBe("warn");
});

test("baseline spurs grade by level", () => {
  const idle = silent(2, -140);
  idle.spec[0][500] = power(-100);
  const r = analyzeAudio(captures({ 2: idle }));
  expect(r.idle.spurs).toHaveLength(1);
  expect(r.idle.spurVerdict).toBe("warn");
  expect(dbfs(power(-100))).toBeCloseTo(-100, 9);
});
