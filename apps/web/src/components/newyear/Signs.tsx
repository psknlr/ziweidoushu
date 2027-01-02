/** The general reading of each sign of the zodiac for the year: open to anyone, with no account, no chart, and nothing sent or kept. */
import { useMemo, useState } from 'react';
import { ALMANAC_YEAR, SIGN_PARTS, SIGN_PART_NAME, TAI_SUI, YEAR_READING, ZODIAC, ZODIAC_NAME, almanacOf, relationsOf, signOf, type BirthInput, type BirthSign, type ReportLang } from '@ziwei/core';
import { useLang } from '../../lib/i18n.js';
import type { Look } from '../../lib/keepsake.js';
import { signLines, type ShareSource } from '../../lib/share-lines.js';
import { Part, Sheet } from './Scroll.js';
import { Kept } from './SheetTools.js';
import { FolkNote, SignMark, Ties, signSaid, type Sign } from './Zodiac.js';
import { T } from './words.js';

/** The branch of ALMANAC_YEAR, for which the readings were written. */
const WEI: Sign = 'weiEarthly';

/** One sign's year as a whole sheet, for anyone: what someone can read without a chart. */
export function SignScroll({ sign, lang, look }: { sign: Sign; lang: ReportLang; look: Look }) {
  const text = almanacOf(sign, ALMANAC_YEAR, lang)!;
  const year = YEAR_READING[lang];
  const relations = relationsOf(sign, WEI);
  return (
    <Sheet
      lang={lang} look={look} title={text.line} over={T.signEdition[lang]}
      under={<p className="sc-for zo-for"><SignMark sign={sign} />{signSaid(sign, lang)}</p>}
      foot={<><FolkNote lang={lang} /><p>{T.culture[lang]}</p></>}
    >
      <section className="sc-letter">
        <Ties relations={relations} lang={lang} />
        <p>{text.overview}</p>
      </section>
      <Part title={T.signParts[lang]} id="sc-sign">
        <dl className="zo-parts">{SIGN_PARTS.map((k) => <div key={k}><dt>{SIGN_PART_NAME[k][lang]}</dt><dd>{text[k]}</dd></div>)}</dl>
        <aside><b>{T.signStep[lang]}</b><p>{text.step}</p></aside>
      </Part>
      <Part title={year.title} id="sc-climate">{year.text.map((t) => <p key={t}>{t}</p>)}<p className="sc-fine">{T.signOnly[lang]}</p></Part>
    </Sheet>
  );
}

/** The sign of a birth as the site counts it; null while the day is not a real one. */
export function signFor(date: string, time: string): BirthSign | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return null;
  const [y, mo, d] = m.slice(1).map(Number) as [number, number, number];
  const real = new Date(Date.UTC(y, mo - 1, d));
  if (y < 1900 || y > 2099 || real.getUTCMonth() !== mo - 1 || real.getUTCDate() !== d) return null;
  // without a time the two ends of the day say whether the sign hangs on it
  return /^\d{2}:\d{2}$/.test(time) ? signOf(`${date} ${time}`) : signOf(`${date} 12:00`, [`${date} 00:00`, `${date} 23:59`]);
}
const two = (n: number): string => String(n).padStart(2, '0');

/** "By sign": twelve signs to choose from, or a birth date for whoever is not sure, and the reading. No account, no chart, nothing sent or kept. */
export function Signs({ mine, onFull }: { /** the profile to begin with, where there is one */ mine?: BirthInput | undefined; onFull: () => void }) {
  const lang = useLang() as ReportLang;
  const own = useMemo(() => (mine ? signFor(`${mine.year}-${two(mine.month)}-${two(mine.day)}`, `${two(mine.hour)}:${two(mine.minute ?? 0)}`) : null), [mine]);
  const [picked, setPicked] = useState<Sign | null>(null);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const found = useMemo(() => signFor(date, time), [date, time]);
  const sign = picked ?? found?.sign ?? own?.sign ?? WEI;
  const notice = picked ? undefined : (found ?? own)?.notice;
  const share = useMemo<ShareSource>(() => { const lines = signLines(sign, lang); return { lang, lines: () => lines }; }, [sign, lang]);
  return (
    <div className="ny-wrap">
      <section className="ny-page zo-choose">
        <h2>{T.signTitle[lang]}</h2>
        <p className="ny-lead">{T.signSub[lang]}</p>
        <div className="zo-grid" role="group" aria-label={T.signPick[lang]}>
          {ZODIAC.map((s) => (
            <button key={s} type="button" className={s === sign ? 'active' : undefined} aria-pressed={s === sign} onClick={() => setPicked(s)}>
              <i lang="zh-CN" aria-hidden={lang === 'en' ? true : undefined}>{ZODIAC_NAME[s].zh}</i>{lang === 'en' && <span>{ZODIAC_NAME[s].en}</span>}<small>{TAI_SUI[relationsOf(s, WEI)[0]!].folk[lang].split(lang === 'zh' ? ' · ' : ' (').at(lang === 'zh' ? -1 : 0)}</small>
            </button>
          ))}
        </div>
        <div className="zo-birth">
          <label>{T.signBirth[lang]}<input type="date" min="1900-01-01" max="2099-12-31" value={date} onChange={(e) => { setDate(e.target.value); setPicked(null); }} /></label>
          <label>{T.signTime[lang]}<input type="time" value={time} onChange={(e) => { setTime(e.target.value); setPicked(null); }} /></label>
        </div>
        <p className="ny-fine" role="status">{notice ? notice[lang] : found && !picked ? (lang === 'zh' ? `你属${ZODIAC_NAME[found.sign].zh}。` : `Your sign is the ${ZODIAC_NAME[found.sign].en}.`) : T.signEdge[lang]}</p>
      </section>
      <Kept lang={lang} title={almanacOf(sign, ALMANAC_YEAR, lang)!.line} file={`zixi-2027-${ZODIAC_NAME[sign].en.toLowerCase()}`} share={share}>
        {(look) => <SignScroll sign={sign} lang={lang} look={look} />}
      </Kept>
      <div className="ny-box zo-next"><p>{T.signNext[lang]}</p><button type="button" className="ny-gold" onClick={onFull}>{T.signFull[lang]}</button></div>
    </div>
  );
}

