// The test harness's command line (../README.md "CLI"): unattended flashing, and the link's tests without a browser.
//   bun tools/bbtest.ts [--port BUS-PORT] flash [FILE] [--build ID] | identity | log [SECONDS] | status
//                                         | chimes [--channel 1-16|all] | midi-loop | audio [--json FILE]
// The port (sysfs USB path, e.g. 3-4) also comes from BB_USB_PORT. Exit codes: 0 pass, 1 fail, 2 usage or no device.
// Linux only (ALSA rawmidi, sysfs, dfu-util).

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ADC_NAMES, type AudioCapture, type AudioReport, analyzeAudio, type Metric } from "../web/src/analysis/audio";
import { decodeToggle, pct } from "../web/src/controls";
import type { ControlsFrame } from "../web/src/link/frames";
import { ALL_CHANNELS, CONDITION_NAMES, DFU_FRAMES, type PedalMessage } from "../web/src/link/protocol";
import { BOOT_LINE, TesterSession } from "../web/src/link/session";
import { describe, MidiParser } from "../web/src/midi/parse";
import { buildReport } from "../web/src/report";
import { BusyError, findSeeds, openRawMidi, type RawMidi, type Seed, waitForTester } from "./rawmidi";

const USAGE = `usage: bun tools/bbtest.ts [--port BUS-PORT] COMMAND
  flash [FILE] [--build ID]   DFU over USB-MIDI, dfu-util, then wait for the test firmware (FILE defaults to
                              daisy/build/hothouse/bbtest.bin; --build requires that build id)
  identity                    the Identity Reply
  log [SECONDS]               the pedal's LOG lines (HELLO first), for SECONDS (default: until ^C)
  status                      one CONTROLS frame, decoded
  chimes [--channel 1-16|all] play the Westminster chimes on MIDI OUT, printing each event (default all)
  midi-loop                   the MIDI OUT -> IN loopback test (needs a TRS-TRS cable OUT -> IN)
  audio [--json FILE]         the six-condition audio test; --json writes the report
BB_USB_PORT sets the port too. Exit: 0 pass, 1 fail, 2 usage or no device.`;

class UsageError extends Error {}
class Failure extends Error {}

const SEED_PID = "5740";
const DFU_PID = "df11";
const FLASH_ADDRESS = "0x90040000";

interface Args {
  port: string | null;
  command: string;
  positional: string[];
  flags: Map<string, string>;
}

function parseArgs(argv: string[]): Args {
  const flags = new Map<string, string>();
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "-h" || a === "--help") throw new UsageError("");
    if (a.startsWith("--")) {
      const v = argv[++i];
      if (v === undefined) throw new UsageError(`${a} needs a value`);
      flags.set(a.slice(2), v);
    } else rest.push(a);
  }
  const command = rest.shift();
  if (command === undefined) throw new UsageError("no command");
  const port = flags.get("port") ?? process.env.BB_USB_PORT ?? null;
  flags.delete("port");
  return { port: port || null, command, positional: rest, flags };
}

/** The sysfs USB device names (e.g. 3-4) with vendor 0483 and this product id. */
function usbDevices(pid: string): string[] {
  const root = "/sys/bus/usb/devices";
  const out: string[] = [];
  for (const name of readdirSync(root)) {
    try {
      const id = (f: string) => readFileSync(join(root, name, f), "utf8").trim();
      if (id("idVendor") === "0483" && id("idProduct") === pid) out.push(name);
    } catch {}
  }
  return out;
}

function pickSeed(port: string | null): Seed {
  const seeds = findSeeds().filter((s) => port === null || s.usbPath === port);
  if (seeds.length === 0)
    throw new UsageError(port ? `no Daisy Seed MIDI device on USB port ${port}` : "no Daisy Seed MIDI device");
  if (seeds.length > 1)
    throw new UsageError(`${seeds.length} Seeds (${seeds.map((s) => s.usbPath).join(", ")}): choose one with --port`);
  return seeds[0]!;
}

const t0 = Date.now();
const stamp = (): string => `[${((Date.now() - t0) / 1000).toFixed(3).padStart(8)}]`;

/** A session on the one Seed; LOG lines that arrive between replies are printed. */
async function withSession<T>(port: string | null, fn: (s: TesterSession, m: RawMidi) => Promise<T>): Promise<T> {
  const seed = pickSeed(port);
  const midi = await openRawMidi(seed.dev);
  const session = new TesterSession(midi, {
    onEvent: (m) => {
      if (m.type === "log") console.log(`${stamp()} pedal: ${m.text}`);
    },
  });
  try {
    return await fn(session, midi);
  } finally {
    midi.close();
  }
}

// ---- flash ----

const hex = (bytes: readonly number[]): string[] => bytes.map((b) => b.toString(16).padStart(2, "0").toUpperCase());

/** aseqsend's target for the Seed: its name, or the numeric client:0 when the name does not resolve. */
function aseqTarget(): string {
  const name = "Daisy Seed Built In";
  const list = Bun.spawnSync(["aseqsend", "-l"]).stdout.toString();
  const line = list.split("\n").find((l) => l.includes(name));
  const m = line && /^\s*(\d+):(\d+)/.exec(line);
  return m ? `${m[1]}:${m[2]}` : name;
}

/** Every DFU frame to the Seed: rawmidi, or aseqsend when a browser holds the port. */
async function sendDfuFrames(seed: Seed | undefined): Promise<void> {
  if (seed === undefined) return;
  try {
    const midi = await openRawMidi(seed.dev);
    try {
      for (const f of DFU_FRAMES) await midi.send(Uint8Array.from(f.bytes));
    } finally {
      midi.close();
    }
    console.log(`-- sent ${DFU_FRAMES.length} DFU frames to ${seed.dev}`);
  } catch (e) {
    if (!(e instanceof BusyError)) throw e;
    const target = aseqTarget();
    console.log(`-- ${seed.dev} busy (a browser holds the port): sending the DFU frames with aseqsend -p ${target}`);
    for (const f of DFU_FRAMES) Bun.spawnSync(["aseqsend", "-p", target, ...hex(f.bytes)]);
  }
}

async function runDfuUtil(file: string, port: string | null): Promise<boolean> {
  const cmd = ["dfu-util", "-a", "0", "-s", `${FLASH_ADDRESS}:leave`, "-D", file, "-d", `,0483:${DFU_PID}`];
  if (port) cmd.push("-p", port);
  console.log(`-- ${cmd.join(" ")}`);
  const p = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe" });
  let downloaded = false;
  const pump = async (stream: ReadableStream<Uint8Array>) => {
    const decoder = new TextDecoder();
    for await (const chunk of stream) {
      const text = decoder.decode(chunk, { stream: true });
      process.stdout.write(text);
      if (text.includes("File downloaded successfully")) downloaded = true;
    }
  };
  await Promise.all([pump(p.stdout), pump(p.stderr)]);
  // The Daisy bootloader may fail the status request after :leave.
  return (await p.exited) === 0 || downloaded;
}

async function cmdFlash(a: Args): Promise<number> {
  const file = a.positional[0]
    ? resolve(a.positional[0])
    : resolve(import.meta.dir, "../daisy/build/hothouse/bbtest.bin");
  if (!(await Bun.file(file).exists())) throw new UsageError(`${file}: no such file (make -C test_firmware firmware)`);
  const build = a.flags.get("build") ?? null;
  const dfuHere = () => usbDevices(DFU_PID).filter((d) => a.port === null || d === a.port);
  if (dfuHere().length === 0) {
    const seed = pickSeed(a.port);
    const deadline = Date.now() + 30000;
    let nextSend = 0;
    while (dfuHere().length === 0) {
      if (Date.now() >= deadline) {
        console.error(
          "no DFU device within 30 s: the running firmware ignores every known DFU frame. Tap RESET, press BOOT " +
            "during the bootloader's LED pulse, then: make -C test_firmware/daisy program-dfu",
        );
        return 1;
      }
      if (Date.now() >= nextSend && usbDevices(SEED_PID).includes(seed.usbPath)) {
        await sendDfuFrames(findSeeds().find((s) => s.usbPath === seed.usbPath));
        nextSend = Date.now() + 1000;
      }
      await Bun.sleep(200);
    }
  }
  const dfu = dfuHere();
  if (dfu.length > 1) throw new UsageError(`${dfu.length} DFU devices (${dfu.join(", ")}): choose one with --port`);
  const usbPath = dfu[0]!;
  console.log(`-- dfu: 0483:${DFU_PID} at ${usbPath}`);
  if (!(await runDfuUtil(file, a.port))) {
    console.error("dfu-util failed");
    return 1;
  }
  const id = await waitForTester(usbPath, 20000);
  if (id === null) {
    console.error(`the test firmware did not answer within 20 s at ${usbPath}`);
    return 1;
  }
  console.log(`-- identity device ${id.device.toString(16).toUpperCase()} board ${id.board} build ${id.build}`);
  if (build !== null && id.build !== build) {
    console.error(`build ${id.build}, expected ${build}`);
    return 1;
  }
  return 0;
}

// ---- link commands ----

async function cmdIdentity(a: Args): Promise<number> {
  return withSession(a.port, async (s) => {
    const id = await s.identity();
    console.log(`device ${id.device.toString(16).toUpperCase()} board ${id.board} build ${id.build}`);
    return 0;
  });
}

async function cmdLog(a: Args): Promise<number> {
  const seconds = a.positional[0] === undefined ? Infinity : Number(a.positional[0]);
  if (!(seconds > 0)) throw new UsageError(`log: SECONDS must be positive, not ${a.positional[0]}`);
  return withSession(a.port, async (s) => {
    const start = Date.now();
    const line = (text: string) => console.log(`${((Date.now() - start) / 1000).toFixed(3).padStart(8)}  ${text}`);
    s.onEvent = (m) => {
      if (m.type === "log") line(m.text);
    };
    line(await s.hello());
    const end = start + seconds * 1000;
    while (Date.now() < end) {
      const m = await s.next(Math.min(250, end - Date.now()));
      if (m?.type === "log") line(m.text);
    }
    return 0;
  });
}

function printControls(f: ControlsFrame): void {
  console.log(`uptime ${(f.uptimeMs / 1000).toFixed(1)} s`);
  f.adc.forEach((v, i) => {
    const name = ADC_NAMES[i] ?? `ADC ${i}`;
    console.log(
      `${name.padEnd(7)} ${String(v).padStart(5)}  ${pct(v).toFixed(1).padStart(5)} %  window ${f.adcMin[i]}–${f.adcMax[i]}`,
    );
  });
  f.togglePins.forEach((bits, t) => {
    const pins = `UP pin ${bits & 1 ? "LOW" : "HIGH"}, DOWN pin ${bits & 2 ? "LOW" : "HIGH"}`;
    console.log(`SW${t + 1}     ${decodeToggle(bits).toUpperCase().padEnd(6)}  ${pins}`);
  });
  for (let i = 0; i < 2; i++)
    console.log(
      `FS${i + 1}     ${(f.fsDown >> i) & 1 ? "DOWN" : "UP  "}    presses ${f.presses[i]} releases ${f.releases[i]} edges ${f.edges[i]}`,
    );
  console.log(`LED duty ${f.ledDuty.join(", ")}; MIDI rx ${f.midiRxBytes} tx ${f.midiTxBytes} bytes`);
}

async function cmdStatus(a: Args): Promise<number> {
  return withSession(a.port, async (s) => {
    let frame: ControlsFrame | null = null;
    const take = (m: PedalMessage) => {
      if (m.type === "controls" && frame === null) frame = m.frame;
      else if (m.type === "log") console.log(`pedal: ${m.text}`);
    };
    s.onEvent = take;
    await s.watch(true);
    const end = Date.now() + 2000;
    while (frame === null && Date.now() < end) {
      const m = await s.next(end - Date.now());
      if (m) take(m);
    }
    await s.watch(false);
    if (frame === null) throw new Failure("no CONTROLS frame within 2 s");
    printControls(frame);
    return 0;
  });
}

async function cmdChimes(a: Args): Promise<number> {
  const arg = (a.flags.get("channel") ?? "all").toLowerCase();
  const channel = arg === "all" ? ALL_CHANNELS : Number(arg) - 1;
  if (!Number.isInteger(channel) || channel < 0 || channel > ALL_CHANNELS)
    throw new UsageError(`--channel must be 1-16 or all, not ${arg}`);
  return withSession(a.port, async (s) => {
    const parser = new MidiParser();
    let events = 0;
    let messages = 0;
    let done = false;
    const take = (m: PedalMessage) => {
      if (m.type === "midiTx") {
        events++;
        for (const msg of parser.feed(m.bytes, m.tMs)) {
          messages++;
          console.log(
            `${(msg.tMs / 1000).toFixed(3).padStart(9)}  OUT  ${hex(Array.from(msg.bytes)).join(" ").padEnd(9)}  ${describe(msg)}`,
          );
        }
      } else if (m.type === "log") {
        console.log(`pedal: ${m.text}`);
        if (m.text === "chimes done") done = true;
      }
    };
    s.onEvent = take;
    await s.chimes(true, channel);
    const end = Date.now() + 40000;
    while (!done && Date.now() < end) {
      const m = await s.next(end - Date.now());
      if (m) take(m);
    }
    console.log(`-- ${events} MIDI_TX events, ${messages} messages`);
    if (!done) throw new Failure("no `chimes done` within 40 s");
    return 0;
  });
}

async function cmdMidiLoop(a: Args): Promise<number> {
  return withSession(a.port, async (s) => {
    const r = await s.midiLoop();
    console.log(
      `sent ${r.sent} received ${r.received} firstMismatch ${r.firstMismatch}` +
        (r.firstMismatch >= 0 ? ` expected ${hex([r.expected])[0]} got ${hex([r.got])[0]}` : "") +
        ` elapsed ${(r.elapsedUs / 1000).toFixed(1)} ms`,
    );
    if (r.received === 0) console.log("-- nothing came back: plug a 3.5 mm TRS-TRS cable from MIDI OUT to MIDI IN");
    return r.firstMismatch === -1 && r.received === r.sent ? 0 : 1;
  });
}

const fmt = (x: number, d = 1): string => (Number.isFinite(x) ? x.toFixed(d) : String(x));
const cell = (m: Metric, unit: string): string => `${fmt(m.value)} ${unit} ${m.verdict.toUpperCase()}`;

function printAudio(r: AudioReport): void {
  console.log("\nTone (rect window, 996.1 Hz at −12.04 dBFS)");
  for (const t of r.tone) {
    console.log(
      `  ${t.channel}: level ${fmt(t.levelDbfs)} dBFS  gain ${cell(t.gain, "dB")}  THD+N ${cell(t.thdn, "dB")}  THD ${fmt(t.thdDb)} dB  ` +
        `crosstalk ${cell(t.crosstalk, "dB")}  DC ${t.dc.value.toFixed(4)} ${t.dc.verdict.toUpperCase()}  peak ${t.peak.toFixed(3)}  => ${t.verdict.toUpperCase()}`,
    );
    for (const n of t.notes) console.log(`     ${n}`);
  }
  console.log(`  L/R gain mismatch ${cell(r.gainMismatch, "dB")}`);
  console.log("\nIDLE (BH4 window, 46.9 Hz – 19.99 kHz)");
  console.log(
    `  noise L ${cell(r.idle.noise[0], "dBFS")}  R ${cell(r.idle.noise[1], "dBFS")}  DC L ${r.idle.dc[0].value.toFixed(4)} R ${r.idle.dc[1].value.toFixed(4)}  spurs ${r.idle.spurVerdict.toUpperCase()}`,
  );
  const spurLine = (sp: AudioReport["idle"]["spurs"][number]) =>
    `    ${sp.channel} ${fmt(sp.freq).padStart(8)} Hz ${fmt(sp.dbfs).padStart(7)} dBFS (+${fmt(sp.riseDb)} dB)  ${sp.labels.join(", ")}`;
  for (const sp of r.idle.spurs) console.log(spurLine(sp));
  console.log("\nInterference (against IDLE)");
  for (const c of r.interference) {
    console.log(
      `  ${c.condition.padEnd(8)} noise L ${fmt(c.noiseDbfs[0])} R ${fmt(c.noiseDbfs[1])} dBFS  Δ L ${cell(c.noiseDelta[0], "dB")} R ${cell(c.noiseDelta[1], "dB")}  spurs ${c.spurs.length} ${c.spurVerdict.toUpperCase()}  => ${c.verdict.toUpperCase()}`,
    );
    for (const sp of c.spurs) console.log(spurLine(sp));
    for (const j of c.adcJitter) console.log(`    ADC jitter WARN: ${j}`);
  }
  console.log("\nChecklist");
  for (const [k, v] of Object.entries(r.items))
    console.log(`  ${k.padEnd(19)} ${v.verdict.toUpperCase().padEnd(5)} ${v.detail}`);
}

async function cmdAudio(a: Args): Promise<number> {
  const json = a.flags.get("json") ?? null;
  return withSession(a.port, async (s) => {
    const id = await s.identity();
    const boot = BOOT_LINE.exec(await s.hello());
    await s.watch(false);
    const results: AudioCapture[] = [];
    for (let c = 0; c < CONDITION_NAMES.length; c++) {
      const start = Date.now();
      const done = await s.capture(c);
      const spec: [Float32Array, Float32Array] = [await s.readSpectrum(0), await s.readSpectrum(1)];
      results.push({ done, spec });
      console.log(
        `${stamp()} ${CONDITION_NAMES[c]!.padEnd(8)} ${((Date.now() - start) / 1000).toFixed(1)} s` +
          `  rms L ${done.channel[0].rms.toExponential(2)} R ${done.channel[1].rms.toExponential(2)}` +
          `  midi tx ${done.midiTxBytes} rx ${done.midiRxBytes} usb fill ${done.usbFillBytes} B`,
      );
    }
    const report = analyzeAudio(results);
    printAudio(report);
    if (json !== null) {
      const full = buildReport({
        date: new Date(),
        firmware: { build: id.build, seed: boot?.[1] ?? "unknown" },
        fs: null,
        ledConfirmed: [false, false],
        toggles: [{}, {}, {}],
        knobs: [null, null, null, null, null, null, null],
        notFitted: { exp: false, midi_in: false, midi_out: false },
        midiInSeen: false,
        midiOutHeard: false,
        midiLoop: null,
        audio: report,
      });
      writeFileSync(json, `${JSON.stringify(full, null, 2)}\n`);
      console.log(`-- wrote ${json}`);
    }
    return Object.values(report.items).some((i) => i.verdict === "fail") ? 1 : 0;
  });
}

const COMMANDS: Record<string, (a: Args) => Promise<number>> = {
  flash: cmdFlash,
  identity: cmdIdentity,
  log: cmdLog,
  status: cmdStatus,
  chimes: cmdChimes,
  "midi-loop": cmdMidiLoop,
  audio: cmdAudio,
};

async function main(): Promise<number> {
  try {
    const a = parseArgs(process.argv.slice(2));
    const run = COMMANDS[a.command];
    if (run === undefined) throw new UsageError(`unknown command ${a.command}`);
    return await run(a);
  } catch (e) {
    if (e instanceof UsageError) {
      if (e.message) console.error(`bbtest: ${e.message}`);
      console.error(USAGE);
      return 2;
    }
    if (e instanceof BusyError) {
      console.error(`bbtest: ${e.message}`);
      return 2;
    }
    console.error(`bbtest: ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }
}

process.exit(await main());
