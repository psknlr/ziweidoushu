/** The year in plain words, and the same year as the traditions name it. Shared by the general reading, a personal one and a group's. */
import { SHORT_NAME, YEAR_SYSTEM, type ReportLang, type ShortId, type YearRow } from '@ziwei/core';
import type { ReactNode } from 'react';
import { T } from './words.js';

/** What a reader wants to know first, a line each, and no term in any of them. */
export function InShort({ of, lang, rests }: { of: { id: ShortId | 'months'; text: string; refs?: string[] }[]; lang: ReportLang; /** the facts under a line, where they are shown */ rests?: (refs: string[]) => ReactNode }) {
  return of.length ? <dl className="yb-short">{of.map((l) => <div key={l.id} className={l.id}><dt>{(l.id === 'months' ? T.ybMark : SHORT_NAME[l.id])[lang]}</dt><dd>{l.text}{l.refs && rests?.(l.refs)}</dd></div>)}</dl> : null;
}

/** The year in rows: who speaks, what it says in its own terms, what that rests on, and until when. `more`: what was written about it. */
export function FourRows({ rows, lang, brief, more }: { rows: YearRow[]; /** in a group: what each says, without what it rests on */ brief?: boolean; lang: ReportLang; more?: (of: YearRow['system']) => ReactNode }) {
  return (
    <ul className={brief ? 'yb-four yb-brief' : 'yb-four'}>
      {rows.map((g) => (
        <li key={g.system}>
          <b>{YEAR_SYSTEM[g.system][lang]}</b>
          <div>{more?.(g.system)}<p>{g.says}{!brief && <small><span>{T.ybRests[lang]}{g.rests}</span><span>{T.ybSpan[lang]}{g.span}</span></small>}</p></div>
        </li>
      ))}
    </ul>
  );
}
