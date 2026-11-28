import { decodeToggle, LEVER_POSITIONS, type LeverPosition, type ToggleRecord } from "../controls";

interface Props {
  /** 1-3. */
  sw: number;
  /** The pin bits (bit 0 up pin low, bit 1 down pin low); null before the first frame. */
  bits: number | null;
  record: ToggleRecord;
  onLever: (pos: LeverPosition) => void;
}

/** The lever's tip for each decoded position, seen from the front; middle points at the viewer. */
const TIP: Record<LeverPosition, [number, number]> = { up: [40, 14], middle: [40, 50], down: [40, 86] };

/** A three-position toggle: the lever as decoded, its two pins, and the operator's per-position confirmation. */
export function ToggleSwitch({ sw, bits, record, onLever }: Props) {
  const read = bits === null ? null : decodeToggle(bits);
  const lever = read === null || read === "fault" ? null : read;
  const pin = (bit: number) => (bits === null ? "—" : bits & bit ? "LOW" : "HIGH");
  return (
    <figure class="toggle">
      <svg viewBox="0 0 80 100" role="img" aria-label={`SW${sw}: ${read ?? "no reading"}`}>
        <rect class="toggle-plate" x="8" y="4" width="64" height="92" rx="4" />
        <text class="toggle-mark" x="66" y="16" text-anchor="end">
          UP
        </text>
        <text class="toggle-mark" x="66" y="92" text-anchor="end">
          DN
        </text>
        <circle class="toggle-nut" cx="40" cy="50" r="17" />
        <circle class="toggle-bush" cx="40" cy="50" r="10" />
        {lever && lever !== "middle" && (
          <line class="toggle-lever" x1="40" y1="50" x2={TIP[lever][0]} y2={TIP[lever][1]} />
        )}
        {lever && <circle class="toggle-tip" cx={TIP[lever][0]} cy={TIP[lever][1]} r={lever === "middle" ? 7 : 6} />}
        {read === "fault" && (
          <text class="toggle-fault" x="40" y="54" text-anchor="middle">
            FAULT
          </text>
        )}
      </svg>
      <figcaption>
        <span class="knob-name">SW{sw}</span>
        <span>UP pin {pin(1)}</span>
        <span>DOWN pin {pin(2)}</span>
        <span class="toggle-read" data-fault={read === "fault"}>
          {read === null ? "—" : read.toUpperCase()}
        </span>
      </figcaption>
      <div class="toggle-buttons">
        {LEVER_POSITIONS.map((p) => {
          const got = record[p];
          return (
            <button key={p} type="button" class="btn small" disabled={read === null} onClick={() => onLever(p)}>
              Lever is {p.toUpperCase()}
              <span class="toggle-mark-result" data-ok={got === undefined ? undefined : got === p}>
                {got === undefined ? "" : got === p ? "✓" : "✗"}
              </span>
            </button>
          );
        })}
      </div>
    </figure>
  );
}
