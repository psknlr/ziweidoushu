/**
 * What the old books say, as every look of a New Year text shows it: the passage itself from the checked library
 * (@ziwei/core newyear/classics.ts), then three things kept apart, each under its own name: what the text says, what
 * applies this year, and what it could mean for the reader. And the list of the books, each with a place to read it.
 */
import { BOOKS, CONDITION, SOURCES, TIER_NAME, SOURCE_GROUP, passageOf, type NewYearFact, type OldBook, type Passage, type ReportLang, type SourceGroup } from '@ziwei/core';
import type { ReactNode } from 'react';
import { shownQuote } from '../../lib/newyear-classics.js';
import { ShareSpot } from './Share.js';
import { T } from './words.js';

const TONGUE: Record<Passage['in'], string> = { zh: 'zh-CN', en: 'en', la: 'la', el: 'el' };

/** One passage and its three layers. `head`: whose it is, in a group. */
function OldPassage({ book, lang, head, say, rests }: { book: OldBook; lang: ReportLang; head?: string | undefined; say: (t: string) => string; rests: (refs: string[]) => ReactNode }) {
  const p = passageOf(book.passage);
  if (!p) return null;
  const from = BOOKS[p.book];
  const note = p.note?.[lang];
  const asks = book.met === undefined ? undefined : CONDITION[p.id]?.asks[lang];
  return (
    <section className="sc-old">
      {head && <h3>{head}</h3>}
      <figure>
        <blockquote className="sc-quote" lang={TONGUE[p.in]}>{shownQuote(p)}</blockquote>
        <figcaption>
          <small className="sc-tier">{TIER_NAME.classical_canon[lang]}</small><cite>{from.title[lang]}</cite>{lang === 'zh' ? '，' : ', '}{p.chapter[lang]}
          <small>{from.by[lang]}{lang === 'zh' ? '。' : '. '}<a className="sc-from" href={p.url} target="_blank" rel="noopener noreferrer">{T.classicsSeen[lang]}{from.copy[lang]}</a></small>
        </figcaption>
      </figure>
      <ShareSpot id={`old:${book.passage}`} />
      <dl>
        <div><dt>{T.classicsSays[lang]}</dt><dd>{p.plain[lang]}{note && <small>{note}</small>}{asks && <small className={book.met ? 'sc-met' : 'sc-unmet'}>{asks}{lang === 'zh' ? '。' : '. '}{T[book.met ? 'classicsMet' : 'classicsUnmet'][lang]}</small>}</dd></div>
        <div><dt>{T.classicsYear[lang]}</dt><dd>{say(book.year)}{rests(book.refs)}</dd></div>
        <div><dt>{T[head ? 'classicsThem' : 'classicsYou'][lang]}</dt><dd>{say(book.you)}</dd></div>
      </dl>
    </section>
  );
}

/** How many stand open. The rest are one press away on the page, and open in whatever is saved or printed (lib/keepsake.ts). */
const SHOWN = 3;

export function OldPassages({ books, lang, head, say = (t) => t, rests = () => null }: { books: OldBook[]; lang: ReportLang; head?: (b: OldBook) => string; say?: (t: string) => string; rests?: (refs: string[], facts?: NewYearFact[]) => ReactNode }) {
  const one = (b: OldBook) => <OldPassage key={b.key} book={b} lang={lang} head={head?.(b)} say={say} rests={rests} />;
  const more = books.length > SHOWN + 1 ? books.slice(SHOWN) : [];
  return (
    <>
      {books.slice(0, books.length - more.length).map(one)}
      {more.length > 0 && <details className="sc-more"><summary>{lang === 'zh' ? `再看 ${more.length} 段` : `Read ${more.length} more passages`}</summary>{more.map(one)}</details>}
    </>
  );
}

/** The books themselves: which are quoted, which are only listed and why, and where each can be read. */
export function SourceList({ lang }: { lang: ReportLang }) {
  const quoted = SOURCES.filter((s) => s.book).length;
  return (
    <details className="ny-sources" lang={lang === 'zh' ? 'zh-CN' : 'en'}>
      <summary>{T.sourcesTitle[lang]}</summary>
      <p className="ny-fine">{lang === 'zh' ? `共 ${SOURCES.length} 种，其中 ${quoted} 种有选段用在解读里。` : `${SOURCES.length} books; passages from ${quoted} of them are used in readings.`}{lang === 'zh' ? '' : ' '}{T.sourcesNote[lang]}</p>
      {(['chinese', 'western', 'custom'] as SourceGroup[]).map((g) => (
        <section key={g}>
          <h4>{SOURCE_GROUP[g][lang]}</h4>
          <ul>
            {SOURCES.filter((s) => s.group === g).map((s) => (
              <li key={s.n}>
                <b>{s.title[lang]}</b> <span className={s.book ? 'ny-used on' : 'ny-used'}>{T[s.book ? 'sourceQuoted' : 'sourceListed'][lang]}</span>
                <small>{s.by[lang]}</small>
                <p>{s.about[lang]}{s.why ? `${lang === 'zh' ? '' : ' '}${s.why[lang]}` : ''}</p>
                <p className="ny-links">
                  {[{ url: s.url, page: s.page }, ...(s.more ? [s.more] : [])].map((l) => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer">{l.page[lang]}</a>)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </details>
  );
}
