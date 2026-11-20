#!/usr/bin/env python3
"""Generate a 1:1 front-face overlay for the BurningBungalow 125B enclosure.

The face layout is that of the Cleveland Music Co. Hothouse, which
BurningBungalow is forked from. Geometry comes from
fabrication/hothouse-drill-template.pdf (hole centres) and the
125B_MULTI_DRILL package of the Hothouse main board (face outline).
All values are millimetres, measured from the centre of the enclosure face,
+x right, +y toward the footswitches, as seen looking down at the pedal.

Edit the LABELS section, then run:  python3 make_overlay.py
Requires rsvg-convert (librsvg) and ImageMagick (`magick`) for PDF/PNG export.

Outputs (in this directory):
  burningbungalow-face-guide.*    outline, safe area, holes, hardware clearance rings
  burningbungalow-face-labeled.*  print art: labels, title, optional cut lines
"""

import pathlib
import subprocess
from xml.sax.saxutils import escape

# ---------------------------------------------------------------- LABELS ----
TITLE = "BURNINGBUNGALOW"
SUBTITLE = "DIGITAL SIGNAL PROCESSOR"
KNOBS = ["KNOB 1", "KNOB 2", "KNOB 3", "KNOB 4", "KNOB 5", "KNOB 6"]
# Each toggle: (name under the switch, UP, MIDDLE, DOWN) position labels.
# Empty strings are skipped.
TOGGLES = [
    ("TOGGLE 1", "", "", ""),
    ("TOGGLE 2", "", "", ""),
    ("TOGGLE 3", "", "", ""),
]
FOOTSWITCHES = ["FOOTSWITCH 1", "FOOTSWITCH 2"]
# Jacks are on the top wall; these print along the top edge of the face.
JACKS = {"OUT": -14.90, "9V": 1.27, "IN": 17.46}
CUT_LINES = True  # hairline face outline + hole circles on the labeled art

FONT = "Helvetica, 'Helvetica Neue', 'Nimbus Sans', Arial, sans-serif"
INK = "#000000"

# -------------------------------------------------------------- GEOMETRY ----
FACE_W, FACE_H, FACE_R = 64.0, 119.0, 3.0  # 125B top face
SAFE_INSET = 2.0  # keep text inside this; the face edge is radiused
COL = (-19.05, 0.0, 19.05)
POT_Y = (-46.99, -20.32)
TOGGLE_Y = 4.42
LED_Y = 32.36
FS_Y = 44.43
FS_X = (-19.04, 19.04)
# (drilled hole diameter, typical hardware outer diameter for clearance)
POT_D, KNOB_D = 7.7, 16.0  # Davies 1900H-style knob skirt
TOGGLE_D, TOGGLE_NUT_D = 6.6, 10.0
LED_D, LED_BEZEL_D = 3.3, 5.0
FS_D, FS_NUT_D = 12.7, 16.0

LABEL_SIZE = 2.4
SMALL_SIZE = 1.6
GAP = 0.6  # clearance between hardware ring and label cap height

OUT_DIR = pathlib.Path(__file__).resolve().parent


def X(dx):
    return FACE_W / 2 + dx


def Y(dy):
    return FACE_H / 2 + dy


def cap(size):
    return 0.72 * size  # Helvetica cap height


def text(x, y, s, size, anchor="middle", weight="bold", spacing=0.0):
    if not s:
        return ""
    return (
        f'<text x="{x:.3f}" y="{y:.3f}" font-family="{FONT}" font-size="{size}" '
        f'font-weight="{weight}" letter-spacing="{spacing}" text-anchor="{anchor}" '
        f'fill="{INK}">{escape(s)}</text>'
    )


def circle(x, y, d, stroke, width, dash=None):
    dash_attr = f' stroke-dasharray="{dash}"' if dash else ""
    return (
        f'<circle cx="{x:.3f}" cy="{y:.3f}" r="{d / 2:.3f}" fill="none" '
        f'stroke="{stroke}" stroke-width="{width}"{dash_attr}/>'
    )


def rect(inset, r, stroke, width, dash=None):
    dash_attr = f' stroke-dasharray="{dash}"' if dash else ""
    return (
        f'<rect x="{inset}" y="{inset}" width="{FACE_W - 2 * inset}" '
        f'height="{FACE_H - 2 * inset}" rx="{r}" fill="none" stroke="{stroke}" '
        f'stroke-width="{width}"{dash_attr}/>'
    )


def holes():
    """(x, y, hole_d, clearance_d) for every control on the face."""
    out = [(X(c), Y(y), POT_D, KNOB_D) for y in POT_Y for c in COL]
    out += [(X(c), Y(TOGGLE_Y), TOGGLE_D, TOGGLE_NUT_D) for c in COL]
    out += [(X(c), Y(LED_Y), LED_D, LED_BEZEL_D) for c in FS_X]
    out += [(X(c), Y(FS_Y), FS_D, FS_NUT_D) for c in FS_X]
    return out


def svg(body):
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{FACE_W}mm" '
        f'height="{FACE_H}mm" viewBox="0 0 {FACE_W} {FACE_H}">\n'
        + "\n".join(b for b in body if b)
        + "\n</svg>\n"
    )


def guide():
    body = [
        rect(0, FACE_R, "#000", 0.2),
        rect(SAFE_INSET, FACE_R - SAFE_INSET, "#0a84ff", 0.15, "0.8 0.5"),
        f'<line x1="{X(0)}" y1="0" x2="{X(0)}" y2="{FACE_H}" stroke="#0a84ff" '
        'stroke-width="0.08" stroke-dasharray="0.6 0.6"/>',
    ]
    for x, y, d, clear in holes():
        body.append(circle(x, y, clear, "#ff9500", 0.12, "0.6 0.4"))
        body.append(circle(x, y, d, "#000", 0.2))
        body.append(
            f'<path d="M{x - 1} {y}H{x + 1}M{x} {y - 1}V{y + 1}" stroke="#000" '
            'stroke-width="0.1"/>'
        )
    for name, dx in JACKS.items():
        body.append(
            f'<path d="M{X(dx)} 0V1.2" stroke="#0a84ff" stroke-width="0.2"/>'
        )
    return svg(body)


def labeled():
    body = []
    if CUT_LINES:
        body.append(rect(0, FACE_R, "#9a9a9a", 0.08))
        body += [circle(x, y, d, "#9a9a9a", 0.08) for x, y, d, _ in holes()]

    knob_dy = KNOB_D / 2 + GAP + cap(LABEL_SIZE)
    for i, name in enumerate(KNOBS):
        body.append(text(X(COL[i % 3]), Y(POT_Y[i // 3]) + knob_dy, name, LABEL_SIZE))

    tog_dy = TOGGLE_NUT_D / 2 + GAP + cap(LABEL_SIZE)
    pos_x = TOGGLE_NUT_D / 2 + 0.6
    for c, (name, up, mid, down) in zip(COL, TOGGLES):
        x, y = X(c), Y(TOGGLE_Y)
        body.append(text(x, y + tog_dy, name, LABEL_SIZE))
        for s, py in ((up, y - 2.6), (mid, y + cap(SMALL_SIZE) / 2), (down, y + 3.8)):
            body.append(text(x + pos_x, py, s, SMALL_SIZE, anchor="start"))

    fs_dy = FS_NUT_D / 2 + GAP + cap(LABEL_SIZE)
    for c, name in zip(FS_X, FOOTSWITCHES):
        body.append(text(X(c), Y(FS_Y) + fs_dy, name, LABEL_SIZE))

    for name, dx in JACKS.items():
        body.append(text(X(dx), SAFE_INSET + 0.4 + cap(SMALL_SIZE), name, SMALL_SIZE))

    body.append(text(X(0), Y(24.6), TITLE, 5.0, spacing=0.3))
    body.append(text(X(0), Y(28.6), SUBTITLE, SMALL_SIZE, weight="normal", spacing=0.15))
    return svg(body)


def export(stem, content):
    svg_path = OUT_DIR / f"{stem}.svg"
    svg_path.write_text(content)
    subprocess.run(
        ["rsvg-convert", "-f", "pdf", "-o", str(OUT_DIR / f"{stem}.pdf"), str(svg_path)],
        check=True,
    )
    png = OUT_DIR / f"{stem}.png"
    subprocess.run(
        ["rsvg-convert", "-d", "600", "-p", "600", "-o", str(png), str(svg_path)],
        check=True,
    )
    # Stamp 600 dpi so apps that honour resolution place it at true size.
    subprocess.run(
        ["magick", str(png), "-units", "PixelsPerInch", "-density", "600", str(png)],
        check=True,
    )


if __name__ == "__main__":
    export("burningbungalow-face-guide", guide())
    export("burningbungalow-face-labeled", labeled())
