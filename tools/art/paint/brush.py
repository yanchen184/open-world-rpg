"""Watercolour-and-ink painting primitives on numpy float images (H x W x 4, straight alpha, 0..1).

A shape is an L-mode mask drawn with PIL at the canvas resolution. `paint` turns a mask into a
watercolour wash: noisy pigment, light from the top-left, darker pigment pooled at the edges,
and a dark-brown ink outline around it.
"""
from __future__ import annotations

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

INK = (0x23 / 255, 0x1A / 255, 0x10 / 255)


def hexrgb(h: str) -> tuple[float, float, float]:
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))  # type: ignore[return-value]


def value_noise(h: int, w: int, cell: int, rng: np.random.Generator, periodic: bool = False) -> np.ndarray:
    """Smooth noise in 0..1 with features about `cell` pixels wide; tiles seamlessly when `periodic`."""
    gh, gw = max(2, round(h / cell)), max(2, round(w / cell))
    grid = rng.random((gh, gw))
    up = ndimage.zoom(grid, (h / gh, w / gw), order=3, mode="grid-wrap" if periodic else "nearest", grid_mode=True)
    out = up[:h, :w]
    lo, hi = out.min(), out.max()
    return (out - lo) / (hi - lo + 1e-9)


def fractal(h: int, w: int, cells: tuple[int, ...], rng: np.random.Generator, periodic: bool = False) -> np.ndarray:
    """Sum of value-noise octaves, normalised to 0..1."""
    acc = np.zeros((h, w))
    weight = 0.0
    for i, c in enumerate(cells):
        a = 0.55 ** i
        acc += a * value_noise(h, w, c, rng, periodic)
        weight += a
    acc /= weight
    lo, hi = acc.min(), acc.max()
    return (acc - lo) / (hi - lo + 1e-9)


class Canvas:
    """A transparent RGBA float canvas with PIL-drawn masks."""

    def __init__(self, w: int, h: int, seed: int) -> None:
        self.w, self.h = w, h
        self.px = np.zeros((h, w, 4))
        self.rng = np.random.default_rng(seed)
        self.grain = fractal(h, w, (max(4, w // 40), max(2, w // 160)), self.rng)

    def mask(self) -> tuple[Image.Image, ImageDraw.ImageDraw]:
        m = Image.new("L", (self.w, self.h), 0)
        return m, ImageDraw.Draw(m)

    def over(self, rgb: np.ndarray, a: np.ndarray) -> None:
        """Source-over composite of colour `rgb` (H x W x 3 or 3) with alpha `a` (H x W)."""
        a = np.clip(a, 0, 1)[..., None]
        base_a = self.px[..., 3:4]
        out_a = a + base_a * (1 - a)
        rgb_arr = np.broadcast_to(np.asarray(rgb, dtype=float), self.px[..., :3].shape)
        out_rgb = (rgb_arr * a + self.px[..., :3] * base_a * (1 - a)) / np.maximum(out_a, 1e-6)
        self.px[..., :3] = out_rgb
        self.px[..., 3:4] = out_a

    def paint(self, m: Image.Image, colour: str, ink: float = 1.0, shade: float = 0.28, light: float = 0.16,
              outline: int | None = None, pool: float = 0.18, wash: float = 0.07) -> None:
        """Watercolour wash of `colour` inside mask `m`, lit from the top-left, with an ink outline."""
        a = np.asarray(m, dtype=float) / 255
        if a.max() == 0:
            return
        size = max(self.w, self.h)
        ow = outline if outline is not None else max(2, round(size / 150))
        if ink > 0:
            ring = ndimage.grey_dilation(a, size=(2 * ow + 1, 2 * ow + 1))
            ring = ndimage.gaussian_filter(ring, 0.6)
            self.over(np.array(INK), np.clip(ring - a, 0, 1) * ink)
        base = np.array(hexrgb(colour))
        off = max(3, round(size / 45))
        soft = ndimage.gaussian_filter(a, off * 0.9)
        towards_light = ndimage.shift(soft, (off, off), order=1, mode="constant")
        towards_shadow = ndimage.shift(soft, (-off, -off), order=1, mode="constant")
        lit = np.clip(a - towards_light, 0, 1)
        dark = np.clip(a - towards_shadow, 0, 1)
        edge = np.clip(a - ndimage.gaussian_filter(a, max(1.5, ow * 1.2)), 0, 1) * 2
        noise = self.grain - 0.5
        k = 1 + noise * wash * 2 - dark * shade - edge * pool
        rgb = base[None, None, :] * k[..., None] + lit[..., None] * light * (1 - base[None, None, :])
        self.over(np.clip(rgb, 0, 1), a)

    def strokes(self, m: Image.Image, colour: str, alpha: float = 1.0) -> None:
        """Flat ink-like detail strokes (no outline, no shading)."""
        a = np.asarray(m, dtype=float) / 255
        self.over(np.array(hexrgb(colour)), a * alpha)

    def image(self) -> Image.Image:
        arr = np.clip(self.px * 255, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr, "RGBA")
        bb = img.getchannel("A").point(lambda v: 255 if v > 12 else 0).getbbox()
        return img.crop(bb) if bb else img
