/**
 * The zodiac as the light layer at the head of a personal or a group reading (the general reading of each sign, open to
 * anyone, is in Signs.tsx). What it says comes from @ziwei/core (newyear/zodiac.ts for the sign and its tie to the
 * year, newyear/almanac.ts for the words), never from the model. It is marked as folk almanac matter on every face.
 */
import type { ReactNode } from 'react';
import { ALMANAC, MOOD, SIGN_PARTS, SIGN_PART_NAME, TAI_SUI, TIER_NAME, ZODIAC_NAME, almanacOf, type ReportLang, type ZODIAC, type ZodiacRelation, type ZodiacView } from '@ziwei/core';
import { ShareSpot } from './Share.js';
import { T } from './words.js';

export type Sign = (typeof ZODIAC)[number];
/** The animal's own character in a ring, as on a seal. Decoration: its name stands beside it. */
export const SignMark = ({ sign }: { sign: Sign }) => <i className="zo-mark" lang="zh-CN" aria-hidden="true">{ZODIAC_NAME[sign].zh}</i>;
export const signSaid = (sign: Sign, lang: ReportLang): string => (lang === 'zh' ? `属${ZODIAC_NAME[sign].zh}` : ZODIAC_NAME[sign].en);

/** Every name the almanacs have for a sign this year, the first with what it is taken for here. */
export function Ties({ relations, lang, brief }: { relations: ZodiacRelation[]; lang: ReportLang; /** in a group: an ordinary year needs no second sentence */ brief?: boolean }) {
  const [first, ...more] = relations as [ZodiacRelation, ...ZodiacRelation[]];
  return (
    <p className={`zo-tie ${MOOD[first]}`}>
      <b>{TAI_SUI[first].folk[lang]}</b>{more.length > 0 && <small>{more.map((r) => TAI_SUI[r].folk[lang]).join(lang === 'zh' ? '、' : ', ')}</small>}
      {!(brief && first === 'none') && <span>{TAI_SUI[first].means[lang].replace(/^[a-z]/, (c) => c.toUpperCase())}{lang === 'zh' ? '。' : '.'}</span>}
    </p>
  );
}
/** What kind of text this is, in one line: a folk convention, with the words ours. */
export const FolkNote = ({ lang }: { lang: ReportLang }) => <p className="sc-fine zo-folk"><b>{TIER_NAME.folk_almanac[lang]}</b> {ALMANAC.tier === 'folk_almanac' ? ALMANAC.convention[lang] : ''}</p>;

/**
 * The card a personal reading opens with. It says what the almanacs say of the sign, then what the person's own four
 * pillars make of it, and hands over to the chart. `who`: whose it is, in a group; there it is told in fewer words.
 */
export function ZodiacCard({ view, lang, who }: { view: ZodiacView; lang: ReportLang; who?: string | undefined }) {
  const text = almanacOf(view.sign, view.year, lang);
  if (!text) return null;
  return (
    <section className={who ? 'zo-card zo-small' : 'zo-card'} {...(who ? {} : { id: 'sc-zodiac', 'data-title': T.zodiacTitle[lang] })}>
      <header>
        <SignMark sign={view.sign} />
        <div>
          <p className="sc-kicker">{who ?? T.zodiacTitle[lang]}</p>
          <h2>{signSaid(view.sign, lang)}{view.also ? (lang === 'zh' ? ` 或 ${signSaid(view.also, 'zh')}` : ` or ${signSaid(view.also, 'en')}`) : ''}</h2>
        </div>
      </header>
      {view.notice && <p className="sc-note zo-notice">{view.notice[lang]}</p>}
      {!view.also && (
        <>
          {!who && <p className="zo-line">{text.line}</p>}
          {!who && <ShareSpot id={`sign:${view.sign}`} />}
          <Ties relations={view.relations} lang={lang} brief={!!who} />
          {!who && <p>{text.overview}</p>}
          {view.meets && <p className="zo-meets">{view.meets.said[lang]}</p>}
          {!who && (
            <dl className="zo-parts">
              {SIGN_PARTS.map((k) => <div key={k}><dt>{SIGN_PART_NAME[k][lang]}</dt><dd>{text[k]}</dd></div>)}
            </dl>
          )}
        </>
      )}
      {!who && <FolkNote lang={lang} />}
    </section>
  );
}

/** Words to say aloud. One sentence stands as a line; a whole script is a list to go through, and can be copied as one. */
export function Script({ of, lang, copy }: { of: string; lang: ReportLang; copy?: ((text: string) => ReactNode) | undefined }) {
  const lines = scriptOf(of);
  return lines.length < 2 ? <blockquote>{of}</blockquote> : <><ol className="zo-script">{lines.map((t, i) => <li key={i}>{t}</li>)}</ol>{copy?.(lines.map((t) => `- [ ] ${t}`).join('\n'))}</>;
}
/** A script sentence by sentence; what is said in one breath stays whole. */
export const scriptOf = (t: string): string[] => t.split(/\n+|(?<=[。！？!?][”’」』"]?)(?=[^\s”’」』"])|(?<=[.!?][”’"]?)\s+(?=[“"A-Z])/).map((x) => x.trim()).filter(Boolean);
