#include "spectrum.h"

#include <gtest/gtest.h>

#include <cmath>
#include <vector>

#include "cmsis_rfft.h"

using namespace bbspec;

namespace {

std::vector<float> Spectrum(Window w, const std::vector<float>& x) {
    static CmsisRfft fft;
    EXPECT_TRUE(fft.Init());
    static float win[kFft];
    FillWindow(w, win);
    static Welch welch(win, fft);
    welch.Reset();
    for (size_t s = 0; s + kFft <= x.size(); s += kHop) welch.Add(&x[s]);
    EXPECT_EQ(welch.segments(), kSegments);
    std::vector<float> p(kBins);
    welch.Finish(p.data());
    return p;
}

double Dbfs(double p) { return 10 * std::log10(p / 0.5); }

TEST(Spectrum, RectToneIsBinCentred) {
    float tone[kFft];
    FillTone(tone);
    std::vector<float> x(kCaptureFrames);
    for (size_t n = 0; n < x.size(); ++n) x[n] = tone[n % kFft];
    const std::vector<float> p = Spectrum(Window::kRect, x);
    EXPECT_NEAR(p[kToneBin], 0.03125, 1e-5);
    for (size_t k = 0; k < kBins; ++k) {
        if (k != kToneBin) {
            EXPECT_LT(p[k], 1e-12 * p[kToneBin]) << k;
        }
    }
}

TEST(Spectrum, BlackmanHarrisEnbw) {
    float w[kFft];
    FillWindow(Window::kBlackmanHarris4, w);
    EXPECT_NEAR(Enbw(w), 2.0044, 0.001);
    FillWindow(Window::kRect, w);
    EXPECT_FLOAT_EQ(Enbw(w), 1.0f);
}

TEST(Spectrum, WhiteNoiseFloor) {
    const double sigma = 0.01, a = sigma * std::sqrt(3.0);  // uniform on [-a, a]
    uint32_t seed = 12345;
    std::vector<float> x(kCaptureFrames);
    for (float& v : x) {
        seed = seed * 1664525u + 1013904223u;
        v = float(a * (2.0 * (seed >> 8) / double(1u << 24) - 1.0));
    }
    const std::vector<float> p = Spectrum(Window::kBlackmanHarris4, x);
    float w[kFft];
    FillWindow(Window::kBlackmanHarris4, w);
    double sum = 0;
    for (size_t k = 1; k <= kBins - 2; ++k) sum += p[k];
    EXPECT_NEAR(sum / Enbw(w), sigma * sigma, 0.05 * sigma * sigma);
}

TEST(Spectrum, OffBinSinePeak) {
    const double pi = 3.14159265358979323846;
    std::vector<float> x(kCaptureFrames);
    for (size_t n = 0; n < x.size(); ++n) x[n] = float(0.25 * std::sin(2 * pi * 1001.0 * double(n) / 48000.0));
    const std::vector<float> p = Spectrum(Window::kBlackmanHarris4, x);
    size_t peak = 1;
    for (size_t k = 1; k < kBins; ++k)
        if (p[k] > p[peak]) peak = k;
    EXPECT_EQ(peak, 85u);
    EXPECT_NEAR(Dbfs(p[peak]), -12.04, 1.0);
}

}  // namespace
