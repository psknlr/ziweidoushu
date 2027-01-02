/** The old books in a text file, and a quotation as it is printed: the words untouched, with a mark where the book goes on. */
import { BOOKS, CONDITION, TAI_SUI, TIER_NAME, YEAR_SYSTEM, ZODIAC_NAME, almanacOf, glanceOf, passageOf, type NewYearFacts, type OldBook, type Passage, type ReportLang, type ZodiacView } from '@ziwei/core';

/** The title of the part, on every page and in the text file. */
export const CLASSICS_TITLE = { en: 'A Classic-Inspired New Year’s Interpretation', zh: '循典问新年' };

/** A passage that is part of a longer sentence says so: dots stand for what comes before and after it, and for nothing else. */
export function shownQuote(p: Pick<Passage, 'quote' | 'in'>): string {
  const more = p.in === 'zh' ? '……' : '…';
  const whole = /[。.！？!?]$/.test(p.quote);
  return `${p.in !== 'zh' && /^\p{Ll}/u.test(p.quote) ? more : ''}${whole ? p.quote : `${p.quote.replace(/[，；,;]$/, '')}${more}`}`;
}

export function classicsText(books: OldBook[] | undefined, lang: ReportLang, rests: (refs: string[]) => string, head?: (b: OldBook) => string): string[] {
  const zh = lang === 'zh';
  const shown = (books ?? []).flatMap((b) => { const p = passageOf(b.passage); return p ? [{ b, p }] : []; });
  return shown.length
    ? [`## ${CLASSICS_TITLE[lang]}`, ...shown.flatMap(({ b, p }) => [
        ...(head ? [`### ${head(b)}`] : []),
        `“${shownQuote(p)}”\n${BOOKS[p.book].title[lang]}${zh ? '，' : ', '}${p.chapter[lang]} (${p.url})`,
        `${zh ? '原文说的是（紫析译述）：' : 'What the text says (ZiXi’s own rendering): '}${p.plain[lang]}${p.note ? ` ${p.note[lang]}` : ''}${b.met === undefined || !CONDITION[p.id] ? '' : zh ? ` ${CONDITION[p.id]!.asks.zh}。你的盘${b.met ? '符合' : '不符合，只作对照'}。` : ` ${CONDITION[p.id]!.asks.en}. Your chart ${b.met ? 'meets this' : 'does not meet this, so read the line as a contrast'}.`}`,
        `${zh ? '今年用得上的是：' : 'What applies this year: '}${b.year}`, rests(b.refs),
        `${zh ? '放到自己身上：' : 'And for you: '}${b.you}`,
      ])]
    : [];
}

/** The zodiac card in a text file: the same words as on the page (components/newyear/Zodiac.tsx), and what kind of text it is. */
export function zodiacText(view: ZodiacView | undefined, lang: ReportLang, who?: string): string[] {
  const text = view && almanacOf(view.sign, view.year, lang);
  if (!view || !text) return [];
  const zh = lang === 'zh';
  const name = zh ? `属${ZODIAC_NAME[view.sign].zh}` : ZODIAC_NAME[view.sign].en;
  const tie = TAI_SUI[view.relations[0]!];
  return [
    `${who ? '###' : '##'} ${who ? `${who} · ` : ''}${name}${who ? '' : ` · ${TIER_NAME.folk_almanac[lang]}`}`, view.notice?.[lang] ?? '',
    ...(view.also ? [] : [`${tie.folk[lang]}${zh ? '：' : ': '}${tie.means[lang]}${zh ? '。' : '.'}`, who ? '' : text.overview, view.meets?.said[lang] ?? '']),
  ];
}

/** The year on one page, as text: a line for each tradition. */
export function pageText(facts: NewYearFacts, lang: ReportLang, who?: string, dates = true): string[] {
  const rows = glanceOf(facts, lang, { dates }).filter((r) => !who || r.system !== 'zodiac');
  if (rows.length < (who ? 1 : 2)) return [];
  const zh = lang === 'zh';
  return [`${who ? `### ${who} · ` : '## '}${zh ? '一页看全年' : 'The year on one page'}`, rows.map((r) => `- **${YEAR_SYSTEM[r.system][lang]}**${zh ? '：' : ': '}${r.says}${who ? '' : zh ? `（${r.span}）` : ` (${r.span})`}`).join('\n')];
}
