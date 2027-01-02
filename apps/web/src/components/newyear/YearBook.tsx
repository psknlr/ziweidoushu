/**
 * The general reading of 2027 as one sheet: the year by four traditions, for whoever gives a sign, a day master, a sun sign
 * or all three. Everything it says comes from @ziwei/core (newyear/yearbook.ts); nothing here is written by a model, asks
 * for an account or leaves the page.
 */
import { ALMANAC_YEAR, MOOD, SIGN_PARTS, SIGN_PART_NAME, YEAR_READING, YEAR_SYSTEM, almanacOf, askWith, relationsOf, type ReportLang, type YearBook, type YearSystem } from '@ziwei/core';
import type { Look } from '../../lib/keepsake.js';
import { Contents, Part, Sheet } from './Scroll.js';
import { ShareSpot } from './Share.js';
import { FolkNote, SignMark, Ties, signSaid, type Sign } from './Zodiac.js';
import { T, YEAR_BASIS } from './words.js';

const WEI: Sign = 'weiEarthly';
const Tag = ({ of, lang }: { of: YearSystem; lang: ReportLang }) => <span className={`yb-tag ${of}`}>{YEAR_SYSTEM[of][lang]}</span>;

/** The year in four rows: who speaks, what it says, what that rests on, and until when. */
export function FourRows({ rows, lang }: { rows: YearBook['glance']; lang: ReportLang }) {
  return (
    <ul className="yb-four">
      {rows.map((g) => (
        <li key={g.system}>
          <b>{YEAR_SYSTEM[g.system][lang]}</b>
          <p>{g.says}<small><span>{T.ybRests[lang]}{g.rests}</span><span>{T.ybSpan[lang]}{g.span}</span></small></p>
        </li>
      ))}
    </ul>
  );
}

function Months({ book, lang }: { book: YearBook; lang: ReportLang }) {
  return (
    <ol className="yb-months">
      {book.months.map((m) => (
        <li key={m.n}>
          <header><h3>{m.word}</h3><p><b>{m.span}</b><small>{lang === 'zh' ? `${m.term} · ${m.pillar}月` : `${m.term}, month ${m.pillar}`}</small></p></header>
          <p>{m.theme}</p>
          {m.own && <p className="yb-own"><b>{m.own.god} · {m.own.word}</b> {m.own.text}</p>}
          <p className="sc-fine yb-sky">{m.tie && <span className="yb-tie">{lang === 'zh' ? m.tie : m.tie.replace(/^./, (c) => c.toUpperCase())}</span>}{m.sky.map((s) => <span key={s}>{s}</span>)}</p>
        </li>
      ))}
    </ol>
  );
}

/** The whole sheet. `book` holds what the keys gave; `sign` always has one. */
export function YearBookScroll({ sign, book, lang, look }: { sign: Sign; book: YearBook; lang: ReportLang; look: Look }) {
  const text = almanacOf(sign, ALMANAC_YEAR, lang)!;
  const year = YEAR_READING[lang];
  const relations = relationsOf(sign, WEI);
  const keyed = book.topics.length > 0;
  return (
    <Sheet
      lang={lang} look={look} title={book.line || text.line} over={T.ybEdition[lang]}
      under={(
        <p className="sc-for zo-for yb-keys">
          <SignMark sign={sign} /><span>{signSaid(sign, lang)}</span>
          {book.day && <span>{lang === 'zh' ? `${book.day.name}日主` : `${book.day.name} day master`}</span>}
          {book.sun && <span>{lang === 'zh' ? `太阳${book.sun.name}` : `Sun in ${book.sun.name}`}</span>}
        </p>
      )}
      foot={<><p>{T.ybFoot[lang]}</p><p>{T.culture[lang]}</p></>}
    >
      <Contents lang={lang} of={[['yb-page', T.ybPage[lang]], keyed && ['yb-topics', T.ybTopics[lang]], ['sc-sign', T.ybSign[lang]], ['yb-hua', T.ybHua[lang]], ['yb-months', T.ybMonths[lang]], ['yb-dates', T.ybDates[lang]], ['yb-basis', T.ybBasis[lang]]]} />
      <Part title={T.ybPage[lang]} id="yb-page">
        {year.text.map((t) => <p key={t}>{t}</p>)}
        <FourRows rows={book.glance} lang={lang} />
        {book.together.length > 0 && <aside><b>{T.ybTogether[lang]}</b><p>{book.together.join(lang === 'zh' ? '' : ' ')}</p></aside>}
      </Part>
      {keyed && (
        <Part title={T.ybTopics[lang]} id="yb-topics">
          {book.day && <p>{book.day.tie}</p>}
          <p className="sc-fine">{(book.day && book.sun ? T.ybVoices : book.day ? T.ybVoiceDay : T.ybVoiceSun)[lang]}</p>
          {book.topics.map((t) => (
            <section key={t.id} className="sc-area">
              <h3>{t.title}{book.first === t.id && <small className="yb-first">{T.ybFirst[lang]}</small>}</h3>
              {t.of.map((v) => <p key={v.text} className="yb-voice">{v.system === 'western' && <small><Tag of={v.system} lang={lang} />{v.from}</small>}{v.text}</p>)}
            </section>
          ))}
        </Part>
      )}
      <Part title={T.ybSign[lang]} id="sc-sign">
        <div className={`yb-sign ${MOOD[relations[0]!]}`}>
          {keyed && <p className="zo-line">{text.line}</p>}
          <ShareSpot id={`sign:${sign}`} />
          <Ties relations={relations} lang={lang} />
          <p>{text.overview}</p>
        </div>
        <dl className="zo-parts">{SIGN_PARTS.map((k) => <div key={k}><dt>{SIGN_PART_NAME[k][lang]}</dt><dd>{text[k]}</dd></div>)}</dl>
        <aside><b>{T.signStep[lang]}</b><p>{text.step}</p></aside>
        <FolkNote lang={lang} />
      </Part>
      <Part title={T.ybHua[lang]} id="yb-hua">
        <p>{T.ybHuaSub[lang]}</p>
        <dl className="yb-hua">{book.hua.map((h) => <div key={h.name}><dt>{h.name}</dt><dd>{h.says}<small>{T.ybTry[lang]}{h.step}</small></dd></div>)}</dl>
      </Part>
      <Part title={T.ybMonths[lang]} id="yb-months">
        <p className="sc-fine">{T.ybMonthsSub[lang]}</p>
        <Months book={book} lang={lang} />
      </Part>
      <Part title={T.ybDates[lang]} id="yb-dates">
        <p className="sc-fine">{T.ybZone[lang]}</p>
        <ul className="sc-turns yb-dates">{book.dates.map((d) => <li key={d.id}><p><b>{d.when}</b>{d.title} <Tag of={d.system} lang={lang} /></p><small>{d.text}</small></li>)}</ul>
      </Part>
      <Part title={T.ybBasis[lang]} id="yb-basis">
        <ul className="sc-basis yb-basis">{YEAR_BASIS[lang].map((t) => <li key={t}>{t}</li>)}</ul>
      </Part>
    </Sheet>
  );
}

/** Questions to go on with. One is put into the chat box with the lines it rests on, and is sent only by its reader. */
export function GoOn({ asks, lang, onAsk }: { asks: YearBook['asks']; lang: ReportLang; onAsk: (text: string) => void }) {
  if (!asks.length) return null;
  return (
    <section className="ny-box yb-asks">
      <h4>{T.ybAsk[lang]}</h4>
      <p className="ny-fine">{T.ybAskSub[lang]}</p>
      <ul>{asks.map((a) => <li key={a.text}><button type="button" className="chip-btn" onClick={() => onAsk(askWith(a, lang))}>{a.text}</button></li>)}</ul>
    </section>
  );
}
