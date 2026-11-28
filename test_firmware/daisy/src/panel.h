// The panel's fast interrupt: TIM5 at 50 kHz drives LED1/LED2's 8-bit software PWM (195.3125 Hz; PA4 has no timer
// channel) and, every 10th tick (5 kHz), samples FS1/FS2 for their debounce and bounce counts. libDaisy-dependent.
#pragma once

#include <cstdint>

namespace panel {

constexpr uint32_t kTickHz = 50000;
constexpr int kFsDivider = 10;      // FS sampled at 5 kHz
constexpr int kStableSamples = 50;  // 10 ms of one level debounces it

struct Counts {
    uint16_t presses[2], releases[2], edges[2];
    uint8_t down;  // debounced: bit 0 FS1, bit 1 FS2
};

// Starts TIM5 (after bbboard::Init).
void Init();
// LED i (0/1) on for duty/256 of each PWM period: 0 off, 255 constantly on.
void SetDuty(int i, uint8_t duty);
uint8_t Duty(int i);
Counts Read();
void ResetCounts();

}  // namespace panel
