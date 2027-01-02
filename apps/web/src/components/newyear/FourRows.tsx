/** The year on one page: a row for each of the four traditions. Shared by the general reading, a personal one and a group's. */
import { YEAR_SYSTEM, type ReportLang, type YearRow } from '@ziwei/core';
import { T } from './words.js';

/** The year in four rows: who speaks, what it says, what that rests on, and until when. */
export function FourRows({ rows, lang, brief }: { rows: YearRow[]; /** in a group: what each says, without what it rests on */ brief?: boolean; lang: ReportLang }) {
  return (
    <ul className={brief ? 'yb-four yb-brief' : 'yb-four'}>
      {rows.map((g) => (
        <li key={g.system}>
          <b>{YEAR_SYSTEM[g.system][lang]}</b>
          <p>{g.says}{!brief && <small><span>{T.ybRests[lang]}{g.rests}</span><span>{T.ybSpan[lang]}{g.span}</span></small>}</p>
        </li>
      ))}
    </ul>
  );
}

