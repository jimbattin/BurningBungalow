import { expect, test } from "bun:test";
import { decodeToggle, fsVerdict, knobVerdict, pct, toggleCheck, trackKnob } from "./controls";

test("toggle decode", () => {
  expect(decodeToggle(0)).toBe("middle");
  expect(decodeToggle(1)).toBe("up");
  expect(decodeToggle(2)).toBe("down");
  expect(decodeToggle(3)).toBe("fault");
});

test("toggle check", () => {
  expect(toggleCheck(1, { up: "up", middle: "middle", down: "down" }).verdict).toBe("pass");
  expect(toggleCheck(1, { up: "up" })).toEqual({ verdict: "untested", detail: "confirm MIDDLE, DOWN" });
  const swapped = toggleCheck(2, { up: "down", middle: "middle", down: "up" });
  expect(swapped.verdict).toBe("fail");
  expect(swapped.detail).toBe(
    "SW2: lever UP read as DOWN; SW2: lever DOWN read as UP (UP and DOWN pins swapped against the HotHouse convention)",
  );
  expect(toggleCheck(3, { middle: "fault" }).detail).toBe("SW3: lever MIDDLE read as FAULT");
});

test("knob travel", () => {
  expect(pct(65535)).toBe(100);
  let t = trackKnob(null, 30000, 30010);
  expect(knobVerdict(t, false).verdict).toBe("untested");
  t = trackKnob(t, 100, 200);
  t = trackKnob(t, 65000, 65500);
  expect(knobVerdict(t, false).verdict).toBe("pass");
  const exp = trackKnob(trackKnob(null, 1000, 1000), 63000, 63000); // 1.5 % .. 96.1 %
  expect(knobVerdict(exp, true).verdict).toBe("pass");
  expect(knobVerdict(exp, false).verdict).toBe("untested");
});

test("footswitch", () => {
  expect(fsVerdict({ presses: 1, releases: 0, edges: 1 }).verdict).toBe("untested");
  const v = fsVerdict({ presses: 2, releases: 2, edges: 9 });
  expect(v.verdict).toBe("pass");
  expect(v.extraEdges).toBe(5);
});
