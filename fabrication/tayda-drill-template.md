# Tayda 125B Drill Template

The hole list for Tayda's [125B custom drill service](https://www.taydaelectronics.com/125b-custom-drill-enclosure-service.html), as entered in the [Tayda Drill Designer](https://drill.taydakits.com). It is Cleveland Music Co.'s Hothouse template, `Hothouse-v1.2 (side access USB)`, with three 8.2mm holes added for the 3.5mm jacks: two on the right wall and one on the left wall.

* [Entering The Template](#entering-the-template)
* [Holes](#holes)
* [Jack Holes](#jack-holes)
* [Clearance Check](#clearance-check)

## Entering The Template

The Drill Designer has no file import, and the template is not published under a BurningBungalow account. To get it into your own account:

1. Sign in at [drill.taydakits.com](https://drill.taydakits.com) and open [Cleveland Music Co.'s template](https://drill.taydakits.com/box-designs/new?public_key=Q2luT1FRTVZRM3Bab01YbXd3eituUT09Cg==). It opens as a new design holding holes 1 to 16 and the USB rectangle of the tables below.
2. Add holes 17, 18 and 19.
3. Give the design a name and save it.

Check the result against the tables before ordering.

## Holes

The values are what the Drill Designer takes: millimetres from the centre of each side, X to the right and Y up, with the enclosure seen from outside and the walls folded out flat around the face. That makes +X on side E (right) and -X on side C (left) the direction away from the face, toward the lid.

| # | SIDE | DIAMETER | X | Y | FOR |
| :---: | :---: | :---: | :---: | :---: | :--- |
| 1 | A | 7.7 | -19.05 | 46.99 | Pot |
| 2 | A | 7.7 | 0 | 46.99 | Pot |
| 3 | A | 7.7 | 19.05 | 46.99 | Pot |
| 4 | A | 7.7 | -19.05 | 20.32 | Pot |
| 5 | A | 7.7 | 0 | 20.32 | Pot |
| 6 | A | 7.7 | 19.05 | 20.32 | Pot |
| 7 | A | 6.6 | -19.05 | -4.45 | Toggle switch |
| 8 | A | 6.6 | 0 | -4.45 | Toggle switch |
| 9 | A | 6.6 | 19.05 | -4.45 | Toggle switch |
| 10 | A | 3.3 | -19.05 | -32.39 | LED |
| 11 | A | 3.3 | 19.05 | -32.39 | LED |
| 12 | A | 12.7 | -19.05 | -44.45 | Footswitch |
| 13 | A | 12.7 | 19.05 | -44.45 | Footswitch |
| 14 | B | 10.2 | -14.89 | 6.1 | Audio output jack |
| 15 | B | 10.2 | 1.3 | 6.1 | DC jack |
| 16 | B | 10.2 | 17.49 | 6.1 | Audio input jack |
| 17 | E | 8.2 | 8.5 | 0 | 3.5mm jack, right wall, upper |
| 18 | E | 8.2 | 8.5 | -20.5 | 3.5mm jack, right wall, lower |
| 19 | C | 8.2 | -8.5 | -20.5 | 3.5mm jack, left wall |

| SHAPE | SIDE | X | Y | WIDTH | HEIGHT | FOR |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| Rectangle | E | 11.85 | 17.85 | 9 | 13.75 | Daisy Seed USB |

Holes 1 to 16 and the rectangle are Cleveland Music Co.'s, unchanged. Holes 17 to 19 are new.

Against the original DIY template, `hothouse-drill-template.pdf`:

* **Holes 1 to 16:** the diameters are the ones printed on it, and the centres agree with its drawing to 0.03mm. The depth of holes 14 to 16 on the top wall agrees to 0.1mm, taking the 121.5mm face and 35mm wall the Drill Designer draws.
* **USB opening:** different in the two Cleveland Music Co. templates. The DIY template has a 12.7mm round hole centred 16.19mm above the centre line of the face; the Tayda template has the rectangle above, centred 17.85mm above it. The Daisy Seed sits 17.78mm above the centre line on the main PCB.

## Jack Holes

The three holes are the same, so any of the three jacks fits any of them. The assignment below puts the two inputs on the right wall and the output on the left wall, as the audio jacks are.

| HOLE | WALL | JACK | HEADER | LEADS |
| :---: | :--- | :--- | :---: | :---: |
| 17 | Right, upper | MIDI input | `J5` | About 60mm |
| 18 | Right, lower | Expression pedal | `J4` | About 70mm |
| 19 | Left | MIDI output | `J6` | About 45mm |

The right wall is the one with the Daisy Seed USB cutout. For drilling by hand, the same positions without the Drill Designer:

| HOLE | ALONG THE WALL | DOWN THE WALL |
| :---: | :--- | :--- |
| 17 | On the centre line of the face | 26mm below the face surface |
| 18 | 20.5mm below the centre line of the face toward the footswitches | 26mm below the face surface |
| 19 | 20.5mm below the centre line of the face toward the footswitches | 26mm below the face surface |

26mm below the face surface is 9.3mm from the open rim, and 3.35mm nearer the face than the centre of the USB rectangle of the Tayda template. The holes are not on `hothouse-drill-template.pdf`.

Where the jacks sit inside:

* **Holes 18 and 19:** in the 12mm gap between the lower edge of the main PCB and the switching daughterboard, 0.8mm nearer the main PCB than the middle of the gap. At this depth the jack is above the level of the main PCB, so only the switching daughterboard is beside it.
* **Hole 17:** over the corner of the main PCB between `SW_3` and the wall, on the Daisy Seed side of the board. The jack lies above the lugs of `SW_3`, between C17 and the Daisy Seed.
* **Ribbon cable:** the cable between the main PCB and the switching daughterboard crosses the gap under the end of the jack in hole 19. Keep its loop toward the face, as in the Hothouse build guide, when fitting that jack.
* **Reach:** each jack ends 15mm inside the wall: 10.5mm of body, 7.8mm in diameter, then 4.5mm of solder terminals. That is about 16mm short of the centre line of the enclosure, so the jacks in holes 18 and 19 face each other with about 32mm between their ends. The leads need a few millimetres more to bend away.

The jack mounts from outside: its flange stays outside and its nut goes on from the inside. Fit the jacks after the boards are in the enclosure. The 8.2mm hole is the 7.8mm jack body plus the 0.4mm Tayda asks for under powder coat. The datasheet does not give the thread length, so check that the nut engages through the 2.2mm wall.

## Clearance Check

Distances from each jack, with its nut, to the nearest parts. They are computed from the board files and the datasheets below, not measured on a built pedal. The first BurningBungalow pedal was built in an enclosure drilled from this template, with all three jacks fitted. Tayda's tolerance on the side walls is ±1mm.

| HOLE | NEAREST PARTS |
| :---: | :--- |
| 17 | `SW_3` lugs 2.8mm, C17 2.9mm, Daisy Seed 4.1mm, `POT6` pins 4.4mm, Daisy Seed header 5.1mm, main PCB surface 5.2mm, lid rib 2.0mm. 6.9mm of wall is left between the hole and the USB rectangle, or 5.7mm to the round USB hole of the DIY template |
| 18 | Switching daughterboard 2.0mm, C17 5.8mm, main PCB 6.4mm, lid rib 2.0mm |
| 19 | Switching daughterboard 2.0mm, lead connectors on `J5` 2.0mm, main PCB 6.4mm, lead connectors on `J4` 7.5mm, lid rib 2.0mm |

The smallest figures are to the corners of the nut. Seen along the wall, the jack body in holes 18 and 19 is 2.9mm from the edge of the switching daughterboard and 1.3mm from the edge of the main PCB, which lies 6.8mm below it.

What the figures rest on:

| ITEM | VALUE | SOURCE |
| :--- | :--- | :--- |
| Enclosure | Body 35.3mm deep, face 2.3mm and walls 2.2mm thick, 60.3mm wide inside at the face and 62.6mm at the rim. The lid has a rib that reaches 1.8mm below the rim | [Tayda A-5165 drawing](https://www.taydaelectronics.com/datasheets/files/TAYDA-A-5165.pdf) |
| Side coordinates | Taken from the middle of the 35mm wall, so X = 8.5 is 26mm below the face surface | Drill Designer |
| Jack | Body 7.8mm in diameter, 17.2mm behind the flange including terminals, so 15mm inside the wall. Nut 9.5mm across flats, 2mm thick | [PJ-392A datasheet](https://www.taydaelectronics.com/datasheets/files/392a.pdf) |
| Main PCB | Front surface 15.35mm below the face surface. That is 14mm nearer the face than the centre of the USB cutout: 8.5mm header, 2.5mm pin spacer and 1.6mm board of the Daisy Seed, and 1.4mm to the middle of its USB socket | Cleveland Music Co.'s USB cutout; header and Daisy Seed dimensions are nominal |
| Main PCB parts | Toggle lugs with solder 4mm above the board, pot pins 3mm, C17 11.7mm, lead connectors on `J4`, `J5` and `J6` 16.5mm. Positions from the board file | Heights are assumptions, except C17 |
| Switching daughterboard | Between 21.4mm and 23.0mm below the face surface: footswitch body 13.6mm, with the inner nut 2mm thick and 3.5mm above the body as in the Hothouse build guide. Position from the board file | [PBS-24B-2 datasheet](https://www.taydaelectronics.com/datasheets/files/A-4807.pdf) |

Not covered:

* **A built pedal.** The clearances were not measured on one. The first pedal was built in an enclosure drilled from this template, with all three jacks fitted. Check the gap and the depth of the boards on your own unit before drilling by hand.
* **The lid rib.** Its 1.8mm depth is read from the drawing; how far it stands in from the wall is not dimensioned.
* **Leads.** The leads and the ribbon cable are flexible and are not modelled, apart from keeping the jack in hole 19 above the level at which the ribbon cable enters the switching daughterboard.
* **Plugs.** Holes 17 and 18 are 20.5mm apart, and hole 17 is 17.85mm from the centre of the USB rectangle. Plug bodies were not checked against each other.
