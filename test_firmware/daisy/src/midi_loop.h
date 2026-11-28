// The MIDI OUT -> MIDI IN loopback self-test's pattern and its comparison. Host-portable (no libDaisy):
// tests/midi_loop_test.cpp covers it.
#pragma once

#include <cstddef>
#include <cstdint>

namespace bbloop {

constexpr size_t kPatternBytes = 48 + 384 + 134 + 3;  // 569
constexpr uint32_t kQuietMs = 200;                     // the wait ends this long after the last byte

// Note On on every channel, CC 7 through every value, a SysEx with every data byte, then Clock, Start, Stop.
inline size_t BuildPattern(uint8_t* out) {
    size_t n = 0;
    for (uint8_t ch = 0; ch < 16; ++ch) {
        out[n++] = uint8_t(0x90 | ch);
        out[n++] = uint8_t(60 + ch);
        out[n++] = uint8_t(8 * ch + 1);
    }
    for (uint8_t v = 0; v < 128; ++v) {
        out[n++] = 0xB0;
        out[n++] = 0x07;
        out[n++] = v;
    }
    const uint8_t head[5] = {0xF0, 0x7D, 0x2B, 0x01, 0x7F};
    for (uint8_t b : head) out[n++] = b;
    for (uint8_t b = 0; b < 0x80; ++b) out[n++] = b;
    out[n++] = 0xF7;
    out[n++] = 0xF8;
    out[n++] = 0xFA;
    out[n++] = 0xFC;
    return n;
}

struct Compare {
    uint16_t received;
    int16_t firstMismatch;  // -1: equal and complete
    uint8_t expected, got;
};

// rx[0, m) against sent[0, n): the first differing index, or n's first missing index (got 0) when short.
inline Compare CompareBytes(const uint8_t* sent, size_t n, const uint8_t* rx, size_t m) {
    Compare c{uint16_t(m), -1, 0, 0};
    for (size_t i = 0; i < n; ++i) {
        if (i >= m) {
            c.firstMismatch = int16_t(i);
            c.expected = sent[i];
            c.got = 0;
            return c;
        }
        if (rx[i] != sent[i]) {
            c.firstMismatch = int16_t(i);
            c.expected = sent[i];
            c.got = rx[i];
            return c;
        }
    }
    if (m > n) {
        c.firstMismatch = int16_t(n);
        c.got = rx[n];
    }
    return c;
}

}  // namespace bbloop
