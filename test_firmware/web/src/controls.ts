// The panel checks: toggle decoding and the operator's lever confirmations, knob travel, footswitch counts.

export type ToggleRead = "up" | "middle" | "down" | "fault";
export type LeverPosition = "up" | "middle" | "down";
export const LEVER_POSITIONS: readonly LeverPosition[] = ["up", "middle", "down"];

/**
 * A toggle's pin bits (bit 0 up pin low, bit 1 down pin low) as ../ducky's Board::Toggle decodes them on a HotHouse:
 * up pin grounded = up, down pin grounded = down, neither = middle; both grounded is a fault.
 */
export function decodeToggle(bits: number): ToggleRead {
  return (["middle", "up", "down", "fault"] as const)[bits & 3]!;
}

/** A raw ADC value (0-65535) in percent. */
export const pct = (raw: number): number => (raw / 65535) * 100;

/** The travel a knob or the expression pedal has been seen to cover, in percent; null before any frame. */
export interface KnobTrack {
  min: number;
  max: number;
}

export function trackKnob(t: KnobTrack | null, minRaw: number, maxRaw: number): KnobTrack {
  const lo = pct(minRaw);
  const hi = pct(maxRaw);
  return t === null ? { min: lo, max: hi } : { min: Math.min(t.min, lo), max: Math.max(t.max, hi) };
}

/** A knob passes once it has reached both ends (<= 1 %, >= 99 %); EXP once heel <= 2 % and toe >= 95 %. */
export function knobVerdict(t: KnobTrack | null, exp: boolean): { verdict: "pass" | "untested"; detail: string } {
  if (t === null) return { verdict: "untested", detail: "no reading yet" };
  const [lo, hi] = exp ? [2, 95] : [1, 99];
  const detail = `seen ${t.min.toFixed(1)}–${t.max.toFixed(1)} %`;
  if (t.min <= lo && t.max >= hi) return { verdict: "pass", detail };
  const need = [t.min > lo ? `down to ≤ ${lo} %` : "", t.max < hi ? `up to ≥ ${hi} %` : ""].filter(Boolean);
  return { verdict: "untested", detail: `${detail}; turn ${need.join(" and ")}` };
}

export interface FsCounts {
  presses: number;
  releases: number;
  edges: number;
}

/** Passes after a press and a release; extraEdges are the raw level changes beyond them (contact bounce). */
export function fsVerdict(c: FsCounts): { verdict: "pass" | "untested"; detail: string; extraEdges: number } {
  const extraEdges = Math.max(0, c.edges - c.presses - c.releases);
  const detail = `${c.presses} press(es), ${c.releases} release(s), ${extraEdges} extra edge(s)`;
  return { verdict: c.presses >= 1 && c.releases >= 1 ? "pass" : "untested", detail, extraEdges };
}

/** What the decode read when the operator confirmed each lever position. */
export type ToggleRecord = Partial<Record<LeverPosition, ToggleRead>>;

/** sw: 1-3. Pass when all three positions read as confirmed; any mismatch fails. */
export function toggleCheck(sw: number, rec: ToggleRecord): { verdict: "pass" | "fail" | "untested"; detail: string } {
  const mismatches = LEVER_POSITIONS.filter((p) => rec[p] !== undefined && rec[p] !== p);
  if (mismatches.length > 0) {
    const parts = mismatches.map((p) => `SW${sw}: lever ${p.toUpperCase()} read as ${rec[p]!.toUpperCase()}`);
    const swapped = rec.up === "down" || rec.down === "up";
    return {
      verdict: "fail",
      detail: parts.join("; ") + (swapped ? " (UP and DOWN pins swapped against the HotHouse convention)" : ""),
    };
  }
  const done = LEVER_POSITIONS.filter((p) => rec[p] !== undefined);
  if (done.length === 3) return { verdict: "pass", detail: "up, middle and down read correctly" };
  const left = LEVER_POSITIONS.filter((p) => rec[p] === undefined).map((p) => p.toUpperCase());
  return { verdict: "untested", detail: `confirm ${left.join(", ")}` };
}
