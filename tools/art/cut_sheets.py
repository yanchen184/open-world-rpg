"""Turns generated art into the webp sheets read by src/render/paintedArt.ts and chunkArt.ts.

Sheet mode: python tools/art/cut_sheets.py sheet <in.png> <out.webp> <rows> <cols> [cell_px]
  The source is a grid of figures on a flat magenta (#FF00FF) background.
  Magenta is keyed out, each grid cell is cropped to its figure, and every figure is scaled by the
  same factor and placed in a square cell with its feet FOOT_PAD above the bottom edge, centred.

Tile mode:  python tools/art/cut_sheets.py tile <in.png> <out.webp> [size_px]
  The source is a ground texture. It is resized to a square and its edges are cross-faded with a
  half-offset copy so it repeats without seams.

Requires Pillow (pip install pillow).
"""
import sys

from PIL import Image, ImageChops, ImageFilter

FOOT_PAD = 0.04
FILL = 0.94
KEY_NEAR = 70
KEY_FAR = 140
WEBP_QUALITY = 82


def key_magenta(img: Image.Image) -> Image.Image:
    """Alpha from distance to pure magenta; partial alpha between KEY_NEAR and KEY_FAR, with spill removed."""
    rgb = img.convert("RGB")
    px = rgb.load()
    w, h = rgb.size
    out = Image.new("RGBA", (w, h))
    po = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            d = ((255 - r) ** 2 + g ** 2 + (255 - b) ** 2) ** 0.5
            if d <= KEY_NEAR:
                po[x, y] = (0, 0, 0, 0)
                continue
            a = 255 if d >= KEY_FAR else int(255 * (d - KEY_NEAR) / (KEY_FAR - KEY_NEAR))
            spill = min(r, b) - g
            if spill > 0:
                r -= spill
                b -= spill
            po[x, y] = (r, g, b, a)
    alpha = out.getchannel("A").filter(ImageFilter.MinFilter(3))
    out.putalpha(ImageChops.darker(out.getchannel("A"), alpha))
    return out


def figure_box(cell: Image.Image) -> tuple[int, int, int, int] | None:
    alpha = cell.getchannel("A").point(lambda v: 255 if v > 24 else 0)
    return alpha.getbbox()


def layout_sheet(figures: list, rows: int, cols: int, cell_px: int, uniform: bool = True) -> Image.Image:
    """Places cropped RGBA figures (row-major, None for empty) in square cells, feet FOOT_PAD above the cell bottom.

    uniform=True scales all figures by one factor; uniform=False scales each figure to fill its own cell.
    """
    biggest = max(max(f.width, f.height) for f in figures if f is not None)
    sheet = Image.new("RGBA", (cols * cell_px, rows * cell_px), (0, 0, 0, 0))
    for i, fig in enumerate(figures):
        if fig is None:
            continue
        scale = cell_px * FILL / (biggest if uniform else max(fig.width, fig.height))
        fw, fh = max(1, round(fig.width * scale)), max(1, round(fig.height * scale))
        fig = fig.resize((fw, fh), Image.LANCZOS)
        r, c = divmod(i, cols)
        x = c * cell_px + (cell_px - fw) // 2
        y = r * cell_px + round(cell_px * (1 - FOOT_PAD)) - fh
        sheet.alpha_composite(fig, (x, max(r * cell_px, y)))
    return sheet


def cut_sheet(src: str, dst: str, rows: int, cols: int, cell_px: int) -> None:
    keyed = key_magenta(Image.open(src))
    w, h = keyed.size
    figures = []
    for r in range(rows):
        for c in range(cols):
            box = (round(c * w / cols), round(r * h / rows), round((c + 1) * w / cols), round((r + 1) * h / rows))
            cell = keyed.crop(box)
            bb = figure_box(cell)
            figures.append(cell.crop(bb) if bb else None)
    layout_sheet(figures, rows, cols, cell_px).save(dst, "WEBP", quality=WEBP_QUALITY, method=6)


def make_tile(src: str, dst: str, size: int) -> None:
    img = Image.open(src).convert("RGB").resize((size, size), Image.LANCZOS)
    shifted = ImageChops.offset(img, size // 2, size // 2)
    mask = Image.new("L", (size, size))
    pm = mask.load()
    for y in range(size):
        for x in range(size):
            # 255 in the middle of the tile, 0 at its edges, so the seam comes from the shifted copy's interior.
            ex = min(x, size - 1 - x) / (size / 2)
            ey = min(y, size - 1 - y) / (size / 2)
            pm[x, y] = int(255 * min(1.0, min(ex, ey) * 2.5))
    Image.composite(img, shifted, mask).save(dst, "WEBP", quality=WEBP_QUALITY, method=6)


def main(argv: list[str]) -> None:
    if len(argv) >= 5 and argv[0] == "sheet":
        cut_sheet(argv[1], argv[2], int(argv[3]), int(argv[4]), int(argv[5]) if len(argv) > 5 else 192)
    elif len(argv) >= 3 and argv[0] == "tile":
        make_tile(argv[1], argv[2], int(argv[3]) if len(argv) > 3 else 512)
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
