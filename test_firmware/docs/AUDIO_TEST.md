# The audio test

The audio test loops the pedal's stereo output back into its stereo input with a TRS patch cable and measures gain,
distortion, crosstalk, the noise floor, and how much MIDI, LED PWM and USB traffic leak into the audio path. The
pedal captures and computes power spectra (`daisy/src/spectrum.h`, `daisy/src/main.cpp`); the host pulls them and
computes every metric and verdict (`web/src/analysis/audio.ts`, shared by the web UI's Audio tab and
`tools/bbtest.ts audio`). The limits are in one file, `web/src/analysis/limits.ts`.

## Conditions

Each condition is one CAPTURE (docs/PROTOCOL.md):

| Condition | Outputs | Window | Stimulus during the capture |
|---|---|---|---|
| TONE_L | 996.09 Hz tone on L, R silent | rect | — |
| TONE_R | tone on R, L silent | rect | — |
| IDLE | silent | BH4 | LEDs off, MIDI idle, USB quiet (the baseline) |
| MIDI_TX | silent | BH4 | MIDI OUT sends `90 00 00` back to back; with the MIDI loop cable fitted, MIDI IN receives it too |
| LED_PWM | silent | BH4 | both LEDs at duty 128 of the 195.3 Hz software PWM |
| USB | silent | BH4 | the pedal sends FILL messages as fast as USB takes them |

The LEDs are off in every condition but LED_PWM and come back to their duties afterwards. The panel interrupt (TIM5 at
50 kHz: LED PWM and footswitch sampling) runs in every condition, IDLE included, so anything it couples into the audio
is part of the baseline.

## Capture

- 48 kHz, block size 64. The tone is a 4096-sample table holding exactly 85 cycles (bin 85, 996.09375 Hz) at
  amplitude 0.25 (−12.04 dB re a full-scale sine), so it is periodic in the FFT length: all of its power falls in one
  bin with a rectangular window.
- After the outputs change, the pedal waits 500 ms, then records 98304 frames (2.048 s) of both inputs into SDRAM,
  along with every ADC channel's min, max, mean and standard deviation (sampled once per audio block).
- One condition takes about 2.9 s including the spectrum transfer; the six take under 20 s.

## Spectrum

Welch's method: 47 segments of N = 4096 with 50 % overlap (hop 2048), each with its mean removed and then windowed,
`arm_rfft_fast_f32`, |X|² accumulated. With S1 = Σw and M = 47 segments:

    p[k] = (2 / (S1² M)) Σ_m |X_m[k]|²      for 1 ≤ k ≤ 2047
    p[k] = (1 / (S1² M)) Σ_m |X_m[k]|²      for k = 0 and k = 2048

so a bin-centred sine of amplitude A reads p[k] = A²/2. Windows:

- rect, all ones: ENBW 1 bin. For the tone conditions.
- BH4, the periodic 4-term Blackman-Harris `0.35875 − 0.48829 cos(2πn/N) + 0.14128 cos(4πn/N) − 0.01168 cos(6πn/N)`:
  ENBW 2.0044 bins, sidelobes below −92 dB. For the silent conditions.

`ENBW = N Σw² / (Σw)²`; noise power in a band is Σp / ENBW.

## Metrics

Units: `f(k) = k · 48000 / 4096` (11.72 Hz per bin), `dBFS(P) = 10 log10(P / 0.5)` (0 dBFS = a full-scale sine). The
analysis band is bins 4 (46.9 Hz) to 1706 (19.99 kHz).

Tone conditions (driven channel d, other channel o):

| Metric | Definition |
|---|---|
| level | dBFS(Pd[85]) |
| gain | level + 12.04 dB |
| THD+N | 10 log10((Σ_{4..1706} Pd − Pd[85]) / Pd[85]) |
| THD | 10 log10(Σ_{n=2..20} Pd[85 n] / Pd[85]) (informational) |
| crosstalk | dBFS(Po[85]) − level |
| DC | the capture's mean of channel d |
| no loopback | level < −40 dBFS: FAIL, "connect a stereo TRS cable OUT→IN" |
| clipping | peak ≥ 0.99: FAIL |

Silent conditions:

- **noise** = dBFS(Σ_{4..1706} p / ENBW), per channel.
- **baseline spurs** (IDLE): local maxima (at least every bin within ±2) standing at least 10 dB above the median of
  the 65 bins around them.
- **interference spurs** (MIDI_TX, LED_PWM, USB against IDLE): local maxima at least 6 dB above IDLE's same bin and at
  least −140 dBFS.
- **noiseDelta** = noise − IDLE's noise.
- **ADC jitter**: a knob or EXP channel whose max − min in a stimulus condition exceeds 2 × its IDLE spread + 64 LSB.

## Source annotation

Each spur is labelled with every source whose harmonic lies within ±17.6 Hz (1.5 bins), or `unknown`
(`web/src/analysis/sources.ts`):

| Source | Frequencies |
|---|---|
| mains | 50 Hz × n and 60 Hz × n, n ≤ 20 |
| USB start of frame | 1 kHz × n |
| audio block rate | 750 Hz × n |
| LED PWM | 195.3125 Hz × n, n ≤ 100 |
| MIDI byte rate | 3125 Hz × n |
| MIDI flood | 1041.67 Hz × n: MIDI_TX's 3-byte messages back to back (30 bits at 31250 baud) |
| MIDI bit rate aliases | \|31250 n − 48000 round(31250 n / 48000)\| for n = 1–5 (16750 Hz for n = 1) |

The LED PWM family is dense (one line every 195 Hz), so it matches many frequencies by coincidence; read it together
with the condition the spur appeared in. The MIDI flood's messages are not quite back to back (the main loop leaves
short gaps), so its real rate sits slightly below 1041.67 Hz and its upper harmonics drift out of the label's
tolerance: on the first board the 15th read 15597.7 Hz, labelled `unknown`, rather than 15625 Hz.

## Limits

PASS / WARN, else FAIL (`web/src/analysis/limits.ts`). Engineering defaults for a Seed codec behind the HotHouse
buffers, not measured figures.

| Metric | PASS | WARN |
|---|---|---|
| \|gain\| | ≤ 6 dB | ≤ 12 dB |
| L/R gain mismatch | ≤ 0.5 dB | ≤ 1.5 dB |
| THD+N | ≤ −70 dB | ≤ −55 dB |
| crosstalk | ≤ −60 dB | ≤ −45 dB |
| IDLE noise | ≤ −85 dBFS | ≤ −75 dBFS |
| baseline spurs | none ≥ −110 dBFS | none ≥ −90 dBFS |
| per-condition noiseDelta | ≤ 1 dB | ≤ 3 dB |
| per-condition spurs | none detected | any detected, all < −100 dBFS |

Also: \|DC\| > 0.01 warns, and so does ADC jitter (the channel is named).

The checklist's items: **Audio L** and **Audio R** are TONE_L's and TONE_R's metrics with the L/R mismatch;
**Noise floor** is IDLE's noise, DC and baseline spurs; **Interference** is the worst of MIDI_TX, LED_PWM and USB.

## Reading the plot

The web UI's spectrum plot shows one condition and channel on a log-frequency axis (20 Hz – 24 kHz) in dBFS per bin
(−160 to 0), with IDLE dimmed underneath. Markers label the 12 loudest spurs with their sources; the tables beside it
list each condition's 8 loudest spurs and fold the rest under "N more". In a tone condition the driven
channel shows the tone at 996 Hz and its harmonics at multiples of it; the other channel shows the crosstalk at
996 Hz. In a stimulus condition, anything that rises above the dimmed IDLE trace came from the stimulus. A BH4 noise
floor sits about 3 dB (10 log10 2.0044) above what a rectangular window of the same noise would show per bin.

## First board

On the first BurningBungalow main board (Seed `3-tac5242`, both loopback cables fitted), over three runs, the test
read: gain −0.1/−0.2 dB, THD+N −76.4 to −78.8 dB, crosstalk −89 to −91 dB, IDLE noise −102.6 to −103.7 dBFS, and
LED_PWM no change. IDLE's only spur was 60 Hz mains, at −113 to −109 dBFS (no spur, or a WARN, depending on the run).
Two interference failures: MIDI_TX raised the noise 8–10 dB, with spurs up to −101 dBFS at the flood's 1041.67 Hz
harmonics; USB raised it 6.6–7.6 dB, with spurs up to −100.5 dBFS at the 1 kHz start-of-frame harmonics.

### MIDI_TX noise

The MIDI_TX failure was traced with IDLE vs MIDI_TX captures in three cable setups (left channel; right within 1 dB):

| Setup | Active | Noise, IDLE → MIDI_TX | 1041.67 Hz comb |
|---|---|---|---|
| MIDI loop cable OUT → IN | TX edges, loop current, MIDI IN | −103.3 → −93.1 dBFS | up to −100.6 dBFS |
| No MIDI cable | TX edges only, no current | −103.8 → −103.7 dBFS | ≤ −124.6 dBFS |
| MIDI OUT → a Daisy Pod's MIDI IN, pedal MIDI IN empty | TX edges, loop current | −103.8 → −92.7 dBFS | up to −100.0 dBFS |

- **Not the layout near the audio pads.** With no cable, `MIDI_TX` still toggles 0.2mm from pad 16 and crosses both
  input tracks, yet the noise does not rise.
- **Not MIDI IN.** The comb is the same when the pedal's MIDI IN is idle.
- **The MIDI OUT loop current.** The receiver is isolated, so the current leaves the Seed at pin 21 (`3V3_A`) and
  returns at pin 14 (PB6); the board's ground plane does not carry it. The comb's lines follow the spectrum of the
  TX-low current for the flood's 30-bit message (2 dB rms, including its null at the 5th harmonic), rising about
  24 dB per decade above it: the coupling scales with the current's rate of change. L and R agree within 0.8 dB at
  every harmonic, as a supply or reference effect would.
- **The cause is the `3V3_A` rail.** As a bench test, the MIDI OUT jack's ring lead was moved from `J6` pad R to Seed
  pin 38 (`+3V3D`) through 10R, leaving R23 unused: same loop current, different rail. MIDI_TX then rose the noise
  0.1/0.4 dB (PASS) instead of 8 – 10 dB, the loudest spur fell from about −100 to −123.6 dBFS (the TX-edge residue
  seen with no cable), and the 569-byte MIDI loopback still matched. **This is not a confirmed fix.** Feeding the loop
  from `+3V3D` brought noise of its own on the bench: the bodge wire added 60 Hz hum (odd harmonics to −101 dBFS)
  until it was shortened and the soldering iron moved away. Pin 38 sits beside pin 39 (`V_IN`, 9V) and the
  unbuffered audio input tracks, so moving R23's supply there needs its own evaluation before a board revision
  adopts it. Slower TX edges would not have helped: the coupling follows the in-band current.
- **Knobs and EXP are unaffected.** Their spread is unchanged (e.g. 1.7 → 1.8 LSB standard deviation): the pots
  read against `3V3_A` itself, so its ripple cancels.

Audibility, MIDI loop cable fitted, three runs within 0.2 dB:

| Weighting | IDLE | MIDI_TX | Rise |
|---|---|---|---|
| None, 47 Hz – 20 kHz | −103.8 dBFS | −94.4 dBFS | +9.4 dB |
| A-weighted | −105.8 | −97.9 | +7.9 dB |
| A-weighted, through a guitar speaker (80 Hz high-pass, 5 kHz low-pass, 2nd order) | −108.7 | −105.6 | +3.0 dB |

About 95 % of the added A-weighted energy is between 5 and 16 kHz (55 % in 8 – 12 kHz), where guitar speakers roll off
and the ear is less sensitive. Taking 0 dBFS as about 117 dB SPL (guitar peaks near −12 dBFS on a loud amp; the
codec's full-scale voltage was not measured), the flood is about 19 dBA through a full-range monitor and about 11 dBA
through a guitar speaker, against 30 – 35 dBA for a quiet room: inaudible in use. It becomes audible between notes
only if a high-gain patch amplifies it, and only if it enters on the codec's input side, which the loopback cannot
tell. The flood is a worst case (all-zero bytes back to back, the loop current on about 80 % of the time); MIDI
clock alone switches about 1/50 as often and should stay below the IDLE floor (estimated, not measured).

Back to stock after the bench tests (R23 fed from `3V3_A`, the 9 V adapter, both loopback cables): MIDI_TX +8.3 –
9.0 dB with spurs up to −102.4 dBFS, USB +6.4 – 6.6 dB, everything else as above. This MIDI_TX failure is known: the
web UI's Interference table shows a note on it saying so, and that it should be inaudible through a guitar cabinet.
The board files still feed R23 from `3V3_A`.

On a 9 V battery instead of the adapter, MIDI_TX rose 3.7 – 4.0 dB even with R23 fed from `+3V3D`, with tones at
the flood's 1043 Hz, the 750 Hz audio block rate and the 199 Hz LED PWM rate; they went away on the adapter. A 9V
battery's internal resistance lets the load steps through to the 9V rail that IC2 and the Seed regulate from (an
inference; the battery voltage was not measured).

### USB noise

The USB condition's rise was traced by driving USB traffic from the host during plain IDLE captures, with the stock
firmware (left channel; right within 0.2 dB):

| Traffic during an IDLE capture | Rate | Noise rise |
|---|---|---|
| Host → pedal SysEx flood, which the pedal ignores | about 850 KB/s into the pedal | +0.8 – 1.2 dB |
| HELLO 100/s, the pedal answering each with a LOG | about 13 KB/s out | +0.4 – 0.5 dB |
| HELLO 1000/s (about 880 LOG replies/s) | about 120 KB/s out | +2.9 – 5.5 dB |
| USB condition, the pedal's FILL flood | about 880 KB/s out | +7.0 – 7.5 dB |

The noise follows the pedal transmitting, not the link being busy: the Seed driving the USB data lines. The rise and
the 1 kHz-harmonic tones (up to −101 dBFS at 19 kHz) stayed the same within about 1 dB with the laptop on AC or on its
battery, the pedal on its adapter or a 9V battery, and the wires inside the enclosure moved away from the audio path.
With both ends on batteries there is no ground loop left, so the cause is inside the Seed. Not addressed: it occurs
only while USB is connected and the pedal transmits heavily. The web UI's controls stream, about 6 KB/s, should add
under 0.5 dB (inferred from the HELLO 100/s row), and with USB unplugged, as in use, there is none.
