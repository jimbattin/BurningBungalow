import { useState } from "preact/hooks";
import type { LoopResult } from "../link/frames";
import { ALL_CHANNELS } from "../link/protocol";
import { loopPassed } from "../report";
import type { State } from "../state";
import { GroupBox } from "./GroupBox";
import { Lamp } from "./Lamp";
import { MidiLog } from "./MidiLog";

interface Props {
  s: State;
  enabled: boolean;
  onChimes: (play: boolean, channel: number) => void;
  onLoop: () => void;
  onHeard: (on: boolean) => void;
  onHideTiming: (on: boolean) => void;
  onClear: () => void;
}

/** The chimes' 19 notes, as Note On and Note Off events. */
const CHIME_EVENTS = 38;
const CHANNELS = Array.from({ length: 16 }, (_, i) => i);

/** MIDI OUT's Westminster Chimes, the OUT → IN loopback test, and the MIDI log. */
export function MidiTab({ s, enabled, onChimes, onLoop, onHeard, onHideTiming, onClear }: Props) {
  const [channel, setChannel] = useState(ALL_CHANNELS);
  const step = s.frame?.chimeStep ?? null;
  return (
    <>
      <div class="midi-top">
        <GroupBox title="MIDI OUT: Westminster Chimes">
          <div class="row">
            <label class="port">
              Channel
              <select value={channel} onChange={(e) => setChannel(Number(e.currentTarget.value))}>
                {CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {c + 1}
                  </option>
                ))}
                <option value={ALL_CHANNELS}>All</option>
              </select>
            </label>
            <button type="button" class="btn" disabled={!enabled} onClick={() => onChimes(true, channel)}>
              Play
            </button>
            <button type="button" class="btn" disabled={!enabled} onClick={() => onChimes(false, channel)}>
              Stop
            </button>
          </div>
          <div class="row">
            <Lamp color={step === null ? null : "green"} />
            <span class="mono">{step === null ? "idle" : `step ${step + 1} / ${CHIME_EVENTS}`}</span>
          </div>
          <label class="check">
            <input type="checkbox" checked={s.midiOutHeard} onChange={(e) => onHeard(e.currentTarget.checked)} />
            Heard the chimes on an external device
          </label>
        </GroupBox>
        <GroupBox title="MIDI OUT → IN loopback">
          <p class="hint">
            Connect MIDI OUT to MIDI IN with a 3.5 mm TRS-TRS cable. Never use a TS (mono) plug: it grounds the ring and
            overloads R23.
          </p>
          <div class="row">
            <button type="button" class="btn" disabled={!enabled || s.loopRunning} onClick={onLoop}>
              {s.loopRunning ? "Running…" : "Run loopback test"}
            </button>
          </div>
          {s.loop && <LoopText r={s.loop} />}
        </GroupBox>
      </div>
      <GroupBox title="MIDI log">
        <MidiLog
          rows={s.midiRows}
          hideTiming={s.hideTiming}
          timingCounts={s.timingCounts}
          onHideTiming={onHideTiming}
          onClear={onClear}
        />
      </GroupBox>
    </>
  );
}

function LoopText({ r }: { r: LoopResult }) {
  const ok = loopPassed(r);
  return (
    <div class="row">
      <Lamp color={ok ? "green" : "red"} />
      <span class="mono">
        {r.received}/{r.sent} bytes
        {r.firstMismatch >= 0 && `, first mismatch at ${r.firstMismatch}: expected ${r.expected}, got ${r.got}`}
        {`, ${(r.elapsedUs / 1000).toFixed(1)} ms`} {ok ? "PASS" : "FAIL"}
      </span>
    </div>
  );
}
