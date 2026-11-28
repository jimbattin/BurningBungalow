// The audio test's capture analysis on the pedal (docs/AUDIO_TEST.md): the test tone, the windows and the
// Welch-averaged power spectrum the host pulls. Host-portable (no libDaisy): tests/spectrum_test.cpp covers it with
// CMSIS-DSP compiled for the host.
#pragma once

#include <cmath>
#include <cstddef>
#include <cstdint>

namespace bbspec {

constexpr size_t kFft = 4096;                 // CMSIS arm_rfft_fast_f32's largest size
constexpr size_t kBins = kFft / 2 + 1;        // 2049: DC to Nyquist
constexpr size_t kHop = kFft / 2;             // 50 % overlap
constexpr size_t kCaptureFrames = 24 * kFft;  // 98304 frames, 2.048 s at 48 kHz
constexpr size_t kSegments = (kCaptureFrames - kFft) / kHop + 1;  // 47
constexpr size_t kToneBin = 85;               // 996.09375 Hz: 85 cycles per kFft samples
constexpr float kToneAmp = 0.25f;             // -12.04 dB re a full-scale sine
constexpr uint32_t kSettleMs = 500;
static_assert(kSegments == 47, "47 Welch segments");

enum class Window : uint8_t { kRect, kBlackmanHarris4 };

// One period of the test tone: kToneBin cycles in kFft samples, amplitude kToneAmp.
inline void FillTone(float* t) {
    const double pi = 3.14159265358979323846;
    for (size_t n = 0; n < kFft; ++n) t[n] = float(kToneAmp * std::sin(2.0 * pi * double(kToneBin * n) / double(kFft)));
}

// kRect: all ones. kBlackmanHarris4: the periodic 4-term Blackman-Harris (-92 dB sidelobes).
inline void FillWindow(Window w, float* out) {
    const double pi = 3.14159265358979323846;
    for (size_t n = 0; n < kFft; ++n) {
        if (w == Window::kRect) {
            out[n] = 1.0f;
            continue;
        }
        const double x = 2.0 * pi * double(n) / double(kFft);
        out[n] = float(0.35875 - 0.48829 * std::cos(x) + 0.14128 * std::cos(2 * x) - 0.01168 * std::cos(3 * x));
    }
}

// Equivalent noise bandwidth in bins: N * sum(w^2) / sum(w)^2.
inline float Enbw(const float* w) {
    double s1 = 0, s2 = 0;
    for (size_t n = 0; n < kFft; ++n) {
        s1 += w[n];
        s2 += double(w[n]) * w[n];
    }
    return float(double(kFft) * s2 / (s1 * s1));
}

// A real forward FFT of kFft points with CMSIS arm_rfft_fast_f32's output packing: out[0] = Re X[0],
// out[1] = Re X[N/2], then Re/Im of X[1..N/2-1]. in is clobbered.
class Fft {
public:
    virtual void Forward(float* in, float* out) = 0;

protected:
    ~Fft() = default;
};

// Welch's averaged periodogram, one-sided and normalised so that a bin-centred sine of amplitude A reads A^2/2:
// p[k] = (2 / (S1^2 M)) sum_m |X_m[k]|^2 for 1 <= k <= N/2-1, without the 2 at DC and Nyquist (S1 = sum w,
// M segments). Each segment's mean is removed before the window.
class Welch {
public:
    Welch(const float* window, Fft& fft) : window_(window), fft_(fft) { Reset(); }

    void Reset() {
        for (double& a : acc_) a = 0;
        segments_ = 0;
        s1_ = 0;
        for (size_t n = 0; n < kFft; ++n) s1_ += window_[n];
    }

    void Add(const float* segment) {
        double mean = 0;
        for (size_t n = 0; n < kFft; ++n) mean += segment[n];
        mean /= double(kFft);
        for (size_t n = 0; n < kFft; ++n) seg_[n] = float((segment[n] - mean) * window_[n]);
        fft_.Forward(seg_, out_);
        acc_[0] += double(out_[0]) * out_[0];
        acc_[kBins - 1] += double(out_[1]) * out_[1];
        for (size_t k = 1; k < kBins - 1; ++k) {
            const double re = out_[2 * k], im = out_[2 * k + 1];
            acc_[k] += re * re + im * im;
        }
        ++segments_;
    }

    void Finish(float* p) const {
        const double scale = segments_ == 0 ? 0.0 : 1.0 / (s1_ * s1_ * double(segments_));
        for (size_t k = 0; k < kBins; ++k) {
            const double edge = k == 0 || k == kBins - 1 ? 1.0 : 2.0;
            p[k] = float(edge * scale * acc_[k]);
        }
    }

    size_t segments() const { return segments_; }

private:
    const float* window_;
    Fft& fft_;
    double s1_ = 0;
    size_t segments_ = 0;
    float seg_[kFft];
    float out_[kFft];
    double acc_[kBins];
};

}  // namespace bbspec
