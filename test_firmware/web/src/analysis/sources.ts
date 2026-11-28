// The likely sources of a spur at a frequency (docs/AUDIO_TEST.md "Source annotation"): every family harmonic within
// TOLERANCE_HZ (1.5 bins).

export const TOLERANCE_HZ = 17.6;
const NYQUIST = 24000;

interface Family {
  name: string;
  base: number;
  maxN: number;
}

const FAMILIES: readonly Family[] = [
  { name: "mains 50 Hz", base: 50, maxN: 20 },
  { name: "mains 60 Hz", base: 60, maxN: 20 },
  { name: "USB SOF 1 kHz", base: 1000, maxN: 24 },
  { name: "audio block 750 Hz", base: 750, maxN: 32 },
  { name: "LED PWM 195.3125 Hz", base: 195.3125, maxN: 100 },
  { name: "MIDI byte rate 3125 Hz", base: 3125, maxN: 7 },
  // MIDI_TX's flood: 3-byte messages back to back, 30 bits each at 31250 baud.
  { name: "MIDI flood 1041.7 Hz", base: 31250 / 30, maxN: 23 },
];

/** The MIDI bit rate's harmonics n = 1-5 folded into 0-24 kHz by the 48 kHz sampling: |31250 n - 48000 round(.)|. */
export const MIDI_BIT_ALIASES: readonly { n: number; freq: number }[] = [1, 2, 3, 4, 5].map((n) => ({
  n,
  freq: Math.abs(31250 * n - 48000 * Math.round((31250 * n) / 48000)),
}));

/** Every label of a source within TOLERANCE_HZ of freq, e.g. "mains 50 Hz ×6"; empty when none matches. */
export function sourceLabels(freq: number): string[] {
  const out: string[] = [];
  for (const f of FAMILIES) {
    const n = Math.round(freq / f.base);
    if (n >= 1 && n <= f.maxN && n * f.base <= NYQUIST && Math.abs(freq - n * f.base) <= TOLERANCE_HZ)
      out.push(`${f.name} ×${n}`);
  }
  for (const a of MIDI_BIT_ALIASES)
    if (Math.abs(freq - a.freq) <= TOLERANCE_HZ) out.push(`MIDI bit rate 31.25 kHz ×${a.n} alias`);
  return out;
}
