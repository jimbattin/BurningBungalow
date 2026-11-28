#include "chimes.h"

#include <gtest/gtest.h>

#include <array>
#include <vector>

using namespace bbchimes;

namespace {

struct Sent {
    uint32_t t;
    std::array<uint8_t, 3> m;
};

std::vector<Sent> PlayAll(uint8_t channel, uint32_t stepMs = 1) {
    Player p;
    std::vector<Sent> out;
    uint32_t now = 1000;
    p.Start(now, channel);
    while (p.Playing() && now < 100000) {
        p.Poll(now, [&](const uint8_t* m) { out.push_back({now - 1000, {m[0], m[1], m[2]}}); });
        now += stepMs;
    }
    return out;
}

TEST(Chimes, OneChannel) {
    const std::vector<Sent> s = PlayAll(0);
    ASSERT_EQ(s.size(), 38u);
    EXPECT_EQ(s[0].t, 0u);
    EXPECT_EQ(s[0].m, (std::array<uint8_t, 3>{0x90, 0x40, 0x64}));
    EXPECT_EQ(s[1].m, (std::array<uint8_t, 3>{0x80, 0x40, 0x40}));
    EXPECT_EQ(s[1].t, 450u);
    // Four changes of 3000 ms, then strikes at 12000, 13500, 15000; the last Note Off 1200 ms after the last strike.
    EXPECT_EQ(s.back().t, 16200u);
    EXPECT_EQ(s.back().m, (std::array<uint8_t, 3>{0x80, 52, 0x40}));
    EXPECT_EQ(s[7].t, 2450u);  // the first change's fourth note: 1500 + 950
    EXPECT_EQ(s[8].t, 3000u);
}

TEST(Chimes, AllChannels) {
    const std::vector<Sent> s = PlayAll(kAllChannels);
    ASSERT_EQ(s.size(), 608u);
    for (int ch = 0; ch < 16; ++ch) EXPECT_EQ(s[ch].m[0], 0x90 | ch);
}

TEST(Chimes, Channel16) {
    const std::vector<Sent> s = PlayAll(15);
    ASSERT_EQ(s.size(), 38u);
    EXPECT_EQ(s[0].m[0], 0x9F);
}

TEST(Chimes, StopSilencesSoundingNote) {
    Player p;
    p.Start(0, kAllChannels);
    std::vector<std::array<uint8_t, 3>> on, off;
    auto emit = [&](const uint8_t* m) { ((m[0] & 0xF0) == 0x90 ? on : off).push_back({m[0], m[1], m[2]}); };
    p.Poll(600, emit);  // the second note sounds
    EXPECT_EQ(p.Step(), 3);
    ASSERT_EQ(on.size(), 32u);
    ASSERT_EQ(off.size(), 16u);
    p.Stop(emit);
    EXPECT_FALSE(p.Playing());
    EXPECT_EQ(p.Step(), 0xFF);
    ASSERT_EQ(off.size(), 32u);
    for (int ch = 0; ch < 16; ++ch) EXPECT_EQ(off[16 + ch], (std::array<uint8_t, 3>{uint8_t(0x80 | ch), 68, 64}));
    p.Stop(emit);
    EXPECT_EQ(off.size(), 32u);
}

}  // namespace
