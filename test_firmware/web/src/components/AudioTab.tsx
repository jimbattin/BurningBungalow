import { useState } from "preact/hooks";
import type { AudioReport, Metric, Spur } from "../analysis/audio";
import { fixed, fmtHz, signedDb } from "../format";
import { CONDITION, CONDITION_NAMES, type ConditionName } from "../link/protocol";
import type { AudioRun, StepState } from "../state";
import { GroupBox } from "./GroupBox";
import { Lamp, type LampColor, VerdictLamp } from "./Lamp";
import { SpectrumPlot } from "./SpectrumPlot";

interface Props {
  audio: AudioRun;
  enabled: boolean;
  onRun: () => void;
}

const STEP: Record<StepState, [LampColor | null, string]> = {
  pending: [null, "waiting"],
  capturing: ["amber", "capturing…"],
  reading: ["amber", "reading spectra…"],
  done: ["green", "done"],
  failed: ["red", "failed"],
};

/** The stereo loopback and interference test: six captures, the metrics, the spurs and the spectra. */
export function AudioTab({ audio, enabled, onRun }: Props) {
  const [condition, setCondition] = useState<number>(CONDITION.idle);
  const [channel, setChannel] = useState<0 | 1>(0);
  const capture = audio.captures.find((c) => c.done.condition === condition);
  const idle = audio.captures.find((c) => c.done.condition === CONDITION.idle);
  const r = audio.report;
  return (
    <>
      <GroupBox title="Setup">
        <ul class="steps">
          <li>Patch OUT L → IN L and OUT R → IN R with a stereo 1/4" TRS cable (or two mono cables).</li>
          <li>Connect the 9 V supply: the analogue stages run from it.</li>
          <li>Leave the MIDI jacks empty, except for the optional 3.5 mm MIDI OUT → IN loop cable.</li>
          <li>The test takes about 30 s; the knob readings pause meanwhile.</li>
        </ul>
        <div class="row">
          <button type="button" class="btn" disabled={!enabled || audio.running} onClick={onRun}>
            {audio.running ? "Running…" : "Run audio test"}
          </button>
          {audio.error && <span class="error-text">{audio.error}</span>}
        </div>
        <ol class="progress">
          {CONDITION_NAMES.map((name, i) => {
            const [color, text] = STEP[audio.steps[i] ?? "pending"];
            return (
              <li key={name}>
                <Lamp color={color} />
                <span class="mono">{name}</span>
                <span class="dim">{text}</span>
              </li>
            );
          })}
        </ol>
      </GroupBox>
      {r && <Metrics r={r} />}
      {r && <Interference r={r} />}
      <GroupBox title="Spectrum">
        <div class="row">
          <label class="port">
            Condition
            <select value={condition} onChange={(e) => setCondition(Number(e.currentTarget.value))}>
              {CONDITION_NAMES.map((name, i) => (
                <option key={name} value={i} disabled={!audio.captures.some((c) => c.done.condition === i)}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label class="port">
            Channel
            <select value={channel} onChange={(e) => setChannel(e.currentTarget.value === "1" ? 1 : 0)}>
              <option value={0}>L</option>
              <option value={1}>R</option>
            </select>
          </label>
          {capture && condition !== CONDITION.idle && idle && <span class="dim">IDLE dimmed underneath</span>}
        </div>
        {capture ? (
          <SpectrumPlot
            spec={capture.spec[channel]}
            idle={condition !== CONDITION.idle && idle ? idle.spec[channel] : null}
            spurs={plotSpurs(r, condition, channel)}
          />
        ) : (
          <p class="tab-empty">No capture of {CONDITION_NAMES[condition]} yet.</p>
        )}
      </GroupBox>
    </>
  );
}

function plotSpurs(r: AudioReport | null, condition: number, channel: 0 | 1): Spur[] {
  if (!r) return [];
  const ch = channel === 0 ? "L" : "R";
  const name = CONDITION_NAMES[condition];
  const all =
    condition === CONDITION.idle ? r.idle.spurs : (r.interference.find((i) => i.condition === name)?.spurs ?? []);
  return all.filter((s) => s.channel === ch);
}

function MetricCell({ m, text }: { m: Metric; text: string }) {
  return (
    <td>
      <VerdictLamp verdict={m.verdict} />
      <span class="mono">{text}</span>
    </td>
  );
}

const spurText = (s: Spur): string =>
  `${s.channel} ${fmtHz(s.freq)} ${fixed(s.dbfs, 1)} dBFS (${signedDb(s.riseDb)}) ${s.labels.join(", ")}`;

/** Spurs shown before the rest fold away. */
const SPURS_SHOWN = 8;

/** The spurs, loudest first; past SPURS_SHOWN the rest behind a disclosure. */
function SpurList({ spurs }: { spurs: readonly Spur[] }) {
  if (spurs.length === 0) return null;
  const sorted = [...spurs].sort((a, b) => b.dbfs - a.dbfs);
  const item = (s: Spur) => <li key={`${s.channel}-${s.bin}`}>{spurText(s)}</li>;
  return (
    <>
      <ul class="spurs">{sorted.slice(0, SPURS_SHOWN).map(item)}</ul>
      {sorted.length > SPURS_SHOWN && (
        <details class="spurs-more">
          <summary>{sorted.length - SPURS_SHOWN} more</summary>
          <ul class="spurs">{sorted.slice(SPURS_SHOWN).map(item)}</ul>
        </details>
      )}
    </>
  );
}

function Metrics({ r }: { r: AudioReport }) {
  const [tl, tr] = r.tone;
  const notes = r.tone.flatMap((t) => t.notes.map((n) => `${t.channel}: ${n}`));
  return (
    <GroupBox title="Loopback">
      <table class="metrics">
        <thead>
          <tr>
            <th scope="col">Metric</th>
            <th scope="col">L</th>
            <th scope="col">R</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Level</th>
            <td class="mono">{fixed(tl.levelDbfs, 2)} dBFS</td>
            <td class="mono">{fixed(tr.levelDbfs, 2)} dBFS</td>
          </tr>
          <tr>
            <th scope="row">Gain</th>
            <MetricCell m={tl.gain} text={signedDb(tl.gain.value)} />
            <MetricCell m={tr.gain} text={signedDb(tr.gain.value)} />
          </tr>
          <tr>
            <th scope="row">THD+N</th>
            <MetricCell m={tl.thdn} text={`${fixed(tl.thdn.value, 1)} dB`} />
            <MetricCell m={tr.thdn} text={`${fixed(tr.thdn.value, 1)} dB`} />
          </tr>
          <tr>
            <th scope="row">THD</th>
            <td class="mono">{fixed(tl.thdDb, 1)} dB</td>
            <td class="mono">{fixed(tr.thdDb, 1)} dB</td>
          </tr>
          <tr>
            <th scope="row" title="The undriven channel's tone level against the driven channel's">
              Crosstalk
            </th>
            <MetricCell m={tl.crosstalk} text={`${fixed(tl.crosstalk.value, 1)} dB`} />
            <MetricCell m={tr.crosstalk} text={`${fixed(tr.crosstalk.value, 1)} dB`} />
          </tr>
          <tr>
            <th scope="row">Noise (IDLE)</th>
            <MetricCell m={r.idle.noise[0]} text={`${fixed(r.idle.noise[0].value, 1)} dBFS`} />
            <MetricCell m={r.idle.noise[1]} text={`${fixed(r.idle.noise[1].value, 1)} dBFS`} />
          </tr>
          <tr>
            <th scope="row">DC (IDLE)</th>
            <MetricCell m={r.idle.dc[0]} text={fixed(r.idle.dc[0].value, 4)} />
            <MetricCell m={r.idle.dc[1]} text={fixed(r.idle.dc[1].value, 4)} />
          </tr>
          <tr>
            <th scope="row">L/R gain mismatch</th>
            <MetricCell m={r.gainMismatch} text={`${fixed(r.gainMismatch.value, 2)} dB`} />
            <td />
          </tr>
        </tbody>
      </table>
      {notes.length > 0 && (
        <ul class="notes">
          {notes.map((n) => (
            <li key={n} class="error-text">
              {n}
            </li>
          ))}
        </ul>
      )}
      <div class="spur-head">
        <VerdictLamp verdict={r.idle.spurVerdict} />
        IDLE spurs (≥ 10 dB over the local median): {r.idle.spurs.length || "none"}
      </div>
      <SpurList spurs={r.idle.spurs} />
    </GroupBox>
  );
}

/** Interference results already explained on the first board (docs/AUDIO_TEST.md "MIDI_TX noise"), shown when the
 *  condition does not pass. */
const KNOWN: Partial<Record<ConditionName, string>> = {
  MIDI_TX:
    "Known on the first board: the MIDI OUT loop current is drawn from 3V3_A. Even a saturated stream should be " +
    "inaudible through a guitar cabinet (about +3 dB A-weighted, at 5–16 kHz). Feeding R23 from +3V3D removed it on " +
    "the bench but brought noise of its own, so it is not a confirmed fix. See test_firmware/docs/AUDIO_TEST.md.",
};

function Interference({ r }: { r: AudioReport }) {
  return (
    <GroupBox title="Interference (against IDLE)">
      <table class="metrics interference">
        <thead>
          <tr>
            <th scope="col">Condition</th>
            <th scope="col">Noise L (Δ)</th>
            <th scope="col">Noise R (Δ)</th>
            <th scope="col">Spurs and ADC jitter</th>
          </tr>
        </thead>
        <tbody>
          {r.interference.map((c) => (
            <tr key={c.condition}>
              <th scope="row">
                <VerdictLamp verdict={c.verdict} />
                <span class="mono">{c.condition}</span>
              </th>
              {([0, 1] as const).map((ch) => (
                <MetricCell
                  key={ch}
                  m={c.noiseDelta[ch]}
                  text={`${fixed(c.noiseDbfs[ch], 1)} (${signedDb(c.noiseDelta[ch].value)})`}
                />
              ))}
              <td class="spur-cell">
                <div>
                  <VerdictLamp verdict={c.spurVerdict} />
                  {c.spurs.length === 0 ? "no spurs" : `${c.spurs.length} spur(s)`}
                </div>
                <SpurList spurs={c.spurs} />
                {c.adcJitter.map((j) => (
                  <div key={j} class="warn-text">
                    ADC jitter: {j}
                  </div>
                ))}
                {c.verdict !== "pass" && KNOWN[c.condition] && <p class="hint">{KNOWN[c.condition]}</p>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </GroupBox>
  );
}
