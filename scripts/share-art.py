"""The grounds of the pictures a New Year reading is shared as (apps/web/src/lib/share-picture.ts): a torn parchment on a
night sky, and a bamboo scroll on red paper flecked with gold. Drawn here from noise and arithmetic, so that they are ours
to publish. Run once by hand; its output is kept in apps/web/public/share/.

    python3 scripts/share-art.py

The places of the sheet and of the slips are the ones share-picture.ts writes on (SHEET and SLIP there).
"""
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from tempfile import gettempdir

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / 'apps/web/public/share'
W = 1080
# height of the picture, and the sheet on it: left, top, right, bottom
SIZES = {'portrait': (1440, (44, 44, 1036, 1210)), 'story': (1920, (44, 190, 1036, 1546)), 'square': (1080, (44, 36, 1036, 862))}
SLIPS = 8
# the scroll for writing that runs across lies on its side: a slip to a line
ROWS = {'portrait': 10, 'story': 12, 'square': 7}


def noise(rng, h, w, beta, stretch=(1.0, 1.0)):
    """1/f noise, -1..1, shaped in the frequency domain."""
    fy = np.fft.fftfreq(h)[:, None] * h * stretch[0]
    fx = np.fft.fftfreq(w)[None, :] * w * stretch[1]
    f = np.sqrt(fx**2 + fy**2)
    f[0, 0] = 1
    s = np.fft.fft2(rng.standard_normal((h, w))) / f**beta
    s[0, 0] = 0
    n = np.real(np.fft.ifft2(s))
    return n / np.abs(n).max()


def blur(a, r):
    return np.asarray(Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), float) / 255


def over(base, rgb, alpha):
    return base * (1 - alpha[..., None]) + np.asarray(rgb, float) * alpha[..., None]


def flecks(rng, h, count, big):
    """Gold leaf scattered on paper: small, uneven, each with its own light."""
    s = 2
    m = Image.new('L', (W * s, h * s), 0)
    d = ImageDraw.Draw(m)
    for _ in range(count):
        x, y = rng.uniform(0, W * s), rng.uniform(0, h * s)
        r = big * s * rng.uniform(0.12, 1) ** 2.4 + 0.8
        n = int(rng.integers(4, 7))
        a = np.sort(rng.uniform(0, 2 * np.pi, n))
        d.polygon([(x + np.cos(t) * r * rng.uniform(0.5, 1.2), y + np.sin(t) * r * rng.uniform(0.5, 1.2)) for t in a], fill=int(rng.integers(70, 255)))
    return np.asarray(m.resize((W, h), Image.LANCZOS), float) / 255


def ring(h, cx, cy, r, width=1.0):
    """The zodiac's ring with the twenty-four solar terms, as the emblem of the reports has it, in lines."""
    s = 3
    m = Image.new('L', (W * s, h * s), 0)
    d = ImageDraw.Draw(m)
    def circle(k, w):
        d.ellipse([(cx - r * k) * s, (cy - r * k) * s, (cx + r * k) * s, (cy + r * k) * s], outline=255, width=max(1, int(w * s * width)))
    for k, w in ((1, 2.2), (0.9, 1.2), (0.75, 1.8), (0.735, 0.8)):
        circle(k, w)
    def spoke(deg, a, b, w):
        t = np.radians(deg - 90)
        d.line([((cx + np.cos(t) * r * a) * s, (cy + np.sin(t) * r * a) * s), ((cx + np.cos(t) * r * b) * s, (cy + np.sin(t) * r * b) * s)], fill=255, width=max(1, int(w * s * width)))
    for i in range(120):
        spoke(i * 3, 0.9, 0.945 if i % 5 else 0.985, 1.1)
    for i in range(12):
        spoke(i * 30, 0.75, 0.9, 1.4)
        t = np.radians(i * 30 + 15 - 90)
        x, y, k = (cx + np.cos(t) * r * 0.825) * s, (cy + np.sin(t) * r * 0.825) * s, r * (0.022 if i % 3 else 0.038) * s
        d.polygon([(x, y - k), (x + k * 0.26, y - k * 0.26), (x + k, y), (x + k * 0.26, y + k * 0.26), (x, y + k), (x - k * 0.26, y + k * 0.26), (x - k, y), (x - k * 0.26, y - k * 0.26)], fill=255)
    return np.asarray(m.resize((W, h), Image.LANCZOS), float) / 255


def night(rng, h):
    yy, xx = np.mgrid[0:h, 0:W].astype(float)
    t = yy / h
    out = np.array([30, 27, 70.0]) * (1 - t)[..., None] + np.array([11, 12, 30.0]) * t[..., None]
    out += np.exp(-(((xx - W / 2) / 620) ** 2 + ((yy - h * 0.2) / 520) ** 2))[..., None] * np.array([40, 26, 62])
    out += noise(rng, h, W, 1.5)[..., None] * np.array([8, 7, 14])
    return over(out, [226, 198, 140], flecks(rng, h, int(h * 0.5), 3.2) * 0.8)


def red_paper(rng, h, foot):
    yy, xx = np.mgrid[0:h, 0:W].astype(float)
    far = np.sqrt(((xx - W / 2) / W) ** 2 + ((yy - h * 0.42) / h) ** 2)
    out = np.array([150, 31, 24.0]) * (1 - np.clip(far, 0, 1)[..., None] * 0.72)
    out += (noise(rng, h, W, 1.1, (1, 5)) + noise(rng, h, W, 1.1, (5, 1)))[..., None] * np.array([12, 5, 4]) + noise(rng, h, W, 0.3)[..., None] * 9
    quiet = np.where((yy > foot) & (xx < 800), 0.28, 1.0)
    return over(out, [232, 190, 110], flecks(rng, h, int(h * 1.25), 7.5) * 0.82 * quiet)


def parchment(name):
    h, (l, t, r, b) = SIZES[name]
    rng = np.random.default_rng(2027)
    yy, xx = np.mgrid[0:h, 0:W].astype(float)
    def edge(n):
        return noise(rng, 1, n, 1.15)[0] * 15 + noise(rng, 1, n, 0.7)[0] * 6
    near = np.minimum.reduce([yy - t - 12 - edge(W)[None, :], b - 12 - yy - edge(W)[None, :], xx - l - 12 - edge(h)[:, None], r - 12 - xx - edge(h)[:, None]])
    sheet = np.clip(near + 0.5, 0, 1)
    out = night(rng, h)
    out = over(out, [226, 198, 140], ring(h, W / 2, t + (b - t) * 0.44, 690 if h > 1100 else 600) * 0.5)
    shade = blur(np.roll(sheet, (16, 0), (0, 1)), 22)
    out = over(out, [3, 3, 12], shade * 0.72)
    # the sheet: cloud, fibre and grain, a few foxing spots kept to its margins, a soft light from the upper left
    paper = np.array([241, 227, 194.0]) + noise(rng, h, W, 1.7)[..., None] * np.array([15, 19, 28])
    paper += (noise(rng, h, W, 1.0, (1, 5)) + noise(rng, h, W, 1.0, (5, 1)))[..., None] * np.array([12, 14, 17]) + noise(rng, h, W, 0.25)[..., None] * 9
    for _ in range(42):
        side = rng.integers(4)
        cy = rng.uniform(t, b) if side < 2 else (t + rng.uniform(20, 110) if side == 2 else b - rng.uniform(20, 110))
        cx = (l + rng.uniform(20, 90) if side == 0 else r - rng.uniform(20, 90)) if side < 2 else rng.uniform(l, r)
        k = rng.uniform(2, 15)
        paper -= (np.exp(-((yy - cy) ** 2 + (xx - cx) ** 2) / (2 * k**2)) * rng.uniform(6, 20))[..., None] * np.array([0.8, 1.2, 1.9])
    paper += ((1 - (xx - l) / (r - l)) * 0.6 + (1 - (yy - t) / (b - t)) * 0.4 - 0.5)[..., None] * np.array([10, 11, 12])
    wide = np.exp(-np.maximum(near, 0) / 95)
    burn = np.exp(-np.maximum(near, 0) / (17 + 9 * noise(rng, h, W, 1.6)))
    paper -= wide[..., None] * np.array([38, 56, 76]) + burn[..., None] * np.array([105, 122, 112])
    paper += np.exp(-((near - 2.6) ** 2) / 2)[..., None] * 44
    # an instrument maker's ring, barely inked, behind the words
    paper = over(paper, [132, 78, 34], ring(h, W / 2, t + (b - t) * 0.44, 408 if h > 1100 else 350, 1.1) * 0.15)
    # a double rule inside the edge, broken at the corners by a small star
    s = 3
    m = Image.new('L', (W * s, h * s), 0)
    d = ImageDraw.Draw(m)
    for k, w in ((58, 2.6), (67, 1.0)):
        d.rectangle([(l + k) * s, (t + k) * s, (r - k) * s, (b - k) * s], outline=255, width=int(w * s))
    for x in (l + 62, r - 62):
        for y in (t + 62, b - 62):
            d.ellipse([(x - 30) * s, (y - 30) * s, (x + 30) * s, (y + 30) * s], fill=0)
            for k, thin in ((24, 0.24), (13, 0.5)):
                turn = 0 if k == 24 else np.pi / 4
                d.polygon([((x + np.sin(a + turn) * q) * s, (y - np.cos(a + turn) * q) * s) for i in range(8) for a, q in [(i * np.pi / 4, k if i % 2 == 0 else k * thin)]], fill=255)
    rule = np.asarray(m.resize((W, h), Image.LANCZOS), float) / 255
    paper = over(paper, [134, 48, 27], rule * 0.72 * (0.86 + 0.3 * noise(rng, h, W, 0.8)))
    save(over(out, 0, sheet) + np.clip(paper, 0, 255) * sheet[..., None], f'parchment-{name}')


def bamboo(name, lying=False):
    """Slips bound by two cords. Lying: the same scroll turned a quarter, made on its own canvas and turned at the end."""
    h, (l, t, r, b) = SIZES[name]
    rng = np.random.default_rng(77)
    out = red_paper(rng, h, b)
    w = W
    if lying:
        l, t, r, b, w, h = h - b, l, h - t, r, h, W
    slips = ROWS[name] if lying else SLIPS
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    pitch = (r - l) / slips
    alpha = np.zeros((h, w))
    face = np.zeros((h, w, 3))
    for i in range(slips):
        x0, x1 = l + i * pitch + 2.5, l + (i + 1) * pitch - 2.5
        top, bottom = t + rng.uniform(0, 13), b - rng.uniform(0, 13)
        lean = rng.uniform(-1.6, 1.6)
        xs = xx - (yy - (t + b) / 2) / (b - t) * lean
        u = (xs - x0) / (x1 - x0)
        # cut square, with the corners eased
        near = np.minimum.reduce([xs - x0, x1 - xs, yy - top, bottom - yy])
        cx, cy = np.minimum(xs - x0, x1 - xs), np.minimum(yy - top, bottom - yy)
        near = np.where((cx < 7) & (cy < 7), np.minimum(near, 7 - np.sqrt(np.maximum(7 - cx, 0) ** 2 + np.maximum(7 - cy, 0) ** 2)), near)
        a = np.clip(near + 0.5, 0, 1)
        here = a > 0
        tone = rng.uniform(-9, 7)
        grain = noise(rng, h, w, 1.15, (3.4, 0.1)) * 34 + noise(rng, h, w, 0.5, (2, 0.2)) * 11
        body = np.clip(u, 0, 1)
        side_lit = body if not lying else 1 - body  # the light comes from the same side either way
        light = (1 - np.abs(2 * side_lit - 0.82) ** 3.2) * 17 - 15
        piece = np.array([237, 213, 163.0]) + tone * np.array([1, 1.06, 1.16]) + (grain + light)[..., None] * np.array([0.9, 1.0, 1.18])
        # the joints of the cane: a low ridge and its shadow, kept to the ends, away from the words
        for y in (t + rng.uniform(34, 60), b - rng.uniform(34, 62)):
            q = yy - y - 3.5 * np.sin(body * np.pi)
            piece += (-np.exp(-(q**2) / 5) * 19 + np.exp(-((q - 7) ** 2) / 14) * 11)[..., None] * np.array([0.9, 1, 1.2])
        ends = np.exp(-np.maximum(np.minimum(yy - top, bottom - yy), 0) / 26)
        side = np.exp(-np.maximum(cx, 0) / 5)
        piece -= ends[..., None] * np.array([34, 42, 46]) + side[..., None] * np.array([46, 52, 54])
        face = np.where(here[..., None], piece, face)
        alpha = np.maximum(alpha, a)
    # two cords bind the slips, over one and under the next, with the ends left hanging
    s = 3
    img = Image.new('RGBA', (w * s, h * s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for y0 in ((t + 78, b - 80) if lying else (t + 92, b - 96)):
        for dy, phase in ((-7.5, 0.0), (7.5, np.pi)):
            for x in np.arange(l - 22, r + 22, 5.0):
                y = y0 + dy + np.sin((x - l) / pitch * np.pi + phase) * 2.6
                box = [(x - 2) * s, (y - 5.4) * s, (x + 8.4) * s, (y + 5.4) * s]
                d.ellipse([q + s * 1.9 for q in box], fill=(46, 18, 8, 70))
                d.ellipse(box, fill=(118, 40, 26, 255))
                d.line([((x + 0.3) * s, (y + 3.3) * s), ((x + 6.4) * s, (y - 3.3) * s)], fill=(190, 92, 62, 255), width=int(1.9 * s))
        for i in range(1, slips):
            x = l + i * pitch
            d.ellipse([(x - 9) * s, (y0 - 13) * s, (x + 13) * s, (y0 + 16) * s], fill=(44, 16, 8, 90))
            d.ellipse([(x - 11) * s, (y0 - 14) * s, (x + 11) * s, (y0 + 14) * s], fill=(108, 34, 22, 255))
            for k in (-6, 0, 6):
                d.arc([(x - 9) * s, (y0 - 11 + k) * s, (x + 9) * s, (y0 + 11 + k) * s], 205, 335, fill=(198, 100, 68, 255), width=int(1.8 * s))
    cords = np.asarray(img.resize((w, h), Image.LANCZOS), float)
    if lying:
        # a quarter turn, so that what was the left edge is the foot
        face, alpha, cords = (np.rot90(q) for q in (face, alpha, cords))
    shade = blur(np.roll(alpha, (16, 4), (0, 1)), 17)
    out = over(out, [30, 2, 2], shade * 0.7)
    out = over(out, 0, alpha) + np.clip(face, 0, 255) * alpha[..., None]
    save(over(out, 0, cords[..., 3] / 255) + cords[..., :3] * (cords[..., 3:] / 255), f"bamboo{'-across' if lying else ''}-{name}")


def across(name):
    bamboo(name, True)


def link(_=None):
    """The ground of the picture that a pasted link shows (scripts/share-link.ts writes on it): wide, with a short scroll on its left."""
    global W, SLIPS, OUT
    W, SLIPS, OUT = 1200, 4, Path(gettempdir())  # not one of the app's files: only the finished picture is
    SIZES['link'] = (630, (64, 40, 560, 590))
    bamboo('link')


def save(rgb, name):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f'{name}.webp'
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(path, 'WEBP', quality=82, method=6)
    print(f'{path}: {path.stat().st_size // 1024} KB')


if __name__ == '__main__':
    with ProcessPoolExecutor() as pool:
        for job in [pool.submit(f, n) for f in (parchment, bamboo, across) for n in SIZES] + [pool.submit(link)]:
            job.result()
