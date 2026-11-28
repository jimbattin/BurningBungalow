import { expect, test } from "bun:test";
import { BINS, CMD, MAX_SPECTRUM_BINS, type PedalMessage, pack7, pedalMsg, septets } from "./protocol";
import { LinkError, TesterSession, type Transport } from "./session";

/** A fake pedal: reply(msg) answers each sent message with zero or more raw messages. */
function fakeTransport(reply: (msg: Uint8Array) => Uint8Array[]): Transport & { sent: Uint8Array[] } {
  const queue: Uint8Array[] = [];
  const sent: Uint8Array[] = [];
  return {
    sent,
    async send(msg) {
      sent.push(msg);
      queue.push(...reply(msg));
    },
    async receive() {
      return queue.shift() ?? null;
    },
  };
}

const spectrumMsg = (ch: number, offset: number, count: number): Uint8Array => {
  const raw = new Uint8Array(4 * count);
  const v = new DataView(raw.buffer);
  for (let i = 0; i < count; i++) v.setFloat32(4 * i, offset + i, true);
  return pedalMsg(CMD.spectrum, [ch, ...septets(offset, 2), count, ...pack7(raw)]);
};
const log = (text: string): Uint8Array =>
  pedalMsg(
    CMD.log,
    Array.from(text, (c) => c.charCodeAt(0)),
  );

test("readSpectrum chunks 2049 bins, retries a lost chunk, and passes other messages to onEvent", async () => {
  const seen = new Map<number, number>();
  const t = fakeTransport((msg) => {
    const ch = msg[5]!;
    const offset = msg[6]! * 128 + msg[7]!;
    const count = msg[8]!;
    const n = (seen.get(offset) ?? 0) + 1;
    seen.set(offset, n);
    if (offset === 254 && n === 1) return []; // lost once
    return [log("between"), spectrumMsg(ch, offset, count)];
  });
  const events: PedalMessage[] = [];
  const s = new TesterSession(t, { replyTimeoutMs: 20, onEvent: (m) => events.push(m) });
  const p = await s.readSpectrum(1);
  expect(p.length).toBe(BINS);
  for (let k = 0; k < BINS; k++) expect(p[k]).toBe(k);
  expect(t.sent.length).toBe(Math.ceil(BINS / MAX_SPECTRUM_BINS) + 1);
  expect(seen.get(254)).toBe(2);
  expect(events.length).toBe(Math.ceil(BINS / MAX_SPECTRUM_BINS));
  expect(events.every((e) => e.type === "log" && e.text === "between")).toBe(true);
});

test("readSpectrum gives up after three tries", async () => {
  const t = fakeTransport(() => []);
  const s = new TesterSession(t, { replyTimeoutMs: 5 });
  await expect(s.readSpectrum(0)).rejects.toThrow(LinkError);
  expect(t.sent.length).toBe(3);
});

test("a RESULT error rejects with its name", async () => {
  const t = fakeTransport((msg) => [pedalMsg(CMD.result, [msg[4]!, 2])]);
  const s = new TesterSession(t, { replyTimeoutMs: 20 });
  await expect(s.capture(2)).rejects.toThrow("CAPTURE: busy");
  await expect(s.readSpectrum(0)).rejects.toThrow("SPECTRUM_READ: busy");
});

test("hello returns the boot line; unrelated messages reach onEvent", async () => {
  const boot = "bbtest hothouse seed 1.2-pcm3060 sysclk 480 MHz audio 48000 Hz block 64 build abc1234";
  const t = fakeTransport(() => [pedalMsg(CMD.result, [CMD.watch, 0]), log("other"), log(boot)]);
  const events: PedalMessage[] = [];
  const s = new TesterSession(t, { replyTimeoutMs: 20, onEvent: (m) => events.push(m) });
  expect(await s.hello()).toBe(boot);
  expect(events.map((e) => e.type)).toEqual(["result", "log"]);
});

test("identity rejects another device", async () => {
  const t = fakeTransport(() => [
    Uint8Array.of(0xf0, 0x7e, 0x7f, 0x06, 0x02, 0x7d, 0x17, 0, 1, 0, 0, 0, 0, 0, 0x61, 0xf7),
  ]);
  await expect(new TesterSession(t, { replyTimeoutMs: 20 }).identity()).rejects.toThrow("not bbtest");
});
