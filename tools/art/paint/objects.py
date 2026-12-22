"""Painted world props and town stations, drawn as watercolour washes with an ink outline."""
from __future__ import annotations

import math

import numpy as np
from PIL import Image
from scipy import ndimage

from .brush import Canvas

S = 512


def blob(cx: float, cy: float, rx: float, ry: float, rng: np.random.Generator, wobble: float = 0.08,
         n: int = 28) -> list[tuple[float, float]]:
    """Irregular closed outline around (cx, cy)."""
    phase = rng.uniform(0, 2 * math.pi, 3)
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        k = 1 + wobble * (math.sin(3 * t + phase[0]) + 0.6 * math.sin(5 * t + phase[1]) + 0.3 * math.sin(7 * t + phase[2]))
        pts.append((cx + rx * k * math.cos(t), cy + ry * k * math.sin(t)))
    return pts


def ground_shadow(cv: Canvas, cx: float, cy: float, rx: float, ry: float) -> None:
    m, d = cv.mask()
    d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=255)
    cv.over(np.array([0.23, 0.18, 0.13]), ndimage.gaussian_filter(np.asarray(m, dtype=float) / 255, 6) * 0.26)


def tree(seed: int) -> Image.Image:
    cv = Canvas(S, S, seed)
    ground_shadow(cv, 256, 470, 120, 26)
    m, d = cv.mask()
    d.polygon([(232, 472), (240, 330), (272, 330), (282, 472), (300, 480), (214, 480)], fill=255)
    cv.paint(m, "#7a5234")
    for (x, y, r, col) in [(170, 290, 92, "#4f7d3a"), (342, 286, 94, "#4f7d3a"), (256, 200, 120, "#5f8f43"),
                           (190, 170, 70, "#6c9c4b"), (318, 160, 74, "#6c9c4b"), (256, 300, 96, "#5a8a40")]:
        m, d = cv.mask()
        d.polygon(blob(x, y, r, r * 0.92, cv.rng), fill=255)
        cv.paint(m, col)
    m, d = cv.mask()
    for (x, y) in [(210, 140), (300, 120), (250, 210), (340, 230), (170, 250)]:
        d.polygon(blob(x, y, 26, 18, cv.rng, 0.15), fill=255)
    cv.strokes(m, "#9cc46a", 0.55)
    m, d = cv.mask()
    for (x, y) in [(200, 230), (310, 200), (280, 310), (150, 320), (360, 320)]:
        d.ellipse((x - 9, y - 9, x + 9, y + 9), fill=255)
    cv.paint(m, "#c9483a", outline=2)
    return cv.image()


def pine(seed: int) -> Image.Image:
    cv = Canvas(S, S, seed)
    ground_shadow(cv, 256, 478, 96, 20)
    m, d = cv.mask()
    d.rectangle((240, 410, 272, 480), fill=255)
    cv.paint(m, "#6b4a30")
    tiers = [(420, 170, 300), (330, 140, 210), (240, 108, 120), (160, 74, 40)]
    for (base, half, top) in tiers:
        m, d = cv.mask()
        jag = []
        steps = 7
        for i in range(steps + 1):
            x = 256 - half + 2 * half * i / steps
            jag.append((x, base + (12 if i % 2 else 0)))
        d.polygon([(256, top)] + jag[::-1][::-1], fill=255)
        cv.paint(m, "#2f5f52")
        m, d = cv.mask()
        cap = [(256, top - 2), (256 + half * 0.55, top + (base - top) * 0.55), (256 + half * 0.25, top + (base - top) * 0.48),
               (256, top + (base - top) * 0.6), (256 - half * 0.3, top + (base - top) * 0.5),
               (256 - half * 0.6, top + (base - top) * 0.58)]
        d.polygon(cap, fill=255)
        cv.paint(m, "#eef4f8", ink=0.7, shade=0.18)
    return cv.image()


def cactus(seed: int) -> Image.Image:
    cv = Canvas(S, S, seed)
    ground_shadow(cv, 256, 478, 100, 20)
    m, d = cv.mask()
    d.rounded_rectangle((122, 210, 176, 340), 27, fill=255)
    d.rounded_rectangle((122, 300, 240, 350), 25, fill=255)
    d.rounded_rectangle((336, 160, 390, 300), 27, fill=255)
    d.rounded_rectangle((272, 262, 390, 312), 25, fill=255)
    cv.paint(m, "#5d8f4a")
    m, d = cv.mask()
    d.rounded_rectangle((206, 80, 306, 482), 50, fill=255)
    cv.paint(m, "#6a9c52")
    m, d = cv.mask()
    for x in (232, 256, 280):
        d.line([(x, 112), (x, 470)], fill=255, width=4)
    d.line([(149, 230), (149, 330)], fill=255, width=4)
    d.line([(363, 180), (363, 290)], fill=255, width=4)
    cv.strokes(m, "#3f6a35", 0.6)
    m, d = cv.mask()
    for (x, y) in [(256, 74), (240, 82), (272, 82)]:
        d.ellipse((x - 16, y - 14, x + 16, y + 14), fill=255)
    cv.paint(m, "#e07a8a", outline=3)
    return cv.image()


def rock(seed: int) -> Image.Image:
    cv = Canvas(S, S, seed)
    ground_shadow(cv, 256, 430, 190, 40)
    m, d = cv.mask()
    d.polygon([(90, 420), (110, 300), (190, 200), (300, 180), (390, 240), (430, 340), (420, 430)], fill=255)
    cv.paint(m, "#8d8579")
    m, d = cv.mask()
    d.polygon([(130, 300), (200, 215), (300, 196), (380, 250), (300, 290), (190, 310)], fill=255)
    cv.paint(m, "#aaa196", ink=0.6, shade=0.1)
    m, d = cv.mask()
    d.line([(300, 290), (320, 340), (300, 380)], fill=255, width=5)
    d.line([(190, 310), (170, 370)], fill=255, width=5)
    cv.strokes(m, "#3a3026", 0.7)
    m, d = cv.mask()
    d.polygon(blob(380, 400, 40, 24, cv.rng, 0.12), fill=255)
    d.polygon(blob(130, 400, 30, 18, cv.rng, 0.12), fill=255)
    cv.paint(m, "#5f8a45", ink=0.7)
    return cv.image()


def spring(seed: int) -> Image.Image:
    cv = Canvas(S, S, seed)
    ground_shadow(cv, 256, 330, 236, 110)
    m, d = cv.mask()
    d.ellipse((40, 150, 472, 410), fill=255)
    cv.paint(m, "#9a9184")
    m, d = cv.mask()
    d.ellipse((86, 180, 426, 372), fill=255)
    cv.paint(m, "#3f8fb3", shade=0.35, light=0.25)
    m, d = cv.mask()
    for i in range(18):
        t = 2 * math.pi * i / 18
        x, y = 256 + 192 * math.cos(t), 280 + 112 * math.sin(t)
        d.polygon(blob(x, y, 30, 22, cv.rng, 0.12, 16), fill=255)
    cv.paint(m, "#b4aa9a", outline=3)
    m, d = cv.mask()
    for (x, y, r) in [(210, 250, 40), (300, 300, 30), (250, 320, 20)]:
        d.arc((x - r, y - r * 0.4, x + r, y + r * 0.4), 200, 340, fill=255, width=5)
    cv.strokes(m, "#dff3fb", 0.9)
    m, d = cv.mask()
    for (x, y) in [(320, 230), (180, 300), (290, 270)]:
        d.ellipse((x - 5, y - 5, x + 5, y + 5), fill=255)
    cv.strokes(m, "#ffffff", 0.9)
    return cv.image()


def shop(seed: int) -> Image.Image:
    cv = Canvas(S, S, seed)
    ground_shadow(cv, 256, 450, 220, 40)
    m, d = cv.mask()
    d.rectangle((92, 160, 112, 440), fill=255)
    d.rectangle((400, 160, 420, 440), fill=255)
    cv.paint(m, "#7a5234")
    m, d = cv.mask()
    d.ellipse((216, 210, 296, 290), fill=255)
    cv.paint(m, "#f0c8a0")
    m, d = cv.mask()
    d.polygon([(206, 240), (256, 188), (306, 240), (296, 224), (256, 204), (216, 224)], fill=255)
    d.pieslice((214, 196, 298, 270), 180, 360, fill=255)
    cv.paint(m, "#2e5f7a")
    m, d = cv.mask()
    d.rounded_rectangle((200, 280, 312, 340), 20, fill=255)
    cv.paint(m, "#3f7a4f")
    m, d = cv.mask()
    d.rectangle((70, 320, 442, 440), fill=255)
    cv.paint(m, "#a8774a")
    m, d = cv.mask()
    for y in (350, 385, 420):
        d.line([(76, y), (436, y)], fill=255, width=3)
    cv.strokes(m, "#6b4a30", 0.6)
    m, d = cv.mask()
    d.rectangle((70, 300, 442, 330), fill=255)
    cv.paint(m, "#c39463")
    for (x, col) in [(120, "#c9483a"), (160, "#e0a030"), (350, "#8fb35a"), (392, "#c9483a")]:
        m, d = cv.mask()
        d.ellipse((x - 20, 276, x + 20, 312), fill=255)
        cv.paint(m, col, outline=3)
    stripes = 7
    for i in range(stripes):
        x0 = 40 + (432 / stripes) * i
        x1 = x0 + 432 / stripes
        m, d = cv.mask()
        d.polygon([(x0 + 18, 70), (x1 + 18, 70), (x1, 170), (x0, 170)], fill=255)
        cv.paint(m, "#c9483a" if i % 2 == 0 else "#f1e6cf", ink=0.8)
    m, d = cv.mask()
    for i in range(stripes):
        x0 = 40 + (432 / stripes) * i
        d.pieslice((x0, 146, x0 + 432 / stripes, 196), 0, 180, fill=255)
    cv.paint(m, "#c9483a", ink=0.8)
    return cv.image()


def stone(seed: int) -> Image.Image:
    cv = Canvas(S, S, seed)
    ground_shadow(cv, 256, 450, 150, 34)
    m, d = cv.mask()
    d.ellipse((130, 400, 382, 470), fill=255)
    cv.paint(m, "#8d8579")
    m, d = cv.mask()
    d.polygon([(176, 440), (166, 200), (200, 90), (256, 60), (316, 96), (346, 210), (336, 440)], fill=255)
    cv.paint(m, "#7d8a92")
    m, d = cv.mask()
    d.polygon([(186, 200), (214, 104), (256, 76), (300, 108), (326, 200), (256, 180)], fill=255)
    cv.paint(m, "#98a4ab", ink=0.5, shade=0.1)
    glow, gd = cv.mask()
    rune = [((256, 170), (256, 380)), ((206, 230), (306, 330)), ((306, 230), (206, 330)), ((216, 380), (296, 380))]
    for a, b in rune:
        gd.line([a, b], fill=255, width=26)
    g = ndimage.gaussian_filter(np.asarray(glow, dtype=float) / 255, 10)
    cv.over(np.array([0.55, 0.85, 1.0]), g * 0.7)
    m, d = cv.mask()
    for a, b in rune:
        d.line([a, b], fill=255, width=10)
    cv.strokes(m, "#dff6ff", 1.0)
    return cv.image()


PROPS = [tree, pine, cactus, rock]
TOWN = [spring, shop, stone]
