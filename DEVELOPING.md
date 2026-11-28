# Developing Firmware For BurningBungalow

This guide covers reading the controls of a BurningBungalow pedal from your own Daisy Seed firmware: the six knobs, the three toggles, the two footswitches, the two LEDs, the expression pedal and MIDI IN and OUT.

BurningBungalow keeps every Hothouse control on the same Daisy Seed pin, so the [HothouseExamples](https://github.com/clevelandmusicco/HothouseExamples) repository and its `Hothouse` class (`src/hothouse.h`, `src/hothouse.cpp`) work unchanged for the knobs, toggles, footswitches, LEDs and audio. Start from its [Creating your own effects](https://github.com/clevelandmusicco/HothouseExamples/wiki/Creating-your-own-effects) page; it sets up a project with `create_new_proj.py`. The `Hothouse` class does not read the expression pedal or set up MIDI. This guide adds both.

The code in this guide compiles against libDaisy v7.0.1-24 (`f7727ed`, the commit HothouseExamples pins) and v9.0.0 (the commit `test_firmware/` pins).

It was run on the first BurningBungalow pedal:

- **Setup.** The patch was applied with `git apply` to a HothouseExamples checkout (`dfe920c`). The example was built in a `create_new_proj.py` project against that checkout's libDaisy as `BOOT_SRAM`, and flashed with `bbtest.ts flash`.
- **What worked as described.** KNOB_1, SW1 in all three positions, FS2 and LED2, the expression pedal, MIDI OUT → MIDI IN with a loop cable (about 2000 CC 11 messages, none lost) and the 2 s bootloader gesture. These were checked by ear and with USB log lines added to a copy of the example.
- **Not tested on the pedal.** Receiving CC 7 (no external MIDI device), the `BOOT_NONE` flashing path, and the v9.0.0 build, which was only compiled.

## Pin Map

| CONTROL | DAISY SEED PIN | LIBDAISY | READ WITH |
| :--- | :--- | :--- | :--- |
| Knobs 1–6 | D16–D21 | `seed::D16`–`seed::D21`, ADC channels 0–5 | `hw.GetKnobValue(Hothouse::KNOB_1)` … `KNOB_6` |
| Expression pedal | D15 / ADC0 (Seed pin 22) | `seed::A0`, ADC channel 6 after the [patch](#expression-pedal) | `hw.GetExpressionValue()` |
| Toggle SW1 up / down | D9 / D10 | `seed::D9` / `seed::D10` | `hw.GetToggleswitchPosition(Hothouse::TOGGLESWITCH_1)` |
| Toggle SW2 up / down | D7 / D8 | `seed::D7` / `seed::D8` | `hw.GetToggleswitchPosition(Hothouse::TOGGLESWITCH_2)` |
| Toggle SW3 up / down | D5 / D6 | `seed::D5` / `seed::D6` | `hw.GetToggleswitchPosition(Hothouse::TOGGLESWITCH_3)` |
| Footswitch FS1 | D25 | `seed::D25` | `hw.switches[Hothouse::FOOTSWITCH_1]` |
| Footswitch FS2 | D26 | `seed::D26` | `hw.switches[Hothouse::FOOTSWITCH_2]` |
| LED1 | D22 (PA5) | `hw.seed.GetPin(Hothouse::LED_1)` | `daisy::Led` |
| LED2 | D23 (PA4) | `hw.seed.GetPin(Hothouse::LED_2)` | `daisy::Led` |
| MIDI OUT | D13 / `USART1_TX` (Seed pin 14) | `Pin(PORTB, 6)` | `daisy::MidiUartHandler` |
| MIDI IN | D14 / `USART1_RX` (Seed pin 15) | `Pin(PORTB, 7)` | `daisy::MidiUartHandler` |

The switch inputs are active low: a closed contact grounds the pin, and libDaisy's `Switch` enables the internal pull-up. The LEDs are on when their pin is high.

## Reading The Controls

`hw.ProcessAllControls()` updates every knob, toggle and footswitch. Call it once at the top of the audio callback, as every HothouseExamples effect does. The knobs' smoothing runs at the audio callback rate, and libDaisy debounces the switches at most once per millisecond.

### Knobs

`hw.GetKnobValue(k)` returns 0.0 (fully anticlockwise) to 1.0 (fully clockwise), with libDaisy's `AnalogControl` smoothing of 2 ms. With the libDaisy that HothouseExamples pins (`f7727ed`), every ADC reading is scaled by 31/32, so a knob tops out at about 0.969. The ADC averages 31 samples but divides by 32. This is the same on every unit; libDaisy v9.0.0 fixes it (commit `289779f`). If an effect needs the full range on `f7727ed`, divide by 0.96875 and clamp to 1.0.

For a range or a curve, wrap the knob in a `daisy::Parameter`:

```cpp
daisy::Parameter cutoff;
cutoff.Init(hw.knobs[Hothouse::KNOB_2], 20.0f, 20000.0f, daisy::Parameter::LOGARITHMIC);
// in the audio callback, after hw.ProcessAllControls():
const float hz = cutoff.Process();
```

The unsmoothed value is `hw.seed.adc.GetFloat(i)` (0.0 to 1.0) or `hw.seed.adc.Get(i)` (0 to 65535) for ADC channel `i`.

### Toggles

`hw.GetToggleswitchPosition(t)` returns `TOGGLESWITCH_UP`, `TOGGLESWITCH_MIDDLE` or `TOGGLESWITCH_DOWN`. `MIDDLE` needs the ON-OFF-ON switches in the [Bill Of Materials](README.md#bill-of-materials); an ON-ON switch never reads `MIDDLE`. If both pins of a switch are grounded, which is a wiring fault, the class returns `UP`.

### Footswitches

`hw.switches[Hothouse::FOOTSWITCH_1]` and `FOOTSWITCH_2` are libDaisy `Switch` objects:

- `RisingEdge()`: pressed during this call.
- `FallingEdge()`: released during this call.
- `Pressed()`: the debounced state.
- `TimeHeldMs()`: how long it has been held.

For single, double and long presses, register callbacks with `hw.RegisterFootswitchCallbacks()`. A double press is two presses within 600 ms, and a long press is a hold of 2 s.

Holding both footswitches for 2 s is the Hothouse's bootloader gesture: `hw.CheckResetToBootloader()` in the main loop flashes the LEDs and restarts into DFU mode. Don't give that combination another meaning. See [Flashing](#flashing).

### LEDs

Drive the LEDs with `daisy::Led`. `Set(brightness)` takes 0.0 to 1.0 and applies a cubic curve. `Update()` runs one step of a software PWM, so call it regularly and pass its call rate to `Init()`:

```cpp
daisy::Led led_2;
led_2.Init(hw.seed.GetPin(Hothouse::LED_2), false, hw.AudioCallbackRate());
// in the audio callback:
led_2.Set(0.5f);
led_2.Update();
```

Use software PWM for LED2 rather than a hardware timer: its pin, PA4, has no timer channel.

## Expression Pedal

The pedal's wiper (tip) goes through R20 1K into D15 / ADC0, with C19 100n and R21 1M to ground at the pin. The ring carries 3.3V through R19 220R. Use a TRS pedal with the wiper on the tip; a pedal with a polarity switch must be set that way. See [Expression Pedal Input](README.md#expression-pedal-input).

### Adding It To The Hothouse Class

`Hothouse::InitAnalogControls()`, called from `hw.Init()`, sets the ADC up with the six knobs only. To read the pedal, add it as a seventh channel in that same setup rather than setting the ADC up a second time. Apply this patch to HothouseExamples' `src/hothouse.h` and `src/hothouse.cpp`:

```diff
--- a/src/hothouse.h
+++ b/src/hothouse.h
@@ -163,6 +163,10 @@
   */
   float GetKnobValue(Knob k);
 
+  /** Expression pedal position, 0.0 (heel) to 1.0 (toe), from Daisy Seed
+  D15 / ADC0. Reads about 0.04 with no pedal plugged in. */
+  float GetExpressionValue() { return expression.Value(); }
+
   /** Process digital controls */
   void ProcessDigitalControls();
 
@@ -193,6 +197,7 @@
   DaisySeed seed; /**< & */
 
   AnalogControl knobs[KNOB_LAST]; /**< & */
+  AnalogControl expression;       /**< Expression pedal on D15 / A0 */
   Switch switches[SWITCH_LAST];   /**< & */
 
  private:
--- a/src/hothouse.cpp
+++ b/src/hothouse.cpp
@@ -62,6 +62,7 @@
   for (size_t i = 0; i < KNOB_LAST; i++) {
     knobs[i].SetSampleRate(AudioCallbackRate());
   }
+  expression.SetSampleRate(AudioCallbackRate());
 }
 
 void Hothouse::StartAudio(AudioHandle::InterleavingAudioCallback cb) {
@@ -106,6 +107,7 @@
   for (size_t i = 0; i < KNOB_LAST; i++) {
     knobs[i].Process();
   }
+  expression.Process();
 }
 
 float Hothouse::GetKnobValue(Knob k) {
@@ -137,16 +139,18 @@
   constexpr Pin knob_pins[KNOB_LAST] = {PIN_KNOB_1, PIN_KNOB_2, PIN_KNOB_3,
                                         PIN_KNOB_4, PIN_KNOB_5, PIN_KNOB_6};
 
-  // Set order of ADCs based on CHANNEL NUMBER
-  AdcChannelConfig cfg[KNOB_LAST];
+  // Set order of ADCs based on CHANNEL NUMBER: the six knobs, then the
+  // expression pedal
+  AdcChannelConfig cfg[KNOB_LAST + 1];
 
   // Initialize ADC configuration with Single Pins
   for (size_t i = 0; i < KNOB_LAST; ++i) {
     cfg[i].InitSingle(knob_pins[i]);
   }
+  cfg[KNOB_LAST].InitSingle(daisy::seed::A0);
 
   // Initialize ADC with configuration
-  seed.adc.Init(cfg, KNOB_LAST);
+  seed.adc.Init(cfg, KNOB_LAST + 1);
 
   // Get the audio callback rate once
   float callback_rate = AudioCallbackRate();
@@ -155,6 +159,7 @@
   for (size_t i = 0; i < KNOB_LAST; ++i) {
     knobs[i].Init(seed.adc.GetPtr(i), callback_rate);
   }
+  expression.Init(seed.adc.GetPtr(KNOB_LAST), callback_rate);
 }
 
 // Public convenience function to get position of toggleswitches 1-3.
```

`src/hothouse.cpp` is shared by every project in a HothouseExamples checkout. The patch leaves the knobs on channels 0–5, so existing effects build and behave as before. To keep the checkout unchanged instead, copy both files into your project directory, apply the patch to the copies and point `CPP_SOURCES` and `C_INCLUDES` in your project's `Makefile` at them.

### Scaling The Pedal

`hw.GetExpressionValue()` returns the wiper voltage as 0.0 to 1.0, smoothed like a knob. A pedal's travel doesn't reach exactly 0.0 and 1.0, and where its ends fall differs from pedal to pedal and unit to unit:

- **Pedal resistance.** The ring is fed through R19 220R, so toe tops out at the pedal's resistance over that resistance plus 220R: about 97.8% for a 10K pedal, 99.1% for 25K and 99.6% for 50K.
- **The pedal itself.** Many pedals don't drive their pot to its ends, and some have a range trim.
- **The Seed.** ADC offset and gain differ a little from Seed to Seed.
- **libDaisy.** On `f7727ed`, every reading is also scaled by 31/32 (see [Knobs](#knobs)). A 10K pedal at toe then reads about 0.947.

On the first pedal, built against `f7727ed`, heel read 0.000 and toe 0.960.

Use a dead zone at each end so heel and toe reach 0.0 and 1.0. The values below are a starting point that covers a 10K pedal on either libDaisy; measure yours:

```cpp
float ExpressionAmount(float raw) {
  constexpr float kHeel = 0.03f, kToe = 0.92f;
  const float x = (raw - kHeel) / (kToe - kHeel);
  return x < 0.0f ? 0.0f : (x > 1.0f ? 1.0f : x);
}
```

With nothing plugged in, the first board reads about 4%, slightly above a pedal at heel. There is no plug detection, so firmware can't tell an empty jack from a pedal near heel. Treat the reading as a position either way.

To find `kHeel` and `kToe` for a pedal on a given unit, read it with the same firmware and libDaisy the effect uses. The [test harness](test_firmware/README.md) shows the reading in percent, on its Controls tab or with `bun test_firmware/tools/bbtest.ts status`. It is built against libDaisy v9.0.0, so multiply its figures by 0.96875 for an effect built against `f7727ed`.

The pedal's taper is the pedal's own. If its travel feels uneven, apply a curve after scaling, for example `x * x`.

## MIDI

MIDI IN and MIDI OUT are TRS Type A on the Seed's USART1. The defaults of libDaisy's `MidiUartHandler` are already USART1, TX D13 and RX D14 at 31250 baud, so a default `Config` works:

```cpp
daisy::MidiUartHandler midi;

// in main(), before StartAudio():
daisy::MidiUartHandler::Config midi_cfg;
midi.Init(midi_cfg);
midi.StartReceive();
```

### Receiving

Received bytes are parsed in the background into a queue. Read the queue from the main loop:

```cpp
midi.Listen();  // restarts reception after a UART error
while (midi.HasEvents()) {
  daisy::MidiEvent ev = midi.PopEvent();
  if (ev.type == daisy::MidiMessageType::ControlChange) {
    const auto cc = ev.AsControlChange();  // cc.channel, cc.control_number, cc.value
  }
}
```

`NoteOn`, `NoteOff`, `ProgramChange`, `PitchBend` and the other types have matching `As…()` accessors in libDaisy's `hid/MidiEvent.h`.

### Sending

`midi.SendMessage(bytes, size)` waits until every byte is sent, 0.32 ms per byte at 31250 baud. Call it from the main loop, not the audio callback: a 3-byte message blocks for about 1 ms, the length of a 48-sample block.

On the first board, a saturated MIDI output stream raises the audio noise floor by about 9 dB (see [AUDIO_TEST.md](test_firmware/docs/AUDIO_TEST.md#midi_tx-noise)). Send on change, not continuously, and add hysteresis when the source is a knob or the expression pedal so ADC jitter doesn't stream messages. The example below does both.

Never leave a TS (mono) plug in MIDI OUT. It shorts the ring to the sleeve through R23 alone. See [MIDI Output](README.md#midi-output).

## Example

This example is a volume pedal that uses every control the `Hothouse` class doesn't cover. It needs the [expression patch](#adding-it-to-the-hothouse-class).

```cpp
// A volume pedal that uses every BurningBungalow control.
//   FOOTSWITCH_2  effect on/off, LED_2 lit when on. It starts bypassed at
//                 full volume: the controls below only act once FS2 turns the
//                 effect on. FS1 is unused, apart from the bootloader gesture.
//   KNOB_1        maximum level
//   TOGGLESWITCH_1 UP: the expression pedal scales the level
//                  MIDDLE: knob only
//                  DOWN: MIDI CC 7 on MIDI IN scales the level
//   MIDI OUT      the expression pedal as CC 11 on channel 1
#include <cmath>

#include "daisy_seed.h"
#include "hothouse.h"

using clevelandmusicco::Hothouse;
using daisy::AudioHandle;
using daisy::Led;
using daisy::MidiEvent;
using daisy::MidiMessageType;
using daisy::MidiUartHandler;
using daisy::SaiHandle;

Hothouse hw;
MidiUartHandler midi;
Led led_bypass;

bool bypass = true;
volatile float exp_amount = 0.0f;   // audio callback -> main loop
volatile float midi_volume = 1.0f;  // main loop -> audio callback

// The pedal's raw 0-1 reading to 0-1 travel, with a dead zone at each end so
// heel down reaches 0 and toe down reaches 1. Measure your own pedal.
float ExpressionAmount(float raw) {
  constexpr float kHeel = 0.03f, kToe = 0.92f;
  const float x = (raw - kHeel) / (kToe - kHeel);
  return x < 0.0f ? 0.0f : (x > 1.0f ? 1.0f : x);
}

void AudioCallback(AudioHandle::InputBuffer in, AudioHandle::OutputBuffer out,
                   size_t size) {
  hw.ProcessAllControls();

  if (hw.switches[Hothouse::FOOTSWITCH_2].RisingEdge()) bypass = !bypass;
  led_bypass.Set(bypass ? 0.0f : 1.0f);
  led_bypass.Update();

  const float exp = ExpressionAmount(hw.GetExpressionValue());
  exp_amount = exp;

  float gain = hw.GetKnobValue(Hothouse::KNOB_1);
  switch (hw.GetToggleswitchPosition(Hothouse::TOGGLESWITCH_1)) {
    case Hothouse::TOGGLESWITCH_UP: gain *= exp; break;
    case Hothouse::TOGGLESWITCH_DOWN: gain *= midi_volume; break;
    default: break;  // MIDDLE: the knob alone
  }
  if (bypass) gain = 1.0f;

  for (size_t i = 0; i < size; ++i) {
    out[0][i] = in[0][i] * gain;
    out[1][i] = in[1][i] * gain;
  }
}

int main() {
  hw.Init();
  hw.SetAudioBlockSize(48);  // 1 ms callbacks at 48 kHz
  hw.SetAudioSampleRate(SaiHandle::Config::SampleRate::SAI_48KHZ);

  led_bypass.Init(hw.seed.GetPin(Hothouse::LED_2), false,
                  hw.AudioCallbackRate());

  // The defaults are USART1 with TX on D13 (MIDI OUT) and RX on D14 (MIDI IN).
  MidiUartHandler::Config midi_cfg;
  midi.Init(midi_cfg);
  midi.StartReceive();

  hw.StartAdc();
  hw.StartAudio(AudioCallback);

  float last_sent = -10.0f;
  while (true) {
    midi.Listen();
    while (midi.HasEvents()) {
      MidiEvent ev = midi.PopEvent();
      if (ev.type == MidiMessageType::ControlChange) {
        const auto cc = ev.AsControlChange();
        if (cc.control_number == 7) midi_volume = cc.value / 127.0f;
      }
    }

    // Send only when the pedal has moved more than 3/4 of a step, so ADC
    // jitter does not stream CCs.
    const float pos = exp_amount * 127.0f;
    if (std::fabs(pos - last_sent) > 0.75f) {
      const uint8_t value = uint8_t(std::lround(pos));
      uint8_t msg[3] = {0xB0, 11, value};  // CC 11 on channel 1
      midi.SendMessage(msg, 3);
      last_sent = value;
    }

    hw.CheckResetToBootloader();
    hw.DelayMs(1);
  }
}
```

## Flashing

The Seed can run firmware from its internal flash, or from QSPI flash through the Daisy bootloader. libDaisy's `APP_TYPE`, set in the project `Makefile` before the line that includes libDaisy's core `Makefile`, picks one:

| | INTERNAL FLASH (`APP_TYPE = BOOT_NONE`) | DAISY BOOTLOADER (`APP_TYPE = BOOT_SRAM`) |
| :--- | :--- | :--- |
| Used by | HothouseExamples projects (libDaisy's default) | The [test harness](test_firmware/README.md) |
| Size limit | 128 KB | 480 KB (the bootloader copies the image from QSPI to SRAM) |
| Flash address | `0x08000000` | `0x90040000` |
| Enter DFU | Hold BOOT, tap RESET; or hold both footswitches for 2 s (`hw.CheckResetToBootloader()`) | Tap RESET, then press BOOT while the Seed's LED pulses (the bootloader's 2.5 s window) |
| Program | `make program-dfu` in the project directory | `make program-dfu` in the project directory |

The two don't mix. The Daisy bootloader itself lives at `0x08000000`, so flashing an internal-flash image replaces it. Going back to the test harness afterwards takes two steps:

1. Put the Seed in the STM32 bootloader (hold BOOT, tap RESET) and run `make -C test_firmware/daisy program-boot` to reinstall the Daisy bootloader.
2. Flash the harness as its README describes.

With `BOOT_SRAM`, `hw.CheckResetToBootloader()` still restarts into the STM32 bootloader, not the Daisy bootloader, so the footswitch gesture can't load a `BOOT_SRAM` image. To keep the gesture, call `daisy::System::ResetToBootloader(daisy::System::BootloaderMode::DAISY_INFINITE_TIMEOUT)` from your own two-footswitch check.

While the test harness is running, `bun test_firmware/tools/bbtest.ts flash path/to/effect.bin` puts the Seed into the Daisy bootloader over USB and flashes a `BOOT_SRAM` image without pressing any buttons. It then waits 20 s for the test firmware's Identity Reply, so it ends with `the test firmware did not answer` and exit code 1 after a successful flash of anything else.

## Checking The Hardware

When a control misbehaves, flash the [test harness](test_firmware/README.md). It shows each knob and the expression pedal raw and in percent, decodes the toggles, counts footswitch presses and contact bounce, drives the LEDs, and tests MIDI IN and OUT with a loopback cable. If the harness passes, the problem is in the effect firmware.
