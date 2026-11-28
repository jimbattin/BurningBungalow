// MIDI OUT's test tune: the Westminster hour chime (changes 2-5 in E major), then three hour strikes on E3.
// Host-portable (no libDaisy): tests/chimes_test.cpp covers it.
#pragma once

#include <cstddef>
#include <cstdint>

namespace bbchimes {

struct Event {
    uint32_t tMs;  // from Start
    uint8_t note;
    bool on;
};

constexpr uint8_t kVelocityOn = 100, kVelocityOff = 64;
constexpr uint8_t kAllChannels = 16;
constexpr uint8_t kStrikeNote = 52;  // E3
constexpr int kStrikes = 3;
constexpr uint8_t kChanges[4][4] = {{64, 68, 66, 59}, {64, 66, 68, 64}, {68, 64, 66, 59}, {59, 66, 68, 64}};
constexpr uint32_t kNoteStepMs = 500, kNoteOffMs = 450, kLastNoteMs = 1000, kLastNoteOffMs = 950, kChangeGapMs = 500;
constexpr uint32_t kStrikeStepMs = 1500, kStrikeOffMs = 1200;
constexpr size_t kNotes = 4 * 4 + kStrikes;
constexpr size_t kEventCount = 2 * kNotes;  // 38

struct EventTable {
    Event e[kEventCount];
};

// Notes start kNoteStepMs apart; each change's fourth note lasts kLastNoteMs and a kChangeGapMs gap follows it.
constexpr EventTable MakeEvents() {
    EventTable t{};
    size_t i = 0;
    uint32_t at = 0;
    for (const auto& change : kChanges) {
        for (int n = 0; n < 4; ++n) {
            const bool last = n == 3;
            t.e[i++] = {at, change[n], true};
            t.e[i++] = {at + (last ? kLastNoteOffMs : kNoteOffMs), change[n], false};
            at += last ? kLastNoteMs + kChangeGapMs : kNoteStepMs;
        }
    }
    for (int s = 0; s < kStrikes; ++s) {
        t.e[i++] = {at, kStrikeNote, true};
        t.e[i++] = {at + kStrikeOffMs, kStrikeNote, false};
        at += kStrikeStepMs;
    }
    return t;
}
constexpr EventTable kTable = MakeEvents();
constexpr const Event* kEvents = kTable.e;

constexpr bool Ordered() {
    for (size_t i = 1; i < kEventCount; ++i)
        if (kTable.e[i].tMs <= kTable.e[i - 1].tMs) return false;
    return true;
}
static_assert(Ordered(), "chime events are in time order");

class Player {
public:
    // channel 0-15, or kAllChannels (each event on channels 1-16 in order).
    void Start(uint32_t nowMs, uint8_t channel) {
        start_ = nowMs;
        channel_ = channel > kAllChannels ? kAllChannels : channel;
        next_ = 0;
        sounding_ = -1;
        playing_ = true;
    }
    // Note Off for the sounding note, if any, on the chosen channels; then idle.
    template <class Emit> void Stop(Emit emit) {
        if (playing_ && sounding_ >= 0) Send(uint8_t(sounding_), false, emit);
        playing_ = false;
        sounding_ = -1;
    }
    bool Playing() const { return playing_; }
    // The next event's index into kEvents, 0xFF when idle.
    uint8_t Step() const { return playing_ ? uint8_t(next_) : 0xFF; }
    // emit(const uint8_t msg[3]) for every event due by nowMs; idle after the last.
    template <class Emit> void Poll(uint32_t nowMs, Emit emit) {
        while (playing_ && next_ < kEventCount && nowMs - start_ >= kEvents[next_].tMs) {
            const Event& e = kEvents[next_++];
            Send(e.note, e.on, emit);
            sounding_ = e.on ? int(e.note) : -1;
        }
        if (next_ == kEventCount) playing_ = false;
    }

private:
    template <class Emit> void Send(uint8_t note, bool on, Emit& emit) {
        const uint8_t lo = channel_ == kAllChannels ? 0 : channel_;
        const uint8_t hi = channel_ == kAllChannels ? 15 : channel_;
        for (uint8_t ch = lo; ch <= hi; ++ch) {
            const uint8_t msg[3] = {uint8_t((on ? 0x90 : 0x80) | ch), note, on ? kVelocityOn : kVelocityOff};
            emit(msg);
        }
    }

    uint32_t start_ = 0;
    uint8_t channel_ = 0;
    size_t next_ = 0;
    int sounding_ = -1;
    bool playing_ = false;
};

}  // namespace bbchimes
