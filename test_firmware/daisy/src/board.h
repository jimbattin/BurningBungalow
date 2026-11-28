// The BurningBungalow main board (a HotHouse fork with expression input, MIDI IN and MIDI OUT) on the Daisy Seed.
// Pins, from the KiCad netlists (../../README.md "Pinout"; ../../../README.md for the expression and MIDI circuits):
//   knobs 1-6 = D16-D21 (ADC, pots across 3V3_A/GND), EXP = A0 (D15, PC0; about 4 % with no plug, no plug detection);
//   SW1 up/down = D9/D10, SW2 = D7/D8, SW3 = D5/D6; FS1 = D25, FS2 = D26: grounded = active, internal pull-ups;
//   LED1 = D22 (PA5), LED2 = D23 (PA4): high = on, through 1K (PA4 has no timer channel: panel.cpp's software PWM);
//   MIDI OUT = D13 (PB6, USART1 TX), MIDI IN = D14 (PB7, USART1 RX).
// libDaisy-dependent.
#pragma once

#include <cstdint>

#include "daisy_seed.h"

namespace bbboard {

constexpr uint8_t kBoardId = 1;  // the Identity Reply's board byte (link.h): 1 = HotHouse
constexpr const char* kName = "hothouse";
constexpr int kAdcChannels = 7;  // knobs 1-6, then EXP
constexpr int kToggles = 3;      // SW1-SW3
constexpr int kFootswitches = 2;
constexpr int kLeds = 2;

inline daisy::DaisySeed hw;

namespace detail {
inline daisy::GPIO toggle[2 * kToggles];  // SW1 up, SW1 down, SW2 up, ...
inline daisy::GPIO fs[kFootswitches];
inline daisy::GPIO led[kLeds];
}  // namespace detail

// Seed at 480 MHz, 48 kHz audio in blocks of 64, the seven ADC channels, the switch inputs and the LEDs (off).
inline void Init() {
    using namespace daisy;
    hw.Configure();
    hw.Init(true);
    hw.SetAudioSampleRate(SaiHandle::Config::SampleRate::SAI_48KHZ);
    hw.SetAudioBlockSize(64);
    static constexpr Pin kAdcPins[kAdcChannels] = {seed::D16, seed::D17, seed::D18, seed::D19,
                                                   seed::D20, seed::D21, seed::A0};
    AdcChannelConfig cfg[kAdcChannels];
    for (int i = 0; i < kAdcChannels; ++i) cfg[i].InitSingle(kAdcPins[i]);
    hw.adc.Init(cfg, kAdcChannels);
    hw.adc.Start();
    static constexpr Pin kTogglePins[2 * kToggles] = {seed::D9, seed::D10, seed::D7, seed::D8, seed::D5, seed::D6};
    for (int i = 0; i < 2 * kToggles; ++i) detail::toggle[i].Init(kTogglePins[i], GPIO::Mode::INPUT, GPIO::Pull::PULLUP);
    detail::fs[0].Init(seed::D25, GPIO::Mode::INPUT, GPIO::Pull::PULLUP);
    detail::fs[1].Init(seed::D26, GPIO::Mode::INPUT, GPIO::Pull::PULLUP);
    detail::led[0].Init(seed::D22, GPIO::Mode::OUTPUT);
    detail::led[1].Init(seed::D23, GPIO::Mode::OUTPUT);
    for (GPIO& l : detail::led) l.Write(false);
}

// ADC channel i (0-5 knobs 1-6, 6 EXP), 0-65535.
inline uint16_t Adc(int i) { return hw.adc.Get(i); }
// Toggle t (0-2: SW1-SW3): bit 0 its up pin is low, bit 1 its down pin is low.
inline uint8_t TogglePins(int t) {
    return uint8_t((detail::toggle[2 * t].Read() ? 0 : 1) | (detail::toggle[2 * t + 1].Read() ? 0 : 2));
}
// Footswitch f (0/1: FS1/FS2) is grounded (pressed).
inline bool FsLow(int f) { return !detail::fs[f].Read(); }
inline void Led(int i, bool on) { detail::led[i].Write(on); }

}  // namespace bbboard
