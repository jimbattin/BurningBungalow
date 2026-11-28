# BurningBungalow DSP Pedal (125B)

BurningBungalow is a compact effect pedal for the [Electrosmith Daisy Seed](https://electro-smith.com/products/daisy-seed).
It is a fork of the [Hothouse Digital Signal Processing Pedal](https://github.com/clevelandmusicco/open-source-pedals/tree/main/hothouse) by [Cleveland Music Co.](https://clevelandmusicco.com), with the following changes:
- Expression pedal input
- MIDI input (TRS Type A)
- MIDI output (TRS Type A)
- Board files converted to KiCad

The expression and MIDI ports are optionally populated, surfaced on the pedal enclosure via panel-mounted 3.5mm jacks on either side of the enclosure.

See [Credits And License](#credits-and-license).

The Hothouse's pots, switches, LEDs and audio connections are still on the same Daisy Seed pins, so code written for the Hothouse is expected to run unchanged: compile and flash any of the code in [the official Hothouse repository](https://github.com/clevelandmusicco/HothouseExamples), use the [Daisy Web Programmer](https://electro-smith.github.io/Programmer/) with the [pre-compiled binaries](https://github.com/clevelandmusicco/HothouseExamples/releases), or [write your own DSP code](https://github.com/clevelandmusicco/HothouseExamples/wiki/Creating-your-own-effects). The expression and MIDI connections are additions that firmware has to set up; the [test harness](test_firmware/README.md) in `test_firmware/` sets them up to test a built pedal, but no effect firmware is provided here. [DEVELOPING.md](DEVELOPING.md) explains how to read every control, the expression pedal and MIDI from your own firmware.

This repository contains the open source hardware files: the KiCad projects, the BOM and CPL files for assembly at JLCPCB, and the enclosure drill templates. Also included are suggestions for the various through-hole components and other hardware required.

>[!NOTE]
> No step-by-step tutorial for having the boards fabricated is provided. It's assumed that anyone interested in using these files is already familiar with the fabrication process at their provider of choice. The original Hothouse files were tested by Cleveland Music Co. with JLCPCB only. The main board as modified here has passed KiCad's rule checks and JLCPCB's published limits for 2-layer boards, and gerbers plotted from it were compared layer by layer with the original ones. A first board has been fabricated and assembled by JLCPCB and built into a Tayda-drilled enclosure. With the [test harness](test_firmware/README.md), its controls, expression input, LEDs, audio path, MIDI input and MIDI output all pass. The one failure is the known interference result: a saturated MIDI output stream, which should be inaudible through a guitar cabinet, and heavy USB traffic, which only occurs while USB is connected. See [kicad/README.md](kicad/README.md#known-differences-and-open-points) for what was and was not checked.

>[!IMPORTANT]
> BurningBungalow is not affiliated with or endorsed by Cleveland Music Co. All of these materials are made available as [Open Source Hardware](https://oshwa.org/resources/open-source-hardware-definition/) distributed under the [Creative Commons Attribution-ShareAlike 4.0 International license](https://creativecommons.org/licenses/by-sa/4.0/), the license of the original. Before using these materials, read [Credits And License](#credits-and-license), the [LICENSE](LICENSE) file and the [README of the original repository](https://github.com/clevelandmusicco/open-source-pedals/blob/main/README.md).

## Overview

BurningBungalow keeps the Hothouse's three PCBs:

1. The Main PCB,
2. A Switching & LED daughterboard,
3. A Power & Audio I/O daughterboard.

<img width="600" alt="burningbungalow-main-pcb" src="kicad/doc/main-pcb-top.png" />

_The Main PCB, with the expression, MIDI input and MIDI output headers added in this fork_

<img width="753" height="327" alt="hothouse-switching-pcb" src="https://github.com/user-attachments/assets/63a6cf0d-6b2d-43e2-865a-e12a12d27876" />  

_The Switching & LED Daughterboard, unchanged from the Hothouse (image: Cleveland Music Co.)_

<img width="679" height="327" alt="hothouse-io-pcb" src="https://github.com/user-attachments/assets/dca83c48-911c-4e4a-9941-9cd11f6b637e" />   

_The Power & Audio I/O Daughterboard, unchanged from the Hothouse (image: Cleveland Music Co.)_

The main PCB is designed for a mix of through-hole and surface-mount components, while the two daughterboards use only through-hole components. The three PCBs are connected by 6-pin ribbon cables. Refer to [the Cleveland Music Co. build docs for the Hothouse kit](https://github.com/clevelandmusicco/HothouseExamples/wiki/Cleveland-Music-Co.-Hothouse-DIY-Digital-Signal-Processing-Pedal-Kit-Build-Guide-(Stereo-Version)) for more information; they describe the original pedal and do not cover the expression and MIDI additions.

Cleveland Music Co. removed all of its commercial branding from the original PCBs and files, and none has been added here.

### kicad Directory

KiCad 10 conversions of the three original Hothouse Eagle projects, one directory per board. Each contains:

* A KiCad project (`.kicad_pro`), schematic (`.kicad_sch`) and board (`.kicad_pcb`)
* The symbol library (`-eagle-import.kicad_sym`) and footprint library (`.pretty`) imported from the Eagle library
* A PDF schematic

The switching and I/O boards are straight conversions of the original Eagle boards. The main board (`hothouse-no-branding`) additionally carries the [expression pedal input](#expression-pedal-input), the [MIDI input](#midi-input) and the [MIDI output](#midi-output), which the original does not have.

Where the original Eagle boards have a round hole plus a slot on the `Milling` layer (the DC jack and footswitch pads), the KiCad boards have a single plated oval hole of the same size in the same place, so the slots are in the drill file rather than the board outline. One DC jack slot is 0.03mm larger to take in the original round hole.

See [kicad/README.md](kicad/README.md) for the conversion notes, the expression, MIDI input and MIDI output designs, the 3.3V load estimate and the rule check status.

### fabrication Directory

A BOM and CPL file in `.csv` and `.xls` formats is provided for assembly of the main board. You'll also find a DIY drill template in `.pdf` format for those wanting to drill their own 125B enclosures, and [`tayda-drill-template.md`](fabrication/tayda-drill-template.md), the hole list for Tayda's custom drill service with the holes for the three 3.5mm jacks. Gerber files are not included; `python3 make_gerbers.py` plots them from the KiCad projects and writes a zip per board for upload to JLCPCB, as described under [Fabrication Outputs](kicad/README.md#fabrication-outputs).

### test_firmware Directory

A test harness for a built pedal: Daisy Seed firmware, a browser UI and a command line that exercise the footswitches, LEDs, toggles, knobs, expression input, the stereo audio path (gain, distortion, crosstalk, noise and the interference from MIDI, LED PWM and USB) and MIDI IN and OUT, and save a pass/fail report. The CLI flashes the Seed over USB without touching the pedal. See [test_firmware/README.md](test_firmware/README.md).

## Expression Pedal Input

The main PCB has a 3-pad header, `J4` (silkscreen `EXP`, pads `R` `T` `S`), at the board edge beside `SW_1`. It takes a standard TRS expression pedal with the wiper on the tip:

| J4 PAD | JACK CONTACT | CIRCUIT |
| :---: | :--- | :--- |
| `R` | Ring | 3.3V (`3V3_A`) through R19 220R, which limits the current when a TS plug shorts ring to sleeve |
| `T` | Tip | Wiper, through R20 1K into Daisy Seed D15 / ADC0 (Seed pin 22), with C19 100n and R21 1M to ground at the pin |
| `S` | Sleeve | Ground |

With nothing plugged in, the first board reads about 4%, not 0, slightly above a pedal at heel down; there is no plug detection. Firmware reads the pedal on Daisy Seed D15 / ADC0.

The jack is a panel-mount 3.5mm TRS socket (see the table below) in the lower hole on the right wall of the enclosure, the wall with the Daisy Seed USB cutout, wired to `J4` with three leads of about 70mm. `J4` is on the opposite edge of the board from the jack. See [Enclosure Jack Holes](#enclosure-jack-holes).

## MIDI Input

The main PCB has a second 3-pad header, `J5` (silkscreen `MIDI IN`, pads `R` `T` `S`), at the bottom edge to the right of `J3`. It is an opto-isolated MIDI input for a 3.5mm TRS jack wired as MIDI TRS Type A:

| J5 PAD | JACK CONTACT | CIRCUIT |
| :---: | :--- | :--- |
| `R` | Ring | Current source (DIN pin 4), through R22 220R to the LED anode of the optocoupler IC3 (TLP2361) |
| `T` | Tip | Current sink (DIN pin 5), the LED cathode of IC3 |
| `S` | Sleeve | Ground through C21 100n only |

IC3 drives Daisy Seed D14 / `USART1_RX` (Seed pin 15). Firmware has to set up MIDI on that pin; the [test harness](test_firmware/README.md) does, and no effect firmware is provided.

The jack is a panel-mount 3.5mm TRS socket wired to `J5` with three leads of about 60mm; pad 1, the square one, is `R`. It goes in the upper hole on the right wall; see [Enclosure Jack Holes](#enclosure-jack-holes). A jack with a metal bushing ties the sleeve to the enclosure, and if the enclosure is grounded elsewhere, for example by the expression jack, C21 is bypassed. An insulated jack avoids that.

## MIDI Output

The main PCB has a third 3-pad header, `J6` (silkscreen `MIDI OUT`, pads `R` `T` `S`), between the 100uF capacitor C17 and `SW_2`. It is a MIDI output for a 3.5mm TRS jack wired as MIDI TRS Type A:

| J6 PAD | JACK CONTACT | CIRCUIT |
| :---: | :--- | :--- |
| `R` | Ring | Current source (DIN pin 4): 3.3V (`3V3_A`) through R23 10R |
| `T` | Tip | Current sink (DIN pin 5): Daisy Seed D13 / `USART1_TX` (Seed pin 14) through R24 10R |
| `S` | Sleeve | Ground |

Firmware has to set up MIDI on that pin; the [test harness](test_firmware/README.md) does, and no effect firmware is provided. D13 for TX and D14 for RX are the defaults of libDaisy's `MidiUartHandler`.

The jack is a panel-mount 3.5mm TRS socket wired to `J6` with three leads of about 45mm; pad 1, the square one at the top, is `R`. It goes in the hole on the left wall; see [Enclosure Jack Holes](#enclosure-jack-holes). Do not leave a TS (mono) plug in this jack: it shorts ring to sleeve through R23 alone, which is about 330mA from the Seed's 3.3V pin and 1.1W in a 0.1W resistor.

With a 10K expression pedal and MIDI devices on both jacks, the parts on the Seed's 3.3V pin draw about 3 to 4mA on average and about 12mA while a MIDI byte is being sent. The two LEDs add up to 3mA on the Seed's digital supply. See [3.3V Load](kicad/README.md#33v-load).

## Enclosure Jack Holes

The three 3.5mm jacks take three 8.2mm holes in the side walls of the enclosure: two in the right wall, the one with the Daisy Seed USB cutout, and one in the left wall. All three centres are 26mm below the face surface.

| HOLE | JACK | POSITION ALONG THE WALL | TAYDA SIDE, X, Y |
| :--- | :--- | :--- | :---: |
| Right wall, upper | MIDI input, `J5` | On the centre line of the face | E, 8.5, 0 |
| Right wall, lower | Expression pedal, `J4` | 20.5mm below the centre line of the face, toward the footswitches | E, 8.5, -20.5 |
| Left wall | MIDI output, `J6` | 20.5mm below the centre line of the face, toward the footswitches | C, -8.5, -20.5 |

The holes are the same, so the jacks can be swapped between them. This assignment puts the two inputs on the right and the output on the left, as the audio jacks are.

The two lower holes are in the 12mm gap between the lower edge of the main PCB and the switching daughterboard. The upper hole is over the corner of the main PCB beside `SW_3`, where the jack lies above the switch lugs, between C17 and the Daisy Seed. The positions are computed from the board files and the part datasheets; the nearest part to any jack is 2.0mm from its nut. On the first pedal, built with the specified parts in an enclosure drilled from these positions, all three jacks fit and clear the boards with some room to spare. [`fabrication/tayda-drill-template.md`](fabrication/tayda-drill-template.md) has the complete hole list for Tayda's drill service and the [clearance check](fabrication/tayda-drill-template.md#clearance-check).

The jack in the table below mounts from outside the enclosure: its flange stays outside and its nut goes on from the inside. Its body is 7.8mm in diameter and reaches 17.2mm behind the flange, terminals included, which is 15mm inside the 2.2mm wall of the Tayda enclosure. The datasheet does not give the thread length, so check that the nut engages through the wall of your enclosure.

## Resources

* [DEVELOPING.md](DEVELOPING.md) - Reading the knobs, toggles, footswitches, expression pedal and MIDI from your own firmware, and flashing it.
* [HothouseExamples GitHub repo](https://github.com/clevelandmusicco/HothouseExamples) - The official Hothouse code examples repo with effects created in C++, Puredata/Plugdata, and Max.
* [Cleveland Music Co. Hothouse DSP Pedal Kit](https://clevelandmusicco.com/hothouse-diy-digital-signal-processing-platform-kit/) - The retail kit made from the original Hothouse files.
* [Cleveland Music Co. Hothouse Build Guide](https://github.com/clevelandmusicco/HothouseExamples/wiki/Cleveland-Music-Co.-Hothouse-DIY-Digital-Signal-Processing-Pedal-Kit-Build-Guide-(Stereo-Version)) - The build documentation for the retail kit.
* [DIY 125B enclosure drill template](fabrication/hothouse-drill-template.pdf) - For those wanting to drill their own 125B enclosures. It assumes you assemble everything according to the build guide above for proper fit. It does not include the three 3.5mm jack holes; measure them out from [Enclosure Jack Holes](#enclosure-jack-holes).
* [Tayda 125B drill template](https://drill.taydakits.com/box-designs/new?public_key=Q2luT1FRTVZRM3Bab01YbXd3eituUT09Cg==) - Cleveland Music Co.'s template for custom-machined enclosures from Tayda. Highly-recommended if you don't have a drill press or some other way to accurately drill holes in the TOP and SIDES of an enclosure. (You'll need to sign up for an account.) It does not include the three 3.5mm jack holes; [`fabrication/tayda-drill-template.md`](fabrication/tayda-drill-template.md) lists them and how to add them to it.

## Bill Of Materials

`BOM.xls` (or `BOM.csv`) specifies the surface-mount components. Cleveland Music Co. adapted it from a late-2025 fabrication run used for the commercial Hothouse kits. "Adapted" because some of the parts used aren't always in stock at JLCPCB publicly; several components were swapped out for purposes of general availability. R19, R20, R21 and C19 are the expression pedal input, R22, C20, C21, D2 and IC3 are the MIDI input, and R23 and R24 are the MIDI output; none of them were part of that run.

Budget-friendly through-hole components to complete the build and some sourcing suggestions:

| QTY | SOURCE URL | DESCRIPTION | NOTES |
| :---: | :--- | :--- | :--- |
| 2 | [Tayda SKU: A-1310](https://www.taydaelectronics.com/20-pin-2-54-mm-single-row-female-pin-header.html) | 20 Pin 2.54mm Single Row Female Pin Header | |
| 3 | [Tayda SKU: A-3670](https://www.taydaelectronics.com/mini-toggle-switch-1m-series-spdt-on-off-on-short-lever.html) | Toggle SPDT On-Off-On Short Lever | |
| 2 | [Tayda SKU: A-4807](https://www.taydaelectronics.com/spst-momentary-soft-touch-push-button-stomp-foots-pedal-switch-on-off-b.html) | SPST Momentary Soft-Touch Push-Button Stomp Switch OFF-(ON) | |
| 6 | [Tayda SKU: A-2969](https://www.taydaelectronics.com/b10k-ohm-linear-taper-potentiometer-round-shaft-pc-mount-l.html) | 10K OHM Linear Taper Potentiometer PCB Mount Round Shaft Dia: 6.35mm | Use whatever 16mm pot you prefer |
| 3 | [Tayda SKU: A-5527](https://www.taydaelectronics.com/dust-seal-covers-for-potentiometer.html) | Dust Seal Cover For Potentiometer | Could also use electrical tape |
| 2 | [Tayda SKU: A-261](https://www.taydaelectronics.com/led-3mm-red.html) | LED 3mm Red | |
| 1 | [Tayda SKU: A-4118](https://www.taydaelectronics.com/dc-power-jack-2-1mm-barrel-type-pcb-mount.html) | DC Power Jack 2.1mm Barrel-Type PCB Mount | The retail kits use a Kobiconn jack, but this works fine |
| 6 | [Tayda SKU: A-932](https://www.taydaelectronics.com/91640-dup-knob-davies-1900h-clone-black.html) | Knob DAVIES 1900H CLONE Black | Or anything that fits the shafts of the pots you're using |
| 1 | [Tayda SKU: A-6628](https://www.taydaelectronics.com/matte-white-sand-texture-125b-style-aluminum-diecast-enclosure.html) | 125B Style Aluminum Diecast Enclosure MATTE WHITE SAND TEXTURE | Colour or finish isn't important; this is just what the retail kits use |
| 1 | [Tayda SKU: A-5165-CST-DR1](https://www.taydaelectronics.com/125b-custom-drill-enclosure-service.html) | 125B ENCLOSURE CUSTOM DRILL SERVICE | Optional |
| 1 | [Tayda SKU: A-5165-CST-UV1](https://www.taydaelectronics.com/125b-uv-printing-service.html) | 125B ENCLOSURE FACE UV PRINTING SERVICE | Optional |
| 1 | [Stompbox Parts SKU: RIB-6P-1](https://stompboxparts.com/cables-wire-plugs/ribbon-cable-6-pin-1-prebond/) | Ribbon Cable - 6 pin - 1" - Prebond | _Prebond_ is important! But you could also simply "fly" 6 hookup wires the olde fashioned way |
| 1 | [Stompbox Parts SKU: RIB-6P-2](https://stompboxparts.com/cables-wire-plugs/ribbon-cable-6-pin-2-prebond/) | Ribbon Cable - 6 pin - 2" - Prebond | Ditto above|
| 2 | [Mouser PN: 568-NRJ6HM1](https://www.mouser.com/ProductDetail/568-NRJ6HM1)| Neutrik NRJ6HM-1 1/4" Stereo Audio Connector | [Tayda SKU: A-6446](https://www.taydaelectronics.com/6-35mm-1-4-stereo-insulated-switched-cylindrical-socket-jack-pcb-pins.html) also works in a pinch; but the Neutrik part is recommended |
| 2 | [Mouser PN: 568-NRJ6HM1](https://www.mouser.com/ProductDetail/568-NRJ-NUT-MN)| Neutrik NRJ-NUT-MN Mounting Nut for NRJ6HM-1 | |
| 1 | [Mouser PN: 667-EEU-FR1E101B](https://www.mouser.com/ProductDetail/667-EEU-FR1E101B)| Panasonic EEU-FR1E101B Aluminum Electrolytic Capacitors - Radial Leaded 25VDC 100uF 6.3x11.2mm LS 5.0mm | Use whatever low-ESR capacitor you prefer |
| 3 | [Tayda SKU: A-7601](https://www.taydaelectronics.com/3-5-mm-low-profile-stereo-audio-jack-1.html) | PJ-392A-1 3.5mm 3 Poles Audio Socket Panel Mount | Expression pedal input, MIDI input and MIDI output. Plastic body, M8 thread, 8.2mm hole. Wire tip to `T`, ring to `R` and sleeve to `S` of `J4`, `J5` and `J6`; the leads are about 70mm, 60mm and 45mm |
| 3 | [Tayda SKU: A-5774](https://www.taydaelectronics.com/3-pin-2-54-mm-single-row-pin-header-strip.html) | 3 Pin 2.54mm Single Row Pin Header Strip | For `J4`, `J5` and `J6` |
| 9 | [Tayda SKU: A-3482](https://www.taydaelectronics.com/premium-jumper-wires-awg24-female-female-200mm-pack-of-40.html) | Female Dupont jumper lead, 2.54mm | Three per jack. Sold as a pack of 40 female-to-female 200mm leads, so one pack is enough. Cut one end off, solder it to the jack and plug the female end onto the header |

## Credits And License

BurningBungalow, by Jim Battin, is an adaptation of the Hothouse. Credit for the original design belongs to Cleveland Music Co.

| | |
| :--- | :--- |
| Original work | Hothouse Digital Signal Processing Pedal (125B) |
| Creator | [Cleveland Music Co.](https://clevelandmusicco.com) |
| Source | [clevelandmusicco/open-source-pedals](https://github.com/clevelandmusicco/open-source-pedals), directory [`hothouse`](https://github.com/clevelandmusicco/open-source-pedals/tree/d128145407931f273000ef2ec0bb7d3c7c7a1ada/hothouse), at commit `d128145` (2026-01-02) |
| License of the original | [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/) (CC BY-SA 4.0) |
| Adaptation | BurningBungalow, by Jim Battin |
| License of BurningBungalow | The same, CC BY-SA 4.0. The full text is in [LICENSE](LICENSE) |

Changes made to the original, by Jim Battin:

* **Name.** The project is called BurningBungalow. Files inherited from the original keep their `hothouse-` names.
* **KiCad.** The three Eagle projects were converted to KiCad 10. The differences from the Eagle design are listed in [kicad/README.md](kicad/README.md#differences-from-the-eagle-design).
* **Main PCB.** An [expression pedal input](#expression-pedal-input), a [MIDI input](#midi-input) and a [MIDI output](#midi-output) were added, with their headers `J4`, `J5` and `J6`.
* **Assembly files.** `BOM.csv`, `CPL.csv` and their `.xls` copies gained the parts for those three additions.
* **Drill template.** [`fabrication/tayda-drill-template.md`](fabrication/tayda-drill-template.md) is new. It lists the holes of Cleveland Music Co.'s Tayda template and adds three for the 3.5mm jacks.
* **Gerber script.** [`fabrication/make_gerbers.py`](fabrication/make_gerbers.py) is new. It plots the gerber and drill files from the KiCad projects and zips them.
* **Documentation.** This README was edited for the changes above, and [kicad/README.md](kicad/README.md), [DEVELOPING.md](DEVELOPING.md) and the `overlay` directory are new.

If you share or build on BurningBungalow, the license asks you to credit both BurningBungalow by Jim Battin and the original Hothouse by Cleveland Music Co., link to the license, say what you changed, and distribute your version under the same license.

**Names and trademarks.** "Hothouse" and "Cleveland Music Co." appear here only to identify the original work, as the license requires. BurningBungalow is not affiliated with, sponsored by or endorsed by Cleveland Music Co. Cleveland Music Co. removed its logos and trademarks from the original files, and [does not permit](https://github.com/clevelandmusicco/open-source-pedals/blob/main/README.md) their use on hardware, software or documentation derived from them without its written consent. Do not add them to anything made from this repository.

**No warranty.** As the license states, these materials are provided as-is, without warranties of any kind.
