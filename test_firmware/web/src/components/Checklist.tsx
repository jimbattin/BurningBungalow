import { CHECK_IDS, CHECK_LABELS, OPTIONAL_CHECKS, type OptionalCheck, type Report, worst } from "../report";
import { GroupBox } from "./GroupBox";
import { VerdictLamp } from "./Lamp";

interface Props {
  report: Report;
  notFitted: Readonly<Record<OptionalCheck, boolean>>;
  onNotFitted: (id: OptionalCheck, on: boolean) => void;
  onReset: () => void;
  onSave: () => void;
}

const isOptional = (id: string): id is OptionalCheck => (OPTIONAL_CHECKS as readonly string[]).includes(id);

/** The sidebar: every check's verdict and detail, the overall verdict, and the report. */
export function Checklist({ report, notFitted, onNotFitted, onReset, onSave }: Props) {
  const overall = worst(CHECK_IDS.map((id) => report.items[id].verdict));
  return (
    <aside class="checklist">
      <GroupBox
        title={
          <>
            <VerdictLamp verdict={overall} />
            Checklist: {overall.toUpperCase()}
          </>
        }
      >
        <ul class="check-list">
          {CHECK_IDS.map((id) => {
            const item = report.items[id];
            return (
              <li key={id} class="check-row" data-verdict={item.verdict}>
                <VerdictLamp verdict={item.verdict} />
                <span class="check-label">{CHECK_LABELS[id]}</span>
                <span class="check-verdict">{item.verdict === "skip" ? "N/A" : item.verdict.toUpperCase()}</span>
                {isOptional(id) && (
                  <label class="check-fitted">
                    <input
                      type="checkbox"
                      checked={notFitted[id]}
                      onChange={(e) => onNotFitted(id, e.currentTarget.checked)}
                    />
                    Not fitted
                  </label>
                )}
                <span class="check-detail">{item.detail}</span>
              </li>
            );
          })}
        </ul>
        <div class="check-actions">
          <button
            type="button"
            class="btn"
            title="Clears every check's readings and confirmations and zeroes the pedal's counters"
            onClick={onReset}
          >
            Reset
          </button>
          <button type="button" class="btn" onClick={onSave}>
            Save report
          </button>
        </div>
      </GroupBox>
    </aside>
  );
}
