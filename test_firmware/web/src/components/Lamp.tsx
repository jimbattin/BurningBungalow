import type { Verdict } from "../report";

export type LampColor = "green" | "amber" | "red";

const VERDICT_COLOR: Readonly<Record<Verdict, LampColor | null>> = {
  pass: "green",
  warn: "amber",
  fail: "red",
  untested: null,
  skip: null,
};

/** A status lamp, off when color is null. Decorative: the caller states its meaning in text. */
export function Lamp({ color }: { color: LampColor | null }) {
  return <span class="lamp" data-color={color ?? undefined} aria-hidden="true" />;
}

/** A verdict's (or an audio grade's) lamp: pass green, warn amber, fail red, untested and skip off. */
export function VerdictLamp({ verdict }: { verdict: Verdict }) {
  return <Lamp color={VERDICT_COLOR[verdict]} />;
}
