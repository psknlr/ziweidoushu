/**
 * The picture a person shares of their New Year reading: one line of it, large, on torn parchment or on a bamboo scroll,
 * with its source, ZiXi's name and a small QR code of the site's own address. What may stand on it is decided in
 * lib/share-lines.ts; this file only sets and draws it.
 *
 * Chinese on bamboo is written as it was on bamboo: downwards, one column to a slip, from the right. Everything else
 * runs across. The line is set as large as its room allows, so that it can be read when the picture is a thumbnail.
 *
 * The grounds are ours (scripts/share-art.py). The two typefaces come with the app, in pieces of which a page fetches
 * only those it needs (public/share/fonts); where they do not arrive, the device's own serif stands in and the line is
 * measured and set again in that.
 */
import { QUIET, qrSide, wrapLines } from './qr-card.js';

export type PictureLook = 'parchment' | 'bamboo';
export type PictureSize = 'portrait' | 'story' | 'square';
export const PICTURE_SIZES: PictureSize[] = ['portrait', 'story', 'square'];
type Lang = 'en' | 'zh';
type G = CanvasRenderingContext2D;

export const PICTURE_W = 1080;
export const PICTURE_H: Record<PictureSize, number> = { portrait: 1440, story: 1920, square: 1080 };
/** Where the sheet lies on its ground: left, top, right, bottom (SIZES in scripts/share-art.py). */
export const SHEET: Record<PictureSize, readonly [number, number, number, number]> = { portrait: [44, 44, 1036, 1210], story: [44, 190, 1036, 1546], square: [44, 36, 1036, 862] };
const SLIPS = 8;
const SLIP = (1036 - 44) / SLIPS;

/** The same scroll lying on its side, for writing that runs across: a slip to a line (ROWS in scripts/share-art.py). */
const ROWS: Record<PictureSize, number> = { portrait: 10, story: 12, square: 7 };
/** The file of a ground. */
export const groundOf = (look: PictureLook, size: PictureSize, lang: Lang): string => `${look}${look === 'bamboo' && lang === 'en' ? '-across' : ''}-${size}.webp`;

export interface PictureWords {
  /** over the line, small: what it is */
  kicker: string;
  /** the line itself, word for word as the reading or the old book has it */
  line: string;
  /** Chinese: a clause is never cut in two, even where the line could then be larger */
  phrased?: true;
  /** an old book's line in its own tongue, beside ZiXi's rendering, or the rendering beside the line */
  beside?: string;
  /** how `beside` is set: Chinese in a page of English is written large enough to be looked at */
  besideIs?: 'original' | 'rendering';
  /** the book, and the chapter on a line of its own where the two do not fit on one */
  source?: string;
  /** who it is for, where the person added that */
  who?: string;
  /** beside the code: what a reader of the picture can do, and the address. Neither stands on a picture without the code */
  invite?: string;
  host?: string;
  /** last and smallest: what kind of text this is */
  fine: string;
}

const KAI = "'ZiXi Kai', 'Kaiti SC', STKaiti, KaiTi, 'Songti SC', 'Noto Serif SC', 'Noto Serif CJK SC', STSong, SimSun, serif";
const FELL = "'ZiXi Fell', 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, 'ZiXi Kai', 'Kaiti SC', 'Songti SC', 'Noto Serif SC', 'Noto Serif CJK SC', serif";
const INK = { parchment: { ink: '#2c1b0c', soft: '#5b3f22', mark: '#8a2a17', line: 'rgba(122, 62, 30, 0.55)' }, bamboo: { ink: '#22140a', soft: '#4b2e13', mark: '#7c1c12', line: 'rgba(110, 52, 24, 0.5)' } } as const;
const GROUND = { parchment: { gold: '#ecd9a8', dim: '#b9b3d6' }, bamboo: { gold: '#f6dfa6', dim: '#e5b9a0' } } as const;

const HAN = /[\u3400-\u9fff\u3000-\u303f\uff00-\uffef\u2e80-\u2eff]/;
const face = (lang: Lang, px: number, italic = false): string => (lang === 'zh' ? `${px}px ${KAI}` : italic ? `italic ${px}px 'ZiXi Fell Italic', ${FELL}` : `${px}px ${FELL}`);

// ---------------------------------------------------------------- across

/** Cut at the ends of its clauses (Chinese) or sentences (English), each with its own punctuation. */
export const clausesOf = (text: string, lang: Lang): string[] =>
  (lang === 'zh' ? text.match(/[^，。；：！？、]+[，。；：！？、”’」』…]*/g) : text.match(/[^.!?;]+[.!?;…]*[”’"']*\s*/g))?.map((t) => t.trim()).filter(Boolean) ?? [text];

/** `text` in as few lines as fit `max`, their lengths as even as they can be: no last line of one word. */
function evenLines(g: G, text: string, max: number): string[] {
  const first = wrapLines(g, text, max);
  if (first.length < 2) return first;
  let [low, high] = [max / 2, max];
  for (let i = 0; i < 9; i++) {
    const mid = (low + high) / 2;
    if (wrapLines(g, text, mid).length > first.length) low = mid;
    else high = mid;
  }
  return wrapLines(g, text, high);
}

/** An old book's Chinese beside its rendering: whole clauses to a line, never one cut in two where it can be helped. */
function clauseLines(g: G, text: string, max: number): string[] {
  const out: string[] = [];
  for (const c of clausesOf(text, 'zh')) {
    const last = out[out.length - 1];
    if (last !== undefined && g.measureText(last + c).width <= max) out[out.length - 1] = last + c;
    else if (g.measureText(c).width <= max) out.push(c);
    else out.push(...evenLines(g, c, max));
  }
  return out;
}
/** How wide a source may run: the seal stands to the right of it. */
const SOURCE_W = 536;
/** The source in the largest size, from `most` down, in which neither of its lines has to be cut. */
function setSource(g: G, source: string, lang: Lang, most: number): { px: number; lines: string[] } {
  for (let px = most; ; px -= 1) {
    g.font = face(lang, px);
    const lines = sourceLines(g, source, lang, SOURCE_W);
    if (lines.every((l) => g.measureText(l).width <= SOURCE_W)) return { px, lines };
    if (px <= 23) return { px, lines: lines.flatMap((l) => evenLines(g, l, SOURCE_W)) };
  }
}
/** The book and the chapter on one line where they fit, else each on its own. */
function sourceLines(g: G, source: string, lang: Lang, room: number, long = (t: string): number => g.measureText(t).width): string[] {
  const parts = source.split('\n');
  const one = parts.join(lang === 'zh' ? '　' : ', ');
  return long(one) <= room ? [one] : parts;
}

interface Setting { px: number; lines: string[] }
/** The largest setting of `text` within `w` by `h`. A clause keeps a line of its own where that costs little in size. */
function setAcross(g: G, text: string, lang: Lang, w: number, h: number, most: number, least: number, lead: number, keep = 0.7, rows = Infinity): Setting {
  const fits = (cut: (px: number) => string[]): Setting => {
    for (let px = most; ; px -= 2) {
      g.font = face(lang, px);
      const lines = cut(px);
      if ((lines.length * px * lead <= h && lines.length <= rows && lines.every((l) => g.measureText(l).width <= w + 1)) || px <= least) return { px, lines };
    }
  };
  const parts = clausesOf(text, lang);
  const wrapped = fits(() => evenLines(g, text, w));
  if (parts.length < 2 || parts.some((p) => [...p].length < (lang === 'zh' ? 4 : 10))) return wrapped;
  const whole = fits(() => parts);
  if (whole.px >= wrapped.px * keep && whole.px > least) return whole;
  const each = fits(() => parts.flatMap((p) => evenLines(g, p, w)));
  return each.px >= wrapped.px * 0.86 ? each : wrapped;
}

// ---------------------------------------------------------------- downwards

const TURNED = /[—…～（）()《》〈〉「」『』-]/;
const HUNG = /[，。、：；]/;
/** Quotation marks written downwards are the corner kind. */
const CORNER: Record<string, string> = { '“': '『', '”': '』', '‘': '「', '’': '」' };

/** One column of Chinese, top to bottom, centred on `x`. Figures and Latin letters up to two stand upright, longer ones lie down. */
function column(g: G, text: string, x: number, top: number, px: number, step: number, paint: boolean): number {
  let y = top;
  for (const mark of text.match(/[A-Za-z0-9][A-Za-z0-9.,'’&-]*|\s+|[\s\S]/gu) ?? []) {
    const piece = CORNER[mark] ?? mark;
    if (/^\s+$/.test(piece)) { y += px * 0.35; continue; }
    if (/^[A-Za-z0-9]/.test(piece)) {
      const w = g.measureText(piece).width;
      if (paint) {
        g.save();
        if (piece.length > 2) { g.translate(x, y + w / 2); g.rotate(Math.PI / 2); g.fillText(piece, 0, px * 0.34); } else g.fillText(piece, x, y + px * 0.86);
        g.restore();
      }
      y += piece.length > 2 ? w + px * 0.16 : step;
      continue;
    }
    if (paint) {
      const m = g.measureText(piece);
      if (HUNG.test(piece)) {
        // the ink of a comma or a stop goes to the upper right of its square, wherever the typeface keeps it
        const cx = (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2;
        const cy = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
        g.fillText(piece, x - cx + px * 0.3, y + cy + px * (/[：；]/.test(piece) ? 0.29 : 0.16));
      } else if (TURNED.test(piece)) {
        g.save();
        g.translate(x, y + px * 0.5);
        g.rotate(Math.PI / 2);
        g.fillText(piece, 0, px * 0.38);
        g.restore();
      } else g.fillText(piece, x, y + px * 0.88);
    }
    y += HUNG.test(piece) ? step * (/[：；]/.test(piece) ? 0.75 : 0.55) : step;
  }
  return y - top;
}

/** The columns of a Chinese text, none longer than `h`: one for each of `parts`, a long one cut between words. */
function columnsOf(g: G, parts: string[], h: number, px: number, step: number): string[] {
  const long = (t: string): number => column(g, t, 0, 0, px, step, false);
  return parts.flatMap((clause) => {
    if (long(clause) <= h) return [clause];
    const words = typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter('zh', { granularity: 'word' }).segment(clause)].map((s) => s.segment) : [...clause];
    const need = Math.ceil(long(clause) / h);
    const target = long(clause) / need;
    const out = [''];
    for (const w of words) {
      const last = out[out.length - 1]!;
      const stop = /^[，。、；：！？”’」』）》〉…]+$/.test(w);
      if (last && !stop && (long(last + w) > h || (out.length < need && long(last + w) > target + step * 0.6))) out.push(w);
      else out[out.length - 1] = last + w;
    }
    return out;
  });
}

// ---------------------------------------------------------------- the picture

export interface PictureArt { ground: CanvasImageSource | null; seal: CanvasImageSource | null }

function rule(g: G, x: number, y: number, w: number, color: string, mark: string): void {
  g.fillStyle = color;
  g.fillRect(x - w / 2, y - 0.75, w / 2 - 26, 1.5);
  g.fillRect(x + 26, y - 0.75, w / 2 - 26, 1.5);
  g.fillStyle = mark;
  for (const [cx, k] of [[x, 11], [x - 21, 3], [x + 21, 3]] as const) {
    const s = k > 5 ? 0.26 : 0.9;
    g.beginPath();
    g.moveTo(cx, y - k);
    for (const [dx, dy] of [[k * s, -k * s], [k, 0], [k * s, k * s], [0, k], [-k * s, k * s], [-k, 0], [-k * s, -k * s]] as const) g.lineTo(cx + dx, y + dy);
    g.fill();
  }
}

function spaced(g: G, text: string, x: number, y: number, gap: number): void {
  const marks = [...text];
  const all = marks.reduce((w, c) => w + g.measureText(c).width + gap, -gap);
  g.textAlign = 'left';
  let at = x - all / 2;
  for (const c of marks) { g.fillText(c, at, y); at += g.measureText(c).width + gap; }
  g.textAlign = 'center';
}

function across(g: G, look: PictureLook, lang: Lang, w: PictureWords, [l, t, r, b]: readonly [number, number, number, number], low: boolean): void {
  const c = INK[look];
  const x = (l + r) / 2;
  const wide = r - l - 2 * (look === 'bamboo' ? 84 : 118);
  // inside the double rule of the parchment, between the cords of the scroll
  const [top, bottom] = look === 'bamboo' ? [t + 136, b - 142] : [t + 104, b - 104];
  const small = low ? 28 : 32;
  g.font = face(lang, small, true);
  const kicker = evenLines(g, w.kicker, wide);
  const original = w.beside && w.besideIs === 'original';
  const besidePx = original ? (HAN.test(w.beside!) ? (low ? 44 : 56) : 30) : lang === 'zh' ? (low ? 34 : 40) : low ? 32 : 37;
  const besideFace = original && HAN.test(w.beside!) ? `${besidePx}px ${KAI}` : original && lang === 'zh' ? face('en', besidePx, true) : face(lang, besidePx, true);
  g.font = besideFace;
  const beside = !w.beside ? [] : original && HAN.test(w.beside) ? clauseLines(g, w.beside, wide - 20) : evenLines(g, w.beside, wide - 20);
  const { px: sourcePx, lines: source } = w.source ? setSource(g, w.source, lang, 31) : { px: 31, lines: [] };
  const who = w.who ? 1 : 0;
  const gap = low ? 30 : 46;
  const rest = kicker.length * small * 1.5 + (beside.length ? beside.length * besidePx * 1.5 + gap * 0.7 : 0) + gap * 2 + (source.length || who ? source.length * sourcePx * 1.5 + who * 50 + gap : 0);
  const room = bottom - top;
  const lead = lang === 'zh' ? 1.42 : 1.16;
  const line = setAcross(g, w.line, lang, wide, room - rest, lang === 'zh' ? 124 : 132, 40, lead, w.phrased && lang === 'zh' ? 0 : undefined);
  let y = top + Math.max(0, (room - rest - line.lines.length * line.px * lead) / 2) * 0.92;
  g.textAlign = 'center';
  const put = (lines: string[], font: string, px: number, k: number, color: string, gapPx = 0): void => {
    g.font = font;
    g.fillStyle = color;
    for (const s of lines) { y += px * k; if (gapPx) spaced(g, s, x, y - px * (k - 1) * 0.5 - px * 0.16, gapPx); else g.fillText(s, x, y - px * (k - 1) * 0.5 - px * 0.16); }
  };
  put(kicker, face(lang, small, true), small, 1.5, c.mark, kicker.length === 1 && lang === 'zh' ? 5 : 0);
  y += gap;
  if (original && HAN.test(w.beside!)) { put(beside, besideFace, besidePx, 1.5, c.mark); y += gap * 0.7; }
  put(line.lines, face(lang, line.px), line.px, lead, c.ink);
  y += gap;
  rule(g, x, y, Math.min(430, wide), c.line, c.mark);
  if (beside.length && !(original && HAN.test(w.beside!))) { y += gap * 0.55; put(beside, besideFace, besidePx, 1.5, c.soft); }
  if (source.length || who) y += gap * 0.55;
  put(source, face(lang, sourcePx), sourcePx, 1.5, c.soft);
  if (w.who) { y += 6; put([w.who], face(lang, 32, true), 32, 1.4, c.mark); }
}

/** On slips that lie across: each line on a slip of its own, small ones two to a slip. */
function onSlips(g: G, size: PictureSize, lang: Lang, w: PictureWords): void {
  const [l, t, r, b] = SHEET[size];
  const c = INK.bamboo;
  const pitch = (b - t) / ROWS[size];
  const x = (l + r) / 2;
  const wide = r - l - 2 * 112;
  const small = 32;
  type Row = { lines: string[]; font: string; px: number; color: string };
  const pairs = (text: string, font: string, px: number, color: string, room = wide): Row[] => {
    g.font = font;
    const lines = font.includes(FELL) ? evenLines(g, text, room) : clauseLines(g, text, room);
    return Array.from({ length: Math.ceil(lines.length / 2) }, (_, i) => ({ lines: lines.slice(i * 2, i * 2 + 2), font, px, color }));
  };
  const sourceRows = (source: string): Row[] => {
    const { px, lines } = setSource(g, source, lang, 31);
    return Array.from({ length: Math.ceil(lines.length / 2) }, (_, i) => ({ lines: lines.slice(i * 2, i * 2 + 2), font: face(lang, px), px, color: c.soft }));
  };
  const original = w.beside && w.besideIs === 'original' && HAN.test(w.beside);
  const head = pairs(w.kicker, face(lang, small, true), small, c.mark);
  const short = [...w.line].length < 90 && size !== 'square';
  const before = !original ? [] : short ? pairs(w.beside!, `54px ${KAI}`, 54, c.mark).flatMap((p) => p.lines.map((line) => ({ ...p, lines: [line] }))) : pairs(w.beside!, `40px ${KAI}`, 40, c.mark);
  const after = [
    ...(w.beside && !original ? pairs(w.beside, face(lang, 36, true), 36, c.soft) : []),
    ...(w.source ? sourceRows(w.source) : []),
    ...(w.who ? pairs(w.who, face(lang, 36, true), 36, c.mark) : []),
  ];
  const left = ROWS[size] - head.length - before.length - after.length;
  const line = setAcross(g, w.line, lang, wide, left * pitch, Math.min(98, pitch * 0.84), 40, pitch / Math.min(98, pitch * 0.84), 0.9, left);
  // where even the smallest size wants more slips than there are, two lines share one
  const tight = line.lines.length > left;
  const body: Row[] = tight
    ? pairs(w.line, face(lang, 44), 44, c.ink)
    : line.lines.map((s) => ({ lines: [s], font: face(lang, line.px), px: line.px, color: c.ink }));
  const rows = [...head, ...before, ...body, ...after];
  const free = Math.max(0, ROWS[size] - rows.length);
  // an empty slip after the heading and before the source, when there are any to spare
  const places = rows.map((_, i) => i + (free > 1 && i >= head.length ? 1 : 0) + (free > 2 && after.length && i >= rows.length - after.length ? 1 : 0));
  const from = Math.floor((ROWS[size] - 1 - (places[places.length - 1] ?? 0)) / 2);
  g.textAlign = 'center';
  rows.forEach((row, i) => {
    const mid = t + (from + places[i]! + 0.5) * pitch;
    g.font = row.font;
    g.fillStyle = row.color;
    row.lines.forEach((s, k) => g.fillText(s, x, mid + row.px * 0.31 + (row.lines.length === 1 ? 0 : (k ? 0.52 : -0.52) * Math.min(row.px * 1.28, pitch * 0.46) * 1.02)));
  });
}

function downwards(g: G, w: PictureWords, [l, t, , b]: readonly [number, number, number, number], low: boolean, seal: CanvasImageSource | null): boolean {
  const c = INK.bamboo;
  const [top, bottom] = [t + 128, b - 136];
  const h = bottom - top;
  const slot = (n: number): number => l + (SLIPS - n - 0.5) * SLIP; // counted from the right
  const fine = low ? 31 : 37;
  const besidePx = low ? 33 : 40;
  g.textAlign = 'center';
  g.font = face('zh', besidePx);
  const run = w.beside ? columnsOf(g, [w.beside], h - 20, besidePx, besidePx * 1.14) : [];
  // a column for each of its sentences, where that takes no more columns
  const sentences = w.beside ? columnsOf(g, w.beside.match(/[^；。！？]+[；。！？”]*/g) ?? [w.beside], h - 20, besidePx, besidePx * 1.14) : [];
  const beside = sentences.length <= Math.max(run.length, 2) ? sentences : run;
  // where it is from goes on one slip, in two columns, or three where its chapter is a long one: a little smaller where the picture is low
  const deep = h - (seal ? 118 : 12);
  const sourceAt = (px: number): string[] => {
    g.font = face('zh', px);
    return w.source ? columnsOf(g, sourceLines(g, w.source, 'zh', deep, (t2) => column(g, t2, 0, 0, px, px * 1.12, false)), deep, px, px * 1.12) : [];
  };
  let sourcePx = fine;
  let source = sourceAt(sourcePx);
  while (source.length > 2 && sourcePx > 24) source = sourceAt(--sourcePx);
  // one slip for what this is, one for where it is from or for the seal; the line has the others
  const besideSlips = Math.ceil(beside.length / 2);
  const ends = 2 + besideSlips;
  const most = low ? 98 : 106;
  const fit = (whole: boolean): { px: number; columns: string[] } | null => {
    for (let px = most; px >= 56; px -= 2) {
      g.font = face('zh', px);
      const columns = columnsOf(g, clausesOf(w.line, 'zh'), h, px, px * 1.1);
      // a stop may run a little past the foot of its column, and no more than that
      if (columns.length <= SLIPS - ends && columns.every((t2) => column(g, t2, 0, 0, px, px * 1.1, false) <= h + px * 0.3) && (!whole || columns.length === clausesOf(w.line, 'zh').length)) return { px, columns };
    }
    return null;
  };
  // a clause keeps a slip of its own where that costs little in size
  const [broken, whole] = [fit(false), fit(true)];
  const set = whole && broken && whole.px >= broken.px * 0.72 ? whole : broken;
  if (!set || source.length > 3) return false;
  const { px, columns } = set;
  const free = SLIPS - ends - columns.length;
  const first = 1 + Math.ceil(free / 2);
  g.fillStyle = c.mark;
  g.font = face('zh', fine);
  const over = w.kicker.replace(/ · /g, '  ');
  const tall = (t2: string, size2: number): number => { g.font = face('zh', size2); return column(g, t2, 0, 0, size2, size2 * 1.2, false); };
  // the heading above and the names below share the first slip; where they would meet, they stand side by side
  let whoPx = fine;
  const beside2 = !!w.who && tall(over, fine) + tall(w.who, fine) > h - fine * 1.5;
  while (w.who && tall(w.who, whoPx) > h - 12 && whoPx > 18) whoPx -= 1;
  const off = beside2 ? SLIP * 0.235 : 0;
  g.font = face('zh', fine);
  column(g, over, slot(0) + off, top + 6, fine, fine * 1.2, true);
  if (w.who) {
    const long = tall(w.who, whoPx);
    column(g, w.who, slot(0) - off, bottom - long, whoPx, whoPx * 1.2, true);
  }
  g.fillStyle = c.ink;
  g.font = face('zh', px);
  const longest = Math.max(...columns.map((t2) => column(g, t2, 0, 0, px, px * 1.1, false)));
  // each column begins a little lower than the one before it, where there is room: it is read as verse is
  const fall = Math.max(0, Math.min(px * 0.62, (h - longest) / Math.max(1, columns.length)));
  const from = top + Math.max(0, h - longest - fall * (columns.length - 1)) * 0.32;
  columns.forEach((text, i) => column(g, text, slot(first + i), from + fall * i, px, px * 1.1, true));
  g.fillStyle = c.soft;
  g.font = face('zh', besidePx);
  const wing = SLIP * 0.235;
  beside.forEach((text, i) => {
    const pair = Math.floor(i / 2);
    const alone = beside.length === 1 || (i === beside.length - 1 && i % 2 === 0);
    column(g, text, slot(SLIPS - 1 - besideSlips + pair) + (alone ? 0 : i % 2 ? -wing : wing), top + 12, besidePx, besidePx * 1.14, true);
  });
  g.fillStyle = c.mark;
  g.font = face('zh', sourcePx);
  source.forEach((text, i) => column(g, text, slot(SLIPS - 1) + (source.length === 3 ? (1 - i) * wing * 1.3 : source.length === 1 ? 0 : i ? -wing : wing), top + 12, sourcePx, sourcePx * 1.12, true));
  if (seal) g.drawImage(seal, slot(SLIPS - 1) - 50, bottom - 100, 100, 100);
  return true;
}

/** Draw it all. `g` is the context of a canvas of PICTURE_W by PICTURE_H[size]; `code` the QR code's modules. */
export function paintPicture(g: G, { size, look, lang, words: w, code, art }: { size: PictureSize; look: PictureLook; lang: Lang; words: PictureWords; code: boolean[][] | null; art: PictureArt }): void {
  const H = PICTURE_H[size];
  const sheet = SHEET[size];
  const low = size === 'square';
  g.textBaseline = 'alphabetic';
  if (art.ground) g.drawImage(art.ground, 0, 0, PICTURE_W, H);
  else {
    // no picture of the ground came: plain colours, and the same words on them
    g.fillStyle = look === 'bamboo' ? '#5c130f' : '#15153a';
    g.fillRect(0, 0, PICTURE_W, H);
    g.fillStyle = look === 'bamboo' ? '#ecd6a7' : '#f0e2c2';
    g.fillRect(sheet[0], sheet[1], sheet[2] - sheet[0], sheet[3] - sheet[1]);
  }
  const upright = look === 'bamboo' && lang === 'zh' && downwards(g, w, sheet, low, art.seal);
  if (!upright) {
    if (look === 'bamboo' && lang === 'en') onSlips(g, size, lang, w);
    else across(g, look, lang, w, sheet, low);
    if (art.seal) {
      const slip = (sheet[3] - sheet[1]) / ROWS[size];
      const lying = look === 'bamboo' && lang === 'en';
      const k = lying ? 94 : low ? 92 : 112;
      g.save();
      if (lying) g.translate(sheet[2] - 158, sheet[3] - slip / 2);
      else g.translate(sheet[2] - 118 - k / 2, sheet[3] - 96 - k / 2);
      g.rotate(-0.07);
      g.drawImage(art.seal, -k / 2, -k / 2, k, k);
      g.restore();
    }
  }
  // the foot, on the ground itself: the name, what a reader can do, and the code
  const c = GROUND[look];
  const mid = size === 'story' ? 1668 : (sheet[3] + H) / 2 + 2;
  const box = 190;
  const right = PICTURE_W - 60;
  g.textAlign = 'left';
  const left = 62;
  const room = (code ? right - box - 40 : right) - left;
  const fit = (text: string, font: (px: number) => string, px: number): void => { do g.font = font(px); while (g.measureText(text).width > room && (px -= 1) > 14); };
  g.fillStyle = c.gold;
  fit('ZiXi 紫析', (px) => `${px}px ${FELL}`, 58);
  g.fillText('ZiXi 紫析', left, w.invite ? mid - 38 : mid - 10);

  const lines = [...(w.invite ? [[w.invite, (px: number) => face(lang, px), 35, c.gold, 52]] : []), ...(w.host ? [[w.host, (px: number) => `${px}px ${FELL}`, 30, c.dim, 38]] : []), [w.fine, (px: number) => face(lang, px), w.invite ? 22 : 26, c.dim, w.invite ? 34 : 50]] as [string, (px: number) => string, number, string, number][];
  let foot = w.invite ? mid - 38 : mid - 10;
  for (const [text, font, px, color, down] of lines) {
    foot += down;
    g.fillStyle = color;
    fit(text, font, px);
    g.fillText(text, left, foot);
  }
  if (code) {
    const side = qrSide(code);
    const scale = Math.floor(box / side);
    const real = scale * side;
    const x = right - real;
    const y = Math.round(mid - real / 2);
    g.fillStyle = '#fff';
    g.beginPath();
    if (typeof g.roundRect === 'function') g.roundRect(x, y, real, real, 12);
    else g.rect(x, y, real, real);
    g.fill();
    g.fillStyle = '#000';
    code.forEach((row, i) => row.forEach((dark, j) => { if (dark) g.fillRect(x + (j + QUIET) * scale, y + (i + QUIET) * scale, scale, scale); }));
  }
}
