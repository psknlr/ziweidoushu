/**
 * The invitation picture's parts that run without a page: the QR code of the link, its SVG path, how lines are cut,
 * the words on the card and how "Save image" keeps it. (The picture itself is drawn in a browser; that it scans was
 * checked there with an independent decoder.)
 */
import { describe, expect, test } from 'vitest';
import { APP_SLOGAN } from '../src/lib/brand.js';
import { QUIET, cardWords, qrModules, qrPath, qrSide, saveWay, wrapLines } from '../src/lib/qr-card.js';
import { inviteLink } from '../src/lib/zixi-quota.js';

const LINK = inviteLink('abcd2345', 'https://zixi.impf.ai');

/** the 7×7 finder pattern: a dark ring, a light ring, a dark 3×3 centre */
const finderAt = (m: boolean[][], top: number, left: number): boolean => {
  for (let r = 0; r < 7; r++)
    for (let c = 0; c < 7; c++) {
      const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
      if (m[top + r]![left + c] !== (ring !== 2)) return false;
    }
  return true;
};

describe('the QR code of an invitation link', () => {
  test('is a square of the smallest version that holds the link, with the three finder patterns and the timing lines', async () => {
    const m = await qrModules(LINK);
    const n = m.length;
    expect(m.every((row) => row.length === n)).toBe(true);
    expect((n - 17) % 4).toBe(0);
    // 37 characters at error correction M: version 3 (29 modules) holds 42 bytes, version 2 only 26
    expect(LINK.length).toBe(37);
    expect(n).toBe(29);
    expect(finderAt(m, 0, 0)).toBe(true);
    expect(finderAt(m, 0, n - 7)).toBe(true);
    expect(finderAt(m, n - 7, 0)).toBe(true);
    expect(finderAt(m, n - 7, n - 7)).toBe(false);
    for (let i = 8; i < n - 8; i++) {
      expect(m[6]![i]).toBe(i % 2 === 0);
      expect(m[i]![6]).toBe(i % 2 === 0);
    }
  });

  test('is the same code for the same link, and another for another', async () => {
    expect(await qrModules(LINK)).toEqual(await qrModules(LINK));
    expect(await qrModules(inviteLink('wxyz6789', 'https://zixi.impf.ai'))).not.toEqual(await qrModules(LINK));
  });

  test('takes only a printable ASCII address', async () => {
    await expect(qrModules('')).rejects.toThrow(TypeError);
    await expect(qrModules('https://紫析.example/')).rejects.toThrow(TypeError);
    await expect(qrModules('https://zixi.impf.ai/\n')).rejects.toThrow(TypeError);
  });

  test('its SVG path draws each dark module once, inside the quiet zone', async () => {
    const m = await qrModules(LINK);
    const dark = m.flat().filter(Boolean).length;
    const d = qrPath(m);
    const runs = [...d.matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g)];
    expect(runs.map((r) => r[0]).join('')).toBe(d);
    expect(runs.reduce((sum, r) => sum + Number(r[3]), 0)).toBe(dark);
    for (const [, x, y, w] of runs) {
      expect(Number(x)).toBeGreaterThanOrEqual(QUIET);
      expect(Number(y)).toBeGreaterThanOrEqual(QUIET);
      expect(Number(x) + Number(w)).toBeLessThanOrEqual(QUIET + m.length);
      expect(m[Number(y) - QUIET]![Number(x) - QUIET]).toBe(true);
    }
    expect(qrSide(m)).toBe(m.length + 2 * QUIET);
  });
});

describe('the words on the picture', () => {
  test('carry the slogan, the offer by the published rule, and the address of the link', () => {
    const zh = cardWords('zh', 3, LINK);
    expect(zh.name).toBe('紫析');
    expect(zh.slogan).toBe('知己，悦活');
    expect(zh.slogan).toBe(APP_SLOGAN.zh);
    expect(zh.offer).toBe('扫码注册，每天免费提问 3 次');
    expect(zh.host).toBe('zixi.impf.ai');
    const en = cardWords('en', 3, 'http://localhost:5173/?invite=abcd2345');
    expect(en.slogan).toBe(APP_SLOGAN.en);
    expect(en.offer).toBe('Scan to join: 3 free questions a day');
    expect(en.host).toBe('localhost:5173');
    expect(cardWords('en', 3, 'not a link').host).toBe('zixi.impf.ai');
  });
});

describe('lines on the picture', () => {
  // ten pixels a character
  const g = { measureText: (s: string) => ({ width: s.length * 10 }) as TextMetrics };

  test('are cut between words, never wider than the line', () => {
    const lines = wrapLines(g, 'Charts · Nutrition · Everyday planning', 200);
    expect(lines.join(' ').replace(/\s+/g, ' ')).toBe('Charts · Nutrition · Everyday planning');
    for (const line of lines) expect(line.length * 10).toBeLessThanOrEqual(200);
    expect(lines.length).toBeGreaterThan(1);
  });

  test('keep a short line whole, and never begin with a closing punctuation mark', () => {
    expect(wrapLines(g, '知己，悦活', 400)).toEqual(['知己，悦活']);
    for (const line of wrapLines(g, '扫码注册，每天免费提问 3 次', 40)) expect(line).not.toMatch(/^[，。,.]/);
  });

  test('cut a word wider than the line where they must', () => {
    const lines = wrapLines(g, 'abcdefghijklmnopqrstuvwxyz', 100);
    expect(lines.join('')).toBe('abcdefghijklmnopqrstuvwxyz');
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(10);
  });
});

describe('"Save image"', () => {
  test('uses the share sheet on a phone and in the app, a download in a browser on a computer, and else shows the picture', () => {
    expect(saveWay({ inApp: false, phone: false, shareFiles: false })).toBe('download');
    expect(saveWay({ inApp: false, phone: false, shareFiles: true })).toBe('download');
    expect(saveWay({ inApp: false, phone: true, shareFiles: true })).toBe('share');
    expect(saveWay({ inApp: false, phone: true, shareFiles: false })).toBe('download');
    expect(saveWay({ inApp: true, phone: true, shareFiles: true })).toBe('share');
    // Android's web view: no file to the share sheet, and no download of a blob
    expect(saveWay({ inApp: true, phone: true, shareFiles: false })).toBe('preview');
  });
});
