import type { IdentityMessage } from "../link/protocol";
import { type LinkSnapshot, NO_RESPONSE, type PortInfo } from "../midi";
import type { BootInfo } from "../state";
import { Lamp } from "./Lamp";

interface Props {
  link: LinkSnapshot;
  identity: IdentityMessage | null;
  boot: BootInfo | null;
  onInput: (id: string) => void;
  onOutput: (id: string) => void;
}

/** The strip under the title bar: the MIDI link and its ports, then the Seed and the firmware build. */
export function Toolbar({ link, identity, boot, onInput, onOutput }: Props) {
  const build = boot?.build ?? identity?.build;
  return (
    <div class="toolbar" role="toolbar" aria-label="Link">
      <Lamp color={link.linked ? "green" : link.status === NO_RESPONSE ? "amber" : null} />
      <span class="link-status" role="status">
        {link.status}
      </span>
      <PortSelect label="In" ports={link.inputs} value={link.inputId} onSelect={onInput} />
      <PortSelect label="Out" ports={link.outputs} value={link.outputId} onSelect={onOutput} />
      <span class="toolbar-sep" aria-hidden="true" />
      <span class="toolbar-build">
        {boot ? `seed ${boot.seed} · ${boot.sysclkMhz} MHz · ${boot.audioHz} Hz/${boot.block} · ` : ""}
        {build ? `build ${build}` : ""}
      </span>
    </div>
  );
}

interface PortSelectProps {
  label: string;
  ports: PortInfo[];
  value: string;
  onSelect: (id: string) => void;
}

function PortSelect({ label, ports, value, onSelect }: PortSelectProps) {
  return (
    <label class="port">
      {label}
      <select value={value} onChange={(e) => onSelect(e.currentTarget.value)}>
        {ports.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </label>
  );
}
