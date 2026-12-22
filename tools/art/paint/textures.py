"""Seamless watercolour ground tiles (512 px) for each biome and the town road."""
from __future__ import annotations

import colorsys

import numpy as np
from PIL import Image
from scipy import ndimage

from .brush import fractal

SIZE = 512


def hsl(h: float, s: float, l: float) -> np.ndarray:
    return np.array(colorsys.hls_to_rgb(h / 360, l / 100, s / 100))


def _wrap_blur(a: np.ndarray, sigma: float) -> np.ndarray:
    return ndimage.gaussian_filter(a, sigma, mode="wrap")


def _blend(base: np.ndarray, colour: np.ndarray, amount: np.ndarray) -> np.ndarray:
    k = np.clip(amount, 0, 1)[..., None]
    return base * (1 - k) + colour[None, None, :] * k


def _blots(rng: np.random.Generator, count: int, radius: tuple[float, float]) -> np.ndarray:
    """Soft round dabs placed with wrap-around, so the tile stays seamless."""
    field = np.zeros((SIZE, SIZE))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    for _ in range(count):
        cx, cy = rng.uniform(0, SIZE, 2)
        r = rng.uniform(*radius)
        dx = np.minimum(np.abs(xx - cx), SIZE - np.abs(xx - cx))
        dy = np.minimum(np.abs(yy - cy), SIZE - np.abs(yy - cy))
        field = np.maximum(field, np.clip(1 - np.hypot(dx, dy) / r, 0, 1))
    return field


def _paper(rgb: np.ndarray, rng: np.random.Generator, wash: float = 0.07) -> np.ndarray:
    """Pigment granulation plus large uneven washes."""
    big = fractal(SIZE, SIZE, (128, 64), rng, periodic=True) - 0.5
    fine = fractal(SIZE, SIZE, (8, 4), rng, periodic=True) - 0.5
    k = 1 + big * wash * 2 + fine * 0.05
    return np.clip(rgb * k[..., None], 0, 1)


def _strokes(rng: np.random.Generator, count: int, length: tuple[float, float], angle: tuple[float, float],
             width: float) -> np.ndarray:
    """Short straight brush ticks (grass blades, ripples, wind lines), wrapped at the tile edge."""
    field = np.zeros((SIZE, SIZE))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    for _ in range(count):
        cx, cy = rng.uniform(0, SIZE, 2)
        ln = rng.uniform(*length)
        th = np.radians(rng.uniform(*angle))
        dx = (xx - cx + SIZE / 2) % SIZE - SIZE / 2
        dy = (yy - cy + SIZE / 2) % SIZE - SIZE / 2
        along = dx * np.cos(th) + dy * np.sin(th)
        across = -dx * np.sin(th) + dy * np.cos(th)
        t = np.clip(along / ln, -1, 1)
        w = width * (1 - np.abs(t) ** 2)
        hit = (np.abs(along) <= ln) & (np.abs(across) <= w)
        field = np.maximum(field, hit * (1 - np.abs(t) * 0.5))
    return _wrap_blur(field, 0.6)


def meadow(seed: int) -> Image.Image:
    rng = np.random.default_rng(seed)
    n = fractal(SIZE, SIZE, (160, 64, 24), rng, periodic=True)
    rgb = _blend(np.broadcast_to(hsl(96, 32, 52), (SIZE, SIZE, 3)).copy(), hsl(76, 36, 60), n * 1.2 - 0.3)
    rgb = _blend(rgb, hsl(108, 30, 40), _blots(rng, 9, (30, 70)) * 0.35)
    rgb = _blend(rgb, hsl(118, 34, 30), _strokes(rng, 260, (4, 8), (-110, -70), 1.1) * 0.55)
    rgb = _blend(rgb, hsl(70, 40, 66), _strokes(rng, 120, (3, 6), (-120, -60), 0.9) * 0.45)
    flowers = _blots(rng, 22, (2.5, 3.5))
    rgb = _blend(rgb, hsl(42, 70, 80), (flowers > 0.3) * 0.75)
    return _to_image(_paper(rgb, rng))


def dunes(seed: int) -> Image.Image:
    rng = np.random.default_rng(seed)
    n = fractal(SIZE, SIZE, (200, 80), rng, periodic=True)
    rgb = _blend(np.broadcast_to(hsl(34, 52, 64), (SIZE, SIZE, 3)).copy(), hsl(30, 50, 58), n * 0.8 - 0.25)
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    warp = fractal(SIZE, SIZE, (128, 64), rng, periodic=True)
    ripple = np.sin((yy * 9 + xx * 2) / SIZE * 2 * np.pi + warp * 9)
    rgb = _blend(rgb, hsl(28, 44, 52), np.clip(ripple - 0.8, 0, 1) * 1.1)
    rgb = _blend(rgb, hsl(40, 58, 72), np.clip(-ripple - 0.85, 0, 1) * 1.0)
    pebbles = _blots(rng, 16, (2, 4))
    rgb = _blend(rgb, hsl(24, 30, 38), (pebbles > 0.35) * 0.6)
    return _to_image(_paper(rgb, rng, wash=0.06))


def frost(seed: int) -> Image.Image:
    rng = np.random.default_rng(seed)
    n = fractal(SIZE, SIZE, (180, 72, 24), rng, periodic=True)
    rgb = _blend(np.broadcast_to(hsl(206, 22, 86), (SIZE, SIZE, 3)).copy(), hsl(210, 26, 76), n * 1.4 - 0.5)
    drifts = _strokes(rng, 40, (18, 40), (-15, 15), 2.2)
    rgb = _blend(rgb, hsl(212, 28, 70), drifts * 0.4)
    rgb = _blend(rgb, hsl(200, 40, 96), _wrap_blur(_blots(rng, 10, (25, 60)), 4) * 0.5)
    sparkles = _blots(rng, 30, (1.5, 2.5))
    rgb = _blend(rgb, np.array([1.0, 1.0, 1.0]), (sparkles > 0.2) * 0.8)
    return _to_image(_paper(rgb, rng, wash=0.05))


def water(seed: int) -> Image.Image:
    rng = np.random.default_rng(seed)
    n = fractal(SIZE, SIZE, (200, 90, 30), rng, periodic=True)
    rgb = _blend(np.broadcast_to(hsl(198, 44, 58), (SIZE, SIZE, 3)).copy(), hsl(204, 46, 48), n * 1.4 - 0.4)
    rgb = _blend(rgb, hsl(190, 50, 74), _strokes(rng, 70, (8, 16), (-8, 8), 1.2) * 0.6)
    rgb = _blend(rgb, hsl(210, 44, 40), _strokes(rng, 40, (6, 12), (-8, 8), 1.0) * 0.35)
    return _to_image(_paper(rgb, rng, wash=0.06))


def road(seed: int) -> Image.Image:
    rng = np.random.default_rng(seed)
    n = fractal(SIZE, SIZE, (150, 50, 16), rng, periodic=True)
    rgb = _blend(np.broadcast_to(hsl(32, 34, 58), (SIZE, SIZE, 3)).copy(), hsl(28, 30, 48), n * 1.4 - 0.4)
    wobble = fractal(SIZE, SIZE, (24, 8), rng, periodic=True)
    stones = np.clip(_blots(rng, 46, (8, 16)) * 2.2 + (wobble - 0.5) * 1.2 - 0.6, 0, 1)
    rgb = _blend(rgb, hsl(34, 20, 66), stones * 0.5)
    shadow = np.roll(stones, (3, 3), axis=(0, 1)) - stones
    rgb = _blend(rgb, hsl(26, 32, 34), np.clip(shadow, 0, 1) * 0.5)
    rgb = _blend(rgb, hsl(26, 22, 44), _strokes(rng, 60, (5, 12), (0, 180), 0.8) * 0.35)
    rgb = _blend(rgb, hsl(26, 30, 36), (_blots(rng, 60, (1.5, 3)) > 0.3) * 0.5)
    return _to_image(_paper(rgb, rng, wash=0.06))


def _to_image(rgb: np.ndarray) -> Image.Image:
    return Image.fromarray(np.clip(rgb * 255, 0, 255).astype(np.uint8), "RGB")


TILES = {"meadow": meadow, "dunes": dunes, "frost": frost, "water": water, "road": road}
