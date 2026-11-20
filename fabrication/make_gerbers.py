#!/usr/bin/env python3
"""Plot the gerber and drill files of the KiCad boards and zip them for JLCPCB.

Run:  python3 make_gerbers.py [BOARD ...]
BOARD is a project directory under ../kicad, for example hothouse-no-branding.
With no argument every board is plotted.
Requires kicad-cli (KiCad 10) on the PATH.

Outputs (in this directory):
  <board>.zip  the nine gerber layers and the Excellon drill file of one board,
               as JLCPCB takes them for upload

The zips are build output and are not kept in the repository. The board files
are only read; zones are refilled for the plot if they are out of date.
"""

import argparse
import pathlib
import shutil
import subprocess
import sys
import tempfile
import zipfile

OUT_DIR = pathlib.Path(__file__).resolve().parent
KICAD_DIR = OUT_DIR.parent / "kicad"

LAYERS = [
    "F.Cu",
    "B.Cu",
    "F.Paste",
    "B.Paste",
    "F.Silkscreen",
    "B.Silkscreen",
    "F.Mask",
    "B.Mask",
    "Edge.Cuts",
]


def boards():
    """Board files by project name."""
    return {p.stem: p for p in sorted(KICAD_DIR.glob("*/*.kicad_pcb"))}


def kicad_cli(*args):
    result = subprocess.run(["kicad-cli", *args], capture_output=True, text=True)
    if result.returncode != 0:
        sys.exit(f"kicad-cli {' '.join(args)}\n{result.stdout}{result.stderr}")


def plot(board, out):
    """Write the gerber and drill files of `board` into the directory `out`."""
    kicad_cli(
        "pcb", "export", "gerbers",
        "-o", f"{out}/",
        "--layers", ",".join(LAYERS),
        "--subtract-soldermask",
        "--check-zones",
        str(board),
    )
    kicad_cli(
        "pcb", "export", "drill",
        "-o", f"{out}/",
        "--format", "excellon",
        "--excellon-units", "mm",
        str(board),
    )


def package(name, board):
    with tempfile.TemporaryDirectory() as tmp:
        tmp = pathlib.Path(tmp)
        plot(board, tmp)
        # JLCPCB wants the layers and the drill file only, not the job file.
        files = sorted(p for p in tmp.iterdir() if p.suffix != ".gbrjob")
        if len(files) != len(LAYERS) + 1:
            names = ", ".join(p.name for p in files)
            sys.exit(f"{name}: expected {len(LAYERS)} gerbers and 1 drill file, got: {names}")
        zip_path = OUT_DIR / f"{name}.zip"
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as archive:
            for p in files:
                archive.write(p, p.name)
    print(f"{zip_path.relative_to(OUT_DIR.parent)}  ({len(files)} files)")


if __name__ == "__main__":
    available = boards()
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "board",
        nargs="*",
        metavar="BOARD",
        help=f"one of: {', '.join(available)} (default: all)",
    )
    selected = parser.parse_args().board or list(available)
    unknown = [name for name in selected if name not in available]
    if unknown:
        parser.error(f"unknown board: {', '.join(unknown)}")
    if not shutil.which("kicad-cli"):
        sys.exit("kicad-cli not found on the PATH; it comes with KiCad")
    for name in selected:
        package(name, available[name])
