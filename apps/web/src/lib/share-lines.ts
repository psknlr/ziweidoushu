/**
 * Which lines of a New Year reading may stand on a picture that travels (lib/share-picture.ts draws it).
 *
 * A picture is copied, cropped and read by people its maker never meets, so this is narrow on purpose:
 *  - only four kinds of line: the title, a passage of an old book that was chosen for the reading, one thing to try, and the
 *    annual overview of a zodiac sign, which is the same for everyone of that sign;
 *  - a saying: short, two sentences at the most. A script or a list of steps is no quotation: it is shown as a list and can be copied as one
 *    (components/newyear/Zodiac.tsx: Script);
 *  - each exactly as the checked reading or the library has it, never shortened or reworded. One that is too long to be
 *    read at a glance is not offered;
 *  - never love or health, and no figure but the year: a day or an age can give away a birthday;
 *  - a title or a thing to try was written with what the person told ZiXi in mind. One that shares a word with that, or
 *    where this device no longer knows what was told, is offered only after its reader says it may be seen (`look`);
 *  - nothing at all from the report of someone under eighteen, and no name in a group that has one in it;
 *  - in a group, a line that names someone is offered only once each person in it is ticked as having agreed.
 */
import { ALMANAC_YEAR, BOOKS, DAY_2027, ROMANCE, TAI_SUI, TEN_GOD_NAME, TIER_NAME, YEAR_SYSTEM, ZODIAC_NAME, almanacOf, dayName, namesPut, passageOf, relationsOf, sentencesOf, tenGodOf, type Bi, type GroupFacts, type GroupReport, type MemberKey, type NewYearFacts, type NewYearReport, type OldBook, type ReportLang, type StemKey, type ZodiacView } from '@ziwei/core';
import type { PictureWords } from './share-picture.js';
import { CLASSICS_TITLE, shownQuote } from './newyear-classics.js';

export type LineKind = 'title' | 'old' | 'try' | 'sign';
export interface ShareLine {
  id: string;
  kind: LineKind;
  words: Pick<PictureWords, 'kicker' | 'line' | 'phrased' | 'beside' | 'besideIs' | 'source'>;
  /** written for the reader: to be looked at before it is shown to others. 'told': it shares a word with what they wrote */
  look?: 'told' | 'unknown';
}

/**
 * The passages that say something to a stranger who knows no chart, the more personal first. Not here: methods of counting,
 * lines that need a term explained, and lines on money, strife or harm. A rendering is given where the library's own leans
 * on the page around it ("Under Ji, …"): it says what the original says and no more, and the picture calls it ZiXi's.
 */
const ALONE: Record<string, Bi | null> = {
  'zw.ji': { en: 'In what you do, aim for only seven parts in ten.', zh: '做事只求七分。' },
  'bz.turn': null,
  'bz.boat': { en: 'Luck is like a boat, and what we are born with is like the water: how much the boat can do depends on how wide and how deep the water is.', zh: '运好比船，天生的底子好比水；水有多宽多深，船才使得出多少力。' },
  'zw.tianxiangMaj': null,
  'zw.tiantongMaj': { en: 'Modest towards others, and gentle by nature.', zh: '为人谦逊，性情温和。' },
  'bz.time': null,
  'bz.liuHe': { en: 'To combine is to be in harmony: yin and yang agree, and of themselves they come together.', zh: '合就是和：阴阳相和，气自然合在一起。' },
  'bz.ding': { en: 'Strong, yet it does not blaze; weak, yet it does not go out.', zh: '旺的时候不猛烈，弱的时候也不断绝。' },
  'bz.dingwei': { en: 'This is the rain and dew from above, on which everything that grows depends.', zh: '这是天上的雨露，万物生长，都要靠它。' },
  'bz.stemHe': { en: 'To combine has the sense of harmony.', zh: '合，就是和谐的意思。' },
  'as.jupiter': null, 'as.mercury': null, 'as.venus': null, 'as.sun': null, 'as.moon': null,
  'zw.limit': null, 'all.method': null, 'as.limit': null,
  'bz.both': { en: 'A strong phase is called good and may not be; a weak one is called bad and may not be.', zh: '旺未必好，衰未必坏。' },
};
const RANK = Object.keys(ALONE);

/** Love, the body and what goes with them, in the wider words a picture is held to. */
const PRIVATE: Record<ReportLang, RegExp> = {
  en: new RegExp(`${ROMANCE.en.source}|\\b(?:love[sd]?|loving|spouse|husband|wife|girlfriend|boyfriend|ex|divorc\\w*|break ?up|date night|couple|kiss\\w*|health\\w*|ill(?:ness)?|sick\\w*|doctor|hospital|medic\\w*|therap\\w*|pain\\w*|sleep\\w*|insomnia|tired\\w*|exhaust\\w*|burn ?out|stress\\w*|anxi\\w*|depress\\w*|body|weight|diet\\w*|eat(?:ing)?|drink\\w*|alcohol|smok\\w*|exercise|pregnan\\w*|baby|fertil\\w*|death|dying|die[sd]?|debts?|salary|lawsuit|court)\\b`, 'i'),
  zh: new RegExp(`${ROMANCE.zh.source}|爱人|恋|情人|前任|分手|离婚|复合|老公|老婆|丈夫|妻子|相亲|脱单|健康|身体|生病|病|医|药|疼|痛|睡|失眠|熬夜|疲|累|焦虑|抑郁|压力|体重|减肥|饮食|吃|喝酒|抽烟|运动|怀孕|备孕|生育|孩子|宝宝|死|去世|债|工资|薪|官司|起诉`),
};
const LONGEST: Record<ReportLang, number> = { en: 96, zh: 26 };
/** A saying: one sentence, or two short ones that answer each other; never a list or a script. */
export const aSaying = (t: string): boolean => sentencesOf(t).filter((s) => s.trim()).length <= 2 && !/\n|^\s*(?:[-•*]\s|\d+[.)、])/.test(t);
const plainLine = (t: string, lang: ReportLang): boolean => !!t.trim() && aSaying(t) && [...t].length <= LONGEST[lang] && !PRIVATE[lang].test(t) && !/\d/.test(t.replace(/2027/g, '')) && !/[零一二三四五六七八九十廿]+\s*(?:岁|月|日|号)/.test(t) && !/\b(?:January|February|March|April|May \w*\d|June|July|August|September|October|November|December)\b/.test(t) && !/https?:|www\.|@/.test(t);

const COMMON = {
  en: new Set('about after again also always another because been before being both came come could does doing done down each even ever every first from getting give going good have having here into just keep know last less like little long made make many more most much need never next only other ours over really same should since some something start still such take than that their them then there these they thing things think this those through time told very want wants well went were what when where which while will with work would year years your yours'.split(' ')),
  zh: new Set('一个 自己 这个 那个 今年 明年 去年 我们 你们 他们 什么 怎么 可以 可能 因为 所以 但是 如果 就是 不是 没有 还是 已经 现在 时候 事情 一件 一下 一点 一些 一起 这样 那样 希望 觉得 想要 知道 开始 需要 应该 新年 一年 东西 别人 大家 有点 比较 以后 以前 之前 之后'.split(' ')),
};
const stem = (w: string): string => w.toLowerCase().replace(/[’']s$/, '').replace(/(?:ing|ed|es|s)$/, '');
function wordsIn(t: string, lang: ReportLang): Set<string> {
  if (lang === 'en') return new Set((t.match(/[A-Za-z’']{4,}/g) ?? []).filter((w) => !COMMON.en.has(w.toLowerCase())).map(stem).filter((w) => w.length > 2));
  const all = typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter('zh', { granularity: 'word' }).segment(t)].map((s) => s.segment) : (t.match(/[\u3400-\u9fff]{2}/g) ?? []);
  return new Set(all.filter((w) => w.length > 1 && /[\u3400-\u9fff]/.test(w) && !COMMON.zh.has(w)));
}
/** Whether a line says again something that the person told: one word of theirs is enough, in either language. */
export function toldAgain(line: string, told: string): boolean {
  return (['en', 'zh'] as const).some((lang) => { const theirs = wordsIn(told, lang); return [...wordsIn(line, lang)].some((w) => theirs.has(w)); });
}

const KICKER = {
  title: { en: '2027 · Year of Ding-Wei · My line for the year', zh: '二〇二七 · 丁未年 · 我的一句话' },
  ours: { en: '2027 · Year of Ding-Wei · Our line for the year', zh: '二〇二七 · 丁未年 · 我们的一句话' },
  try: { en: '2027 · One thing I’d like to try', zh: '二〇二七 · 这一年，想试一件事' },
  agree: { en: '2027 · One thing we’d like to agree on', zh: '二〇二七 · 这一年，先说定一件事' },
} as const;

function oldLines(books: OldBook[] | undefined, lang: ReportLang): ShareLine[] {
  const seen = new Set<string>();
  return (books ?? [])
    .filter((b) => b.passage in ALONE && !seen.has(b.passage) && seen.add(b.passage))
    .sort((a, b) => RANK.indexOf(a.passage) - RANK.indexOf(b.passage))
    .flatMap((b): ShareLine[] => {
      const p = passageOf(b.passage);
      const plain = (ALONE[b.passage] ?? p?.plain)?.[lang];
      if (!p || !plain || PRIVATE[lang].test(plain)) return [];
      const source = `${BOOKS[p.book].title[lang]}\n${p.chapter[lang]}`;
      const quote = shownQuote(p);
      const own = p.in === lang;
      // the passage in its own words where the reader has the language, and ZiXi's rendering where not. Chinese stands beside
      // an English rendering to be looked at; a long English or Latin sentence does not help a reader of Chinese
      const words = own
        ? { line: quote, ...(lang === 'zh' ? { beside: plain, besideIs: 'rendering' as const } : {}) }
        : { line: plain, ...(p.in === 'zh' ? { beside: quote, besideIs: 'original' as const } : {}) };
      if ([...words.line].length > (lang === 'zh' ? 40 : 170)) return [];
      return [{ id: `old:${b.passage}`, kind: 'old', words: { kicker: CLASSICS_TITLE[lang], ...words, source } }];
    });
}

/**
 * The annual overview of a sign as a picture: the sign and the year over it, its one sentence, what almanacs call the tie
 * and what that is taken for here. Nothing on it is of a person: it says the same to everyone of that sign.
 */
export function signLines(sign: ZodiacView['sign'], lang: ReportLang): ShareLine[] {
  const text = almanacOf(sign, ALMANAC_YEAR, lang);
  const tie = TAI_SUI[relationsOf(sign, 'weiEarthly')[0]!];
  if (!text || !aSaying(text.line)) return [];
  return [{ id: `sign:${sign}`, kind: 'sign', words: {
    kicker: lang === 'zh' ? `二〇二七 · 丁未年 · 属${ZODIAC_NAME[sign].zh}总览` : `2027 · Year of Ding-Wei · The ${ZODIAC_NAME[sign].en}, an annual overview`,
    line: text.line, phrased: true, beside: `${tie.folk[lang]}${lang === 'zh' ? '：' : ': '}${tie.means[lang]}`, besideIs: 'rendering', source: TIER_NAME.folk_almanac[lang],
  } }];
}

/** The same for a day master, from the general reading: its one sentence, and what the year's stem is to it. */
export function yearLines(day: StemKey | undefined, lang: ReportLang): ShareLine[] {
  const text = day && DAY_2027[day][lang];
  if (!day || !text || !aSaying(text.line)) return [];
  const god = TEN_GOD_NAME[tenGodOf(day, 'dingHeavenly')][lang];
  return [{ id: 'title', kind: 'sign', words: {
    kicker: lang === 'zh' ? `二〇二七 · 丁未年 · ${dayName(day).zh}日主` : `2027 · Year of Ding-Wei · ${dayName(day).en} day master`,
    line: text.line, phrased: true, beside: lang === 'zh' ? `流年天干丁，对${dayName(day).zh}是${god}` : `The year’s stem, Ding, is the ${god} to ${dayName(day).en}`, besideIs: 'rendering', source: YEAR_SYSTEM.bazi[lang],
  } }];
}

const own = (line: string, told: string | undefined): Pick<ShareLine, 'look'> => (told === undefined ? { look: 'unknown' } : told.trim() && toldAgain(line, told) ? { look: 'told' } : {});

/** The lines of one person's report, the one to open with first. `told`: what they wrote about their life; undefined: not known here. */
export function linesOf(report: NewYearReport, facts: NewYearFacts, lang: ReportLang, told: string | undefined): ShareLine[] {
  if (facts.minor) return [];
  // a line that the chart does not confirm stays with its reader
  const unsure = new Set((report.unsure ?? []).map((u) => u.path));
  const title: ShareLine[] = plainLine(report.title, lang) && !unsure.has('title') ? [{ id: 'title', kind: 'title', words: { kicker: KICKER.title[lang], line: report.title }, ...own(report.title, told) }] : [];
  const tries = report.actions.flatMap((a, i): ShareLine[] => (plainLine(a.title, lang) && !unsure.has(`actions.${i}.title`) ? [{ id: `try:${i}`, kind: 'try', words: { kicker: KICKER.try[lang], line: a.title }, ...own(a.title, told) }] : []));
  const sign = facts.zodiac && !facts.zodiac.also ? signLines(facts.zodiac.sign, lang) : [];
  return ordered([...title, ...oldLines(report.classics, lang), ...sign, ...tries]);
}

/** The lines of a group's reading. `agreed`: whose names may be shown. */
export function groupLinesOf(report: GroupReport, facts: GroupFacts, lang: ReportLang, names: Partial<Record<MemberKey, string>>, agreed: readonly MemberKey[]): ShareLine[] {
  const open = groupHasMinor(facts) ? [] : agreed;
  const named = (t: string): boolean => [...t.matchAll(/\{([A-F])\}/g)].every((m) => open.includes(m[1] as MemberKey) && !!names[m[1] as MemberKey]?.trim());
  const line = (id: string, kind: LineKind, kicker: string, raw: string): ShareLine[] => (named(raw) && plainLine(namesPut(raw, names), lang) ? [{ id, kind, words: { kicker, line: namesPut(raw, names) }, look: 'unknown' }] : []);
  return ordered([...line('title', 'title', KICKER.ours[lang], report.title), ...oldLines(report.classics, lang), ...report.agreements.flatMap((a, i) => line(`try:${i}`, 'try', KICKER.agree[lang], a.title))]);
}
export const groupHasMinor = (facts: GroupFacts): boolean => facts.members.some((m) => m.minor);

/** A line that needs no second look comes first: the title where it is one, else the old book. */
function ordered(lines: ShareLine[]): ShareLine[] {
  return [...lines].sort((a, b) => Number(!!a.look) - Number(!!b.look));
}

/** Names as a picture shows them. */
export const whoLine = (names: string[], lang: ReportLang): string => {
  const all = names.map((n) => n.trim()).filter(Boolean);
  return !all.length ? '' : lang === 'zh' ? `写给${all.join('、')}` : `For ${all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}` : all[0]}`;
};

/** All the words of a picture. Without the code there is no address on it either: some places take both for an advertisement. */
export function pictureWords(line: ShareLine, lang: ReportLang, { who = '', code, host, sample = false }: { who?: string; code: boolean; host: string; /** an invented person's: the picture says so */ sample?: boolean }): PictureWords {
  const zh = lang === 'zh';
  return {
    ...line.words,
    ...(who ? { who } : {}),
    ...(code ? { invite: zh ? '扫码，读读你的 2027' : 'Read your own 2027', host } : {}),
    fine: sample ? (zh ? '示例，人物为虚构 · 仅供文化探索与自我思考' : 'A sample, written for an invented person') : line.kind === 'sign' && line.id === 'title' ? (zh ? '八字通行读法，文字为紫析所写 · 仅供文化探索' : 'A general BaZi reading in ZiXi’s words · for reflection') : line.kind === 'sign' ? (zh ? '民间历书说法，文字为紫析所写 · 仅供文化探索' : 'A folk almanac convention in ZiXi’s words · for reflection') : line.kind === 'old' ? (zh ? '紫析译述 · 仅供文化探索与自我思考' : 'ZiXi’s own rendering · for reflection, not prediction') : (zh ? '内容由 AI 生成 · 仅供文化探索与自我思考' : 'AI-generated · for reflection, not prediction'),
  };
}

/** Where the code leads: the New Year page, for anyone. No report has an address, and no invitation is in it. */
export const SHARE_LINK = 'https://zixi.impf.ai/?view=newyear';
export const SHARE_HOST = 'zixi.impf.ai';

/** What a page hands to its share buttons: the lines there are, and who could be named. */
export interface ShareSource {
  lang: ReportLang;
  lines: (agreed: MemberKey[]) => ShareLine[];
  /** the people of a group; absent: one person's report */
  members?: { key: MemberKey; name: string }[];
  /** someone under eighteen is in the group: no names at all */
  noNames?: boolean;
  sample?: boolean;
}
