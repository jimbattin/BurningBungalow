// bbspec::Fft on CMSIS-DSP's arm_rfft_fast_f32, for the firmware and (built with __GNUC_PYTHON__) the host tests.
#pragma once

#include "arm_math.h"
#include "spectrum.h"

namespace bbspec {

class CmsisRfft final : public Fft {
public:
    // False when CMSIS lacks the 4096-point tables (cmsis_fft.mk's CMSIS_FFT_DEFS).
    bool Init() { return arm_rfft_fast_init_f32(&s_, kFft) == ARM_MATH_SUCCESS; }
    void Forward(float* in, float* out) override { arm_rfft_fast_f32(&s_, in, out, 0); }

private:
    arm_rfft_fast_instance_f32 s_{};
};

}  // namespace bbspec
