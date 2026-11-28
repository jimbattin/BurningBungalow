import { fsVerdict } from "../controls";
import type { ControlsFrame } from "../link/frames";
import { GroupBox } from "./GroupBox";
import { Lamp } from "./Lamp";

interface Props {
  /** 0 FS1, 1 FS2. */
  fs: number;
  frame: ControlsFrame | null;
}

/** A footswitch: lit while down (debounced), with its press, release and bounce counts since the last reset. */
export function Footswitch({ fs, frame }: Props) {
  const down = frame !== null && (frame.fsDown & (1 << fs)) !== 0;
  const counts = frame && {
    presses: frame.presses[fs]!,
    releases: frame.releases[fs]!,
    edges: frame.edges[fs]!,
  };
  const extra = counts ? fsVerdict(counts).extraEdges : null;
  return (
    <GroupBox title={`FS${fs + 1}`} class="fs">
      <div class="fs-state">
        <Lamp color={down ? "green" : null} />
        <span>{frame === null ? "—" : down ? "DOWN" : "UP"}</span>
      </div>
      <dl class="readout">
        <dt>Presses</dt>
        <dd>{counts?.presses ?? "—"}</dd>
        <dt>Releases</dt>
        <dd>{counts?.releases ?? "—"}</dd>
        <dt title="Raw level changes beyond the presses and releases: contact bounce">Extra edges</dt>
        <dd>{extra ?? "—"}</dd>
      </dl>
    </GroupBox>
  );
}
