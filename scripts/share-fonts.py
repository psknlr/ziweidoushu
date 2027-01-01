"""Cuts the two typefaces of the share pictures (apps/web/src/lib/share-picture.ts) into small files, so that a page fetches
only the pieces a picture needs. Run once by hand, with fonttools and brotli:

    python3 scripts/share-fonts.py LXGWWenKai-Medium.ttf IMFeENrm28P.ttf IMFeENit28P.ttf

LXGW WenKai (github.com/lxgw/LxgwWenKai) and IM FELL English (Igino Marini) are under the SIL Open Font License 1.1; the
licences are kept beside the files. The characters: the 3,755 in everyday use (GB 2312, level 1) and every other one that
ZiXi's own texts have, the commonest first. Anything else is drawn in the device's own typeface.
"""
import re
import subprocess
import sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'apps/web/public/share/fonts'
CSS = ROOT / 'apps/web/src/components/newyear/share-fonts.css'
SLICE = 128
kai, fell, fell_italic = sys.argv[1:4]

han = re.compile(r'[\u3400-\u9fff]')
seen = Counter()
for d in ('packages/core/src', 'packages/knowledge/src', 'apps/web/src'):
    for f in sorted((ROOT / d).rglob('*.ts*')):
        seen.update(han.findall(f.read_text('utf-8')))
level1 = {bytes([a, b]).decode('gb2312') for a in range(0xB0, 0xD8) for b in range(0xA1, 0xFF) if not (a == 0xD7 and b > 0xF9)}
has = set(TTFont(kai, lazy=True).getBestCmap())
chars = [c for c in sorted(level1 | set(seen), key=lambda c: (-seen[c], ord(c))) if ord(c) in has]
marks = [chr(c) for c in [*range(0x20, 0x7F), 0xB7, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026, *range(0x3000, 0x3012), 0x3014, 0x3015, *range(0xFF01, 0xFF5F), 0x3007] if c in has]
slices = [marks + chars[:64], *(chars[i : i + SLICE] for i in range(64, len(chars), SLICE))]

OUT.mkdir(parents=True, exist_ok=True)
for old in OUT.glob('*.woff2'):
    old.unlink()


def cut(src, name, points):
    u = ','.join(f'U+{p:X}' for p in points)
    subprocess.run([sys.executable, '-m', 'fontTools.subset', src, f'--unicodes={u}', '--flavor=woff2', f'--output-file={OUT / name}', '--layout-features=', '--no-hinting', '--desubroutinize', '--name-IDs=0,1,2,13,14'], check=True)
    return (OUT / name).stat().st_size


def ranges(points):
    points = sorted(points)
    out, start = [], points[0]
    for a, b in zip(points, [*points[1:], None]):
        if b != a + 1:
            out.append(f'U+{start:X}' if start == a else f'U+{start:X}-{a:X}')
            start = b
    return ', '.join(out)


latin = [*range(0x20, 0x7F), *range(0xA0, 0x180), 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026, 0xB7]
with ThreadPoolExecutor(8) as pool:
    jobs = [pool.submit(cut, kai, f'kai-{i:02}.woff2', [ord(c) for c in s]) for i, s in enumerate(slices)]
    jobs += [pool.submit(cut, fell, 'fell.woff2', latin), pool.submit(cut, fell_italic, 'fell-italic.woff2', latin)]
    sizes = [j.result() for j in jobs]
css = ['/* Written by scripts/share-fonts.py. The typefaces of the share pictures: a browser fetches only the pieces it needs. */']
css += [f"@font-face {{ font-family: 'ZiXi Kai'; src: url('/share/fonts/kai-{i:02}.woff2') format('woff2'); font-display: block; unicode-range: {ranges([ord(c) for c in s])}; }}" for i, s in enumerate(slices)]
css += ["@font-face { font-family: 'ZiXi Fell'; src: url('/share/fonts/fell.woff2') format('woff2'); font-display: block; }", "@font-face { font-family: 'ZiXi Fell Italic'; font-style: italic; src: url('/share/fonts/fell-italic.woff2') format('woff2'); font-display: block; }"]
CSS.write_text('\n'.join(css) + '\n', 'utf-8')
print(f'{len(chars)} characters, {len(sizes)} files, {sum(sizes) // 1024} KB; the largest {max(sizes) // 1024} KB')
