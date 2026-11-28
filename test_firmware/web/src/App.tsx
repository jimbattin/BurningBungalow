import { useState } from "preact/hooks";
import { AudioTab } from "./components/AudioTab";
import { Checklist } from "./components/Checklist";
import { ControlsTab } from "./components/ControlsTab";
import { LogView, logText } from "./components/LogView";
import { MidiTab } from "./components/MidiTab";
import { StatusLine } from "./components/StatusLine";
import { type NavTab, TabNav } from "./components/TabNav";
import { Toolbar } from "./components/Toolbar";
import { download, fileStamp } from "./format";
import { buildReport, type ReportInput } from "./report";
import type { State } from "./state";
import { useTester } from "./useTester";

type TabId = "controls" | "audio" | "midi" | "log";
const TABS: readonly NavTab<TabId>[] = [
  { id: "controls", label: "Controls" },
  { id: "audio", label: "Audio" },
  { id: "midi", label: "MIDI" },
  { id: "log", label: "Log" },
];

function reportInput(s: State, date: Date): ReportInput {
  const f = s.frame;
  return {
    date,
    firmware: s.boot ? { build: s.boot.build, seed: s.boot.seed } : null,
    fs: f
      ? [
          { presses: f.presses[0]!, releases: f.releases[0]!, edges: f.edges[0]! },
          { presses: f.presses[1]!, releases: f.releases[1]!, edges: f.edges[1]! },
        ]
      : null,
    ledConfirmed: s.ledConfirmed,
    toggles: s.toggles,
    knobs: s.knobs,
    notFitted: s.notFitted,
    midiInSeen: s.midiInSeen,
    midiOutHeard: s.midiOutHeard,
    midiLoop: s.loop,
    audio: s.audio.report,
  };
}

export function App() {
  const { s, link, dispatch, actions } = useTester();
  const [tab, setTab] = useState<TabId>("controls");
  const ready = s.link.linked && s.synced;
  const report = buildReport(reportInput(s, new Date()));

  const saveReport = () => {
    const now = new Date();
    const text = `${JSON.stringify(buildReport(reportInput(s, now)), null, 2)}\n`;
    download(`bbtest-report-${fileStamp(now)}.json`, text, "application/json");
    actions.event("report saved");
  };
  const saveLog = () => download(`bbtest-log-${fileStamp(new Date())}.txt`, `${logText(s.log)}\n`, "text/plain");

  const panel = () => {
    switch (tab) {
      case "controls":
        return (
          <ControlsTab
            frame={s.frame}
            knobs={s.knobs}
            toggles={s.toggles}
            ledConfirmed={s.ledConfirmed}
            enabled={ready}
            onLever={(sw, pos) => dispatch({ type: "lever", sw, pos })}
            setLed={actions.setLed}
            onLedConfirm={(led, on) => dispatch({ type: "ledConfirmed", led, on })}
          />
        );
      case "audio":
        return <AudioTab audio={s.audio} enabled={ready} onRun={actions.runAudio} />;
      case "midi":
        return (
          <MidiTab
            s={s}
            enabled={ready}
            onChimes={actions.chimes}
            onLoop={actions.runLoop}
            onHeard={(on) => dispatch({ type: "midiOutHeard", on })}
            onHideTiming={(on) => dispatch({ type: "hideTiming", on })}
            onClear={() => dispatch({ type: "clearMidi" })}
          />
        );
      case "log":
        return (
          <>
            <div class="row">
              <button type="button" class="btn" disabled={s.log.length === 0} onClick={saveLog}>
                Save log
              </button>
            </div>
            <LogView lines={s.log} />
          </>
        );
    }
  };

  const syncText = s.link.linked && !s.synced ? (s.syncError ? `sync: ${s.syncError}` : "syncing…") : null;
  return (
    <main class="window">
      <header class="titlebar">
        <h1>BurningBungalow Test</h1>
      </header>
      <Toolbar
        link={s.link}
        identity={s.identity}
        boot={s.boot}
        onInput={(id) => link.selectInput(id)}
        onOutput={(id) => link.selectOutput(id)}
      />
      <div class="window-body">
        <Checklist
          report={report}
          notFitted={s.notFitted}
          onNotFitted={(id, on) => dispatch({ type: "notFitted", id, on })}
          onReset={actions.resetChecks}
          onSave={saveReport}
        />
        <div class="workspace">
          <TabNav tabs={TABS} active={tab} onSelect={setTab} />
          <div class="tabpanel" role="tabpanel" id="tabpanel" aria-labelledby={`tab-${tab}`}>
            {panel()}
          </div>
        </div>
      </div>
      <StatusLine text={syncText ?? s.status.text} error={syncText ? s.syncError !== null : s.status.error} />
    </main>
  );
}
