import { expect, test } from "bun:test";
import { MidiParser, describe as text } from "./parse";

const all = (p: MidiParser, bytes: number[]) => p.feed(bytes, 7);

test("running status", () => {
  const m = all(new MidiParser(), [0x90, 0x40, 0x64, 0x41, 0x00, 0xb0, 0x07, 0x40, 0x08, 0x20]);
  expect(m.map(text)).toEqual([
    "Note On ch 1 E4 vel 100",
    "Note On ch 1 F4 vel 0",
    "Control Change ch 1 #7 = 64",
    "Control Change ch 1 #8 = 32",
  ]);
});

test("a clock interleaved inside a message", () => {
  const p = new MidiParser();
  const m = [...all(p, [0x92, 0x3c]), ...all(p, [0xf8, 0x50])];
  expect(m.map(text)).toEqual(["Clock", "Note On ch 3 C4 vel 80"]);
});

test("SysEx, truncated to 32 bytes", () => {
  const long = [0xf0, ...Array.from({ length: 40 }, (_, i) => i), 0xf7];
  const [m] = all(new MidiParser(), long);
  expect(m!.length).toBe(42);
  expect(m!.bytes.length).toBe(32);
  expect(m!.truncated).toBe(true);
  expect(text(m!)).toBe("SysEx (42 bytes)");
  const [s] = all(new MidiParser(), [0xf0, 0x7d, 0x01, 0xf7]);
  expect(s!.truncated).toBe(false);
  expect(text(s!)).toBe("SysEx (4 bytes)");
});

test("other messages", () => {
  const m = all(new MidiParser(), [0xc1, 0x05, 0xe0, 0x00, 0x40, 0xfa, 0xfc, 0xfe, 0x80, 0x34, 0x40]);
  expect(m.map(text)).toEqual([
    "Program Change ch 2 #5",
    "Pitch Bend ch 1 +0",
    "Start",
    "Stop",
    "Active Sensing",
    "Note Off ch 1 E3 vel 64",
  ]);
});
