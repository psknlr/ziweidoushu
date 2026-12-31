/**
 * The picture a person shares to invite a friend (components/InviteCard.tsx): ZiXi's logo and name, its slogan, the
 * QR code of their invitation link, what joining gives, and the site's address.
 *
 * The QR code is made here in the page: no service is asked for it, and the link goes nowhere but into the picture.
 * The encoder is qrcode-generator (MIT, Kazuhiko Arase), loaded the first time a code is drawn. The code is black on
 * white with the four modules of quiet zone the standard asks for, on whatever ground the card has, so that any
 * phone's camera reads it.
 */

import { APP_SLOGAN } from './brand.js';

/** The quiet zone around the code, in modules. */
export const QUIET = 4;

type Encoder = typeof import('qrcode-generator');
let loading: Promise<Encoder> | null = null;
const encoder = (): Promise<Encoder> =>
  (loading ??= import('qrcode-generator')
    .then((m) => ((m as { default?: Encoder }).default ?? m) as Encoder)
    .catch((error: unknown) => {
      loading = null; // offline, or the file did not come: asked again next time
      throw error;
    }));

/**
 * The modules of `text`'s QR code, row by row, true for a dark one: the smallest version that holds it, at error
 * correction M (a code a little worn, or on a screen seen at an angle, still reads). Only printable ASCII is taken —
 * a web address —: the encoder writes one byte of each character.
 */
export async function qrModules(text: string): Promise<boolean[][]> {
  if (!text || !/^[\x20-\x7e]+$/.test(text)) throw new TypeError('qr: printable ASCII only');
  const qrcode = await encoder();
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}

/** The dark modules as one SVG path (a rectangle for each run along a row), the quiet zone around them. */
export function qrPath(modules: boolean[][]): string {
  let d = '';
  modules.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (!row[c]) continue;
      let end = c;
      while (end + 1 < row.length && row[end + 1]) end++;
      d += `M${c + QUIET} ${r + QUIET}h${end - c + 1}v1h${-(end - c + 1)}z`;
      c = end;
    }
  });
  return d;
}

/** The side of the code's square with its quiet zone, in modules (the SVG's viewBox). */
export const qrSide = (modules: boolean[][]): number => modules.length + 2 * QUIET;

// ---------------------------------------------------------------- the card

/** Punctuation that never begins a line. */
const CLOSING = /^[，。、；：！？）」』》,.;:!?)\]]+$/;

/**
 * `text` cut into lines no wider than `max` in `g`'s font: at word boundaries where the browser can find them
 * (Intl.Segmenter, Chinese included), else at each character; a word wider than a line is cut where it must be, and
 * punctuation never begins a line.
 */
export function wrapLines(g: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, max: number): string[] {
  const pieces =
    typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)].map((s) => s.segment) : [...text];
  const out: string[] = [];
  let line = '';
  const push = (piece: string) => {
    const next = line + piece;
    if (line.trim() && g.measureText(next.trimEnd()).width > max && !CLOSING.test(piece.trim())) {
      out.push(line.trim());
      line = piece.trimStart();
    } else line = next;
  };
  for (const piece of pieces) {
    if (g.measureText(piece.trim()).width > max) for (const ch of piece) push(ch);
    else push(piece);
  }
  if (line.trim()) out.push(line.trim());
  return out;
}

export interface CardWords {
  /** the app's name, large: 紫析 */
  name: string;
  /** under the name, small: what ZiXi is */
  kind: string;
  /** the slogan */
  slogan: string;
  /** under the slogan: what ZiXi does */
  subline: string;
  /** what joining through the code gives */
  offer: string;
  /** the site's address, last */
  host: string;
}

/** The words on the picture, in the page's language. */
/** `newYear`: the New Year card. The same invitation in other words; nothing of the person's is on either card. */
export function cardWords(lang: 'en' | 'zh', base: number, link: string, newYear = false): CardWords {
  let host = 'zixi.impf.ai';
  try {
    host = new URL(link).host || host;
  } catch {
    /* the site's own address */
  }
  if (newYear) {
    return lang === 'zh'
      ? { name: '紫析', kind: 'ZiXi · 2027 新年版', slogan: '新年好，2027', subline: '写给你的一封信 · 六个方面 · 十二个月', offer: '扫码注册，免费领取你的年度报告', host }
      : { name: 'ZiXi 紫析', kind: '2027 New Year edition', slogan: 'Happy New Year, 2027', subline: 'A letter for your year · Six themes · Twelve months', offer: 'Scan to join and get your free annual report', host };
  }
  return lang === 'zh'
    ? { name: '紫析', kind: 'ZiXi · 个人生活智能体', slogan: APP_SLOGAN.zh, subline: '命盘探索 · 饮食营养 · 每日规划', offer: `扫码注册，每天免费提问 ${base} 次`, host }
    : {
        name: 'ZiXi 紫析',
        kind: 'Personal Life Intelligence Agent',
        slogan: APP_SLOGAN.en,
        subline: 'Charts · Nutrition · Everyday planning',
        offer: `Scan to join: ${base} free questions a day`,
        host,
      };
}

/** The night of the app's own theme, its gold and its text, whatever the device's settings: a picture is seen elsewhere. */
const CARD = {
  width: 1080,
  pad: 96,
  top: '#191a3b',
  bottom: '#0b0c1c',
  glow: 'rgba(154, 108, 240, 0.30)',
  gold: '#d4b982',
  goldBright: '#ecd9a8',
  text: '#e9e7f2',
  dim: '#a3a5c8',
  faint: '#8486b0',
} as const;

const cssFont = (name: string, fallback: string): string => {
  try {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  } catch {
    return fallback;
  }
};

const loadImage = async (src: string): Promise<HTMLImageElement | null> => {
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    return img;
  } catch {
    return null; // no logo: the name alone
  }
};

/**
 * Draw the card: 1080 pixels wide, as tall as its words need, a PNG. `logo` is the URL of the app's logo (same
 * origin, so the canvas can still be read).
 */
export async function qrCard(modules: boolean[][], words: CardWords, logo?: string): Promise<Blob> {
  const display = cssFont('--font-display', "'Songti SC', 'Noto Serif SC', 'STSong', serif");
  const body = cssFont('--font-body', 'sans-serif');
  const mono = "ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
  const img = logo ? await loadImage(logo) : null;
  const { width: W, pad } = CARD;
  const inner = W - 2 * pad;
  const qrBox = 560;
  const scale = Math.floor(qrBox / qrSide(modules));
  const qrSize = scale * qrSide(modules);

  /** Lay the card out, and paint it when `paint`. Returns its height. */
  const lay = (g: CanvasRenderingContext2D, paint: boolean): number => {
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    let y = 96;
    const text = (s: string, font: string, color: string, lineHeight: number) => {
      g.font = font;
      for (const line of wrapLines(g, s, inner)) {
        y += lineHeight;
        if (paint) {
          g.fillStyle = color;
          g.fillText(line, W / 2, y - lineHeight * 0.24);
        }
      }
    };
    if (paint) {
      const H = g.canvas.height;
      const ground = g.createLinearGradient(0, 0, 0, H);
      ground.addColorStop(0, CARD.top);
      ground.addColorStop(1, CARD.bottom);
      g.fillStyle = ground;
      g.fillRect(0, 0, W, H);
      const glow = g.createRadialGradient(W / 2, 170, 10, W / 2, 170, 420);
      glow.addColorStop(0, CARD.glow);
      glow.addColorStop(1, 'rgba(154, 108, 240, 0)');
      g.fillStyle = glow;
      g.fillRect(0, 0, W, 640);
      g.strokeStyle = 'rgba(212, 185, 130, 0.35)';
      g.lineWidth = 2;
      g.strokeRect(28, 28, W - 56, H - 56);
    }
    if (img) {
      if (paint) g.drawImage(img, (W - 150) / 2, y, 150, 150);
      y += 150 + 18;
    }
    text(words.name, `700 76px ${display}`, CARD.goldBright, 92);
    text(words.kind, `500 30px ${body}`, CARD.dim, 44);
    y += 36;
    if (paint) {
      g.fillStyle = CARD.gold;
      g.fillRect((W - 80) / 2, y, 80, 4);
    }
    y += 4 + 26;
    text(words.slogan, `700 70px ${display}`, CARD.text, 92);
    y += 4;
    text(words.subline, `400 34px ${body}`, CARD.dim, 50);
    y += 58;
    if (paint) {
      const x = (W - qrBox) / 2;
      g.fillStyle = '#fff';
      g.beginPath();
      if (typeof g.roundRect === 'function') g.roundRect(x - 24, y - 24, qrBox + 48, qrBox + 48, 36);
      else g.rect(x - 24, y - 24, qrBox + 48, qrBox + 48);
      g.fill();
      // on whole pixels: a module edge between two would be drawn grey, and a camera reads seams between modules
      const left = Math.round((W - qrSize) / 2) + QUIET * scale;
      const top = Math.round(y + (qrBox - qrSize) / 2) + QUIET * scale;
      g.fillStyle = '#000';
      modules.forEach((row, r) =>
        row.forEach((dark, c) => {
          if (dark) g.fillRect(left + c * scale, top + r * scale, scale, scale);
        }),
      );
    }
    y += qrBox + 24 + 44;
    text(words.offer, `700 40px ${body}`, CARD.goldBright, 56);
    y += 10;
    text(words.host, `500 32px ${mono}`, CARD.faint, 44);
    return y + 80;
  };

  // the page's language picks the font's glyphs: a Chinese comma sits low on the left, not in the middle
  const lang = document.documentElement.lang || 'zh-CN';
  const sheet = (): HTMLCanvasElement => Object.assign(document.createElement('canvas'), { lang });
  const measure = sheet().getContext('2d');
  const canvas = sheet();
  const g = canvas.getContext('2d');
  if (!measure || !g) throw new Error('qr: no canvas');
  canvas.width = W;
  canvas.height = Math.ceil(lay(measure, false));
  lay(g, true);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('qr: no picture'))), 'image/png'));
}

// ---------------------------------------------------------------- where the picture goes

export type SaveWay = 'share' | 'download' | 'preview';

/**
 * How "Save image" keeps the picture: on a phone, and in the app, the system's share sheet (it has "Save image" and
 * "Save to Files"); in a browser on a computer, a download; in the app where the web view can share no file (Android's
 * cannot, and it does not download a blob either), the picture is shown large for the person to keep with a
 * screenshot.
 */
export function saveWay(where: { inApp: boolean; phone: boolean; shareFiles: boolean }): SaveWay {
  if (where.shareFiles && (where.inApp || where.phone)) return 'share';
  return where.inApp ? 'preview' : 'download';
}

/** Whether this browser can hand a PNG to the share sheet. */
export function canShareFiles(nav: Navigator = navigator): boolean {
  try {
    if (typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return false;
    return nav.canShare({ files: [new File([new Uint8Array(8)], 'zixi.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

/** Download `blob` as `name` (a browser on a computer, or a phone's browser that cannot share files). */
export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
