"""Paints the procedural art set into src/art/: ground tiles, road tile, props sheet and town sheet.

Usage: python tools/art/paint_procedural.py
"""
from __future__ import annotations

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE / "paint"))

from cut_sheets import WEBP_QUALITY, layout_sheet  # noqa: E402
from paint import objects, textures  # noqa: E402

OUT = HERE.parent.parent / "src" / "art"
PROP_CELL_PX = 256
TOWN_CELL_PX = 384


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for i, (name, make) in enumerate(textures.TILES.items()):
        dst = OUT / ("road.webp" if name == "road" else f"ground-{name}.webp")
        make(11 + i).save(dst, "WEBP", quality=WEBP_QUALITY, method=6)
        print(dst)
    props = [make(7 + i) for i, make in enumerate(objects.PROPS)]
    layout_sheet(props, 1, len(props), PROP_CELL_PX, uniform=False).save(OUT / "props.webp", "WEBP", quality=WEBP_QUALITY, method=6)
    town = [make(11 + i) for i, make in enumerate(objects.TOWN)]
    layout_sheet(town, 1, len(town), TOWN_CELL_PX, uniform=False).save(OUT / "town.webp", "WEBP", quality=WEBP_QUALITY, method=6)
    print(OUT / "props.webp", OUT / "town.webp")


if __name__ == "__main__":
    main()
