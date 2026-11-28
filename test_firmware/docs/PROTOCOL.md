# bbtest link protocol

The test firmware and its hosts (the web UI in `web/`, the CLI in `tools/bbtest.ts`) talk SysEx over the Seed's own
USB MIDI port. The same definitions live in `daisy/src/link.h` (firmware, GoogleTest in `tests/link_test.cpp`) and
`web/src/link/protocol.ts` (TypeScript, bun tests in `web/src/link/protocol.test.ts`); the example vectors below are
asserted byte for byte by both suites.

## Framing

- Every message of this device: `F0 7D 2B 01 <cmd> <payload> F7`. Manufacturer `7D` (non-commercial), device `2B`,
  version `01`. Device `2B` is not in switcharoo's catalog (`0B 16 17 29 33 42 43 44 48 5A 62 64 70`).
- **Identity Request** (Universal Non-Real-Time, any id): `F0 7E <id> 06 01 F7`.
- **Identity Reply**: `F0 7E 7F 06 02 7D 2B 00 01 00 00 00 00 00 <build id> F7`. Family `2B 00`, member `01 00`
  (board 1 = HotHouse), version `00 00 00 00`, then the build id: 1-32 printable ASCII bytes, the short git commit with
  `+dirty` when tracked files differ, or `unknown`. Example for build `abc1234`:
  `F0 7E 7F 06 02 7D 2B 00 01 00 00 00 00 00 61 62 63 31 32 33 34 F7`.
- **septets(n)**: an unsigned value as n 7-bit bytes, most significant first. `septets(2)` of 2049 is `10 01`.
- **Pack7**: binary data as 7-bit bytes. Each group of up to 7 bytes becomes a header byte (bit i = the MSB of the
  group's byte i), then the group's bytes' low 7 bits. Example: `80 01 FF 7F 00 81 42 C3` packs to
  `25 00 01 7F 7F 00 01 42 01 43`.
- Structs travel as their packed little-endian bytes, Pack7'd.

## Host → pedal

| Cmd | Name | Payload | Reply |
|---|---|---|---|
| 0x01 | HELLO | — | LOG boot line |
| 0x06 | DFU | — | LOG `dfu reset`, then reset into the Daisy bootloader DFU (infinite timeout) |
| 0x07 | WATCH | `on` (0/1) | RESULT. While on, a CONTROLS every 20 ms (paused during a capture) |
| 0x08 | RESET_COUNTS | — | RESULT. Zeroes the FS and MIDI byte counters |
| 0x20 | LED | `led` (0/1), `duty` septets(2) 0–255 | RESULT; bad index or duty → `badRequest`; during a capture → `busy` |
| 0x21 | CHIMES | `action` (0 stop, 1 play), `channel` 0–16 (16 = All) | RESULT; then `MIDI_TX` events; LOG `chimes done` at the end (`chimes stopped` on stop) |
| 0x22 | MIDI_LOOP | — | LOOP_RESULT (or RESULT `busy`) |
| 0x23 | CAPTURE | `condition` 0–5 | CAPTURE_DONE after about 2.7 s (or RESULT `busy`/`badRequest`) |
| 0x24 | SPECTRUM_READ | `ch` 0/1, `offset` septets(2), `count` 1–127 | SPECTRUM (offset + count > 2049 → `badRequest`; no capture yet → `noData`; during a capture → `busy`) |

`count` is one SysEx data byte, so at most 127 bins per request; a channel's 2049 bins take 17 requests. A CAPTURE or
MIDI_LOOP while a capture or loop test runs gets RESULT `busy`, and so does CHIMES play. A capture or loop test stops
the chimes first.

## Pedal → host

| Cmd | Name | Payload |
|---|---|---|
| 0x12 | LOG | printable ASCII, at most 120 bytes |
| 0x14 | RESULT | `cmd`, `code`: 0 ok, 1 badRequest, 2 busy, 3 noData |
| 0x15 | CONTROLS | Pack7(`ControlsFrame`) |
| 0x16 | MIDI_RX | `tMs` septets(4) (ms since boot, wrapping at 2^28), then Pack7(MIDI IN bytes, 1–64) |
| 0x17 | MIDI_TX | as MIDI_RX, for bytes sent on MIDI OUT by the chimes |
| 0x18 | LOOP_RESULT | Pack7(`LoopResult`) |
| 0x19 | CAPTURE_DONE | Pack7(`CaptureDone`) |
| 0x1A | SPECTRUM | `ch`, `offset` septets(2), `count`, then Pack7(float32 LE × count) |
| 0x3F | FILL | 100 × `55` (the USB interference condition's traffic; hosts ignore it) |

The boot line (LOG, at boot and on HELLO):
`bbtest hothouse seed <seed> sysclk <MHz> MHz audio <Hz> Hz block <n> build <id>`, where `<seed>` is
`rev4-ak4556`, `1.1-wm8731`, `2dfm-pcm3060`, `1.2-pcm3060`, `3-tac5242` or `unknown`. A failed CMSIS FFT init adds the
line `fft init failed`.

## Conditions

| Condition | Name | Outputs | Window | Stimulus |
|---|---|---|---|---|
| 0 | TONE_L | tone on L, R silent | rect | — |
| 1 | TONE_R | tone on R, L silent | rect | — |
| 2 | IDLE | silent | BH4 | LEDs off, MIDI idle, USB quiet |
| 3 | MIDI_TX | silent | BH4 | MIDI OUT flood `90 00 00` (with the MIDI loop cable, also RX) |
| 4 | LED_PWM | silent | BH4 | both LEDs duty 128 |
| 5 | USB | silent | BH4 | FILL flood |

In every condition the LEDs are off unless the stimulus says otherwise; the LED duties are restored afterwards.

## Structs

All packed, little-endian.

`ControlsFrame` (74 bytes):

| Offset | Field | Type |
|---|---|---|
| 0 | uptimeMs | u32 |
| 4 | adc[7] | u16 × 7 (knobs 1–6, EXP) |
| 18 | adcMin[7] | u16 × 7 (the 20 ms window) |
| 32 | adcMax[7] | u16 × 7 |
| 46 | togglePins[3] | u8 × 3 (bit 0 up pin low, bit 1 down pin low) |
| 49 | fsDown | u8 (bit 0 FS1, bit 1 FS2; debounced) |
| 50 | presses[2] | u16 × 2 |
| 54 | releases[2] | u16 × 2 |
| 58 | edges[2] | u16 × 2 (every raw level change at 5 kHz) |
| 62 | ledDuty[2] | u8 × 2 |
| 64 | chimeStep | u8 (0xFF idle) |
| 65 | flags | u8 (bit 0 capture busy, bit 1 loop test busy) |
| 66 | midiRxBytes | u32 |
| 70 | midiTxBytes | u32 |

`CaptureDone` (132 bytes):

| Offset | Field | Type |
|---|---|---|
| 0 | condition | u8 |
| 1 | window | u8 (0 rect, 1 BH4) |
| 2 | segments | u16 (47) |
| 4 | fft | u16 (4096) |
| 6 | settleMs | u16 (500) |
| 8 | enbw | f32 (bins) |
| 12 | channel[2] | (rms f32, peak f32, dc f32) × 2 |
| 36 | adc[7] | (min u16, max u16, mean f32, stddev f32) × 7 |
| 120 | midiTxBytes | u32 |
| 124 | midiRxBytes | u32 |
| 128 | usbFillBytes | u32 |

`LoopResult` (12 bytes): `sent` u16, `received` u16, `firstMismatch` i16 (−1: equal and complete), `expected` u8,
`got` u8 (0 when short), `elapsedUs` u32.

## CONTROLS example

`uptimeMs 1000`, `adc[i] = 1000·(i+1)`, `adcMin = adc − 10`, `adcMax = adc + 10`, toggles `[1,0,2]`, fsDown 1,
presses `[3,0]`, releases `[2,0]`, edges `[7,0]`, duty `[128,0]`, chimeStep 0xFF, flags 0, rx 5, tx 6:

```
F0 7D 2B 01 15 51 68 03 00 00 68 03 50 2A 07 38 0B 20 0F 08 13 50 70 17 58 1B 5E 03 46 0A 07 2E 0B 16 0F 7E 13
50 66 17 4E 1B 72 03 5A 2A 07 42 0B 2A 0F 12 13 00 7A 17 62 1B 01 00 02 00 01 03 00 00 00 02 00 40 00 00 07 00 00
00 00 02 00 7F 00 05 00 00 00 00 06 00 00 00 F7
```

## DFU frames

`tools/bbtest.ts flash` sends these, in order, to move whatever firmware the Seed runs into the Daisy bootloader's DFU
mode: this firmware's own, then switcharoo's catalog (`../switcharoo/src/catalog.ts`).

| Firmware | Frame |
|---|---|
| bbtest | `F0 7D 2B 01 06 F7` |
| deco | `F0 7D 17 01 06 F7` |
| ducky | `F0 7D 64 01 06 F7` |
| badtape | `F0 7D 62 02 06 F7` |
| bypass | `F0 7D 0B 01 06 F7` |
| pcm70 | `F0 7D 70 01 06 F7` |
| h3000se | `F0 7D 33 01 13 F7` |
| dp4 | `F0 7D 44 01 06 F7` |
| lex224xl | `F0 7D 42 01 0C F7` |
| lex480l | `F0 7D 48 01 06 F7` |
| rmx16 | `F0 7D 16 01 06 F7` |
| tc2290 | `F0 7D 29 01 70 44 46 55 F7` |
| spx90 | `F0 7D 5A 01 06 F7` |
| computerroom | `F0 7D 43 53 08 F7` |
