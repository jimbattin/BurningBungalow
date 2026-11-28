import { type KnobTrack, pct } from "../controls";

interface Props {
  /** Unique on the page: the body gradient's id. */
  id: string;
  name: string;
  /** The latest reading, 0-65535; null before the first frame. */
  raw: number | null;
  /** The current 20 ms window's extremes. */
  min: number;
  max: number;
  /** The travel seen since the last reset, in percent. */
  track: KnobTrack | null;
}

const C = 60;
const SWEEP = 270;
const START = -135;
const R_BODY = 33;
const R_ARC = 39;
const R_SEEN = 43.5;
const R_TICK_IN = 46;
const R_TICK_OUT = 50;
const R_LABEL = 55.5;

/** The point at radius r and angle a (degrees clockwise from 12 o'clock). */
const at = (r: number, a: number): [number, number] => {
  const rad = (a * Math.PI) / 180;
  return [C + r * Math.sin(rad), C - r * Math.cos(rad)];
};
/** The knob's angle for a fraction 0-1 of its travel. */
const angle = (f: number): number => START + SWEEP * Math.min(1, Math.max(0, f));

function arc(r: number, a0: number, a1: number): string {
  const [x0, y0] = at(r, a0);
  const [x1, y1] = at(r, a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

const TICKS = Array.from({ length: 11 }, (_, i) => i);
const KNURLS = Array.from({ length: 36 }, (_, i) => i * 10);

/** A skeuomorphic pot: scale 0-10 over 270°, a knurled body, the pointer, the value arc and the travel seen. */
export function Knob({ id, name, raw, min, max, track }: Props) {
  const f = raw === null ? 0 : raw / 65535;
  const a = angle(f);
  const [px0, py0] = at(10, a);
  const [px1, py1] = at(R_BODY - 4, a);
  const gradient = `knob-body-${id}`;
  return (
    <figure class="knob" data-idle={raw === null}>
      <svg
        viewBox="0 0 120 120"
        role="img"
        aria-label={`${name}: ${raw === null ? "no reading" : `${pct(raw).toFixed(1)} %`}`}
      >
        <defs>
          <radialGradient id={gradient} cx="40%" cy="35%" r="70%">
            <stop offset="0" stop-color="#4a5562" />
            <stop offset="0.55" stop-color="#262e37" />
            <stop offset="1" stop-color="#0d1116" />
          </radialGradient>
        </defs>
        {TICKS.map((i) => {
          const ta = angle(i / 10);
          const [x0, y0] = at(R_TICK_IN, ta);
          const [x1, y1] = at(R_TICK_OUT, ta);
          const [lx, ly] = at(R_LABEL, ta);
          return (
            <g key={i}>
              <line class="knob-tick" x1={x0} y1={y0} x2={x1} y2={y1} />
              <text class="knob-scale" x={lx} y={ly} text-anchor="middle" dominant-baseline="central">
                {i}
              </text>
            </g>
          );
        })}
        <path class="knob-track" d={arc(R_ARC, START, START + SWEEP)} />
        {track && <path class="knob-seen" d={arc(R_SEEN, angle(track.min / 100), angle(track.max / 100) + 0.01)} />}
        {raw !== null && f > 0 && <path class="knob-value" d={arc(R_ARC, START, a)} />}
        <circle cx={C} cy={C} r={R_BODY} fill={`url(#${gradient})`} class="knob-body" />
        {KNURLS.map((k) => {
          const [x0, y0] = at(R_BODY - 3, k);
          const [x1, y1] = at(R_BODY, k);
          return <line key={k} class="knob-knurl" x1={x0} y1={y0} x2={x1} y2={y1} />;
        })}
        <circle cx={C} cy={C} r={R_BODY - 3.5} class="knob-cap" />
        {raw !== null && <line class="knob-pointer" x1={px0} y1={py0} x2={px1} y2={py1} />}
      </svg>
      <figcaption>
        <span class="knob-name">{name}</span>
        <span>raw {raw ?? "—"}</span>
        <span>{raw === null ? "— %" : `${pct(raw).toFixed(1)} %`}</span>
        <span title="Half the current 20 ms window's spread">
          ±{raw === null ? "—" : ((max - min) / 2).toFixed(0)} LSB
        </span>
      </figcaption>
    </figure>
  );
}
