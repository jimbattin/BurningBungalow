// bbtest: the BurningBungalow test harness firmware (../README.md). The host (web UI or tools/bbtest.ts) drives it
// over the USB-MIDI link (link.h, docs/PROTOCOL.md): it streams the controls (knobs, EXP, toggles, footswitches),
// sets the LEDs' PWM, plays the chimes on MIDI OUT, runs the MIDI OUT -> IN loopback test and captures the audio
// loopback for the host's analysis (spectrum.h, docs/AUDIO_TEST.md).
#include <cmath>
#include <cstring>
#include <new>

#include "board.h"
#include "chimes.h"
#include "cmsis_rfft.h"
#include "daisy_seed.h"
#include "link.h"
#include "midi_loop.h"
#include "panel.h"
#include "spectrum.h"
#include "spsc_ring.h"
#include "usb_link.h"

using namespace daisy;

namespace {

constexpr int kAdc = bbboard::kAdcChannels;

// ---- Audio ----

float gTone[bbspec::kFft];
DSY_SDRAM_BSS float gCap[2][bbspec::kCaptureFrames];
DSY_SDRAM_BSS float gSpec[2][bbspec::kBins];
float gWin[bbspec::kFft];
bbspec::CmsisRfft gFft;
// The Welch accumulator and its work buffers (49 KB) live in SDRAM, constructed in main once SDRAM is up: .bss is
// DTCM, which also holds the stack.
alignas(bbspec::Welch) DSY_SDRAM_BSS uint8_t gWelchMem[sizeof(bbspec::Welch)];
bbspec::Welch* gWelch = nullptr;
bool gFftOk = false;

enum class Cap : uint8_t { kIdle, kSettling, kRecording, kComputing };
volatile Cap gCapState = Cap::kIdle;
volatile bool gToneOn[2] = {false, false};
uint32_t gPhase = 0;    // audio callback only
size_t gCapPos = 0;     // audio callback while kRecording
struct AdcAcc {
    uint16_t min, max;
    uint64_t sum, sumSq;
    uint32_t n;
};
AdcAcc gCapAdc[kAdc];  // audio callback while kRecording
// The CONTROLS window's ADC extremes: the audio callback widens them, the main loop copies and resets them.
volatile uint16_t gWinMin[kAdc], gWinMax[kAdc];

void ResetWindow() {
    for (int i = 0; i < kAdc; ++i) {
        gWinMin[i] = 0xFFFF;
        gWinMax[i] = 0;
    }
}

void AudioCallback(AudioHandle::InputBuffer in, AudioHandle::OutputBuffer out, size_t size) {
    const bool l = gToneOn[0], r = gToneOn[1];
    for (size_t i = 0; i < size; ++i) {
        const float t = gTone[gPhase];
        out[0][i] = l ? t : 0.0f;
        out[1][i] = r ? t : 0.0f;
        gPhase = (gPhase + 1) & (bbspec::kFft - 1);
    }
    uint16_t adc[kAdc];
    for (int i = 0; i < kAdc; ++i) {
        adc[i] = bbboard::Adc(i);
        if (adc[i] < gWinMin[i]) gWinMin[i] = adc[i];
        if (adc[i] > gWinMax[i]) gWinMax[i] = adc[i];
    }
    if (gCapState != Cap::kRecording) return;
    const size_t n = size < bbspec::kCaptureFrames - gCapPos ? size : bbspec::kCaptureFrames - gCapPos;
    std::memcpy(&gCap[0][gCapPos], in[0], n * sizeof(float));
    std::memcpy(&gCap[1][gCapPos], in[1], n * sizeof(float));
    for (int i = 0; i < kAdc; ++i) {
        AdcAcc& a = gCapAdc[i];
        if (adc[i] < a.min) a.min = adc[i];
        if (adc[i] > a.max) a.max = adc[i];
        a.sum += adc[i];
        a.sumSq += uint64_t(adc[i]) * adc[i];
        ++a.n;
    }
    gCapPos += n;
    if (gCapPos >= bbspec::kCaptureFrames) gCapState = Cap::kComputing;
}

// ---- MIDI UART ----

UartHandler gUart;
DMA_BUFFER_MEM_SECTION uint8_t gUartDma[256];
SpscRing<uint8_t, 2048> gMidiRx;  // UART DMA callback -> main loop
uint32_t gMidiRxBytes = 0, gMidiTxBytes = 0, gUsbFillBytes = 0;

void OnUartRx(uint8_t* data, size_t size, void*, UartHandler::Result) {
    for (size_t i = 0; i < size; ++i) gMidiRx.Push(data[i]);
}

void InitUart() {
    UartHandler::Config c;
    c.periph = UartHandler::Config::Peripheral::USART_1;
    c.mode = UartHandler::Config::Mode::TX_RX;
    c.pin_config.tx = Pin(PORTB, 6);
    c.pin_config.rx = Pin(PORTB, 7);
    c.baudrate = 31250;
    gUart.Init(c);
    gUart.DmaListenStart(gUartDma, sizeof gUartDma, OnUartRx, nullptr);
}

void MidiSend(const uint8_t* bytes, size_t n) {
    // 0.32 ms per byte at 31250 baud; the timeout covers the whole transfer.
    gUart.BlockingTransmit(const_cast<uint8_t*>(bytes), n, 1000);
    gMidiTxBytes += n;
}

// ---- Host state ----

bool gWatch = false;
uint32_t gLastControls = 0;
bbchimes::Player gChimes;
bool gLoopPending = false;
bool gHaveSpectrum = false;
struct SpectrumRequest {
    bool pending;
    uint8_t ch, count;
    uint16_t offset;
} gSpecReq{};
// The running capture.
bblink::Condition gCond = bblink::Condition::kIdle;
uint32_t gCapT0 = 0;
uint8_t gSavedDuty[2] = {0, 0};
bool gDonePending = false;
bblink::CaptureDone gDone{};

bool CaptureBusy() { return gCapState != Cap::kIdle || gDonePending; }

const char* SeedName(DaisySeed::BoardVersion v) {
    using V = DaisySeed::BoardVersion;
    switch (v) {
        case V::DAISY_SEED: return "rev4-ak4556";
        case V::DAISY_SEED_1_1: return "1.1-wm8731";
        case V::DAISY_SEED_2_DFM: return "2dfm-pcm3060";
        case V::DAISY_SEED_1_2: return "1.2-pcm3060";
        case V::DAISY_SEED_3: return "3-tac5242";
    }
    return "unknown";
}

void OnHello() {
    DaisySeed& hw = bbboard::hw;
    bbusb::Log("bbtest %s seed %s sysclk %lu MHz audio %lu Hz block %u build %s", bbboard::kName,
               SeedName(hw.CheckBoardVersion()), static_cast<unsigned long>(System::GetSysClkFreq() / 1000000),
               static_cast<unsigned long>(std::lround(hw.AudioSampleRate())), unsigned(hw.AudioBlockSize()), kBuildId);
    if (!gFftOk) bbusb::Log("fft init failed");
}

// Each chime message: out on MIDI OUT, then a MIDI_TX event.
void ChimeEmit(const uint8_t* msg) {
    MidiSend(msg, 3);
    bbusb::Tx().AppendMidiBytes(bblink::kMidiTx, System::GetNow(), msg, 3);
}

void StopChimes() {
    if (!gChimes.Playing()) return;
    gChimes.Stop(ChimeEmit);
    bbusb::Log("chimes stopped");
}

void StartCapture(bblink::Condition c) {
    StopChimes();
    for (int i = 0; i < 2; ++i) {
        gSavedDuty[i] = panel::Duty(i);
        panel::SetDuty(i, c == bblink::Condition::kLedPwm ? 128 : 0);
    }
    gToneOn[0] = c == bblink::Condition::kToneL;
    gToneOn[1] = c == bblink::Condition::kToneR;
    gMidiRxBytes = gMidiTxBytes = gUsbFillBytes = 0;
    gCond = c;
    gCapT0 = System::GetNow();
    gCapState = Cap::kSettling;
}

bool OnCommand(uint8_t cmd, const uint8_t* p, size_t n) {
    using bblink::Result;
    bblink::TxBuffer& tx = bbusb::Tx();
    switch (cmd) {
        case bblink::kWatch:
            if (n != 1 || p[0] > 1) return tx.AppendResult(cmd, Result::kBadRequest), true;
            gWatch = p[0] == 1;
            // The first frame's window starts now, not at the last frame of an earlier WATCH.
            __disable_irq();
            ResetWindow();
            __enable_irq();
            gLastControls = System::GetNow() - bblink::kControlsPeriodMs;
            tx.AppendResult(cmd, Result::kOk);
            return true;
        case bblink::kResetCounts:
            panel::ResetCounts();
            gMidiRxBytes = gMidiTxBytes = 0;
            tx.AppendResult(cmd, Result::kOk);
            return true;
        case bblink::kLed: {
            const uint32_t duty = n == 3 ? bblink::GetSeptets(p + 1, 2) : 0;
            if (n != 3 || p[0] > 1 || duty > 255) return tx.AppendResult(cmd, Result::kBadRequest), true;
            if (CaptureBusy()) return tx.AppendResult(cmd, Result::kBusy), true;
            panel::SetDuty(p[0], uint8_t(duty));
            tx.AppendResult(cmd, Result::kOk);
            return true;
        }
        case bblink::kChimes:
            if (n != 2 || p[0] > 1 || p[1] > bbchimes::kAllChannels)
                return tx.AppendResult(cmd, Result::kBadRequest), true;
            if (p[0] == 0) {
                StopChimes();
            } else {
                if (CaptureBusy() || gLoopPending) return tx.AppendResult(cmd, Result::kBusy), true;
                StopChimes();
                gChimes.Start(System::GetNow(), p[1]);
            }
            tx.AppendResult(cmd, Result::kOk);
            return true;
        case bblink::kMidiLoop:
            if (n != 0) return tx.AppendResult(cmd, Result::kBadRequest), true;
            if (CaptureBusy() || gLoopPending) return tx.AppendResult(cmd, Result::kBusy), true;
            gLoopPending = true;
            return true;
        case bblink::kCapture:
            if (n != 1 || p[0] >= bblink::kConditions) return tx.AppendResult(cmd, Result::kBadRequest), true;
            if (CaptureBusy() || gLoopPending) return tx.AppendResult(cmd, Result::kBusy), true;
            StartCapture(bblink::Condition(p[0]));
            return true;
        case bblink::kSpectrumRead: {
            if (n != 4) return tx.AppendResult(cmd, Result::kBadRequest), true;
            const uint16_t offset = uint16_t(bblink::GetSeptets(p + 1, 2));
            const uint8_t count = p[3];
            if (p[0] > 1 || count == 0 || count > bblink::kMaxSpectrumBins || offset + count > bbspec::kBins)
                return tx.AppendResult(cmd, Result::kBadRequest), true;
            if (CaptureBusy()) return tx.AppendResult(cmd, Result::kBusy), true;
            if (!gHaveSpectrum) return tx.AppendResult(cmd, Result::kNoData), true;
            gSpecReq = {true, p[0], count, offset};
            return true;
        }
        default: return false;
    }
}

// Incoming MIDI: to the host as MIDI_RX events of up to 64 bytes; counted only while a capture runs.
void DrainMidiRx() {
    uint8_t buf[bblink::kMaxMidiBytes];
    for (;;) {
        if (CaptureBusy()) {
            uint8_t b;
            while (gMidiRx.Pop(b)) ++gMidiRxBytes;
            return;
        }
        if (!bbusb::Room(4 + bblink::Packed7Size(sizeof buf))) return;
        size_t n = 0;
        while (n < sizeof buf && gMidiRx.Pop(buf[n])) ++n;
        if (n == 0) return;
        gMidiRxBytes += n;
        bbusb::Tx().AppendMidiBytes(bblink::kMidiRx, System::GetNow(), buf, n);
    }
}

void PollChimes() {
    if (!gChimes.Playing()) return;
    // Room for 16 MIDI_TX events (All channels) and the done line.
    if (!bbusb::Room(16 * 24 + 32)) return;
    gChimes.Poll(System::GetNow(), ChimeEmit);
    if (!gChimes.Playing()) bbusb::Log("chimes done");
}

void Compute() {
    const bool tone = gCond == bblink::Condition::kToneL || gCond == bblink::Condition::kToneR;
    const bbspec::Window w = tone ? bbspec::Window::kRect : bbspec::Window::kBlackmanHarris4;
    bbspec::FillWindow(w, gWin);
    bblink::CaptureDone& d = gDone;
    d = {};
    d.condition = uint8_t(gCond);
    d.window = uint8_t(w);
    d.segments = uint16_t(bbspec::kSegments);
    d.fft = uint16_t(bbspec::kFft);
    d.settleMs = uint16_t(bbspec::kSettleMs);
    d.enbw = bbspec::Enbw(gWin);
    for (int ch = 0; ch < 2; ++ch) {
        gWelch->Reset();
        for (size_t s = 0; s < bbspec::kSegments; ++s) gWelch->Add(&gCap[ch][s * bbspec::kHop]);
        gWelch->Finish(gSpec[ch]);
        double sum = 0, sumSq = 0;
        float peak = 0;
        for (size_t i = 0; i < bbspec::kCaptureFrames; ++i) {
            const float x = gCap[ch][i];
            sum += x;
            sumSq += double(x) * x;
            if (std::fabs(x) > peak) peak = std::fabs(x);
        }
        d.channel[ch] = {float(std::sqrt(sumSq / bbspec::kCaptureFrames)), peak, float(sum / bbspec::kCaptureFrames)};
    }
    for (int i = 0; i < kAdc; ++i) {
        const AdcAcc& a = gCapAdc[i];
        const double mean = a.n ? double(a.sum) / a.n : 0.0;
        const double var = a.n ? double(a.sumSq) / a.n - mean * mean : 0.0;
        d.adc[i] = {a.n ? a.min : uint16_t(0), a.max, float(mean), float(std::sqrt(var > 0 ? var : 0.0))};
    }
    d.midiTxBytes = gMidiTxBytes;
    d.midiRxBytes = gMidiRxBytes;
    d.usbFillBytes = gUsbFillBytes;
}

void RunCapture() {
    switch (gCapState) {
        case Cap::kIdle: break;
        case Cap::kSettling:
            if (System::GetNow() - gCapT0 < bbspec::kSettleMs) break;
            for (AdcAcc& a : gCapAdc) a = {0xFFFF, 0, 0, 0, 0};
            gCapPos = 0;
            gCapState = Cap::kRecording;
            break;
        case Cap::kRecording:
            if (gCond == bblink::Condition::kMidiTx) {
                static const uint8_t kNote[3] = {0x90, 0x00, 0x00};
                MidiSend(kNote, sizeof kNote);
            } else if (gCond == bblink::Condition::kUsb) {
                while (bbusb::Tx().AppendFill()) gUsbFillBytes += 6 + bblink::kFillBytes;
            }
            break;
        case Cap::kComputing:
            Compute();
            for (int i = 0; i < 2; ++i) {
                panel::SetDuty(i, gSavedDuty[i]);
                gToneOn[i] = false;
            }
            gHaveSpectrum = true;
            gDonePending = true;
            gCapState = Cap::kIdle;
            break;
    }
    if (gDonePending && bbusb::Tx().AppendStruct(bblink::kCaptureDone, gDone)) gDonePending = false;
}

// The MIDI OUT -> MIDI IN loopback: the pattern out, everything that comes back until it is complete or quiet for
// kQuietMs, compared. Blocks the main loop for about 200-400 ms.
void RunLoopTest() {
    static uint8_t pattern[bbloop::kPatternBytes], rx[bbloop::kPatternBytes];
    StopChimes();
    const size_t n = bbloop::BuildPattern(pattern);
    uint8_t b;
    while (gMidiRx.Pop(b)) ++gMidiRxBytes;
    const uint32_t t0 = System::GetUs();
    MidiSend(pattern, n);
    size_t m = 0;
    uint32_t last = System::GetNow();
    while (m < n && System::GetNow() - last < bbloop::kQuietMs) {
        while (m < n && gMidiRx.Pop(b)) {
            rx[m++] = b;
            last = System::GetNow();
        }
    }
    const uint32_t elapsed = System::GetUs() - t0;
    gMidiRxBytes += m;
    const bbloop::Compare c = bbloop::CompareBytes(pattern, n, rx, m);
    const bblink::LoopResult r{uint16_t(n), c.received, c.firstMismatch, c.expected, c.got, elapsed};
    bbusb::Tx().AppendStruct(bblink::kLoopResult, r);
    gLoopPending = false;
}

void SendControls() {
    const uint32_t now = System::GetNow();
    if (!gWatch || CaptureBusy() || now - gLastControls < bblink::kControlsPeriodMs) return;
    if (!bbusb::Room(bblink::Packed7Size(sizeof(bblink::ControlsFrame)))) return;
    gLastControls = now;
    bblink::ControlsFrame f{};
    f.uptimeMs = now;
    __disable_irq();
    for (int i = 0; i < kAdc; ++i) {
        f.adcMin[i] = gWinMin[i];
        f.adcMax[i] = gWinMax[i];
    }
    ResetWindow();
    __enable_irq();
    for (int i = 0; i < kAdc; ++i) {
        f.adc[i] = bbboard::Adc(i);
        if (f.adcMin[i] > f.adcMax[i]) f.adcMin[i] = f.adcMax[i] = f.adc[i];  // no audio block in the window
    }
    for (int t = 0; t < bbboard::kToggles; ++t) f.togglePins[t] = bbboard::TogglePins(t);
    const panel::Counts c = panel::Read();
    f.fsDown = c.down;
    for (int i = 0; i < 2; ++i) {
        f.presses[i] = c.presses[i];
        f.releases[i] = c.releases[i];
        f.edges[i] = c.edges[i];
        f.ledDuty[i] = panel::Duty(i);
    }
    f.chimeStep = gChimes.Step();
    f.flags = uint8_t((CaptureBusy() ? 1 : 0) | (gLoopPending ? 2 : 0));
    f.midiRxBytes = gMidiRxBytes;
    f.midiTxBytes = gMidiTxBytes;
    bbusb::Tx().AppendStruct(bblink::kControls, f);
}

void SendSpectrum() {
    if (!gSpecReq.pending) return;
    if (!bbusb::Room(4 + bblink::Packed7Size(size_t(gSpecReq.count) * 4))) return;
    bbusb::Tx().AppendSpectrum(gSpecReq.ch, gSpecReq.offset, gSpecReq.count, &gSpec[gSpecReq.ch][gSpecReq.offset]);
    gSpecReq.pending = false;
}

}  // namespace

int main() {
    bbboard::Init();
    bbspec::FillTone(gTone);
    gFftOk = gFft.Init();
    gWelch = new (gWelchMem) bbspec::Welch(gWin, gFft);
    ResetWindow();
    InitUart();
    panel::Init();
    bbusb::Init(bbboard::hw);
    bbboard::hw.StartAudio(AudioCallback);
    OnHello();
    for (;;) {
        bbusb::Serve(OnHello, OnCommand);
        DrainMidiRx();
        PollChimes();
        RunCapture();
        if (gLoopPending) RunLoopTest();
        SendControls();
        SendSpectrum();
        bbusb::Flush();
    }
}
