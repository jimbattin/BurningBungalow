# BurningBungalow KiCad Projects

KiCad 10 versions of the three BurningBungalow boards. They were converted from the Eagle 9.6.2 files of the [Hothouse](https://github.com/clevelandmusicco/open-source-pedals/tree/d128145407931f273000ef2ec0bb7d3c7c7a1ada/hothouse/eagle) by Cleveland Music Co., which BurningBungalow is forked from, and the main board then gained an expression pedal input, a MIDI input and a MIDI output that the original does not have. The projects and their files keep the original `hothouse-` names. See [Credits And License](../README.md#credits-and-license).

This repository holds no Eagle files and no gerber files. Where this document compares the KiCad boards with the Eagle design, its drill file or its gerbers, it means those of the original Hothouse.

* [Projects](#projects)
* [Schematics](#schematics)
* [Expression Pedal Input](#expression-pedal-input)
* [MIDI Input](#midi-input)
* [MIDI Output](#midi-output)
* [3.3V Load](#33v-load)
* [Differences From The Eagle Design](#differences-from-the-eagle-design)
* [How The Conversion Was Checked](#how-the-conversion-was-checked)
* [Fabrication Outputs](#fabrication-outputs)
* [Rule Check Status](#rule-check-status)
* [Known Differences And Open Points](#known-differences-and-open-points)

## Projects

| DIRECTORY | BOARD | OUTLINE | CHANGES FROM EAGLE |
| :--- | :--- | :---: | :--- |
| `hothouse-no-branding` | Main PCB | 57.15 x 53.98mm | Conversion, plus the expression pedal input, the MIDI input and the MIDI output |
| `hothouse-io-no-branding` | Power & Audio I/O daughterboard | 48.90 x 23.50mm | Conversion only |
| `hothouse-switching-no-branding` | Switching & LED daughterboard | 57.15 x 24.77mm | Conversion only |

Each directory holds:

| FILE | CONTENTS |
| :--- | :--- |
| `<name>.kicad_pro` | Project, including the design rules carried over from Eagle |
| `<name>.kicad_sch` | Schematic |
| `<name>.kicad_pcb` | Board |
| `<name>.pdf` | Schematic plot |
| `<name>-eagle-import.kicad_sym`, `sym-lib-table` | Symbols imported from the Eagle library, with the changes listed under [Differences From The Eagle Design](#differences-from-the-eagle-design) |
| `<name>.pretty`, `fp-lib-table` | Footprints imported from the Eagle library |

Open the `.kicad_pro` file in KiCad 10. The libraries are project-local, so nothing has to be installed. The main board also uses seven stock KiCad library items: `Connector_Generic:Conn_01x03` and `Connector_PinHeader_2.54mm:PinHeader_1x03_P2.54mm_Vertical` for `J4`, `J5` and `J6`, `Isolator:TLP2361` and `Package_SO:SO-5-6_4.55x3.7mm_P1.27mm` for IC3, `Device:D` and `Diode_SMD:D_SOD-323` for D2, and `power:PWR_FLAG`.

<img alt="Main PCB, front" src="doc/main-pcb-top.png" width="600" />

_The Main PCB with the expression input at the lower right, the MIDI input to the left of `SW_1` and the MIDI output to the left of `SW_2`_

## Schematics

Each schematic is a single sheet, A3 for the main board and A4 for the two daughterboards, with a plot in `<name>.pdf`.

<img alt="Main PCB schematic" src="doc/main-schematic.png" width="900" />

_The main board schematic. [`hothouse-no-branding.pdf`](hothouse-no-branding/hothouse-no-branding.pdf) is the readable copy_

How the sheets are drawn:

* **Blocks.** Each function is in a dashed box with a title and a short note. On the main board these are the I/O connector and supplies, the input buffers, the output filters and buffers, the Daisy Seed and pots, the toggles, the footswitch and LED connector, and the expression, MIDI input and MIDI output circuits.
* **Labels.** An arrow-shaped label joins a net to another block, and its shape shows whether the block drives the net or receives it. A rectangular label only names a net that is already wired, so that the schematic, the board and this document use the same net names.
* **Supplies.** `+9V`, `VA`, `+5V`, `3V3_A` and `GND` are supply symbols.
* **Decoupling capacitors.** C14 is drawn at the Seed's `V_IN` pin and C15 at IC1's supply pins, which is where they sit on the board. C13, C16, C17 and C18 are drawn at the regulator, also as on the board.
* **Notes on the daughterboards.** The I/O sheet states the DC jack polarity (centre-negative) and what the input jack's switch contacts do. The switching sheet states where the LED series resistors are.

To plot a sheet again after an edit:

```
kicad-cli sch export pdf -o <name>.pdf <name>.kicad_sch
```

## Expression Pedal Input

A 3.5mm TRS jack on the enclosure wall is wired to a new 3-pad header, `J4`, on the main PCB. The pedal's wiper is read by the Daisy Seed on D15 / ADC0 (Seed pin 22), which was unused.

### Circuit

<img alt="Expression input schematic" src="doc/exp-schematic.png" width="474" />

| REF | VALUE | BETWEEN | PURPOSE |
| :---: | :---: | :--- | :--- |
| J4 | 1x3 header | Pad 1 `EXP_RING`, pad 2 `EXP_TIP`, pad 3 `GND` | Connection to the panel jack |
| R19 | 220R | `3V3_A` and `EXP_RING` | Feeds 3.3V to the top of the pedal's pot. Limits the current to 15mA when a TS (mono) plug shorts ring to sleeve |
| R20 | 1K | `EXP_TIP` and `EXP_ADC` | Series resistor into the ADC pin |
| C19 | 100n | `EXP_ADC` and `GND` | With R20, a low-pass filter at about 1.6kHz |
| R21 | 1M | `EXP_ADC` and `GND` | Holds the ADC pin at 0V when nothing is plugged in |

`EXP_ADC` connects to Seed pin 22, shown here with the no-connect flags on the pins that remain unused:

<img alt="Daisy Seed symbol with EXP_ADC on pin 22" src="doc/exp-seed-pin.png" width="534" />

There are no ESD protection diodes on the input.

Behaviour to expect:

* **Pedal type:** TRS, wiper on the tip, pot between ring and sleeve.
* **Nothing plugged in:** measured on the first board, about 4% (2552 of 65535, about 0.13V), not 0, and slightly above heel down with a pedal (2% or less). R21's 1M holds the pin only weakly; the likely cause is the charge the ADC's sampling capacitor brings over from the other channels, but it was not investigated. There is no plug detection, so firmware cannot tell an empty jack from a pedal near heel down.
* **Full scale:** R19 is in series with the pot, so toe down reads slightly below full scale, about 98% with a 10K pedal. Calibrate the range in firmware.
* **TS (mono) plug inserted:** ring is shorted to sleeve through R19, which limits the current to 15mA. Nothing is damaged.

### Firmware

The pin is `seed::A0` (the same pin as `seed::D15`) in libDaisy. The six pots already use ADC1 to ADC6, so the expression pedal is a seventh ADC channel that firmware has to configure. The [test_firmware](../test_firmware/README.md) harness does; no effect firmware is provided.

### PCB

<img alt="Expression input on the PCB" src="doc/exp-pcb.png" width="420" />

The parts sit at the board edge beside `SW_1`. Positions are in mm from the lower-left corner of the board outline, x to the right and y up, as in the original Eagle board and `CPL.csv`. KiCad's own y coordinates are the negative of these.

| REF | FOOTPRINT | X | Y | ROTATION |
| :---: | :--- | :---: | :---: | :---: |
| J4 | `PinHeader_1x03_P2.54mm_Vertical`, 1.0mm holes | 55.10 | 13.97 (pad 1), 11.43, 8.89 | 0 |
| R19 | `RESISTOR_R0603` | 51.70 | 15.60 | 0 |
| R20 | `RESISTOR_R0603` | 51.70 | 11.43 | 0 |
| C19 | `RESISTOR_R0603` | 51.70 | 9.20 | 0 |
| R21 | `RESISTOR_R0603` | 51.70 | 7.00 | 180 |

`RESISTOR_R0603` is the 0603 package the Eagle design already uses for both resistors and capacitors.

Routing, all 0.254mm:

* **`EXP_ADC`:** leaves Seed pad 22 on the back, runs out to x = 54.60 near the right edge, down that edge to y = 17.00, then to a via (0.604mm pad, 0.35mm drill) at (50.85, 13.50). On the front it joins R20, C19 and R21 in a straight line. It takes the edge because Seed pads 19 and 20 and two ground vias block the direct path.
* **`3V3_A`:** a 2.2mm front-side stub from R19 to the existing 3.3V track.
* **`EXP_RING`, `EXP_TIP`:** short front-side tracks from R19 and R20 to `J4`.
* **`GND`:** C19, R21 and `J4` pad 3 are joined on the front; the pad ties into the back ground plane.

Silkscreen: `EXP` above the header and `R`, `T`, `S` beside the pads. The header's own outline and reference are removed.

### Jack, Wiring And Enclosure

| ITEM | DETAIL |
| :--- | :--- |
| Jack | [Tayda SKU: A-7601](https://www.taydaelectronics.com/3-5-mm-low-profile-stereo-audio-jack-1.html), PJ-392A-1 3.5mm 3 Poles Audio Socket. Plastic body, M8 thread, mounted from outside the enclosure with the nut inside. 7.8mm in diameter and 17.2mm behind the flange including terminals, so 15mm inside the 2.2mm wall of the Tayda enclosure |
| Wiring | Tip to `J4` `T`, ring to `J4` `R`, sleeve to `J4` `S`. Leads of about 70mm; `J4` is on the opposite edge of the board from the jack |
| Hole | 8.2mm diameter, the lower of the two jack holes on the right wall of the enclosure (the wall with the Daisy Seed USB cutout) |
| Hole centre | 20.5mm below the centre line of the face toward the footswitches and 26mm below the face surface. Tayda side E, X 8.5, Y -20.5 |

The hole is in the 12mm gap between the lower edge of the main PCB and the switching daughterboard, 0.8mm nearer the main PCB than the middle of the gap, at a depth where the jack is above the level of the main PCB. The position is computed from the board files and the part datasheets; on the first pedal the jack fits and clears the boards with some room to spare. [`../fabrication/tayda-drill-template.md`](../fabrication/tayda-drill-template.md) has all three jack holes and the clearance check. The hole is not on the DIY drill template.

`J4` is placed next to Seed pin 22 and the 3.3V track, which keeps the ADC trace short. Putting the header next to the jack instead would need an ADC trace of about 85mm across the board.

### Assembly Files

Added to [`../fabrication/BOM.csv`](../fabrication/BOM.csv) and [`../fabrication/CPL.csv`](../fabrication/CPL.csv) (and the `.xls` copies):

| REF | VALUE | JLCPCB PART # | CPL X | CPL Y | CPL ROTATION |
| :---: | :---: | :---: | :---: | :---: | :---: |
| R19 | 220R | C22962 | 51.7 | 15.6 | 0 |
| R20 | 1K | C21190 (existing line) | 51.7 | 11.43 | 0 |
| R21 | 1M | C22935 (existing line) | 51.7 | 7 | 0 |
| C19 | 100n | C14663 | 51.7 | 9.2 | 0 |

`J4` and the jack are through-hole parts fitted by hand and are not in the BOM or CPL.

## MIDI Input

A 3.5mm TRS jack on the enclosure wall is wired to a new 3-pad header, `J5`, on the main PCB. The input is opto-isolated and drives Daisy Seed D14 / `USART1_RX` (Seed pin 15), which was unused.

### Circuit

<img alt="MIDI input schematic" src="doc/midi-schematic.png" width="560" />

| REF | VALUE | BETWEEN | PURPOSE |
| :---: | :---: | :--- | :--- |
| J5 | 1x3 header | Pad 1 `MIDI_RING`, pad 2 `MIDI_TIP`, pad 3 `MIDI_SLEEVE` | Connection to the panel jack |
| R22 | 220R | `MIDI_RING` and `MIDI_LED_A` | Sets the optocoupler LED current: about 5mA from a 5V MIDI output, about 6.5mA from a 3.3V one. The TLP2361 limit is 10mA |
| D2 | 1N4148WS | Cathode on `MIDI_LED_A`, anode on `MIDI_TIP` | Reverse-voltage protection across the optocoupler LED |
| IC3 | TLP2361 | LED anode (pin 1) on `MIDI_LED_A`, LED cathode (pin 3) on `MIDI_TIP`; supply (pin 6) on `3V3_A`, pin 4 on `GND`, output (pin 5) on `MIDI_RX` | Optocoupler. Its push-pull output drives Seed pin 15 directly |
| C20 | 100n | `3V3_A` and `GND` | Supply decoupling for IC3 |
| C21 | 100n | `MIDI_SLEEVE` and `GND` | The only connection between the jack sleeve and ground |

The circuit follows the MIDI input example in the Daisy Seed3 datasheet (figures 7.1 and 7.3), with these differences:

* **Optocoupler:** a TLP2361 in SO6. The 6-pin H11L1-type package of the datasheet does not fit on the top side without re-routing existing nets.
* **No pull-up, no series resistor:** the TLP2361 output is push-pull, so the datasheet's 270R pull-up is not fitted and `MIDI_RX` goes straight to the Seed pin.
* **Supply:** IC3 runs from `3V3_A`, not `+3V3D` as drawn in the datasheet. `+3V3D` is only on Seed pin 38 at the opposite corner of the board, while `3V3_A` is reached with 8mm of front-side track and no via. The TLP2361 draws 0.65mA typical and 1mA maximum in either output state, so it does not load the analog rail the way an open-collector optocoupler with a 270R pull-up would. Seed pin 38 keeps its no-connect flag.
* **Diode:** the datasheet does not name one. D2 is a 1N4148WS in SOD-323; SOD-123 does not fit beside R18.

Behaviour to expect:

* **Jack wiring:** MIDI TRS Type A. Ring is the current source (DIN pin 4), tip the current sink (DIN pin 5).
* **Sleeve:** reaches ground only through C21. A jack with a metal bushing ties the sleeve to the enclosure; if the enclosure is grounded elsewhere, for example by the expression jack, C21 is bypassed. An insulated jack avoids that.
* **Input only:** the MIDI output is a separate circuit on `J6`. See [MIDI Output](#midi-output).

In the schematic symbol, Seed pin 21 (`+3V3_A`) changed from bidirectional to a power output, in both the schematic and `hothouse-no-branding-eagle-import.kicad_sym`, so that IC3's supply pin has a driver in the rule check. No net changed.

### Firmware

The pin is Seed D14, `USART1_RX` (STM32 PB7), the pin libDaisy lists first for USART1 RX. The [test_firmware](../test_firmware/README.md) harness uses it; no effect firmware is provided.

### PCB

<img alt="MIDI input on the PCB" src="doc/midi-pcb.png" width="420" />

The parts sit to the left of `SW_1`, with `J5` at the bottom edge to the right of `J3`. Positions use the same axes as the expression input table above.

| REF | FOOTPRINT | X | Y | ROTATION |
| :---: | :--- | :---: | :---: | :---: |
| J5 | `PinHeader_1x03_P2.54mm_Vertical`, 1.0mm holes | 45.90 (pad 1), 48.44, 50.98 | 1.90 | 90 |
| IC3 | `SO-5-6_4.55x3.7mm_P1.27mm` | 40.00 | 11.00 | 0 |
| D2 | `D_SOD-323` | 36.15 | 6.90 | 90 |
| R22 | `RESISTOR_R0603` | 43.20 | 5.60 | 180 |
| C21 | `RESISTOR_R0603` | 43.20 | 7.65 | 180 |
| C20 | `RESISTOR_R0603` | 41.70 | 14.63 | 90 |

IC3's body straddles the existing `LED_2` and `LED_1` tracks, and its left pads sit between the `FSW_1` and `LED_2` tracks. That is the only top-side position where an SO6 fits. No existing track, via or pad was moved. The OSHW logo moved 0.7mm to the right, to x = 54.04, to clear `J5` pad 3.

Routing, all 0.254mm with 0.604mm / 0.35mm vias:

* **`MIDI_RING`:** front-side track from R22 to `J5` pad 1.
* **`MIDI_LED_A`:** R22, the D2 cathode and IC3 pin 1 each drop to a via, at (41.90, 4.20), (36.50, 4.60) and (36.85, 13.55), and are joined on the back.
* **`MIDI_TIP`:** on the front from IC3 pin 3 to the D2 anode, with a via at (36.85, 8.65); on the back from there to `J5` pad 2.
* **`MIDI_SLEEVE`:** front-side track from C21 to `J5` pad 3.
* **`MIDI_RX`:** IC3 pin 5 to a via at (41.90, 11.00), then on the back to Seed pad 15.
* **`3V3_A`:** front-side track from IC3 pin 6 past C20 to the existing 3.3V track at y = 17.78.
* **`GND`:** IC3 pin 4 and C21 share a via at (41.90, 9.73) and C20 has one at (40.75, 16.20), both into the back ground plane.

Silkscreen: `MIDI IN` above the header and `R`, `T`, `S` below the pads. The header's own outline and reference are removed.

### Noise Check

The layout was checked for paths that could put MIDI activity onto the audio signal. The distances and areas below are measured from the board file; the voltages are estimates, not measurements. None of them comes near the noise floor.

What the layout shows:

* **Optocoupler input side.** `MIDI_RING`, `MIDI_TIP`, `MIDI_LED_A` and `MIDI_SLEEVE` come no closer than 9.8mm to any audio copper. The LED current loop on the board encloses 42mm² and is 10mm from the nearest audio track.
* **`MIDI_RX`.** This is the only new net near audio, and only where it reaches Seed pad 15, next to the audio input pads 16 (`LEFT_DAISY_IN`) and 17 (`RIGHT_DAISY_IN`). Pad 15 is 0.40mm from the `LEFT_DAISY_IN` track, with 4.6mm of that track within 1mm of it, and 0.65mm from the `RIGHT_DAISY_IN` track. On the back, `MIDI_RX` crosses under `RIGHT_DAISY_IN` once, at right angles, at (40.0, 23.8). It runs parallel to no audio net. Both audio nets are driven directly by IC1 follower outputs.
* **Ground plane.** The new back-side tracks and vias removed 48.5mm² of the 2360mm² plane, all of it below the Seed's lower pin row (y less than 24.5), outside the audio stage. The fill is still one piece. The only audio copper that lost plane under it is 0.19mm² of `RIGHT_DAISY_IN` at the crossing.
* **Plane necks.** About 228mm² of plane below that pin row, between `SW_2` and `SW_1`, is now joined to the rest only through necks 0.5 to 1.0mm wide; before, the copper joining it was wider. The IC3 and C20 ground vias are in that area. No audio part is grounded there.
* **Supplies.** IC3 is on `3V3_A`, not on the op-amp's `+5V`. No MIDI copper is within 5mm of `+5V`.

Estimated audio-band voltage from each path, taking a full 3.3V swing on `MIDI_RX` at 20kHz, which is more than real MIDI data contains:

| PATH | ASSUMPTION | ESTIMATE |
| :--- | :--- | :---: |
| Capacitance from pin 15 to pin 16 | 1pF in total, mostly between the header pins; follower output impedance 1 ohm or less | Under 1µV |
| `MIDI_RX` edge current returning through Seed pin 20 (`AGND`) | 10pF load, 20 milliohm pin | Under 0.1µV |
| IC3 supply current changing with the data | 0.35mA difference between output states, all of it through pin 20 | 7µV or less |
| Magnetic, LED current loop to an audio track | 5mA, 18mm apart | About 15nV |

The supply current row is the largest and does not depend on the routing. 0.35mA is the gap between the datasheet's typical and maximum figures; the typical supply current is the same in both states, so the real value should be well below the bound.

Not covered by this check:

* **Inside the Seed.** Coupling between its pin 15 and its audio input stage is on the module, not on this board.
* **Fast edges.** The TLP2361 output switches in about 3ns. How the Seed's input stage reacts to a spike that short on pin 16 is not bounded here. A series resistor of about 1K at IC3 pin 5 would slow the edges; none is fitted.
* **Older lines near the audio inputs.** `LED_2` runs 0.21mm from `LEFT_DAISY_IN` for about 10mm, and `LED_1`, `FSW_1` and `FSW_2` pass it at 0.21 to 0.24mm. These come from the Eagle layout and normally carry steady levels. Firmware that pulse-width modulates the LEDs would make them a larger noise source than `MIDI_RX`.
* **Ground loop through the jack.** See the sleeve note under [Circuit](#circuit-1).

To confirm on a built board, record the output with the input shorted, once with MIDI idle and once with MIDI clock and a dense controller stream running, and compare the two spectra. The [test_firmware](../test_firmware/README.md) audio test performs this measurement: its MIDI_TX condition, with a MIDI cable from MIDI OUT to MIDI IN, floods both and compares the input's spectrum and noise with the IDLE condition's ([AUDIO_TEST.md](../test_firmware/docs/AUDIO_TEST.md)). On the first board, MIDI IN receiving that flood added nothing measurable: the noise was the same within about 1dB with MIDI IN idle and the same stream sent to another device. The rise that remains comes from the MIDI output. See [MIDI_TX noise](../test_firmware/docs/AUDIO_TEST.md#midi_tx-noise).

### Jack And Wiring

| ITEM | DETAIL |
| :--- | :--- |
| Jack | Panel-mount 3.5mm TRS socket. An insulated one keeps the sleeve off the enclosure (see above) |
| Wiring | Ring to `J5` `R`, tip to `J5` `T`, sleeve to `J5` `S`. Pad 1, the square one, is `R`. Leads of about 60mm |
| Hole | 8.2mm diameter, the upper of the two jack holes on the right wall: on the centre line of the face and 26mm below the face surface. Tayda side E, X 8.5, Y 0. It is over the corner of the main PCB beside `SW_3`. See [`../fabrication/tayda-drill-template.md`](../fabrication/tayda-drill-template.md#jack-holes) |

### Assembly Files

Added to [`../fabrication/BOM.csv`](../fabrication/BOM.csv) and [`../fabrication/CPL.csv`](../fabrication/CPL.csv) (and the `.xls` copies):

| REF | VALUE | JLCPCB PART # | CPL X | CPL Y | CPL ROTATION |
| :---: | :---: | :---: | :---: | :---: | :---: |
| R22 | 220R | C22962 (existing line) | 43.2 | 5.6 | 180 |
| C20 | 100n | C14663 (existing line) | 41.7 | 14.63 | 90 |
| C21 | 100n | C14663 (existing line) | 43.2 | 7.65 | 180 |
| D2 | 1N4148WS, SOD-323 | C2128 | 36.15 | 6.9 | 90 |
| IC3 | TLP2361, SO6 | C107626 | 40 | 11 | 180 |

JLCPCB counts a rotation counter-clockwise from the footprint in its own parts library, so each rotation depends on how that footprint is drawn. The footprints were read from JLCPCB's EasyEDA component data:

* **IC3:** the TLP2361 footprint (`OPTO-SMD-5_L3.7-W4.6-P1.27-LS7.0-BR`) has pin 1 at the lower right. 180 puts it at the upper left, where the board has it. The 270 used for IC1 does not apply; the SOIC-14 footprint has pin 1 at the lower left.
* **D2:** the 1N4148WS footprint has its cathode (pad 1) on the left. 90 puts it at the bottom, as for D1.

The same reading gives the rotations the file already had from the earlier fabrication run: IC1 270, IC2 180, D1 90. On the first board, fabricated and assembled by JLCPCB from these files, both new rotations are right: the MIDI loopback test passes, which a reversed IC3, or a reversed D2 shunting the optocoupler LED, would prevent. For reference, IC3 pin 1 is at CPL (36.85, 12.27) and D2's cathode at CPL (36.15, 5.85).

`J5` and the jack are through-hole parts fitted by hand and are not in the BOM or CPL.

## MIDI Output

A 3.5mm TRS jack on the enclosure wall is wired to a new 3-pad header, `J6`, on the main PCB. The output is driven by Daisy Seed D13 / `USART1_TX` (Seed pin 14), which was unused.

### Circuit

<img alt="MIDI output schematic" src="doc/midi-out-schematic.png" width="372" />

| REF | VALUE | BETWEEN | PURPOSE |
| :---: | :---: | :--- | :--- |
| J6 | 1x3 header | Pad 1 `MIDI_OUT_RING`, pad 2 `MIDI_OUT_TIP`, pad 3 `GND` | Connection to the panel jack |
| R23 | 10R | `3V3_A` and `MIDI_OUT_RING` | Supply leg of the current loop |
| R24 | 10R | `MIDI_TX` and `MIDI_OUT_TIP` | Series resistor on the Seed's TX pin |

`MIDI_TX` connects to Seed pin 14, which lost its no-connect flag.

The circuit follows the MIDI output example in the Daisy Seed3 datasheet (figure 7.5):

* **Resistor values:** both 10R, as in the figure. The MIDI electrical specification (CA-033) gives 33R on the supply leg and 10R on the TX leg for a 3.3V output. To follow it, change R23 to 33R (JLCPCB C23140) in the schematic, the board and `BOM.csv`; nothing else changes.
* **Supply:** `3V3_A`, as for the MIDI input. The figure says only `+3V3`. `+3V3D` is only on Seed pin 38 at the far corner of the board, beside the unbuffered audio input tracks. Seed pin 38 keeps its no-connect flag.
* **Sleeve:** tied straight to `GND`, as in the figure.

Behaviour to expect:

* **Jack wiring:** MIDI TRS Type A. Ring is the current source (DIN pin 4), tip the current sink (DIN pin 5), sleeve the shield (DIN pin 2).
* **Loop current:** about 7.5mA into a standard MIDI input (220R plus an LED at about 1.5V). It flows only while TX is low; the line idles high.
* **TS (mono) plug inserted:** ring is shorted to sleeve through R23 alone. That is about 330mA from `3V3_A` and 1.1W in R23, a 0.1W part. Do not leave a mono plug in this jack. With R23 at 33R the short draws about 100mA.
* **Not isolated:** as on any MIDI output, the isolation is in the receiving device.

### Firmware

The pin is Seed D13, `USART1_TX` (STM32 PB6). With D14 for RX these are the defaults of libDaisy's `MidiUartHandler::Config` (`USART_1`, rx PB7, tx PB6). The [test_firmware](../test_firmware/README.md) harness uses it; no effect firmware is provided.

### PCB

<img alt="MIDI output on the PCB" src="doc/midi-out-pcb.png" width="420" />

Positions use the same axes as the expression input table above.

| REF | FOOTPRINT | X | Y | ROTATION |
| :---: | :--- | :---: | :---: | :---: |
| J6 | `PinHeader_1x03_P2.54mm_Vertical`, 1.0mm holes | 23.30 | 10.16 (pad 1), 7.62, 5.08 | 0 |
| R23 | `RESISTOR_R0603` | 23.20 | 17.00 | 0 |
| R24 | `RESISTOR_R0603` | 40.30 | 22.60 | 180 |

Where the parts are:

* **`J6`:** stands vertically in the gap between C17 and `SW_2`, pad 1 (`R`, square) at the top. It is the only free through-hole position near the circuit that is outside the Seed, not under a pot or toggle body on the back, and whose courtyard overlaps no other. Its pad edges are 0.9mm from C17's 6.3mm outline, so a pin-header body fitted there would be 0.5mm from it, and 0.5mm from where a 7.9mm-wide toggle body would end on the back. The toggle body width is an assumption, not measured. On the first board, built with the specified parts, `J6` fits, but barely.
* **R24:** just below the Seed's lower pin row between pins 15 and 16, bridging over the back-side `MIDI_RX` track.
* **R23:** above IC2, directly below POT5 pad 3, which is `3V3_A`.

No existing track, via, pad or footprint was moved.

Routing, all 0.254mm with 0.604mm / 0.35mm vias:

* **`MIDI_TX`:** Seed pad 14 is boxed in by `RIGHT_DAISY_IN` and `LEFT_DAISY_IN` on the front and `LED_2` and `LED_1` on the back. The track leaves the pad upwards on the back between the `LED_2` and `LED_1` diagonals, passes above the `LED_1` via at (37.15, 27.62), and comes back down between Seed pads 15 and 16 to a via at (42.45, 22.60), then on the front to R24. It clears each of those two pads by 0.203mm, the spacing the existing `LED_1`, `LED_2` and `FSW_1` tracks have in their pin gaps.
* **`MIDI_OUT_TIP`:** from R24 to a via at (38.20, 22.60); down on the back between the `3V3_A` via at (37.47, 17.78) and the `MIDI_RX` track at x = 38.75, under the `LED` and `FSW` diagonals to a via at (32.10, 14.65); then on the front between `SW_2`'s lugs and the `FSW_2` track, around below `SW_2`'s bottom lug and up to `J6` pad 2. The long leg is on the front because a trial all-back route starved the thermal relief of POT5 pad 1 (`GND`).
* **`MIDI_OUT_RING`:** front-side track from R23 to `J6` pad 1.
* **`3V3_A`:** front-side track from POT5 pad 3 to R23.
* **`GND`:** `J6` pad 3 has no track; it ties into the back ground plane.

Silkscreen: `MIDI OUT` below the header and `R`, `T`, `S` to the right of the pads. The header's own outline and reference are removed. The label of `J5` changed from `MIDI` to `MIDI IN` so the two headers can be told apart.

### Layout Near Audio

Measured from the board file. Unlike the MIDI input, no estimate of the voltage coupled into the audio was made.

* **`MIDI_TX`.** Passes Seed pad 16 (`LEFT_DAISY_IN`) at 0.203mm and crosses under the `LEFT_DAISY_IN` and `RIGHT_DAISY_IN` front tracks once each.
* **Ground plane.** The fill went from 2312.0mm² to 2271.8mm². The lost fill lies under 1.13mm² of the `LEFT_DAISY_IN` track, 0.49mm² of `RIGHT_DAISY_IN` and 0.18mm² of `Net-(C12-Pad2)`.
* **Plane island.** The fill around POT5 pad 1 is now a separate island, joined to the rest of the plane only through that pad.
* **Supply.** The loop current is switched on `3V3_A`, the rail the pots and the expression pedal use as their ADC reference. See [3.3V Load](#33v-load).

To confirm on a built board, run the test described under [Noise Check](#noise-check) with the pedal sending MIDI instead of receiving it. The [test_firmware](../test_firmware/README.md) audio test performs this measurement: its MIDI_TX condition sends MIDI OUT back to back and compares the spectra with the IDLE condition's, and its LED_PWM condition does the same for the LED lines. On the first board, `MIDI_TX`'s voltage edges added no measurable noise (with no cable in MIDI OUT, the noise rose 0.1dB); the noise comes from the loop current. See [MIDI_TX noise](../test_firmware/docs/AUDIO_TEST.md#midi_tx-noise).

### Jack And Wiring

| ITEM | DETAIL |
| :--- | :--- |
| Jack | Panel-mount 3.5mm TRS socket. One with a metal bushing ties the enclosure to ground through the sleeve, which bypasses C21 of the MIDI input |
| Wiring | Ring to `J6` `R`, tip to `J6` `T`, sleeve to `J6` `S`. Pad 1, the square one at the top, is `R`. Leads of about 45mm |
| Hole | 8.2mm diameter, on the left wall: 20.5mm below the centre line of the face toward the footswitches and 26mm below the face surface. Tayda side C, X -8.5, Y -20.5. It is in the gap between the main PCB and the switching daughterboard, above the ribbon cable. See [`../fabrication/tayda-drill-template.md`](../fabrication/tayda-drill-template.md#jack-holes) |

### Assembly Files

Added to [`../fabrication/BOM.csv`](../fabrication/BOM.csv) and [`../fabrication/CPL.csv`](../fabrication/CPL.csv) (and the `.xls` copies):

| REF | VALUE | JLCPCB PART # | CPL X | CPL Y | CPL ROTATION |
| :---: | :---: | :---: | :---: | :---: | :---: |
| R23 | 10R | C22859 | 23.2 | 17 | 0 |
| R24 | 10R | C22859 (same line) | 40.3 | 22.6 | 180 |

C22859 is UNI-ROYAL `0603WAF100JT5E`, a JLCPCB Basic part. The rotations are the board rotations unchanged, as for R19 and R22.

`J6` and the jack are through-hole parts fitted by hand and are not in the BOM or CPL.

## 3.3V Load

What the parts outside the Daisy Seed draw from its 3.3V supplies with a 10K expression pedal and a standard MIDI device on each jack. The figures are calculated from the part values and datasheets, not measured.

| LOAD | BASIS | TYPICAL | PEAK |
| :--- | :--- | :---: | :---: |
| POT1 to POT6 | Six 10K pots across `3V3_A` | 1.98mA | 1.98mA |
| Expression pedal | 3.3V across R19 220R plus a 10K pedal | 0.32mA | 0.32mA |
| IC3, MIDI input | TLP2361 supply current, datasheet typical and maximum | 0.65mA | 1.0mA |
| R23, MIDI output | (3.3V - LED drop) / (R23 + R24 + 220R in the receiver), while TX is low | 0.1 to 1mA | 7.5 to 8.75mA |
| **`3V3_A`, Seed pin 21** | | **About 3 to 4mA** | **About 12mA** |
| LED 1 and LED 2 | Seed pins 29 and 30 through R17 and R18 1K, red LED at about 1.8V | 0 to 3mA | 3mA |
| **All 3.3V loads** | | **About 3 to 7mA** | **About 15mA** |

What the rows assume:

* **Pots:** the 10K parts in the [parts list](../README.md#bill-of-materials). The current scales inversely with the pot value.
* **Expression pedal:** 10K. A 25K pedal draws 0.13mA, a 50K pedal 0.07mA, and no pedal nothing.
* **IC3:** the datasheet figures are given at a 5V supply and are taken as not higher at 3.3V. The optocoupler's LED is powered by the sending device, not by this rail.
* **MIDI output, peak:** the range covers a receiver LED drop from 1.5V down to 1.2V.
* **MIDI output, typical:** the line idles high and draws nothing between bytes. 0.1 to 1mA is an estimate for traffic from MIDI clock alone up to a dense controller stream. A saturated stream averages roughly 4 to 5mA, and the theoretical worst case, all-zero data bytes back to back, 7 to 8mA.
* **LEDs:** 1.8V is assumed for a generic red LED at 1.5mA. The current comes out of the Seed's GPIO pins, so from its digital 3.3V supply and not from pin 21. The Seed3 datasheet says the analog and digital 3.3V pins output the voltage "from their regulators"; that was not checked against a Seed schematic.

Not in the table:

* **Switches.** Each closed toggle or footswitch contact pulls a Seed input to ground against an internal pull-up: about 0.08mA each with 40K pull-ups, under 0.5mA in total. The pull-up value is an assumption.
* **TS (mono) plug in the expression jack.** Adds 15mA through R19.
* **TS (mono) plug in the MIDI output jack.** Adds about 330mA through R23. See [MIDI Output](#circuit-2).

Not known:

* **Rail rating.** The Daisy Seed and Seed3 datasheets give no current rating for pin 21 or pin 38, only "+3V3 (output only)", so there is no margin figure to compare the load with.
* **Ripple.** The MIDI output switches its 7.5mA on and off at the MIDI bit rate, 31.25kbit/s, on `3V3_A`. The [test_firmware](../test_firmware/README.md) audio test measured it on the first board: the pot and expression readings are unaffected (they are ratiometric to `3V3_A`), but a saturated MIDI output stream raises the audio noise floor about 9dB through `3V3_A` inside the Seed. Feeding the loop from `+3V3D` removed that on the bench but brought noise of its own, so it is not a confirmed fix. See [MIDI_TX noise](../test_firmware/docs/AUDIO_TEST.md#midi_tx-noise).

## Differences From The Eagle Design

The conversion keeps the netlist, copper, holes and outline of the Eagle boards. These are the places where the KiCad files differ, other than the expression input, the MIDI input and the MIDI output.

**All boards**

* **Net names.** Eagle's unnamed nets (`N$1` and so on) take KiCad's generated names, for example `Net-(C1-Pad1)`. Named nets are unchanged.
* **References.** KiCad requires a reference to end in a digit, so the importer appended `0` to `INPUT`, `OUTPUT` and `PWR` on the I/O board.
* **Design rules.** The Eagle rules are in each `.kicad_pro`: clearance 0.127mm, minimum track 0.127mm, minimum hole 0.3mm. Copper to edge is 0.3mm where Eagle has 0.1778mm; see Plane edge under each board below. The default net class is 0.254mm tracks with 0.604mm / 0.35mm vias.
* **Symbol fields.** Fields such as `MANUFACTURER_PART_NUMBER` and `PROD_ID` are copied from the symbols to the footprints as hidden fields, so the board and schematic agree.
* **Mechanical footprints.** The OSHW logo (`U$1`) and, on the main board, the 125B drill outline (`U$2`) have no schematic symbol. They are marked board-only and excluded from the BOM and position files.
* **Schematic rule check.** No-connect flags are on the unused pins (12 Daisy Seed pins on the main board, 2 switch contacts on the I/O output jack). Supply rails with no driving pin have a `PWR_FLAG`. Some imported pin types were corrected: the regulator's `IN` and `OUT` were typed the wrong way round, supply pins on the Seed, op-amp and regulator are now power inputs, the Seed's `+3V3_A` pin is a power output, and the diode, DC jack and the switching board's ground pad are passive. None of this changes a net.
* **Schematic drawing.** The imported schematics had labels and part text on top of each other and an empty title block, and were redrawn. No net, pin connection, reference, footprint or part field changed. Apart from the layout, these things did:
  * **IC1.** Drawn as four op-amp units and a supply unit in place of one 14-pin box. Pin numbers, names and types are the same.
  * **`3V3_A`.** A supply symbol, added to `hothouse-no-branding-eagle-import.kicad_sym`, in place of labels.
  * **Pot and C17 values.** POT1 to POT6 are `B10K` and C17 is `100uF`. They carried the Eagle device names `16MM.1` and `0631` before. The value fields on the board changed to match.
  * **I/O board jacks.** The pins of the DC jack and audio jack symbols are longer and show their names. The DC jack's were hidden and the audio jack's were printed over its wires.
  * **Page size.** The main sheet is A3; it was a custom 415 x 215mm page.

**Main board**

* **Dimensions.** The five Eagle `Measures` dimensions are on `User.Comments`.
* **Pot and switch names.** Each of these parts has a name on the top and a mirrored name on the bottom. The importer put the mirrored one on the front; it is restored so the front reads as in the Eagle top silkscreen and the mirrored copy stays on the back.
* **Value text.** The pots and C17 have no value in the Eagle board. Their value text is hidden on the board so that the schematic values, `B10K` and `100uF`, do not print on the silkscreen.
* **Regulator tab.** IC2 is a SOT-89. Its tab pad, unconnected in Eagle, is numbered `2` so that it carries ground like the centre lead it is part of, and a short track inside the pad copper joins the two pads. No copper outside the pads changed.
* **Plane edge.** The copper-to-edge rule is 0.3mm, so the back ground plane stops 0.30mm from the board edge. In the Eagle gerber it stops at 0.29mm. With Eagle's 0.1778mm rule KiCad filled the plane to 0.18mm, which is under JLCPCB's 0.2mm minimum for a routed edge. The pull-back takes the fill from 2271.8mm² to 2245.3mm². No other copper is within 1mm of the edge.
* **Bottom silkscreen.** The Eagle board has pot outlines, circles around the Seed pins, switch outlines and a `SWITCH` label on its bottom silkscreen layer, but the Eagle gerber that was fabricated contains only the pot and switch names. The outlines and the label are on `B.Fab`, in the board and in the `.pretty` library, so the bottom silkscreen plots only the names. The top-row pot outlines reach 17mm past the board edge.

**I/O and switching boards**

* **Slots.** Eagle draws the DC jack and footswitch lug slots as a round hole plus a polygon on the `Milling` layer. KiCad has one plated oval hole per pad instead, so the slots are in the drill file rather than the board outline.

| PAD | EAGLE SLOT | KICAD OVAL HOLE |
| :--- | :---: | :---: |
| DC jack `GND` | 3.01 x 1.01mm | 3.01 x 1.01mm |
| DC jack `GNDBREAK` | 1.01 x 3.01mm | 1.01 x 3.01mm |
| DC jack `PWR` | 3.61 x 1.01mm | 3.64 x 1.04mm |
| Footswitch pads (4) | 4.10 x 1.70mm | 4.10 x 1.70mm |

The `PWR` hole is 0.03mm larger because the original round hole sat 0.03mm off the slot's centre line; the oval hole takes in both.

* **Duplicate zone.** The switching board had two identical ground zones on the back. One is removed.
* **Plane edge.** The copper-to-edge rule is 0.3mm, as on the main board, so the ground planes on both sides stop 0.30mm from the board edge. With Eagle's 0.1778mm rule KiCad filled them to 0.18mm, which is under JLCPCB's 0.2mm minimum for a routed edge. The pull-back takes the fill on the I/O board from 950.2mm² to 933.3mm² on the front and from 950.8mm² to 933.8mm² on the back, and on the switching board from 1209.1mm² to 1189.8mm² and from 1187.7mm² to 1168.4mm². Each fill is still one piece, and no other copper is within 0.3mm of the edge. The original gerbers of these two boards were not compared at the edge.

## How The Conversion Was Checked

* **Netlists.** The connectivity of each Eagle schematic was compared with the netlist exported from the KiCad schematic before any edits. They were equal: 51, 4 and 7 parts, and 44, 6 and 6 multi-pin nets.
* **Board against schematic.** KiCad's schematic parity check reports no differences on any board.
* **Holes.** The drill file exported from the converted main board matched the Eagle drill file hit for hit (142 holes). After the expression input it has 146: the same 142, three 1.0mm holes for `J4` and one via. After the MIDI input it has 156: three more 1.0mm holes for `J5` and seven more vias. After the MIDI output it has 162: three more 1.0mm holes for `J6` and three more vias.
* **Slots.** On the I/O and switching boards every remaining round hole matches the Eagle drill file, every Eagle slot lies inside its oval hole, and the board outlines are identical.
* **Expression input.** The netlist after the change differs from the one before only by the new parts and nets, and by `3V3_A` and `GND` gaining the new connections.
* **MIDI input.** The netlist after the change differs from the one before only by the six new parts and five new nets, by `3V3_A` and `GND` gaining the new connections, and by Seed pin 15 joining `MIDI_RX`.
* **MIDI output.** The netlist after the change differs from the one before only by the three new parts and three new nets, by `3V3_A` and `GND` gaining the new connections, and by Seed pin 14 joining `MIDI_TX`.
* **Schematic redraw.** For each board the netlist exported after the redraw was compared with the one exported before it. The nets, the pins on each net, the pin names and types, the footprints and the part fields are identical. The only difference is the value of POT1 to POT6 and C17. The rule checks give the same results as before.
* **KiCad editors.** The projects, including the redrawn schematics, were opened in the KiCad editors before the first boards were ordered, and work there.

## Fabrication Outputs

| FILE IN `../fabrication` | SOURCE |
| :--- | :--- |
| `BOM.csv`, `BOM.xls`, `CPL.csv`, `CPL.xls` | The original Hothouse files with the four expression input parts, the five MIDI input parts and the two MIDI output resistors added |
| `hothouse-drill-template.pdf` | The original Hothouse drill template, unchanged |
| `tayda-drill-template.md` | The hole list of Cleveland Music Co.'s Tayda drill template, with three holes added for the 3.5mm jacks |
| `make_gerbers.py` | New. Plots the gerber and drill files of the KiCad boards and zips them for JLCPCB |

Gerber files are not kept in this repository. To plot and package them, run this in `../fabrication`. It needs `kicad-cli` on the PATH:

```
python3 make_gerbers.py
```

It writes one zip per board into `../fabrication`, named after the project, for example `hothouse-no-branding.zip`. Each holds the nine gerber files and the drill file the fabricator needs, without the `.gbrjob` file. To plot only some boards, name them: `python3 make_gerbers.py hothouse-no-branding`. The script runs these two commands on each board:

```
kicad-cli pcb export gerbers -o <dir>/ --layers F.Cu,B.Cu,F.Paste,B.Paste,F.Silkscreen,B.Silkscreen,F.Mask,B.Mask,Edge.Cuts --subtract-soldermask --check-zones <name>.kicad_pcb
kicad-cli pcb export drill -o <dir>/ --format excellon --excellon-units mm <name>.kicad_pcb
```

Do not regenerate `CPL.csv` from KiCad. Its existing rows carry hand-tuned JLCPCB rotations and offsets (for example IC1 at 270 degrees) that a position export would lose; add or edit rows by hand.

On the I/O and switching boards, a KiCad plot puts the slots in the drill file rather than the outline gerber, and the I/O board's silkscreen reads `INPUT0`, `OUTPUT0` and `PWR0` unless those references are changed first. Apart from holes, slots and outline, KiCad plots of those two boards have not been compared with the original gerbers.

## Rule Check Status

Checked with `kicad-cli` 10.0.8.

| BOARD | ERC | DRC ERRORS | UNCONNECTED | SCHEMATIC PARITY | DRC WARNINGS |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Main | Clean | 0 | 0 | 0 | 216 |
| I/O | Clean | 0 | 0 | 0 | 16 |
| Switching | Clean | 0 | 0 | 0 | 23 |

The warnings are about silkscreen: silkscreen crossing pads (clipped at the solder mask when plotted), reference text smaller than KiCad's default minimums (the Eagle text sizes), overlaps, and, on the I/O and switching boards, silkscreen near the board edge. Four on the main board are of other kinds: `J4`, `J5` and `J6` differ from their library footprint because the outline was removed, and a zero-length track stub is left over from Eagle.

All three boards were also checked against JLCPCB's published limits for 1 and 2 layer, 1oz boards, using the rule file [`JLCPCB-2L-1oz.kicad_dru`](https://github.com/Cimos/kicad-druid/blob/main/JLCPCB/JLCPCB-2L-1oz.kicad_dru) with one rule added that holds all copper 0.2mm from the board edge. It reports no errors. The rule file is not part of the project; to repeat the check, copy it next to the board as `<name>.kicad_dru` and run the DRC command below.

To repeat the checks:

```
kicad-cli sch erc --severity-all <name>.kicad_sch
kicad-cli pcb drc --schematic-parity --severity-all <name>.kicad_pcb
```

## Known Differences And Open Points

* **First board.** The main board with the expression input, MIDI input and MIDI output has been fabricated and assembled by JLCPCB from these files and built into a Tayda-drilled 125B with all three 3.5mm jacks. With the [test_firmware](../test_firmware/README.md) harness, everything passes except the interference test: the audio path (gain, distortion, crosstalk, noise floor), MIDI IN and MIDI OUT (a 569-byte loopback with no errors), and, in the web UI's checklist, the six knobs over their full travel, the expression input over a pedal's travel, the three toggles in all three positions, both footswitches and both LEDs. The interference test fails on the MIDI output and USB noise below. The original Hothouse main board and both daughterboards have been built before.
* **Thin silkscreen.** The top silkscreen text is 0.03 to 0.14mm thick and mostly 0.6mm high or less, as in the Eagle design; the new `R`, `T`, `S` and header labels are 0.10 to 0.12mm thick. JLCPCB's stated minimums are 0.15mm and 1.0mm, so small text may print faintly.
* **`R`, `T`, `S` labels.** A plastic pin header fitted to `J4`, `J5` or `J6` partly covers them. They are fully visible when the leads are soldered straight to the pads.
* **Jack hole positions.** All three are computed from the board files and the part datasheets; the nearest part is 2.0mm from a jack nut. The first pedal was built with the specified parts in an enclosure drilled from this template: all three jacks fit and clear the boards with some room to spare. See the [clearance check](../fabrication/tayda-drill-template.md#clearance-check).
* **MIDI output short.** A TS (mono) plug in the MIDI output jack overloads R23. See [MIDI Output](#circuit-2).
* **MIDI output noise.** Measured on the first board: a saturated MIDI output stream raises the audio noise floor about 9dB (8dB A-weighted, 3dB through a guitar speaker), a comb of tones at 5 to 16kHz up to −100dBFS. It is a known result and should be inaudible through a guitar cabinet; the test harness's web UI says so next to the failing MIDI_TX row. It comes from the loop current drawn from `3V3_A`: with the jack's ring fed from `+3V3D` (Seed pin 38) through 10R instead, as a bench bodge, the rise was 0.4dB or less and the loudest tone −124dBFS. That is not a confirmed fix: the bodge brought noise of its own, and pin 38 sits beside pin 39 (`V_IN`) and the audio input tracks. The board files are unchanged. See [MIDI_TX noise](../test_firmware/docs/AUDIO_TEST.md#midi_tx-noise).
* **USB traffic noise.** Measured on the first board: the Seed transmitting over USB as fast as it can raises the audio noise floor about 7dB, with tones at the 1kHz USB frame rate's harmonics up to −101dBFS. It follows the Seed driving the USB lines, is the same with either end on battery and with the wires moved, so it is inside the Seed and not a ground loop or the board. It applies only while USB is connected and the pedal transmits heavily; not addressed. See [USB noise](../test_firmware/docs/AUDIO_TEST.md#usb-noise).
* **`J6` clearances.** The distances to C17 and to the `SW_2` toggle body are tight, and the toggle body width is assumed. On the first board, built with the specified parts, `J6` fits, but barely. See [PCB](#pcb-2).
* **Gerber differences.** Gerbers plotted from the KiCad main board were compared with the original ones: each layer was rendered beside the original gerber and the two compared pixel by pixel. Front copper, both solder masks, top paste, the outline and all 142 original holes are the same, with the new parts added. What differs: silkscreen fonts; top silkscreen that Eagle printed over pads is clipped at the solder mask; the OSHW logo moved 0.7mm; and on the back copper the plane is cut around the new tracks, its thermal relief gaps are wider, and it fills a few pockets between Seed pins that Eagle left empty.
