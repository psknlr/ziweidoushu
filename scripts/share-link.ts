/**
 * The picture that a link to ZiXi shows when it is pasted into a chat (apps/web/index.html, og:image). Run once by hand
 * with @napi-rs/canvas, which the project itself does not need:
 *
 *   npx tsx scripts/share-link.ts <bamboo-link.webp from share-art.py> <LXGWWenKai-Medium.ttf> <IMFeENrm28P.ttf> <out.jpg>
 *
 * It names no one and comes from nobody's report: every link to ZiXi shows the same picture.
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const need = createRequire(process.env.CANVAS_AT ?? import.meta.url);
const { createCanvas, loadImage, GlobalFonts } = need('@napi-rs/canvas') as { createCanvas: (w: number, h: number) => any; loadImage: (p: string) => Promise<any>; GlobalFonts: { registerFromPath: (p: string, n: string) => void } };
const [ground, kai, fell, out] = process.argv.slice(2) as [string, string, string, string];
GlobalFonts.registerFromPath(kai, 'Kai');
GlobalFonts.registerFromPath(fell, 'Fell');

const c = createCanvas(1200, 630);
const g = c.getContext('2d');
g.lang = 'zh-CN';
void (async () => {
  g.drawImage(await loadImage(ground), 0, 0, 1200, 630);
  g.textAlign = 'center';
  // four slips: the greeting on the two in the middle, read from the right
  const slip = (560 - 64) / 4;
  const down = (text: string, n: number, top: number, px: number, step: number, color: string) => {
    g.font = `${px}px Kai`;
    g.fillStyle = color;
    [...text].forEach((ch, i) => g.fillText(ch, 560 - (n + 0.5) * slip, top + i * step + px * 0.88));
  };
  down('新年好', 1, 176, 96, 104, '#22140a');
  down('循典问新年', 2, 176, 54, 58, '#22140a');
  down('二〇二七', 0, 170, 36, 46, '#7c1c12');
  const seal = await loadImage(new URL('../apps/web/src/components/newyear/art/seal.webp', import.meta.url).pathname);
  g.drawImage(seal, 64 + slip / 2 - 46, 372, 92, 92);
  const x = 628;
  g.textAlign = 'left';
  g.fillStyle = '#f6dfa6';
  g.font = '86px Fell, Kai';
  g.fillText('ZiXi 紫析', x, 196);
  g.font = '54px Fell';
  g.fillText('Happy New Year, 2027', x, 292);
  g.fillStyle = '#f0cdb4';
  g.font = '35px Fell';
  g.fillText('A letter for your year, with lines', x, 366);
  g.fillText('from old books beside it', x, 410);
  g.font = '33px Kai';
  g.fillText('写给新一年的一封信，附古籍选段', x, 476);
  writeFileSync(out, c.toBuffer('image/jpeg', 88));
})();
