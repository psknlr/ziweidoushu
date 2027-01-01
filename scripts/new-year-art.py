"""The paper, bamboo, cord and seal of the New Year reports: drawn here from noise and arithmetic, so that they are ours
to publish. Run once by hand; its output is kept in apps/web/src/components/newyear/art/.

    python3 scripts/new-year-art.py <a Song or Kai typeface for the seal, e.g. NotoSerifCJK-Black.ttc>

Every tile repeats without a seam, so that a report of any length has one unbroken sheet behind it.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = Path(__file__).resolve().parent.parent / 'apps/web/src/components/newyear/art'
rng = np.random.default_rng(2027)


def noise(h: int, w: int, beta: float, stretch=(1.0, 1.0)) -> np.ndarray:
    """Periodic 1/f noise, -1..1: shaped in the frequency domain, so its edges meet."""
    fy = np.fft.fftfreq(h)[:, None] * h * stretch[0]
    fx = np.fft.fftfreq(w)[None, :] * w * stretch[1]
    f = np.sqrt(fx**2 + fy**2)
    f[0, 0] = 1
    spectrum = np.fft.fft2(rng.standard_normal((h, w))) / f**beta
    spectrum[0, 0] = 0
    n = np.real(np.fft.ifft2(spectrum))
    return n / np.abs(n).max()


def save(rgb: np.ndarray, name: str, alpha: np.ndarray | None = None, quality: int = 78) -> None:
    a = np.clip(rgb, 0, 255).astype(np.uint8)
    if alpha is not None:
        a = np.dstack([a, np.clip(alpha * 255, 0, 255).astype(np.uint8)])
    path = OUT / f'{name}.webp'
    Image.fromarray(a).save(path, 'WEBP', quality=quality, alpha_quality=90, method=6)
    print(f'{path.name}: {path.stat().st_size // 1024} KB')


PAPER = np.array([240, 226, 194], float)


def paper(h: int, w: int) -> np.ndarray:
    cloud = noise(h, w, 1.7)[..., None] * np.array([9, 12, 19])
    fibre = (noise(h, w, 1.0, (1, 5)) + noise(h, w, 1.0, (5, 1)))[..., None] * np.array([7, 8, 10])
    grain = noise(h, w, 0.25)[..., None] * np.array([6, 6, 7])
    out = PAPER + cloud + fibre + grain
    # a few foxing spots, kept faint: nothing behind a line of text may look like a mark of its own
    yy, xx = np.mgrid[0:h, 0:w]
    for _ in range(9):
        cy, cx, r = rng.integers(h), rng.integers(w), rng.uniform(3, 11)
        dy = np.minimum(abs(yy - cy), h - abs(yy - cy))
        dx = np.minimum(abs(xx - cx), w - abs(xx - cx))
        out -= (np.exp(-(dy**2 + dx**2) / (2 * r**2)) * rng.uniform(4, 10))[..., None] * np.array([0.8, 1.2, 1.9])
    return out


def parchment() -> None:
    save(paper(480, 480), 'parchment', quality=92)
    # the torn, darkened edge: nine parts of a 480 square, 96 each, its middle open. Periodic along every side
    n, s = 480, 96
    tile = paper(n, n)
    line = [noise(1, n - 2 * s, 1.15)[0] * 7 + noise(1, n - 2 * s, 0.6)[0] * 2.2 for _ in range(4)]
    yy, xx = np.mgrid[0:n, 0:n].astype(float)
    def along(edge: np.ndarray, t: np.ndarray) -> np.ndarray:
        return edge[((t.astype(int) - s) % (n - 2 * s))]
    top = yy - (13 + along(line[0], xx))
    left = xx - (13 + along(line[1], yy))
    bottom = (n - 1 - yy) - (13 + along(line[2], xx))
    right = (n - 1 - xx) - (13 + along(line[3], yy))
    near = np.minimum(np.minimum(top, bottom), np.minimum(left, right))
    # round the corners off as a worn sheet is
    for cy, cx in ((top, left), (top, right), (bottom, left), (bottom, right)):
        corner = 22 - np.sqrt(np.maximum(22 - cy, 0) ** 2 + np.maximum(22 - cx, 0) ** 2)
        near = np.where((cy < 22) & (cx < 22), np.minimum(near, corner), near)
    burn = np.exp(-np.maximum(near, 0) / 11)
    wide = np.exp(-np.maximum(near, 0) / 30)
    rgb = tile - burn[..., None] * np.array([92, 112, 118]) - wide[..., None] * np.array([26, 38, 52])
    lip = np.exp(-((near - 2.2) ** 2) / 1.6)
    rgb += lip[..., None] * 34
    alpha = np.clip(near + 0.5, 0, 1) * np.clip((88 - near) / 46, 0, 1)
    save(rgb, 'parchment-edge', alpha, 84)


def bamboo() -> None:
    # twelve slips of 48 px: each its own tone and grain; the grooves stay light where text will cross them
    slip, count, h = 48, 12, 480
    w = slip * count
    base = np.array([236, 214, 167], float)
    out = np.zeros((h, w, 3))
    for i in range(count):
        tone = rng.uniform(-5, 4)
        grain = noise(h, slip * 2, 1.15, (0.14, 3.2))[:, :slip] * 11 + noise(h, slip * 2, 0.5, (0.3, 2))[:, :slip] * 3
        x = np.linspace(0, 1, slip)
        round_ = (1 - (2 * x - 1) ** 6) * 6 - 6
        piece = base + tone * np.array([1, 1.05, 1.1]) + (grain + round_)[..., None] * np.array([0.9, 1.0, 1.15])
        # a node, where the cane once had a joint
        if i % 3 != 1:
            y = int(rng.integers(40, h - 40))
            yy = np.arange(h)[:, None]
            d = yy - y - 2.0 * np.sin(x * np.pi)[None, :]
            piece += (-np.exp(-(d**2) / 3) * 8 + np.exp(-((d - 5) ** 2) / 8) * 5)[..., None] * np.array([0.9, 1, 1.2])
        out[:, i * slip : (i + 1) * slip] = piece
    for i in range(count):
        out[:, i * slip] -= np.array([30, 33, 36])
        out[:, (i * slip + 1) % w] += 8
        out[:, i * slip - 1] -= np.array([13, 14, 16])
    save(out, 'bamboo', quality=90)

    # both ends of the scroll, rolled up: a narrow strip a side, repeated down the page
    roll_w = 40
    x = np.linspace(-1, 1, roll_w)
    shade = np.clip(1 - np.abs(x + 0.18) ** 1.9, 0, 1)
    strip = np.zeros((h, roll_w, 3)) + np.array([206, 166, 106]) * (0.34 + 0.76 * shade)[None, :, None]
    strip += noise(h, roll_w * 4, 1.2, (0.12, 3))[:, :roll_w, None] * 15
    for k in (6, 13, 22, 31):
        strip[:, k] -= 26
        strip[:, k + 1] += 9
    save(strip, 'bamboo-roll', quality=90)


def cord() -> None:
    # two hemp strands twisted over the slips, and a knot at every second groove
    w, h = 96, 26
    s = 4
    img = Image.new('RGBA', (w * s, h * s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for y0, phase in ((8.5, 0.0), (17.5, np.pi)):
        for x in range(-12, w + 12, 4):
            y = y0 + np.sin(x / 48 * 2 * np.pi + phase) * 1.1
            box = [(x - 1.2) * s, (y - 3.1) * s, (x + 5.4) * s, (y + 3.1) * s]
            d.ellipse([b + s * 0.9 for b in box], fill=(58, 30, 16, 90))
            d.ellipse(box, fill=(122, 54, 34, 255))
            d.line([(x * s, (y + 1.9) * s), ((x + 4.4) * s, (y - 1.9) * s)], fill=(178, 98, 66, 255), width=int(1.3 * s))
    for x in (48,):
        d.ellipse([(x - 6.4) * s, 5.6 * s, (x + 8) * s, 22 * s], fill=(52, 26, 14, 110))
        d.ellipse([(x - 7) * s, 4.6 * s, (x + 7) * s, 21 * s], fill=(112, 46, 30, 255))
        for k in (-3.4, 0, 3.4):
            d.arc([(x - 6) * s, (6 + k) * s, (x + 6) * s, (19 + k) * s], 200, 340, fill=(186, 104, 70, 255), width=int(1.1 * s))
    img = img.resize((w * 2, h * 2), Image.LANCZOS)
    img.save(OUT / 'cord.webp', 'WEBP', quality=84, method=6)
    print(f"cord.webp: {(OUT / 'cord.webp').stat().st_size // 1024} KB")


def seal(font: str) -> None:
    n, s = 148, 4
    mask = Image.new('L', (n * s, n * s), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle([6 * s, 6 * s, (n - 6) * s, (n - 6) * s], radius=13 * s, fill=255)
    d.rounded_rectangle([13 * s, 13 * s, (n - 13) * s, (n - 13) * s], radius=8 * s, outline=0, width=int(2.6 * s))
    # read from the right, as a seal is
    f = ImageFont.truetype(font, 53 * s, index=2 if font.endswith('.ttc') else 0)
    for ch, (cx, cy) in zip('紫析之印', ((101, 46), (101, 102), (47, 46), (47, 102))):
        d.text((cx * s, cy * s), ch, font=f, fill=0, anchor='mm')
    m = np.asarray(mask.filter(ImageFilter.GaussianBlur(1.1 * s)).resize((n * 2, n * 2), Image.LANCZOS), float) / 255
    worn = noise(n * 2, n * 2, 0.75)
    m = np.clip((m - 0.5 + worn * 0.16) * 7 + 0.5, 0, 1) * np.clip(1.04 - np.maximum(worn - 0.38, 0) * 3.4, 0.25, 1)
    ink = np.array([168, 34, 26]) + noise(n * 2, n * 2, 1.4)[..., None] * np.array([16, 9, 8])
    save(ink, 'seal', m, 82)


parchment()
bamboo()
cord()
seal(sys.argv[1])
