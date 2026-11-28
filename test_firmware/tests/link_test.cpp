#include "link.h"

#include <gtest/gtest.h>

#include <vector>

#include "test_util.h"

using namespace bblink;

namespace {

TEST(Link, Pack7Vector) {
    const uint8_t in[] = {0x80, 0x01, 0xFF, 0x7F, 0x00, 0x81, 0x42, 0xC3};
    const std::vector<uint8_t> want = {0x25, 0x00, 0x01, 0x7F, 0x7F, 0x00, 0x01, 0x42, 0x01, 0x43};
    uint8_t out[16];
    const size_t m = Pack7(in, sizeof in, out);
    ASSERT_EQ(m, Packed7Size(sizeof in));
    EXPECT_EQ(std::vector<uint8_t>(out, out + m), want);
}

TEST(Link, Pack7RoundTrips) {
    for (size_t n = 0; n <= 20; ++n) {
        uint8_t in[20], packed[32], back[20];
        for (size_t i = 0; i < n; ++i) in[i] = uint8_t(37 * i + 0x81);
        const size_t m = Pack7(in, n, packed);
        size_t k = 0;
        ASSERT_TRUE(Unpack7(packed, m, back, k)) << n;
        ASSERT_EQ(k, n);
        for (size_t i = 0; i < n; ++i) EXPECT_EQ(back[i], in[i]) << n << " " << i;
    }
}

TEST(Link, Septets) {
    uint8_t p[4];
    PutSeptets(p, 2049, 2);
    EXPECT_EQ(p[0], 0x10);
    EXPECT_EQ(p[1], 0x01);
    EXPECT_EQ(GetSeptets(p, 2), 2049u);
    PutSeptets(p, 0x0ABCDEF1 & 0x0FFFFFFF, 4);
    EXPECT_EQ(GetSeptets(p, 4), 0x0ABCDEF1u);
}

TEST(Link, IdentityReply) {
    static TxBuffer t;
    t.Clear();
    ASSERT_TRUE(t.AppendIdentity(1, "abc1234"));
    const std::vector<uint8_t> want = {0xF0, 0x7E, 0x7F, 0x06, 0x02, 0x7D, 0x2B, 0x00, 0x01, 0x00, 0x00,
                                       0x00, 0x00, 0x00, 0x61, 0x62, 0x63, 0x31, 0x32, 0x33, 0x34, 0xF7};
    EXPECT_EQ(Unpacketize(t), want);
}

// docs/PROTOCOL.md "CONTROLS example"; web/src/link/protocol.test.ts holds the same bytes.
TEST(Link, ControlsExample) {
    ControlsFrame f{};
    f.uptimeMs = 1000;
    for (int i = 0; i < 7; ++i) {
        f.adc[i] = uint16_t(1000 * (i + 1));
        f.adcMin[i] = uint16_t(f.adc[i] - 10);
        f.adcMax[i] = uint16_t(f.adc[i] + 10);
    }
    f.togglePins[0] = 1;
    f.togglePins[1] = 0;
    f.togglePins[2] = 2;
    f.fsDown = 1;
    f.presses[0] = 3;
    f.releases[0] = 2;
    f.edges[0] = 7;
    f.ledDuty[0] = 128;
    f.chimeStep = 0xFF;
    f.flags = 0;
    f.midiRxBytes = 5;
    f.midiTxBytes = 6;
    static TxBuffer t;
    t.Clear();
    ASSERT_TRUE(t.AppendStruct(kControls, f));
    const std::vector<uint8_t> want = {
        0xF0, 0x7D, 0x2B, 0x01, 0x15, 0x51, 0x68, 0x03, 0x00, 0x00, 0x68, 0x03, 0x50, 0x2A, 0x07, 0x38, 0x0B,
        0x20, 0x0F, 0x08, 0x13, 0x50, 0x70, 0x17, 0x58, 0x1B, 0x5E, 0x03, 0x46, 0x0A, 0x07, 0x2E, 0x0B, 0x16,
        0x0F, 0x7E, 0x13, 0x50, 0x66, 0x17, 0x4E, 0x1B, 0x72, 0x03, 0x5A, 0x2A, 0x07, 0x42, 0x0B, 0x2A, 0x0F,
        0x12, 0x13, 0x00, 0x7A, 0x17, 0x62, 0x1B, 0x01, 0x00, 0x02, 0x00, 0x01, 0x03, 0x00, 0x00, 0x00, 0x02,
        0x00, 0x40, 0x00, 0x00, 0x07, 0x00, 0x00, 0x00, 0x00, 0x02, 0x00, 0x7F, 0x00, 0x05, 0x00, 0x00, 0x00,
        0x00, 0x06, 0x00, 0x00, 0x00, 0xF7};
    EXPECT_EQ(Unpacketize(t), want);
}

TEST(Link, StructSizes) {
    EXPECT_EQ(sizeof(ControlsFrame), 74u);
    EXPECT_EQ(sizeof(CaptureDone), 132u);
    EXPECT_EQ(sizeof(LoopResult), 12u);
}

TEST(Link, ResultAndMidiAndSpectrum) {
    static TxBuffer t;
    t.Clear();
    ASSERT_TRUE(t.AppendResult(kCapture, Result::kBusy));
    EXPECT_EQ(Unpacketize(t), (std::vector<uint8_t>{0xF0, 0x7D, 0x2B, 0x01, 0x14, 0x23, 0x02, 0xF7}));

    t.Clear();
    const uint8_t note[3] = {0x90, 0x40, 0x64};
    ASSERT_TRUE(t.AppendMidiBytes(kMidiTx, 300, note, 3));
    EXPECT_EQ(Unpacketize(t),
              (std::vector<uint8_t>{0xF0, 0x7D, 0x2B, 0x01, 0x17, 0x00, 0x00, 0x02, 0x2C, 0x01, 0x10, 0x40, 0x64, 0xF7}));
    EXPECT_FALSE(t.AppendMidiBytes(kMidiTx, 0, note, 0));

    t.Clear();
    float bins[kMaxSpectrumBins];
    for (size_t i = 0; i < kMaxSpectrumBins; ++i) bins[i] = float(i) * 0.5f;
    ASSERT_TRUE(t.AppendSpectrum(1, 2000, 49, bins));
    const std::vector<uint8_t> m = Unpacketize(t);
    ASSERT_EQ(m.size(), 6 + 4 + Packed7Size(49 * 4));
    EXPECT_EQ(m[5], 1);
    EXPECT_EQ(GetSeptets(&m[6], 2), 2000u);
    EXPECT_EQ(m[8], 49);
    uint8_t raw[49 * 4];
    size_t n = 0;
    ASSERT_TRUE(Unpack7(&m[9], m.size() - 10, raw, n));
    ASSERT_EQ(n, sizeof raw);
    float back[49];
    std::memcpy(back, raw, sizeof raw);
    for (int i = 0; i < 49; ++i) EXPECT_EQ(back[i], bins[i]);
    EXPECT_FALSE(t.AppendSpectrum(0, 0, uint8_t(kMaxSpectrumBins + 1), bins));
}

TEST(Link, Assembler) {
    SysExAssembler<kMaxHostFrame> a;
    const uint8_t msg[] = {0x90, 0xF0, 0x7D, 0xF8, 0x2B, 0x01, 0x06, 0xF7};
    bool done = false;
    for (uint8_t b : msg) done = a.Feed(b);
    ASSERT_TRUE(done);
    EXPECT_EQ(a.size(), 6u);
    EXPECT_EQ(PedalCommand(a.data(), a.size()), kDfu);
    const uint8_t deco[] = {0xF0, 0x7D, 0x17, 0x01, 0x06, 0xF7};
    EXPECT_EQ(PedalCommand(deco, sizeof deco), -1);
    const uint8_t id[] = {0xF0, 0x7E, 0x7F, 0x06, 0x01, 0xF7};
    EXPECT_TRUE(IsIdentityRequest(id, sizeof id));
}

}  // namespace
