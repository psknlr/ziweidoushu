/**
 * What may stand on a picture that travels, and what never does; where the picture goes from the page; and the parts of
 * the sheet that lead to it. (The pictures themselves are drawn with a canvas: looked at, and their codes read back, by hand.)
 */
import { readFileSync, readdirSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { PASSAGES, passageOf, type GroupReport, type NewYearReport } from '@ziwei/core';
import { SAMPLE_BIRTH, SAMPLE_NAME, SAMPLE_REPORT, sampleFacts } from '../src/components/newyear/sample.js';
import { SAMPLE_COUPLE_REPORT, SAMPLE_GROUP_REPORT, SAMPLE_NAMES, sampleCoupleFacts, sampleGroupFacts } from '../src/components/newyear/group-sample.js';
import { GroupScroll, YearScroll } from '../src/components/newyear/Scroll.js';
import { ShareHost } from '../src/components/newyear/Share.js';
import { ShareForm } from '../src/components/newyear/SharePicture.js';
import { S } from '../src/components/newyear/share-words.js';
import { shownQuote } from '../src/lib/newyear-classics.js';
import { SHARE_HOST, SHARE_LINK, groupLinesOf, linesOf, pictureWords, signLines, toldAgain, whoLine, type ShareSource } from '../src/lib/share-lines.js';
import { clausesOf, groundOf, PICTURE_SIZES } from '../src/lib/share-picture.js';
import { shareWay } from '../src/lib/share-make.js';

const LANGS = ['en', 'zh'] as const;
const withTitle = (lang: 'en' | 'zh', title: string, actions: string[] = []): NewYearReport => ({ ...SAMPLE_REPORT[lang], title, actions: actions.map((t) => ({ title: t, detail: 'x' })) });
const ids = (r: NewYearReport, lang: 'en' | 'zh', told?: string) => linesOf(r, sampleFacts(), lang, told).map((l) => l.id);

describe('the lines that may be a picture', () => {
  test('each is in the reading or in the library, word for word', () => {
    for (const lang of LANGS) {
      const r = SAMPLE_REPORT[lang];
      const lines = linesOf(r, sampleFacts(), lang, '');
      expect(new Set(lines.map((l) => l.kind))).toEqual(new Set(['title', 'old', 'sign', 'try']));
      for (const l of lines) {
        if (l.kind === 'title') expect(l.words.line).toBe(r.title);
        else if (l.kind === 'sign') expect(l).toEqual(signLines(sampleFacts().zodiac!.sign, lang)[0]);
        else if (l.kind === 'try') expect(r.actions.map((a) => a.title)).toContain(l.words.line);
        else {
          const p = passageOf(l.id.slice(4))!;
          expect(r.classics!.map((c) => c.passage)).toContain(p.id);
          // the book's own words are on the picture, as the page prints them; only an English book in a Chinese picture is there in
          // ZiXi's rendering alone, which the last line of the picture says
          if (p.in === 'zh' || lang === 'en') expect([l.words.line, l.words.beside]).toContain(shownQuote(p));
          else expect(l.words.line).toBe(p.plain.zh);
          expect(l.words.source).toContain(p.chapter[lang]);
        }
      }
    }
  });

  test('love, health and the body are never on one, nor a day or an age', () => {
    for (const t of ['Look back with your partner', 'Sleep first, then answer', 'A year to fall in love', 'At 33, begin again', 'Begin on May 16', 'See a doctor once', 'Clear your debts']) expect(ids(withTitle('en', t, [t]), 'en', '').filter((i) => !/^(?:old|sign):/.test(i))).toEqual([]);
    for (const t of ['和伴侣一起回看', '先睡够，再答应', '今年好好恋爱', '三十三岁，重新开始', '五月十六日起重新安排', '把身体放在前面', '先还清债']) expect(ids(withTitle('zh', t, [t]), 'zh', '').filter((i) => !/^(?:old|sign):/.test(i))).toEqual([]);
    expect(ids(SAMPLE_REPORT.en, 'en', '')).not.toContain('try:2'); // the sample's own: "Look back with your partner"
    expect(ids(SAMPLE_REPORT.zh, 'zh', '')).not.toContain('try:2');
  });

  test('a line too long to be read at a glance is not offered, rather than cut', () => {
    expect(ids(withTitle('en', 'word '.repeat(30).trim()), 'en', '')).not.toContain('title');
    expect(ids(withTitle('zh', '把'.repeat(27)), 'zh', '')).not.toContain('title');
    expect(ids(withTitle('zh', '把'.repeat(26)), 'zh', '')).toContain('title');
  });

  test('a line that says again what the person told is looked at first, and does not open the step', () => {
    const told = 'I may lead a project, and I want my weekends back.';
    const lines = linesOf(SAMPLE_REPORT.en, sampleFacts(), 'en', told);
    expect(lines.find((l) => l.id === 'title')!.look).toBe('told');
    expect(lines[0]!.look).toBeUndefined();
    expect(toldAgain('把会的教给别人，把周末留给自己', '我想把周末找回来')).toBe(true);
    expect(toldAgain('把会的教给别人，把周末留给自己', '我在考虑换一座城市')).toBe(false);
    // not known on this device what was told: every line written for them is looked at first
    expect(linesOf(SAMPLE_REPORT.en, sampleFacts(), 'en', undefined).filter((l) => l.kind === 'title' || l.kind === 'try').every((l) => l.look === 'unknown')).toBe(true);
    expect(linesOf(SAMPLE_REPORT.en, sampleFacts(), 'en', '')[0]!.id).toBe('title');
  });

  test('nothing from the report of someone under eighteen', () => {
    for (const lang of LANGS) expect(linesOf(SAMPLE_REPORT[lang], { ...sampleFacts(), minor: true }, lang, '')).toEqual([]);
  });

  test('in a group a name needs the tick of the person it belongs to, and there is none where someone is under eighteen', () => {
    const report: GroupReport = { ...SAMPLE_GROUP_REPORT.en, title: '{A} starts, {B} keeps the pace' };
    const facts = sampleGroupFacts();
    const title = (agreed: ('A' | 'B')[], f = facts) => groupLinesOf(report, f, 'en', SAMPLE_NAMES.en, agreed).find((l) => l.id === 'title')?.words.line;
    expect(title([])).toBeUndefined();
    expect(title(['A'])).toBeUndefined();
    expect(title(['A', 'B'])).toBe(`${SAMPLE_NAMES.en.A} starts, ${SAMPLE_NAMES.en.B} keeps the pace`);
    const young = { ...facts, members: facts.members.map((m, i) => ({ ...m, minor: i === 1 })) };
    expect(title(['A', 'B'], young)).toBeUndefined();
    for (const lang of LANGS) {
      for (const [r, f] of [[SAMPLE_GROUP_REPORT, facts], [SAMPLE_COUPLE_REPORT, sampleCoupleFacts()]] as const) {
        const lines = groupLinesOf(r[lang], f, lang, SAMPLE_NAMES[lang], []);
        expect(lines.length).toBeGreaterThan(2);
        const all = JSON.stringify(lines.map((l) => pictureWords(l, lang, { code: true, host: SHARE_HOST })));
        for (const n of Object.values(SAMPLE_NAMES[lang])) expect(all).not.toContain(n);
        expect(all).not.toMatch(/\{[A-F]\}/);
      }
    }
  });

  test('a passage offered stands alone: no term of a chart in it', () => {
    for (const lang of LANGS) {
      for (const p of PASSAGES) {
        const facts = sampleFacts();
        const l = linesOf({ ...SAMPLE_REPORT[lang], title: '', actions: [], classics: [{ key: 'q1', passage: p.id, refs: [], year: '', you: '' }] }, facts, lang, '').find((x) => x.kind === 'old');
        if (!l) continue;
        const said = `${l.words.line} ${l.words.besideIs === 'rendering' ? l.words.beside : ''}`;
        expect(said, p.id).not.toMatch(/Under Ji|Ding (?:Fire|-)|Day Master|palace|Officer|化忌|丁火|官禄|命宫|七杀|纳音/);
        expect(said, p.id).not.toMatch(/disaster|\bdeath|\bdie\b|ill-fated|灾|死|刑/);
      }
    }
  });
});

describe('the words of a picture', () => {
  test('no birth detail, no name unless it was typed, and the address of the front page only', () => {
    for (const lang of LANGS) {
      const lines = linesOf(SAMPLE_REPORT[lang], sampleFacts(), lang, '');
      const all = JSON.stringify(lines.map((l) => pictureWords(l, lang, { code: true, host: SHARE_HOST })));
      for (const secret of [String(SAMPLE_BIRTH.year), '1994', '9-16', '04:30', '4:30', SAMPLE_BIRTH.city!, 'Shanghai', `写给${SAMPLE_NAME.zh}`, 'For Lin']) expect(all).not.toContain(secret);
      expect(pictureWords(lines[0]!, lang, { code: true, host: SHARE_HOST, who: whoLine(['Mei'], lang) }).who).toMatch(/Mei/);
      const bare = pictureWords(lines[0]!, lang, { code: false, host: SHARE_HOST });
      expect(bare.host ?? bare.invite).toBeUndefined();
    }
    expect(SHARE_LINK).toBe('https://zixi.impf.ai/?view=newyear');
    expect(SHARE_LINK).not.toMatch(/invite|report|id=/);
  });
  test('it says what kind of text it is, and a sample says that it is one', () => {
    const [t] = linesOf(SAMPLE_REPORT.en, sampleFacts(), 'en', '');
    expect(pictureWords(t!, 'en', { code: true, host: SHARE_HOST }).fine).toContain('AI-generated');
    expect(pictureWords(t!, 'en', { code: true, host: SHARE_HOST, sample: true }).fine).toContain('invented');
  });
  test('names in a row', () => {
    expect(whoLine([' ', ''], 'en')).toBe('');
    expect(whoLine(['Mei', 'An', 'Bo'], 'en')).toBe('For Mei, An and Bo');
    expect(whoLine(['安宁', '阿博'], 'zh')).toBe('写给安宁、阿博');
  });
  test('the step asks for nothing, hurries no one and promises nothing', () => {
    const said = Object.values(S).flatMap((t) => [t.en, t.zh]).join('\n');
    expect(said).not.toMatch(/reward|credit|earn|free|lucky|hurry|now or never|must|don['’]t miss|!|奖励|次数|赠送|免费|好运|转发后|赶快|必须|必转|！/i);
  });
  test('clauses keep their punctuation, and nothing of the line is lost', () => {
    for (const [t, lang] of [['久困而遇通，未必通；久通而运困，未必困。', 'zh'], ['Teach what you know. Keep your weekends.', 'en'], ['说“现在不谈”，要带上日子', 'zh'], ['旺而不烈，衰而不穷……', 'zh'], ['No full stop at all', 'en']] as const) expect(clausesOf(t, lang).join('').replace(/\s/g, '')).toBe(t.replace(/\s/g, ''));
  });
});

describe('where a picture goes', () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1';
  const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/142.0.0.0 Safari/537.36';
  test('the share sheet on a phone that has one, a download on a computer, and a picture to hold inside WeChat', () => {
    expect(shareWay({ ua: IPHONE, inApp: false, shareFiles: true })).toBe('sheet');
    expect(shareWay({ ua: IPHONE, inApp: false, shareFiles: false })).toBe('download');
    expect(shareWay({ ua: MAC, inApp: false, shareFiles: true })).toBe('download');
    expect(shareWay({ ua: `${IPHONE} MicroMessenger/8.0.50`, inApp: false, shareFiles: true })).toBe('hold');
    expect(shareWay({ ua: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36', inApp: true, shareFiles: false })).toBe('screenshot');
    expect(shareWay({ ua: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36', inApp: true, shareFiles: true })).toBe('sheet');
  });
});

describe('the sheet', () => {
  const source = (lang: 'en' | 'zh'): ShareSource => ({ lang, lines: () => linesOf(SAMPLE_REPORT[lang], sampleFacts(), lang, '') });
  test('opens with the year at a glance and a list whose every link leads somewhere', () => {
    for (const lang of LANGS) {
      const sheets = [
        renderToStaticMarkup(createElement(YearScroll, { lang, look: 'bamboo', name: 'Lin', report: SAMPLE_REPORT[lang], facts: sampleFacts(), focus: 'career', basis: false, now: 5 })),
        renderToStaticMarkup(createElement(GroupScroll, { lang, look: 'parchment', report: SAMPLE_GROUP_REPORT[lang], facts: sampleGroupFacts(), names: SAMPLE_NAMES[lang], basis: false })),
        renderToStaticMarkup(createElement(GroupScroll, { lang, look: 'parchment', report: SAMPLE_COUPLE_REPORT[lang], facts: sampleCoupleFacts(), names: SAMPLE_NAMES[lang], basis: false })),
      ];
      for (const html of sheets) {
        const links = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]!);
        expect(links.length).toBeGreaterThan(6);
        for (const id of links) expect(html.split(`id="${id}"`).length, id).toBe(2);
        // every part is in the list
        for (const m of html.matchAll(/class="sc-part sc-stop" id="([^"]+)"/g)) expect(links).toContain(m[1]);
        expect(html).not.toContain('data-page-only=""><button'); // no share step was given: no button for one
      }
      expect(sheets[0]).toContain('id="sc-month"');
      expect(sheets[1]).not.toContain('id="sc-month"');
    }
  });
  test('a button stands beside the lines that may be shared, and beside no other', () => {
    for (const lang of LANGS) {
      const src = source(lang);
      const html = renderToStaticMarkup(createElement(ShareHost, { source: src, look: 'bamboo', children: createElement(YearScroll, { lang, look: 'bamboo', name: 'Lin', report: SAMPLE_REPORT[lang], facts: sampleFacts(), focus: 'career', basis: false }) }));
      expect(html.split(S.spot[lang]).length - 1).toBe(src.lines([]).length);
    }
  });
  test('the step shows what is on the picture and holds back a line that was not looked at', () => {
    const nothing = () => undefined;
    for (const lang of LANGS) {
      const lines = groupLinesOf(SAMPLE_GROUP_REPORT[lang], sampleGroupFacts(), lang, SAMPLE_NAMES[lang], []);
      const line = lines.find((l) => l.kind === 'title')!;
      const html = renderToStaticMarkup(createElement(ShareForm, { source: { lang, lines: () => lines, members: [{ key: 'A', name: 'Anning' }] }, lines, line, onLine: nothing, look: 'bamboo', onLook: nothing, size: 'portrait', onSize: nothing, name: '', onName: nothing, agreed: [], onAgreed: nothing, code: true, onCode: nothing, seen: false, onSeen: nothing }));
      expect(html).toContain(S.unknownUs[lang]);
      expect(html).toContain(S.namesNote[lang]);
    }
  });
});

describe('the files', () => {
  const at = (p: string) => new URL(`../public/${p}`, import.meta.url);
  test('every ground there is a name for is there, and every piece of a typeface its stylesheet names', () => {
    const there = readdirSync(at('share/'));
    for (const look of ['parchment', 'bamboo'] as const) for (const size of PICTURE_SIZES) for (const lang of LANGS) expect(there).toContain(groundOf(look, size, lang));
    const css = readFileSync(new URL('../src/components/newyear/share-fonts.css', import.meta.url), 'utf-8');
    const named = [...css.matchAll(/url\('\/share\/fonts\/([^']+)'\)/g)].map((m) => m[1]!);
    expect(named.sort()).toEqual(readdirSync(at('share/fonts/')).filter((f) => f.endsWith('.woff2')).sort());
    for (const licence of ['LXGW-WenKai-OFL.txt', 'IM-FELL-English-OFL.txt']) expect(readFileSync(at(`share/fonts/${licence}`), 'utf-8')).toContain('SIL OPEN FONT LICENSE');
  });
  test('a pasted link has a picture, a title and a few words, with nobody in them', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf-8');
    const meta = (p: string) => new RegExp(`<meta (?:property|name)="${p}" content="([^"]*)"`).exec(html)?.[1] ?? '';
    expect(meta('og:image')).toBe('https://zixi.impf.ai/share/link.jpg');
    const jpg = readFileSync(at('share/link.jpg'));
    expect(jpg.length).toBeLessThan(300_000); // WhatsApp shows no picture beyond that
    expect([meta('og:image:width'), meta('og:image:height')]).toEqual(['1200', '630']);
    for (const p of ['og:title', 'og:description', 'og:url', 'twitter:card']) expect(meta(p)).not.toBe('');
  });
});
