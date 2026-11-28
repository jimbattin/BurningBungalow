import { expect, test } from "bun:test";
import { buildReport, CHECK_IDS, type ReportInput, worst } from "./report";

const base = (): ReportInput => ({
  date: new Date("2025-01-02T03:04:05Z"),
  firmware: { build: "abc1234", seed: "1.2-pcm3060" },
  fs: null,
  ledConfirmed: [false, false],
  toggles: [{}, {}, {}],
  knobs: [null, null, null, null, null, null, null],
  notFitted: { exp: false, midi_in: false, midi_out: false },
  midiInSeen: false,
  midiOutHeard: false,
  midiLoop: null,
  audio: null,
});

test("an empty session is all untested", () => {
  const r = buildReport(base());
  expect(Object.keys(r.items)).toEqual([...CHECK_IDS]);
  expect(Object.values(r.items).every((i) => i.verdict === "untested")).toBe(true);
  expect(r.tool).toBe("bbtest");
  expect(r.date).toBe("2025-01-02T03:04:05.000Z");
});

test("MIDI: a passing loop passes both; otherwise the external evidence", () => {
  const loop = { sent: 569, received: 569, firstMismatch: -1, expected: 0, got: 0, elapsedUs: 190000 };
  let r = buildReport({ ...base(), midiLoop: loop });
  expect(r.items.midi_in.verdict).toBe("pass");
  expect(r.items.midi_out.verdict).toBe("pass");
  r = buildReport({ ...base(), midiLoop: { ...loop, received: 0, firstMismatch: 0 }, midiInSeen: true });
  expect(r.items.midi_in.verdict).toBe("pass");
  expect(r.items.midi_out.verdict).toBe("untested");
  r = buildReport({ ...base(), midiLoop: { ...loop, firstMismatch: 100 } });
  expect(r.items.midi_out.verdict).toBe("fail");
  r = buildReport({ ...base(), midiOutHeard: true });
  expect(r.items.midi_out.verdict).toBe("pass");
});

test("not fitted skips", () => {
  const r = buildReport({ ...base(), notFitted: { exp: true, midi_in: true, midi_out: false } });
  expect(r.items.exp.verdict).toBe("skip");
  expect(r.items.midi_in.verdict).toBe("skip");
  expect(r.items.midi_out.verdict).toBe("untested");
});

test("worst", () => {
  expect(worst([])).toBe("skip");
  expect(worst(["pass", "skip"])).toBe("pass");
  expect(worst(["pass", "untested"])).toBe("untested");
  expect(worst(["untested", "warn"])).toBe("warn");
  expect(worst(["warn", "fail", "pass"])).toBe("fail");
});
