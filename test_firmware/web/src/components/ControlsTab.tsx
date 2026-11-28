import { ADC_NAMES } from "../analysis/audio";
import type { KnobTrack, LeverPosition, ToggleRecord } from "../controls";
import type { ControlsFrame } from "../link/frames";
import { Footswitch } from "./Footswitch";
import { GroupBox } from "./GroupBox";
import { Knob } from "./Knob";
import { LedControl } from "./LedControl";
import { ToggleSwitch } from "./ToggleSwitch";

interface Props {
  frame: ControlsFrame | null;
  knobs: readonly (KnobTrack | null)[];
  toggles: readonly ToggleRecord[];
  ledConfirmed: readonly boolean[];
  enabled: boolean;
  onLever: (sw: number, pos: LeverPosition) => void;
  setLed: (led: number, duty: number) => void;
  onLedConfirm: (led: number, on: boolean) => void;
}

/** Knobs 1-6, three to a row as on the pedal. */
const KNOBS = [0, 1, 2, 3, 4, 5];

/** The panel: the six knobs as the pedal lays them out, EXP, the toggles, the footswitches and the LEDs. */
export function ControlsTab(p: Props) {
  const { frame } = p;
  const knob = (i: number) => (
    <Knob
      key={i}
      id={String(i)}
      name={ADC_NAMES[i]!}
      raw={frame ? frame.adc[i]! : null}
      min={frame ? frame.adcMin[i]! : 0}
      max={frame ? frame.adcMax[i]! : 0}
      track={p.knobs[i] ?? null}
    />
  );
  return (
    <>
      <div class="controls-top">
        <GroupBox title="Knobs" class="knobs">
          <div class="knob-grid">{KNOBS.map(knob)}</div>
          <p class="hint">Turn each knob fully both ways; the dim arc shows the travel seen.</p>
        </GroupBox>
        <GroupBox title="Expression" class="knobs">
          <div class="knob-exp">{knob(6)}</div>
          <p class="hint">Reads about 4 % with no plug. Rock the pedal heel to toe.</p>
        </GroupBox>
      </div>
      <GroupBox title="Toggles" class="toggles">
        <div class="toggle-row">
          {[0, 1, 2].map((t) => (
            <ToggleSwitch
              key={t}
              sw={t + 1}
              bits={frame ? frame.togglePins[t]! : null}
              record={p.toggles[t] ?? {}}
              onLever={(pos) => p.onLever(t, pos)}
            />
          ))}
        </div>
        <p class="hint">Set each lever, then press the button naming the position it is in.</p>
      </GroupBox>
      <div class="controls-bottom">
        <Footswitch fs={0} frame={frame} />
        <Footswitch fs={1} frame={frame} />
        {[0, 1].map((l) => (
          <LedControl
            key={l}
            led={l}
            pedalDuty={frame ? frame.ledDuty[l]! : null}
            confirmed={p.ledConfirmed[l] ?? false}
            enabled={p.enabled}
            setLed={p.setLed}
            onConfirm={(on) => p.onLedConfirm(l, on)}
          />
        ))}
      </div>
    </>
  );
}
