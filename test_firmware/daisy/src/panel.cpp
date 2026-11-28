// panel.h.
#include "panel.h"

#include "board.h"
#include "daisy_seed.h"

using namespace daisy;

namespace panel {
namespace {

TimerHandle gTimer;
volatile uint8_t gDuty[2] = {0, 0};
uint8_t gPhase = 0;
int gDivider = 0;
// FS state, ISR only except through Read/ResetCounts.
bool gRaw[2] = {false, false};     // the last sample (true: grounded)
bool gStable[2] = {false, false};  // the debounced level
int gRun[2] = {0, 0};              // samples at gRaw's level
volatile uint16_t gPresses[2], gReleases[2], gEdges[2];
volatile uint8_t gDown = 0;

void OnTick(void*) {
    ++gPhase;  // wraps at 256
    for (int i = 0; i < 2; ++i) {
        const uint8_t d = gDuty[i];
        bbboard::Led(i, d == 255 || gPhase < d);
    }
    if (++gDivider < kFsDivider) return;
    gDivider = 0;
    for (int f = 0; f < 2; ++f) {
        const bool low = bbboard::FsLow(f);
        if (low != gRaw[f]) {
            gRaw[f] = low;
            gRun[f] = 0;
            gEdges[f] = uint16_t(gEdges[f] + 1);
        }
        if (gRun[f] < kStableSamples && ++gRun[f] == kStableSamples && gRaw[f] != gStable[f]) {
            gStable[f] = gRaw[f];
            if (gStable[f])
                gPresses[f] = uint16_t(gPresses[f] + 1);
            else
                gReleases[f] = uint16_t(gReleases[f] + 1);
            gDown = uint8_t((gStable[0] ? 1 : 0) | (gStable[1] ? 2 : 0));
        }
    }
}

}  // namespace

void Init() {
    for (int f = 0; f < 2; ++f) gRaw[f] = gStable[f] = bbboard::FsLow(f);
    gDown = uint8_t((gStable[0] ? 1 : 0) | (gStable[1] ? 2 : 0));
    TimerHandle::Config cfg;
    cfg.periph = TimerHandle::Config::Peripheral::TIM_5;
    cfg.dir = TimerHandle::Config::CounterDir::UP;
    cfg.enable_irq = true;
    gTimer.Init(cfg);
    gTimer.SetPeriod(gTimer.GetFreq() / kTickHz - 1);
    // ARR is preloaded: an update event loads the new period now rather than after the 32-bit default one.
    TIM5->EGR = TIM_EGR_UG;
    TIM5->SR = ~TIM_SR_UIF;
    gTimer.SetCallback(OnTick);
    gTimer.Start();
}

void SetDuty(int i, uint8_t duty) { gDuty[i] = duty; }
uint8_t Duty(int i) { return gDuty[i]; }

Counts Read() {
    Counts c;
    __disable_irq();
    for (int f = 0; f < 2; ++f) {
        c.presses[f] = gPresses[f];
        c.releases[f] = gReleases[f];
        c.edges[f] = gEdges[f];
    }
    c.down = gDown;
    __enable_irq();
    return c;
}

void ResetCounts() {
    __disable_irq();
    for (int f = 0; f < 2; ++f) gPresses[f] = gReleases[f] = gEdges[f] = 0;
    __enable_irq();
}

}  // namespace panel
