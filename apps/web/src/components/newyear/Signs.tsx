/** The general reading of the year: open to anyone, with no account, no chart, and nothing sent or kept. */
import { useMemo, useState } from 'react';
import { ALMANAC_YEAR, DAY_2027, SUN_SIGNS, TAI_SUI, ZODIAC, ZODIAC_NAME, almanacOf, birthKeys, dayName, relationsOf, signName, signOf, yearBook, type BirthInput, type BirthKeys, type BirthSign, type ReportLang, type YearKeys } from '@ziwei/core';
import { useLang } from '../../lib/i18n.js';
import { signLines, yearLines, type ShareSource } from '../../lib/share-lines.js';
import { Kept } from './SheetTools.js';
import { GoOn, YearBookScroll } from './YearBook.js';
import type { Sign } from './Zodiac.js';
import { T } from './words.js';

/** The branch of ALMANAC_YEAR, for which the readings were written. */
const WEI: Sign = 'weiEarthly';
type Day = NonNullable<YearKeys['day']>;
type Sun = NonNullable<YearKeys['sun']>;
const DAYS = Object.keys(DAY_2027) as Day[];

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

/** What the date of birth left open, a sentence each. */
function openOf(k: BirthKeys, lang: ReportLang): string[] {
  const zh = lang === 'zh';
  return [
    ...(k.sign.notice ? [k.sign.notice[lang]] : []),
    ...(k.sunAlso ? [zh ? `太阳在那一天前后换座，你可能是${signName(k.sun).zh}，也可能是${signName(k.sunAlso).zh}，要有出生时间和地点才能定。可以在下面自己选。` : `The sun changed sign around that day, so you may be ${signName(k.sun).en} or ${signName(k.sunAlso).en}; the time and place of birth decide. You can choose below.`] : []),
    ...(k.dayLate ? [zh ? `夜里十一点以后出生，有的流派算第二天，日主就成了${dayName(k.dayLate).zh}。这里按当天算。` : `For a birth after eleven at night some schools count the next day, which would make the day master ${dayName(k.dayLate).en}. Here it counts as the day itself.`] : []),
  ];
}

/** Three keys from one date, or any of them by hand, and the reading. No account, no chart, nothing sent or kept. */
export function Signs({ mine, onFull, onAsk }: { /** the profile to begin with, where there is one */ mine?: BirthInput | undefined; onFull: () => void; /** puts a question into the chat box, unsent */ onAsk?: ((text: string) => void) | undefined }) {
  const lang = useLang() as ReportLang;
  const own = useMemo(() => (mine ? birthKeys(`${mine.year}-${two(mine.month)}-${two(mine.day)}`, `${two(mine.hour)}:${two(mine.minute ?? 0)}`) : null), [mine]);
  const [picked, setPicked] = useState<{ sign?: Sign; day?: Day | ''; sun?: Sun | '' }>({});
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const keys = useMemo(() => birthKeys(date, time), [date, time]) ?? (date ? null : own);
  const sign = picked.sign ?? keys?.sign.sign ?? WEI;
  const day = (picked.day ?? keys?.day) || undefined;
  const sun = (picked.sun ?? keys?.sun) || undefined;
  const book = useMemo(() => yearBook({ sign, day, sun, minor: keys?.minor }, lang, new Date()), [sign, day, sun, keys?.minor, lang]);
  const open = keys && !picked.sign && !picked.sun && !picked.day ? openOf(keys, lang) : [];
  const share = useMemo<ShareSource>(() => { const lines = [...yearLines(day, lang), ...signLines(sign, lang)]; return { lang, lines: () => lines }; }, [sign, day, lang]);
  const zh = lang === 'zh';
  const born = (set: (v: string) => void) => (e: { target: { value: string } }) => { set(e.target.value); setPicked({}); };
  return (
    <div className="ny-wrap">
      <section className="ny-page zo-choose">
        <h2>{T.signTitle[lang]}</h2>
        <p className="ny-lead">{T.signSub[lang]}</p>
        <div className="zo-birth">
          <label>{T.signBirth[lang]}<input type="date" min="1900-01-01" max="2099-12-31" value={date} onChange={born(setDate)} /></label>
          <label>{T.signTime[lang]}<input type="time" value={time} onChange={born(setTime)} /></label>
        </div>
        <div className="yb-status" role="status">
          {keys && <p>{zh ? `属${ZODIAC_NAME[sign].zh}${day ? ` · ${dayName(day).zh}日主` : ''}${sun ? ` · 太阳${signName(sun).zh}` : ''}` : `${ZODIAC_NAME[sign].en}${day ? ` · ${dayName(day).en} day master` : ''}${sun ? ` · Sun in ${signName(sun).en}` : ''}`}</p>}
          {open.length ? open.map((t) => <p key={t} className="ny-fine">{t}</p>) : <p className="ny-fine">{T.signEdge[lang]}</p>}
        </div>
        <h3>{T.signOr[lang]}</h3>
        <div className="zo-grid" role="group" aria-label={T.signPick[lang]}>
          {ZODIAC.map((s) => (
            <button key={s} type="button" className={s === sign ? 'active' : undefined} aria-pressed={s === sign} onClick={() => setPicked((p) => ({ ...p, sign: s }))}>
              <i lang="zh-CN" aria-hidden={lang === 'en' ? true : undefined}>{ZODIAC_NAME[s].zh}</i>{lang === 'en' && <span>{ZODIAC_NAME[s].en}</span>}<small>{TAI_SUI[relationsOf(s, WEI)[0]!].folk[lang].split(lang === 'zh' ? ' · ' : ' (').at(lang === 'zh' ? -1 : 0)}</small>
            </button>
          ))}
        </div>
        <div className="zo-birth">
          <label>{T.signDay[lang]}<select value={day ?? ''} onChange={(e) => setPicked((p) => ({ ...p, day: e.target.value as Day | '' }))}><option value="">{T.signNone[lang]}</option>{DAYS.map((d) => <option key={d} value={d}>{dayName(d)[lang]} · {DAY_2027[d][lang].image}</option>)}</select></label>
          <label>{T.signSun[lang]}<select value={sun ?? ''} onChange={(e) => setPicked((p) => ({ ...p, sun: e.target.value as Sun | '' }))}><option value="">{T.signNone[lang]}</option>{SUN_SIGNS.map((x) => <option key={x} value={x}>{signName(x)[lang]}</option>)}</select></label>
        </div>
      </section>
      <Kept lang={lang} title={book.line || almanacOf(sign, ALMANAC_YEAR, lang)!.line} file={`zixi-2027-${ZODIAC_NAME[sign].en.toLowerCase()}`} share={share}>
        {(look) => <YearBookScroll sign={sign} book={book} lang={lang} look={look} />}
      </Kept>
      {onAsk && <GoOn asks={book.asks} lang={lang} onAsk={onAsk} />}
      <div className="ny-box zo-next"><p>{T.signNext[lang]}</p><button type="button" className="ny-gold" onClick={onFull}>{T.signFull[lang]}</button></div>
    </div>
  );
}
