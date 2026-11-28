// The test harness's link over the Seed's USB MIDI port: SysEx `F0 7D 2B 01 <cmd> <payload> F7` (manufacturer 0x7D =
// non-commercial, device 0x2B, version 0x01), packed as USB-MIDI event packets. Host-portable (no libDaisy), so the
// host tests (tests/link_test.cpp) cover it. docs/PROTOCOL.md is the reference; web/src/link/protocol.ts mirrors it.
#pragma once

#include <cstddef>
#include <cstdint>
#include <cstring>

namespace bblink {

constexpr uint8_t kManufacturer = 0x7D, kDevice = 0x2B, kVersion = 0x01;
// Host -> pedal.
constexpr uint8_t kHello = 0x01, kDfu = 0x06, kWatch = 0x07, kResetCounts = 0x08, kLed = 0x20, kChimes = 0x21,
                  kMidiLoop = 0x22, kCapture = 0x23, kSpectrumRead = 0x24;
// Pedal -> host.
constexpr uint8_t kLog = 0x12, kResult = 0x14, kControls = 0x15, kMidiRx = 0x16, kMidiTx = 0x17, kLoopResult = 0x18,
                  kCaptureDone = 0x19, kSpectrum = 0x1A, kFill = 0x3F;

constexpr size_t kMaxPayload = 640;   // a pedal -> host payload
constexpr size_t kMaxLog = 120;       // a LOG's characters
constexpr size_t kMaxBuildId = 32;    // the Identity Reply's build id
constexpr size_t kMaxHostFrame = 64;  // the largest host -> pedal message
constexpr size_t kMaxMidiBytes = 64;  // a MIDI_RX / MIDI_TX event's bytes
constexpr size_t kMaxSpectrumBins = 127;  // a SPECTRUM_READ's count (one data byte)
constexpr size_t kFillBytes = 100;    // a FILL's payload, 0x55 each
constexpr uint32_t kControlsPeriodMs = 20;

enum class Result : uint8_t { kOk, kBadRequest, kBusy, kNoData };

// CAPTURE's condition (docs/AUDIO_TEST.md).
enum class Condition : uint8_t { kToneL, kToneR, kIdle, kMidiTx, kLedPwm, kUsb };
constexpr uint8_t kConditions = 6;

// Every struct travels as its little-endian bytes (the Cortex-M7 and the hosts are little-endian), Pack7'd.
#pragma pack(push, 1)
struct ControlsFrame {
    uint32_t uptimeMs;
    uint16_t adc[7], adcMin[7], adcMax[7];  // knobs 1-6 then EXP; min/max over the last 20 ms window
    uint8_t togglePins[3];                   // SW1-SW3: bit 0 up pin low, bit 1 down pin low
    uint8_t fsDown;                          // debounced: bit 0 FS1, bit 1 FS2
    uint16_t presses[2], releases[2], edges[2];
    uint8_t ledDuty[2];
    uint8_t chimeStep;  // 0xFF idle
    uint8_t flags;      // bit 0 capture busy, bit 1 loop test busy
    uint32_t midiRxBytes, midiTxBytes;
};
struct ChannelStats {
    float rms, peak, dc;
};
struct AdcStats {
    uint16_t min, max;
    float mean, stddev;
};
struct CaptureDone {
    uint8_t condition, window;
    uint16_t segments, fft, settleMs;
    float enbw;
    ChannelStats channel[2];
    AdcStats adc[7];
    uint32_t midiTxBytes, midiRxBytes, usbFillBytes;
};
struct LoopResult {
    uint16_t sent, received;
    int16_t firstMismatch;
    uint8_t expected, got;
    uint32_t elapsedUs;
};
#pragma pack(pop)
static_assert(sizeof(ControlsFrame) == 74, "ControlsFrame is 74 bytes");
static_assert(sizeof(CaptureDone) == 132, "CaptureDone is 132 bytes");
static_assert(sizeof(LoopResult) == 12, "LoopResult is 12 bytes");

// v as n 7-bit bytes, most significant first (u14: 2, u28: 4).
inline void PutSeptets(uint8_t* out, uint32_t v, int n) {
    for (int i = 0; i < n; ++i) out[i] = uint8_t((v >> (7 * (n - 1 - i))) & 0x7F);
}
inline uint32_t GetSeptets(const uint8_t* p, int n) {
    uint32_t v = 0;
    for (int i = 0; i < n; ++i) v = (v << 7) | (p[i] & 0x7F);
    return v;
}

// Pack7's output size for n bytes: one header byte per group of up to 7.
constexpr size_t Packed7Size(size_t n) { return n + (n + 6) / 7; }

// in[0, n) as 7-bit bytes: each group of up to 7 bytes becomes a header byte (bit i the MSB of the group's byte i),
// then the groups' bytes' low 7 bits. Returns Packed7Size(n).
inline size_t Pack7(const uint8_t* in, size_t n, uint8_t* out) {
    size_t m = 0;
    for (size_t g = 0; g < n; g += 7) {
        const size_t k = n - g < 7 ? n - g : 7;
        uint8_t head = 0;
        for (size_t i = 0; i < k; ++i) head |= uint8_t((in[g + i] >> 7) << i);
        out[m++] = head;
        for (size_t i = 0; i < k; ++i) out[m++] = in[g + i] & 0x7F;
    }
    return m;
}
// Pack7's inverse: false when a group has no data byte (m % 8 == 1) or any byte is >= 0x80; else n = m - ceil(m/8).
inline bool Unpack7(const uint8_t* in, size_t m, uint8_t* out, size_t& n) {
    if (m % 8 == 1) return false;
    for (size_t i = 0; i < m; ++i)
        if (in[i] >= 0x80) return false;
    n = 0;
    for (size_t g = 0; g < m; g += 8) {
        const uint8_t head = in[g];
        for (size_t i = 1; i < 8 && g + i < m; ++i) out[n++] = uint8_t(in[g + i] | (((head >> (i - 1)) & 1) << 7));
    }
    return true;
}

inline uint8_t Printable(uint8_t c) { return c >= 0x20 && c <= 0x7E ? c : uint8_t('?'); }

static_assert(4 + Packed7Size(kMaxSpectrumBins * 4) <= kMaxPayload, "a SPECTRUM fits");
static_assert(Packed7Size(sizeof(CaptureDone)) <= kMaxPayload, "a CAPTURE_DONE fits");
static_assert(4 + Packed7Size(kMaxMidiBytes) <= kMaxPayload, "a MIDI event fits");

class TxBuffer {
public:
    static constexpr size_t kCapacity = 2048;

    // The USB-MIDI bytes a complete SysEx message of n bytes takes.
    static constexpr size_t PacketBytes(size_t n) { return (n + 2) / 3 * 4; }
    // True when a SysEx message with an n-byte payload fits now.
    bool Room(size_t payload) const { return size_ + PacketBytes(6 + payload) <= kCapacity; }

    // Printable ASCII; other bytes become '?'. Truncated to kMaxLog chars.
    bool AppendLog(const char* text) {
        uint8_t p[kMaxLog];
        size_t n = 0;
        for (; n < kMaxLog && text[n]; n++) p[n] = Printable(uint8_t(text[n]));
        return AppendSysEx(kLog, p, n);
    }
    // Identity Reply: family 2B 00, member <board> 00, version 00 00 00 00, then buildId (printable ASCII; other bytes
    // become '?'; truncated to kMaxBuildId chars; empty becomes "unknown").
    bool AppendIdentity(uint8_t board, const char* buildId) {
        uint8_t msg[14 + kMaxBuildId + 1] = {0xF0, 0x7E, 0x7F, 0x06, 0x02, kManufacturer, kDevice,
                                            0x00, board,  0x00, 0x00,  0x00, 0x00, 0x00};
        size_t len = 14;
        if (!buildId || !buildId[0]) buildId = "unknown";
        for (size_t i = 0; i < kMaxBuildId && buildId[i]; i++) msg[len++] = Printable(uint8_t(buildId[i]));
        msg[len++] = 0xF7;
        return AppendRaw(msg, len);
    }
    // RESULT: the command answered and the code.
    bool AppendResult(uint8_t cmd, Result r) {
        const uint8_t p[2] = {uint8_t(cmd & 0x7F), uint8_t(r)};
        return AppendSysEx(kResult, p, sizeof p);
    }
    // Any of the structs above: Pack7 of its bytes.
    template <class T> bool AppendStruct(uint8_t cmd, const T& s) {
        uint8_t raw[sizeof(T)];
        std::memcpy(raw, &s, sizeof raw);
        uint8_t p[Packed7Size(sizeof(T))];
        return AppendSysEx(cmd, p, Pack7(raw, sizeof raw, p));
    }
    // MIDI_RX / MIDI_TX: the time (u28 ms, wrapping), then Pack7 of the n (1-kMaxMidiBytes) MIDI bytes.
    bool AppendMidiBytes(uint8_t cmd, uint32_t tMs, const uint8_t* bytes, size_t n) {
        if (n == 0 || n > kMaxMidiBytes) return false;
        uint8_t p[4 + Packed7Size(kMaxMidiBytes)];
        PutSeptets(p, tMs & 0x0FFFFFFF, 4);
        return AppendSysEx(cmd, p, 4 + Pack7(bytes, n, p + 4));
    }
    // SPECTRUM: the channel, the first bin (u14), the count (1-kMaxSpectrumBins), then Pack7 of the bins as float32 LE.
    bool AppendSpectrum(uint8_t ch, uint16_t offset, uint8_t count, const float* bins) {
        if (count == 0 || count > kMaxSpectrumBins) return false;
        uint8_t raw[kMaxSpectrumBins * 4];
        std::memcpy(raw, bins, size_t(count) * 4);
        uint8_t p[4 + Packed7Size(sizeof raw)];
        p[0] = ch & 0x7F;
        PutSeptets(p + 1, offset, 2);
        p[3] = count;
        return AppendSysEx(kSpectrum, p, 4 + Pack7(raw, size_t(count) * 4, p + 4));
    }
    // FILL: kFillBytes of 0x55, which hosts ignore (the USB interference condition's traffic).
    bool AppendFill() {
        uint8_t p[kFillBytes];
        std::memset(p, 0x55, sizeof p);
        return AppendSysEx(kFill, p, sizeof p);
    }

    const uint8_t* data() const { return buf_; }
    size_t size() const { return size_; }
    void Clear() { size_ = 0; }

private:
    // All or nothing: false (and nothing appended) if the message does not fit.
    bool AppendSysEx(uint8_t cmd, const uint8_t* payload, size_t n) {
        uint8_t msg[6 + kMaxPayload];
        if (n > kMaxPayload) return false;
        size_t len = 0;
        msg[len++] = 0xF0;
        msg[len++] = kManufacturer;
        msg[len++] = kDevice;
        msg[len++] = kVersion;
        msg[len++] = cmd;
        for (size_t i = 0; i < n; i++) msg[len++] = payload[i];
        msg[len++] = 0xF7;
        return AppendRaw(msg, len);
    }
    // A complete F0 ... F7 message (n >= 2), packetized as is (cable 0). All or nothing.
    bool AppendRaw(const uint8_t* msg, size_t n) {
        if (n < 2 || size_ + PacketBytes(n) > kCapacity) return false;
        size_t i = 0;
        for (; n - i > 3; i += 3) Packet(0x04, msg + i, 3);
        Packet(uint8_t(0x04 + (n - i)), msg + i, n - i);  // 1/2/3 -> CIN 5/6/7
        return true;
    }
    void Packet(uint8_t cin, const uint8_t* b, size_t n) {
        uint8_t* q = buf_ + size_;
        q[0] = cin;
        for (size_t i = 0; i < 3; i++) q[1 + i] = i < n ? b[i] : 0;
        size_ += 4;
    }

    uint8_t buf_[kCapacity];
    size_t size_ = 0;
};

// Reassembles SysEx messages from a MIDI byte stream. Realtime bytes (>= F8) are ignored anywhere; F0 starts a new
// message (dropping an unfinished one); any other status byte aborts the message; a message longer than N bytes is
// dropped up to the next F0.
template <size_t N> class SysExAssembler {
public:
    // True when data()/size() hold a complete F0 ... F7 message; valid until the next Feed.
    bool Feed(uint8_t b) {
        if (b >= 0xF8) return false;
        if (b == 0xF0) {
            buf_[0] = b;
            size_ = 1;
            in_ = true;
            return false;
        }
        if (!in_) return false;
        if (b >= 0x80 && b != 0xF7) {
            in_ = false;
            return false;
        }
        if (size_ == N) {
            in_ = false;
            return false;
        }
        buf_[size_++] = b;
        if (b != 0xF7) return false;
        in_ = false;
        return true;
    }
    const uint8_t* data() const { return buf_; }
    size_t size() const { return size_; }

private:
    uint8_t buf_[N];
    size_t size_ = 0;
    bool in_ = false;
};

// A complete message from SysExAssembler is the Universal Non-Real-Time Identity Request F0 7E <id> 06 01 F7 (any id).
inline bool IsIdentityRequest(const uint8_t* m, size_t n) {
    return n == 6 && m[0] == 0xF0 && m[1] == 0x7E && m[2] <= 0x7F && m[3] == 0x06 && m[4] == 0x01 && m[5] == 0xF7;
}

// The command byte of a complete message with this device's header (F0 7D 2B 01 <cmd> ... F7), else -1 (including
// other devices' frames and other versions).
inline int PedalCommand(const uint8_t* m, size_t n) {
    return n >= 6 && m[1] == kManufacturer && m[2] == kDevice && m[3] == kVersion ? m[4] : -1;
}

}  // namespace bblink
