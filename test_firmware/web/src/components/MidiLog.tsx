import { useLayoutEffect, useRef } from "preact/hooks";
import { fixed } from "../format";
import type { MidiRow } from "../state";

interface Props {
  rows: readonly MidiRow[];
  hideTiming: boolean;
  timingCounts: Readonly<Record<string, number>>;
  onHideTiming: (on: boolean) => void;
  onClear: () => void;
}

/** MIDI IN as the pedal received it and MIDI OUT as it sent it, newest last; Clock and Active Sensing as counts. */
export function MidiLog({ rows, hideTiming, timingCounts, onHideTiming, onClear }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const last = rows[rows.length - 1]?.id;
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs after each new row to keep the end in view
  useLayoutEffect(() => {
    const el = box.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [last]);
  const counts = Object.entries(timingCounts);
  return (
    <>
      <div class="row">
        <label class="check">
          <input type="checkbox" checked={hideTiming} onChange={(e) => onHideTiming(e.currentTarget.checked)} />
          Hide clock/active sensing
        </label>
        <button type="button" class="btn small" onClick={onClear}>
          Clear
        </button>
        <span class="dim">
          {rows.length} row(s)
          {counts.length > 0 && ` · hidden: ${counts.map(([k, n]) => `${k} ×${n}`).join(", ")}`}
        </span>
      </div>
      <div
        ref={box}
        class="midi-log"
        role="log"
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 4;
        }}
      >
        {rows.length === 0 ? (
          <p class="tab-empty">No MIDI yet.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">Time (s)</th>
                <th scope="col">Dir</th>
                <th scope="col">Bytes</th>
                <th scope="col">Message</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} data-dir={r.dir}>
                  <td>{fixed(r.tMs / 1000, 3)}</td>
                  <td>{r.dir}</td>
                  <td>{r.hex}</td>
                  <td>{r.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
