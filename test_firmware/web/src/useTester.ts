// The pedal link's lifecycle and the bench test's actions: the reducer state the link feeds, the sync on (re)link with
// its retries, the one-at-a-time queue every request goes through, and the requests the tabs make.
import { useEffect, useReducer, useState } from "preact/hooks";
import { type AudioCapture, analyzeAudio } from "./analysis/audio";
import { errorText } from "./format";
import { CONDITION_NAMES } from "./link/protocol";
import { BOOT_LINE, type TesterSession } from "./link/session";
import { PedalLink } from "./midi";
import { MidiParser } from "./midi/parse";
import { type Action, initial, reducer, type State } from "./state";

/** While linked and not synced, a failed sync is started again this long after the last one started. */
const RETRY_MS = 3000;
/** A boot line this soon after a sync started does not start another (HELLO's answer is one). */
const SYNC_GAP_MS = 500;
/** LED commands go out at most this often (30 Hz). */
const LED_PERIOD_MS = 34;

export interface Actions {
  /** Runs fn with the session after every earlier request has settled: the pedal answers one request at a time. */
  serial: <T>(fn: (session: TesterSession) => Promise<T>) => Promise<T>;
  /** Logs a test event and shows it in the status bar. */
  event: (text: string, error?: boolean) => void;
  /** LED led's duty 0-255; the latest value per LED goes out at most every LED_PERIOD_MS. */
  setLed: (led: number, duty: number) => void;
  chimes: (play: boolean, channel: number) => void;
  runLoop: () => void;
  runAudio: () => void;
  /** Clears every check's evidence and zeroes the pedal's counters. */
  resetChecks: () => void;
}

export interface Tester {
  s: State;
  link: PedalLink;
  dispatch: (a: Action) => void;
  actions: Actions;
}

interface Ops {
  actions: Actions;
  /** Identity, HELLO, RESET_COUNTS, WATCH on; unless one is running. */
  sync: () => void;
  /** Date.now() of the last sync's start. */
  lastSync: () => number;
  syncing: () => boolean;
}

const sleep = (ms: number): Promise<void> => {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, Math.max(0, ms));
  return promise;
};

function makeOps(link: PedalLink, dispatch: (a: Action) => void): Ops {
  let tail: Promise<unknown> = Promise.resolve();
  let syncing = false;
  let lastSync = 0;
  let audioRunning = false;
  let loopRunning = false;
  const ledPending: (number | null)[] = [null, null];
  let ledSending = false;

  const serial = <T>(fn: (session: TesterSession) => Promise<T>): Promise<T> => {
    const run = tail.then(() => fn(link.session));
    tail = run.catch(() => undefined);
    return run;
  };
  const event = (text: string, error = false): void => dispatch({ type: "event", text, error, now: Date.now() });
  const fail = (what: string) => (e: unknown) => event(`${what}: ${errorText(e)}`, true);

  const sync = (): void => {
    if (syncing) return;
    syncing = true;
    lastSync = Date.now();
    serial(async (session) => {
      dispatch({ type: "identity", identity: await session.identity() });
      const line = await session.hello();
      if (!BOOT_LINE.test(line)) throw new Error(`unexpected boot line: ${line}`);
      await session.resetCounts();
      await session.watch(true);
      dispatch({ type: "synced" });
    })
      .catch((e: unknown) => dispatch({ type: "syncError", text: errorText(e) }))
      .finally(() => {
        syncing = false;
      });
  };

  const setLed = (led: number, duty: number): void => {
    ledPending[led] = duty;
    if (ledSending) return;
    ledSending = true;
    serial(async (session) => {
      while (ledPending.some((d) => d !== null)) {
        const start = Date.now();
        for (let i = 0; i < ledPending.length; i++) {
          const d = ledPending[i];
          if (d === null || d === undefined) continue;
          ledPending[i] = null;
          await session.led(i, d).catch(fail(`LED${i + 1}`));
        }
        await sleep(LED_PERIOD_MS - (Date.now() - start));
      }
    }).finally(() => {
      ledSending = false;
    });
  };

  const chimes = (play: boolean, channel: number): void => {
    const where = channel === 16 ? "all channels" : `channel ${channel + 1}`;
    serial((session) => session.chimes(play, channel))
      .then(() => event(play ? `chimes: playing on ${where}` : "chimes: stopped"))
      .catch(fail("chimes"));
  };

  const runLoop = (): void => {
    if (loopRunning) return;
    loopRunning = true;
    dispatch({ type: "loopStart" });
    event("MIDI loop test: running");
    serial((session) => session.midiLoop())
      .then((r) => {
        dispatch({ type: "loopDone", result: r });
        const ok = r.firstMismatch === -1 && r.received === r.sent;
        event(
          `MIDI loop test: ${r.received}/${r.sent} bytes${r.firstMismatch >= 0 ? `, first mismatch at ${r.firstMismatch} (expected ${r.expected}, got ${r.got})` : ""}, ${(r.elapsedUs / 1000).toFixed(1)} ms: ${ok ? "PASS" : "FAIL"}`,
          !ok,
        );
      })
      .catch((e: unknown) => {
        dispatch({ type: "loopDone", result: null });
        fail("MIDI loop test")(e);
      })
      .finally(() => {
        loopRunning = false;
      });
  };

  const runAudio = (): void => {
    if (audioRunning) return;
    audioRunning = true;
    dispatch({ type: "audioStart" });
    let current = 0;
    serial(async (session) => {
      const captures: AudioCapture[] = [];
      await session.watch(false);
      try {
        for (current = 0; current < CONDITION_NAMES.length; current++) {
          const name = CONDITION_NAMES[current]!;
          dispatch({ type: "audioStep", condition: current, step: "capturing" });
          event(`audio test: capturing ${name} (${current + 1}/${CONDITION_NAMES.length})`);
          const done = await session.capture(current);
          dispatch({ type: "audioStep", condition: current, step: "reading" });
          const capture: AudioCapture = { done, spec: [await session.readSpectrum(0), await session.readSpectrum(1)] };
          captures.push(capture);
          dispatch({ type: "audioCapture", capture });
          dispatch({ type: "audioStep", condition: current, step: "done" });
        }
      } finally {
        await session.watch(true).catch(() => undefined);
      }
      return analyzeAudio(captures);
    })
      .then((report) => {
        dispatch({ type: "audioDone", report, error: null });
        const it = report.items;
        const v = [it.audio_l, it.audio_r, it.audio_noise, it.audio_interference].map((i) => i.verdict);
        event(`audio test: done (L ${v[0]}, R ${v[1]}, noise ${v[2]}, interference ${v[3]})`, v.includes("fail"));
      })
      .catch((e: unknown) => {
        if (current < CONDITION_NAMES.length) dispatch({ type: "audioStep", condition: current, step: "failed" });
        dispatch({ type: "audioDone", report: null, error: errorText(e) });
        fail("audio test")(e);
      })
      .finally(() => {
        audioRunning = false;
      });
  };

  const resetChecks = (): void => {
    dispatch({ type: "resetChecks" });
    serial((session) => session.resetCounts())
      .then(() => event("checks reset; pedal counters zeroed"))
      .catch(fail("reset counts"));
  };

  return {
    actions: { serial, event, setLed, chimes, runLoop, runAudio, resetChecks },
    sync,
    lastSync: () => lastSync,
    syncing: () => syncing,
  };
}

export function useTester(): Tester {
  const [link] = useState(() => new PedalLink());
  const [s, dispatch] = useReducer(reducer, initial);
  const [ops] = useState(() => makeOps(link, dispatch));

  useEffect(() => {
    const midiIn = new MidiParser();
    const midiOut = new MidiParser();
    const offChange = link.onChange((snap) => dispatch({ type: "link", snap, now: Date.now() }));
    const offMsg = link.onMessage((msg) => {
      switch (msg.type) {
        case "midiRx":
          dispatch({ type: "midi", dir: "IN", msgs: midiIn.feed(msg.bytes, msg.tMs) });
          return;
        case "midiTx":
          dispatch({ type: "midi", dir: "OUT", msgs: midiOut.feed(msg.bytes, msg.tMs) });
          return;
        case "log":
          // A boot line outside a sync: the pedal restarted (WATCH off, counters zero) or a keep-alive HELLO after
          // silence. Either way, sync again.
          if (BOOT_LINE.test(msg.text) && !ops.syncing() && Date.now() - ops.lastSync() >= SYNC_GAP_MS) ops.sync();
          break;
      }
      dispatch({ type: "msg", msg, now: Date.now() });
    });
    void link.start();
    return () => {
      offChange();
      offMsg();
      link.stop();
    };
  }, [link, ops]);

  const linked = s.link.linked;
  const synced = s.synced;
  useEffect(() => {
    if (!linked || synced) return;
    ops.sync();
    const timer = setInterval(() => {
      if (!ops.syncing() && Date.now() - ops.lastSync() >= RETRY_MS) ops.sync();
    }, 250);
    return () => clearInterval(timer);
  }, [ops, linked, synced]);

  return { s, link, dispatch, actions: ops.actions };
}
