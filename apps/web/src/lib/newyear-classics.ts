/** The old books in a text file, and a quotation as it is printed: the words untouched, with a mark where the book goes on. */
import { BOOKS, passageOf, type OldBook, type Passage, type ReportLang } from '@ziwei/core';

/** The title of the part, on every page and in the text file. */
export const CLASSICS_TITLE = { en: 'A Classic-Inspired New Year’s Interpretation', zh: '古籍新年解读' };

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
        `${zh ? '原文说的是（紫析译述）：' : 'What the text says (ZiXi’s own rendering): '}${p.plain[lang]}${p.note ? ` ${p.note[lang]}` : ''}`,
        `${zh ? '今年用得上的是：' : 'What applies this year: '}${b.year}`, rests(b.refs),
        `${zh ? '放到自己身上：' : 'And for you: '}${b.you}`,
      ])]
    : [];
}
