import { expect, test } from "bun:test";
import { MIDI_BIT_ALIASES, sourceLabels } from "./sources";

test("the MIDI bit rate's first alias is 16750 Hz", () => {
  expect(MIDI_BIT_ALIASES[0]!.freq).toBe(16750);
  expect(sourceLabels(16750)).toContain("MIDI bit rate 31.25 kHz ×1 alias");
});

test("300 Hz is both mains families", () => {
  const labels = sourceLabels(300);
  expect(labels).toContain("mains 50 Hz ×6");
  expect(labels).toContain("mains 60 Hz ×5");
});

test("tolerance is ±17.6 Hz", () => {
  expect(sourceLabels(3125 + 17)).toContain("MIDI byte rate 3125 Hz ×1");
  expect(sourceLabels(3125 + 18)).not.toContain("MIDI byte rate 3125 Hz ×1");
  expect(sourceLabels(1000)).toContain("USB SOF 1 kHz ×1");
  expect(sourceLabels(1500)).toContain("audio block 750 Hz ×2");
  expect(sourceLabels(195.3125 * 3)).toContain("LED PWM 195.3125 Hz ×3");
  expect(sourceLabels(7277.3)).toContain("MIDI flood 1041.7 Hz ×7");
});

test("no source", () => {
  expect(sourceLabels(7777)).toEqual([]);
});
