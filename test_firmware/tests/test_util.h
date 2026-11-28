// Helpers shared by the host tests.
#pragma once

#include <cstdint>
#include <vector>

#include "link.h"

// The MIDI bytes a TxBuffer's USB-MIDI event packets carry (CIN 4: 3 bytes, 5/6/7: 1/2/3 bytes).
inline std::vector<uint8_t> Unpacketize(const bblink::TxBuffer& t) {
    std::vector<uint8_t> out;
    const uint8_t* d = t.data();
    for (size_t i = 0; i < t.size(); i += 4) {
        const int n = d[i] == 0x04 ? 3 : d[i] - 4;
        for (int k = 0; k < n; ++k) out.push_back(d[i + 1 + k]);
    }
    return out;
}
