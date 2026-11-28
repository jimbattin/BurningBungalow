#include "midi_loop.h"

#include <gtest/gtest.h>

#include <vector>

using namespace bbloop;

namespace {

TEST(MidiLoop, Pattern) {
    uint8_t p[kPatternBytes + 8];
    ASSERT_EQ(BuildPattern(p), 569u);
    EXPECT_EQ(p[0], 0x90);
    EXPECT_EQ(p[45], 0x9F);
    EXPECT_EQ(p[47], 8 * 15 + 1);
    EXPECT_EQ(p[48], 0xB0);
    EXPECT_EQ(p[432], 0xF0);
    EXPECT_EQ(p[437], 0x00);
    EXPECT_EQ(p[565], 0xF7);
    EXPECT_EQ(p[568], 0xFC);
}

TEST(MidiLoop, Compare) {
    uint8_t p[kPatternBytes];
    const size_t n = BuildPattern(p);
    std::vector<uint8_t> rx(p, p + n);
    Compare c = CompareBytes(p, n, rx.data(), rx.size());
    EXPECT_EQ(c.received, 569);
    EXPECT_EQ(c.firstMismatch, -1);

    rx[100] ^= 0x01;
    c = CompareBytes(p, n, rx.data(), rx.size());
    EXPECT_EQ(c.firstMismatch, 100);
    EXPECT_EQ(c.expected, p[100]);
    EXPECT_EQ(c.got, rx[100]);

    c = CompareBytes(p, n, p, 300);
    EXPECT_EQ(c.received, 300);
    EXPECT_EQ(c.firstMismatch, 300);
    EXPECT_EQ(c.expected, p[300]);
    EXPECT_EQ(c.got, 0);

    c = CompareBytes(p, n, nullptr, 0);
    EXPECT_EQ(c.received, 0);
    EXPECT_EQ(c.firstMismatch, 0);
}

}  // namespace
