import { useMemo } from "preact/hooks";
import { dbfs, fBin, type Spur } from "../analysis/audio";
import { fmtHz } from "../format";

interface Props {
  /** The selected condition's power spectrum (2049 bins). */
  spec: Float32Array;
  /** IDLE's, drawn dimmed underneath; null when the selection is IDLE. */
  idle: Float32Array | null;
  spurs: readonly Spur[];
}

const W = 800;
const H = 340;
const L = 44;
const R = 10;
const T = 10;
const B = 26;
const F_LO = 20;
const F_HI = 24000;
const DB_LO = -160;
const DB_HI = 0;
/** Labelled spur markers at most (the loudest). */
const MAX_MARKERS = 12;

const x = (f: number): number => L + ((W - L - R) * Math.log10(f / F_LO)) / Math.log10(F_HI / F_LO);
const y = (db: number): number => T + ((H - T - B) * (DB_HI - Math.min(DB_HI, Math.max(DB_LO, db)))) / (DB_HI - DB_LO);

const F_GRID = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
const DB_GRID = [0, -20, -40, -60, -80, -100, -120, -140, -160];
const fLabel = (f: number): string => (f >= 1000 ? `${f / 1000}k` : String(f));

/** A bin's power as a plot y; −∞ (an empty bin) sits on the floor. */
const binY = (p: number): number => y(p > 0 ? dbfs(p) : DB_LO);

function path(p: Float32Array): string {
  let d = "";
  for (let k = 1; k < p.length; k++) {
    const f = fBin(k);
    if (f < F_LO) continue;
    d += `${d ? "L" : "M"}${x(f).toFixed(1)} ${binY(p[k]!).toFixed(1)}`;
  }
  return d;
}

/** A power spectrum in dBFS on a log-frequency axis, IDLE underneath, the detected spurs marked and labelled. */
export function SpectrumPlot({ spec, idle, spurs }: Props) {
  const main = useMemo(() => path(spec), [spec]);
  const under = useMemo(() => (idle ? path(idle) : ""), [idle]);
  const marks = [...spurs].sort((a, b) => b.dbfs - a.dbfs).slice(0, MAX_MARKERS);
  return (
    <svg class="spectrum" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Power spectrum">
      <rect class="spectrum-bg" x={L} y={T} width={W - L - R} height={H - T - B} />
      {F_GRID.map((f) => (
        <g key={f}>
          <line class="spectrum-grid" x1={x(f)} x2={x(f)} y1={T} y2={H - B} />
          <text class="spectrum-label" x={x(f)} y={H - B + 14} text-anchor="middle">
            {fLabel(f)}
          </text>
        </g>
      ))}
      {DB_GRID.map((db) => (
        <g key={db}>
          <line class="spectrum-grid" x1={L} x2={W - R} y1={y(db)} y2={y(db)} />
          <text class="spectrum-label" x={L - 4} y={y(db) + 4} text-anchor="end">
            {db}
          </text>
        </g>
      ))}
      {under && <path class="spectrum-idle" d={under} />}
      <path class="spectrum-line" d={main} />
      {marks.map((s) => {
        const sx = x(Math.max(F_LO, s.freq));
        const sy = y(s.dbfs);
        const text = `${fmtHz(s.freq)} ${s.labels.join(", ")}`;
        const right = sx > W * 0.7;
        return (
          <g key={`${s.channel}-${s.bin}`} class="spectrum-spur">
            <path d={`M${sx} ${sy - 3}l-4 -7h8z`} />
            <text x={right ? sx - 6 : sx + 6} y={sy - 6} text-anchor={right ? "end" : "start"}>
              {text}
            </text>
          </g>
        );
      })}
      <text class="spectrum-label" x={L + 4} y={T + 12}>
        dBFS
      </text>
    </svg>
  );
}
