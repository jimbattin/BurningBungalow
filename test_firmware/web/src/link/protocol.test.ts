import { describe, expect, test } from "bun:test";
import {
  chimesMsg,
  DFU_FRAMES,
  fromSeptets,
  ledMsg,
  pack7,
  parseMessage,
  septets,
  spectrumReadMsg,
  unpack7,
} from "./protocol";

const hex = (s: string): Uint8Array => Uint8Array.from(s.trim().split(/\s+/), (h) => Number.parseInt(h, 16));

// docs/PROTOCOL.md "CONTROLS example"; tests/link_test.cpp holds the same bytes.
const CONTROLS_EXAMPLE = hex(`
F0 7D 2B 01 15 51 68 03 00 00 68 03 50 2A 07 38 0B 20 0F 08 13 50 70 17 58 1B 5E 03 46 0A 07 2E 0B 16 0F 7E 13
50 66 17 4E 1B 72 03 5A 2A 07 42 0B 2A 0F 12 13 00 7A 17 62 1B 01 00 02 00 01 03 00 00 00 02 00 40 00 00 07 00 00
00 00 02 00 7F 00 05 00 00 00 00 06 00 00 00 F7`);

describe("codecs", () => {
  test("pack7 vector", () => {
    expect(pack7(hex("80 01 FF 7F 00 81 42 C3"))).toEqual(hex("25 00 01 7F 7F 00 01 42 01 43"));
  });
  test("pack7 round trips 0-20 bytes", () => {
    for (let n = 0; n <= 20; n++) {
      const data = Uint8Array.from({ length: n }, (_, i) => (37 * i + 0x81) & 0xff);
      expect(unpack7(pack7(data))).toEqual(data);
    }
  });
  test("septets", () => {
    expect(septets(2049, 2)).toEqual([0x10, 0x01]);
    expect(fromSeptets(Uint8Array.of(0x10, 0x01), 0, 2)).toBe(2049);
  });
  test("builders", () => {
    expect(ledMsg(1, 200)).toEqual(hex("F0 7D 2B 01 20 01 01 48 F7"));
    expect(chimesMsg(true, 16)).toEqual(hex("F0 7D 2B 01 21 01 10 F7"));
    expect(spectrumReadMsg(1, 2032, 17)).toEqual(hex("F0 7D 2B 01 24 01 0F 70 11 F7"));
  });
  test("DFU frames", () => {
    expect(DFU_FRAMES[0]!.bytes).toEqual([0xf0, 0x7d, 0x2b, 0x01, 0x06, 0xf7]);
    expect(DFU_FRAMES.find((f) => f.name === "deco")!.bytes).toEqual([0xf0, 0x7d, 0x17, 0x01, 0x06, 0xf7]);
    expect(DFU_FRAMES).toHaveLength(14);
    for (const f of DFU_FRAMES) {
      expect(f.bytes.slice(0, 2)).toEqual([0xf0, 0x7d]);
      expect(f.bytes.at(-1)).toBe(0xf7);
      expect(f.bytes.slice(1, -1).every((b) => b < 0x80)).toBe(true);
    }
  });
});

describe("parseMessage", () => {
  test("CONTROLS example", () => {
    const m = parseMessage(CONTROLS_EXAMPLE);
    expect(m.type).toBe("controls");
    if (m.type !== "controls") return;
    const f = m.frame;
    expect(f.uptimeMs).toBe(1000);
    expect(f.adc).toEqual([1000, 2000, 3000, 4000, 5000, 6000, 7000]);
    expect(f.adcMin[6]).toBe(6990);
    expect(f.adcMax[0]).toBe(1010);
    expect(f.togglePins).toEqual([1, 0, 2]);
    expect(f.fsDown).toBe(1);
    expect(f.presses).toEqual([3, 0]);
    expect(f.releases).toEqual([2, 0]);
    expect(f.edges).toEqual([7, 0]);
    expect(f.ledDuty).toEqual([128, 0]);
    expect(f.chimeStep).toBeNull();
    expect(f.captureBusy).toBe(false);
    expect(f.midiRxBytes).toBe(5);
    expect(f.midiTxBytes).toBe(6);
  });
  test("identity", () => {
    expect(parseMessage(hex("F0 7E 7F 06 02 7D 2B 00 01 00 00 00 00 00 61 62 63 31 32 33 34 F7"))).toEqual({
      type: "identity",
      device: 0x2b,
      board: 1,
      build: "abc1234",
    });
  });
  test("log, result, fill, unknown", () => {
    expect(parseMessage(hex("F0 7D 2B 01 12 68 69 F7"))).toEqual({ type: "log", text: "hi" });
    expect(parseMessage(hex("F0 7D 2B 01 14 23 02 F7"))).toEqual({ type: "result", cmd: 0x23, code: 2 });
    expect(parseMessage(hex("F0 7D 2B 01 3F 55 55 F7"))).toEqual({ type: "fill" });
    expect(parseMessage(hex("F0 7D 17 01 12 68 F7")).type).toBe("unknown");
    expect(parseMessage(hex("F0 7D 2B 01 14 23 F7")).type).toBe("unknown");
  });
  test("MIDI_TX", () => {
    // link_test.cpp's: Note On 40 64 at 300 ms.
    const m = parseMessage(hex("F0 7D 2B 01 17 00 00 02 2C 01 10 40 64 F7"));
    expect(m).toEqual({ type: "midiTx", tMs: 300, bytes: Uint8Array.of(0x90, 0x40, 0x64) });
    expect(parseMessage(hex("F0 7D 2B 01 16 00 00 02 2C 01 10 40 64 F7")).type).toBe("midiRx");
  });
  test("SPECTRUM", () => {
    const raw = new Uint8Array(8);
    new DataView(raw.buffer).setFloat32(0, 0.03125, true);
    new DataView(raw.buffer).setFloat32(4, -1.5, true);
    const m = parseMessage(Uint8Array.of(0xf0, 0x7d, 0x2b, 0x01, 0x1a, 1, ...septets(85, 2), 2, ...pack7(raw), 0xf7));
    expect(m.type).toBe("spectrum");
    if (m.type !== "spectrum") return;
    expect(m.ch).toBe(1);
    expect(m.offset).toBe(85);
    expect(Array.from(m.bins)).toEqual([0.03125, -1.5]);
  });
  test("LOOP_RESULT and CAPTURE_DONE", () => {
    const loop = new Uint8Array(12);
    const lv = new DataView(loop.buffer);
    lv.setUint16(0, 569, true);
    lv.setUint16(2, 300, true);
    lv.setInt16(4, 300, true);
    lv.setUint8(6, 0x42);
    lv.setUint32(8, 190000, true);
    const m = parseMessage(Uint8Array.of(0xf0, 0x7d, 0x2b, 0x01, 0x18, ...pack7(loop), 0xf7));
    expect(m).toEqual({
      type: "loopResult",
      result: { sent: 569, received: 300, firstMismatch: 300, expected: 0x42, got: 0, elapsedUs: 190000 },
    });
    const done = new Uint8Array(132);
    const dv = new DataView(done.buffer);
    dv.setUint8(0, 2);
    dv.setUint8(1, 1);
    dv.setUint16(2, 47, true);
    dv.setFloat32(8, 2.0044, true);
    dv.setFloat32(24 + 4, 0.5, true); // channel R peak
    dv.setUint16(36 + 12 * 6 + 2, 1234, true); // EXP max
    dv.setUint32(128, 999, true);
    const c = parseMessage(Uint8Array.of(0xf0, 0x7d, 0x2b, 0x01, 0x19, ...pack7(done), 0xf7));
    expect(c.type).toBe("captureDone");
    if (c.type !== "captureDone") return;
    expect(c.done.condition).toBe(2);
    expect(c.done.segments).toBe(47);
    expect(c.done.enbw).toBeCloseTo(2.0044, 5);
    expect(c.done.channel[1].peak).toBe(0.5);
    expect(c.done.adc[6]!.max).toBe(1234);
    expect(c.done.usbFillBytes).toBe(999);
  });
});
