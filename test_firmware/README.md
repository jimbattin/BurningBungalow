# BurningBungalow test harness

Test firmware for the Daisy Seed on a BurningBungalow main board, with a browser UI and a command line, that checks
every function of a built pedal:

- **Footswitches** FS1 and FS2: debounced state, press and release counts, and contact bounce (raw edges at 5 kHz).
- **LEDs** LED1 and LED2: 8-bit software PWM at 195.3 Hz (LED2's pin, PA4, has no timer channel).
- **Toggles** SW1–SW3 in all three positions, with a check that up, middle and down decode the way HotHouse firmware
  expects (up pin grounded = UP, down pin grounded = DOWN, neither = MIDDLE, both = FAULT).
- **Knobs** 1–6 and the **expression pedal**, raw and in percent, with each one's travel and its jitter.
- **Audio** in a stereo loopback: gain, THD+N, crosstalk, noise floor, and the interference MIDI OUT/IN, the LED PWM
  and USB traffic put into the audio ([docs/AUDIO_TEST.md](docs/AUDIO_TEST.md)).
- **MIDI IN** log, **MIDI OUT** Westminster chimes on channel 1–16 or all, and a MIDI OUT → MIDI IN loopback self-test.
- The Seed's revision and codec, a log, and a pass/fail checklist saved as a JSON report.

| Path | What |
|---|---|
| `daisy/` | the firmware (`src/`), its Makefile, and libDaisy v9.0.0 as a submodule (`daisy/libDaisy`) |
| `web/` | the browser UI (Bun, TypeScript, Preact), and the TypeScript the CLI shares with it |
| `tools/` | the CLI, `bbtest.ts`, and its ALSA rawmidi transport |
| `tests/` | the firmware's host tests (GoogleTest) |
| `docs/` | [PROTOCOL.md](docs/PROTOCOL.md) (the USB-MIDI link) and [AUDIO_TEST.md](docs/AUDIO_TEST.md) (the audio method) |

## Equipment

- A 9 V centre-negative supply.
- A USB cable to the Seed.
- A stereo 1/4" TRS patch cable, OUT → IN, for the audio test.
- A 3.5 mm TRS-TRS cable, MIDI OUT → MIDI IN, for the MIDI loopback test. Never a TS (mono) plug in MIDI OUT: it
  shorts the ring and overloads R23.
- Optional: a TRS expression pedal (10K), and an external MIDI device to hear the chimes or send to MIDI IN.

## Getting started

From the repository root:

```sh
git submodule update --init --recursive
make -C test_firmware/daisy/libDaisy                    # libdaisy.a
export PATH=$HOME/.arm/arm-gnu-toolchain-13.3.rel1-x86_64-arm-none-eabi/bin:$PATH
make -C test_firmware firmware                         # daisy/build/hothouse/bbtest.bin
make -C test_firmware test                             # host tests, then bun test (installs web/node_modules)
```

The firmware needs the Arm GNU toolchain 13.3 (`arm-none-eabi-gcc`) on `PATH`; the web UI and CLI need
[Bun](https://bun.sh); the host tests need GoogleTest (`pkg-config gtest_main`); flashing needs `dfu-util`. `make -C
test_firmware/web` (any of its targets) runs `bun install` the first time.

USB access without root, for the Seed's MIDI port and its bootloader's DFU device, e.g. in
`/etc/udev/rules.d/50-daisy.rules`:

```
SUBSYSTEM=="usb", ATTR{idVendor}=="0483", ATTR{idProduct}=="5740", MODE="0666"
SUBSYSTEM=="usb", ATTR{idVendor}=="0483", ATTR{idProduct}=="df11", MODE="0666"
```

## Flashing

The image runs from SRAM; the Daisy bootloader loads it from QSPI at 0x90040000.

**Unattended:** `make -C test_firmware flash` builds the image, then `tools/bbtest.ts flash` sends DFU frames over
USB-MIDI (this firmware's own, then those of every firmware in switcharoo's catalog: deco, ducky, badtape and the
rest; see [docs/PROTOCOL.md](docs/PROTOCOL.md#dfu-frames)), waits up to 30 s for the bootloader's DFU device
(0483:df11), runs `dfu-util`, and waits for the test firmware's Identity Reply with the build id just built:

```
-- identity device 2B board 1 build 1a2b3c4
```

**Manual,** when the running firmware ignores every DFU frame: tap RESET, press BOOT while the Seed's LED pulses
(the bootloader's 2.5 s window), then `make -C test_firmware/daisy program-dfu`.

## Web UI

```sh
make -C test_firmware serve        # http://localhost:3000/
make -C test_firmware web          # or: web/dist/bbtest.html, one self-contained file
```

Open it in Chrome (Web MIDI with SysEx) and allow MIDI. The toolbar shows `LINKED`, the Seed's revision and the
build; the sidebar is the checklist. Tabs:

- **Controls:** the six knobs and EXP, the three toggles with their `Lever is UP/MIDDLE/DOWN` buttons, the
  footswitches with their counts, and each LED's PWM slider.
- **Audio:** cable instructions, `Run audio test`, the metrics, the interference table and the spectrum plot.
- **MIDI:** the chimes (channel 1–16 or All), the loopback test, and the MIDI IN/OUT log.
- **Log:** the firmware's log lines, link changes and test events, with `Save log`.

`Save report` writes `bbtest-report-<date>.json`. Close the tab before using the CLI: the MIDI port opens
exclusively.

## CLI

```
bun test_firmware/tools/bbtest.ts [--port BUS-PORT] COMMAND
  flash [FILE] [--build ID]     DFU over USB-MIDI, dfu-util, then the Identity (FILE: daisy/build/hothouse/bbtest.bin)
  identity                      the Identity Reply
  log [SECONDS]                 the pedal's log lines (HELLO first)
  status                        one CONTROLS frame: seven ADC values, the toggles' decodes, the footswitch counts
  chimes [--channel 1-16|all]   the Westminster chimes on MIDI OUT, each event printed (default all)
  midi-loop                     the MIDI OUT -> IN loopback test
  audio [--json FILE]           the six-condition audio test; --json writes the report
```

`--port` (or `BB_USB_PORT`) is the sysfs USB path, e.g. `3-4`; it is needed only with more than one Seed attached.
Exit codes: 0 pass, 1 fail, 2 usage or no device.

## Bench procedure

1. Fit the Seed, connect the 9 V supply and USB, and flash (`make -C test_firmware flash`).
2. Open the web UI. Press **Reset** in the checklist.
3. **Knobs:** turn each knob fully anticlockwise and fully clockwise. Each passes once it has read ≤ 1 % and ≥ 99 %.
4. **EXP:** with an expression pedal plugged in, rock it heel to toe: it passes at ≤ 2 % and ≥ 95 %. With no pedal
   plugged in EXP reads about 4 %, not 0. Tick **Not fitted** if the jack is not populated.
5. **Toggles:** for each switch, set the lever up, middle and down, pressing the matching `Lever is …` button each
   time. A switch passes when all three read as set; a mismatch fails and says what was read.
6. **Footswitches:** press and release each one. The count of extra edges shows contact bounce.
7. **LEDs:** move each slider and use **Ramp**; tick **Brightness tracks the slider** when the LED follows smoothly.
8. **Audio:** plug the stereo TRS cable OUT → IN and press **Run audio test** (about 20 s).
9. **MIDI:** plug the 3.5 mm TRS-TRS cable MIDI OUT → MIDI IN and press **Run loopback test**; it passes when all
   569 bytes come back unchanged. Without the cable, play the chimes to an external device and tick
   **Heard the chimes on an external device** for MIDI OUT, and send anything from the device into MIDI IN.
10. **Save report.**

Checklist pass criteria:

| Item | Passes when |
|---|---|
| FS1, FS2 | at least one press and one release |
| LED1, LED2 | the operator confirms the brightness tracks the slider |
| SW1–SW3 | up, middle and down each read as the lever was set |
| Knob 1–6 | read ≤ 1 % and ≥ 99 % |
| Expression | read ≤ 2 % and ≥ 95 % (or Not fitted) |
| Audio L, Audio R | gain, THD+N, crosstalk, DC and L/R mismatch within limits ([AUDIO_TEST.md](docs/AUDIO_TEST.md#limits)) |
| Noise floor | IDLE's noise and spurs within limits |
| Interference | MIDI_TX, LED_PWM and USB raise neither the noise nor spurs beyond the limits |
| MIDI IN, MIDI OUT | the loopback test matches; or an external message arrives (IN) / the chimes are heard (OUT) |

## Troubleshooting

- **`busy: close other MIDI programs`** (EBUSY): a browser tab with the web UI, or `amidi`, holds the Seed's MIDI
  port. Close it. `flash` falls back to `aseqsend` for the DFU frames in that case; in one manual try `aseqsend` did
  not move deco_seed into DFU while the same frame over rawmidi did, so if no DFU device appears, close the tab and
  run `flash` again.
- **Port named "Љ MIDI 1"**: the USB enumeration glitch the firmware's EP0 fix (`daisy/src/usb_link.cpp`) prevents;
  firmware without the fix shows it now and then after a flash. Unplug and replug USB.
- **No DFU device within 30 s**: the running firmware does not know any DFU frame; use the manual BOOT/RESET flash.
- **TONE_L/TONE_R fail with "no loopback"**: the stereo TRS cable is not plugged OUT → IN.
- **The MIDI loopback receives 0 bytes**: no cable from MIDI OUT to MIDI IN (or MIDI IN/OUT is not fitted).
- **Interference fails on MIDI_TX and USB**: known on the first board. A saturated MIDI output stream raises the
  noise about 9 dB; it should be inaudible through a guitar cabinet, and the web UI says so next to the MIDI_TX row.
  Feeding R23 from `+3V3D` removed it on the bench but brought noise of its own, so it is not a confirmed fix. USB
  traffic from the pedal raises the noise about 7 dB from inside the Seed, only while USB is busy. See
  [AUDIO_TEST.md](docs/AUDIO_TEST.md#midi_tx-noise).

## Pinout

The firmware uses the HotHouse's pins ([Cleveland Music Co.'s pinout](https://github.com/clevelandmusicco/HothouseExamples))
plus this fork's expression and MIDI pins: knobs 1–6 on D16–D21, EXP on A0 (D15), SW1 D9/D10, SW2 D7/D8,
SW3 D5/D6, FS1 D25, FS2 D26, LED1 D22, LED2 D23, MIDI OUT D13 (USART1 TX), MIDI IN D14 (USART1 RX).
See `daisy/src/board.h`.
