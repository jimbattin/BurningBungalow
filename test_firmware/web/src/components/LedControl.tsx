import { useEffect, useRef, useState } from "preact/hooks";
import { GroupBox } from "./GroupBox";

interface Props {
  /** 0 LED1, 1 LED2. */
  led: number;
  /** The pedal's duty from the last CONTROLS frame. */
  pedalDuty: number | null;
  confirmed: boolean;
  enabled: boolean;
  setLed: (led: number, duty: number) => void;
  onConfirm: (on: boolean) => void;
}

const PRESETS: readonly [string, number][] = [
  ["Off", 0],
  ["25 %", 64],
  ["50 %", 128],
  ["100 %", 255],
];
/** The ramp: 0 → 255 → 0 over 3 s in 30 Hz steps. */
const RAMP_STEPS = 90;
const RAMP_PERIOD_MS = 1000 / 30;

/** An LED's brightness: a slider and presets sent as LED commands (coalesced to 30 Hz), and a host-stepped ramp. */
export function LedControl({ led, pedalDuty, confirmed, enabled, setLed, onConfirm }: Props) {
  const [duty, setDuty] = useState(0);
  const ramp = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const stopRamp = () => {
    clearInterval(ramp.current);
    ramp.current = undefined;
  };
  // Unmount (another tab) ends a running ramp.
  useEffect(() => () => clearInterval(ramp.current), []);
  const set = (d: number) => {
    setDuty(d);
    setLed(led, d);
  };
  const startRamp = () => {
    stopRamp();
    let i = 0;
    ramp.current = setInterval(() => {
      set(Math.round(255 * (1 - Math.abs(1 - (2 * i) / RAMP_STEPS))));
      if (++i > RAMP_STEPS) stopRamp();
    }, RAMP_PERIOD_MS);
  };
  const inputId = `led-${led}`;
  return (
    <GroupBox title={`LED${led + 1}`} class="led">
      <div class="led-slider">
        <label for={inputId}>Duty</label>
        <input
          id={inputId}
          type="range"
          min={0}
          max={255}
          step={1}
          value={duty}
          disabled={!enabled}
          onInput={(e) => {
            stopRamp();
            set(Number(e.currentTarget.value));
          }}
        />
        <output for={inputId}>
          {duty} ({((duty / 255) * 100).toFixed(1)} %)
        </output>
      </div>
      <div class="led-buttons">
        {PRESETS.map(([label, d]) => (
          <button
            key={label}
            type="button"
            class="btn small"
            disabled={!enabled}
            onClick={() => {
              stopRamp();
              set(d);
            }}
          >
            {label}
          </button>
        ))}
        <button type="button" class="btn small" disabled={!enabled} onClick={startRamp}>
          Ramp
        </button>
      </div>
      <p class="hint">software PWM 195.3 Hz, 8-bit · pedal duty {pedalDuty ?? "—"}</p>
      <label class="check">
        <input type="checkbox" checked={confirmed} onChange={(e) => onConfirm(e.currentTarget.checked)} />
        Brightness tracks the slider
      </label>
    </GroupBox>
  );
}
