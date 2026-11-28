import { expect, test } from "bun:test";
import { decodeCaptureDone, decodeControls, decodeLoopResult } from "./frames";

test("decoders reject other lengths", () => {
  expect(decodeControls(new Uint8Array(73))).toBeNull();
  expect(decodeControls(new Uint8Array(75))).toBeNull();
  expect(decodeCaptureDone(new Uint8Array(131))).toBeNull();
  expect(decodeLoopResult(new Uint8Array(13))).toBeNull();
});

test("controls flags and chime step", () => {
  const b = new Uint8Array(74);
  b[64] = 5;
  b[65] = 3;
  const f = decodeControls(b)!;
  expect(f.chimeStep).toBe(5);
  expect(f.captureBusy).toBe(true);
  expect(f.loopBusy).toBe(true);
});

test("loop result's negative mismatch", () => {
  const b = new Uint8Array(12);
  new DataView(b.buffer).setInt16(4, -1, true);
  expect(decodeLoopResult(b)!.firstMismatch).toBe(-1);
});

test("decoders honour a subarray's offset", () => {
  const b = new Uint8Array(20);
  new DataView(b.buffer).setUint16(8 + 2, 569, true);
  expect(decodeLoopResult(b.subarray(8))!.received).toBe(569);
});
