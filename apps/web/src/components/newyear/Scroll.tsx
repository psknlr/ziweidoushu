/**
 * A finished New Year text as one continuous sheet, in the look its reader chose: vintage parchment, a bamboo scroll, or
 * the app's own night. The same component is what the page shows, what is printed and what the saved file holds
 * (lib/keepsake.ts), so that none of them can say or look otherwise. However long the text is, the sheet goes on.
 *
 * Everything drawn is original (scripts/new-year-art.py) or plain SVG, and hidden from a screen reader: with the
 * pictures gone, what is left is headings, paragraphs and lists in reading order.
 */
import type { MouseEvent, ReactNode } from 'react';
import { LEANING, glanceOf, shortOf, PACE, PACE_NAME, areaName, calledIn, groupArea, groupEvidence, namesPut, type AreaId, type Beside, type GroupFacts, type GroupReport, type GroupThread, type MemberKey, type NewYearFact, type NewYearFacts, withoutBirthdays, type NewYearReport, type NewYearThread, type ReportLang } from '@ziwei/core';
import type { SavedReading } from '../../lib/newyear.js';
import type { Look } from '../../lib/keepsake.js';
import { OldPassages } from './Classics.js';
import { FourRows, InShort } from './FourRows.js';
import { goTo } from './Guide.js';
import { ShareSpot } from './Share.js';
import { FolkNote, Script, ZodiacCard } from './Zodiac.js';
import { S } from './share-words.js';
import { SYSTEM, T, leftWords, monthName, unsureWords } from './words.js';
import './scroll.css';
import './scroll-art.css';

/**
 * The three methods in one figure: the twelve palaces of Zi Wei Dou Shu as the square, BaZi's four pillars inside it, and
 * the zodiac with the twenty-four solar terms as the ring around both.
 */
export function Emblem({ size = 132 }: { size?: number }) {
  const at = (deg: number, r: number): string => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(100 + Math.cos(a) * r).toFixed(2)} ${(100 + Math.sin(a) * r).toFixed(2)}`;
  };
  const ticks = Array.from({ length: 72 }, (_, i) => `M${at(i * 5, i % 3 ? 91 : 88)}L${at(i * 5, 94)}`).join('');
  const signs = Array.from({ length: 12 }, (_, i) => `M${at(i * 30, 72)}L${at(i * 30, 86)}`).join('');
  const star = (deg: number, r: number, k: number): string => {
    const [x, y] = at(deg, r).split(' ').map(Number) as [number, number];
    return `M${x} ${y - k}L${x + k * 0.28} ${y - k * 0.28}L${x + k} ${y}L${x + k * 0.28} ${y + k * 0.28}L${x} ${y + k}L${x - k * 0.28} ${y + k * 0.28}L${x - k} ${y}L${x - k * 0.28} ${y - k * 0.28}Z`;
  };
  return (
    <svg className="sc-emblem" viewBox="0 0 200 200" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1">
      <circle cx="100" cy="100" r="96" strokeWidth="1.6" />
      <circle cx="100" cy="100" r="86" />
      <circle cx="100" cy="100" r="72" strokeWidth="1.4" />
      <path d={ticks} strokeWidth="0.9" />
      <path d={signs} strokeWidth="0.9" />
      <path d={Array.from({ length: 12 }, (_, i) => star(i * 30 + 15, 79, i % 3 ? 2.2 : 4)).join('')} fill="currentColor" stroke="none" />
      <path d="M50 50H150V150H50Z" strokeWidth="1.6" />
      <path d="M75 75H125V125H75Z" strokeWidth="1.2" />
      <path d="M75 50V75M100 50V75M125 50V75M75 125V150M100 125V150M125 125V150M50 75H75M50 100H75M50 125H75M125 75H150M125 100H150M125 125H150" strokeWidth="0.9" />
      <path d="M83 82V118M94.3 82V118M105.7 82V118M117 82V118" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M80 100H120" strokeWidth="0.9" strokeDasharray="1.5 2.5" />
    </svg>
  );
}

const Rule = () => (
  <div className="sc-rule" aria-hidden="true">
    <i />
    <svg viewBox="0 0 40 16" width="40" height="16" fill="currentColor"><path d="M20 1l1.9 5.1L27 8l-5.1 1.9L20 15l-1.9-5.1L13 8l5.1-1.9z" /><circle cx="6" cy="8" r="1.6" /><circle cx="34" cy="8" r="1.6" /></svg>
    <i />
  </div>
);

export function Part({ title, kicker, id, children, apart }: { title: string; kicker?: string | undefined; id?: string; children: ReactNode; apart?: boolean }) {
  return (
    <section className={`sc-part${apart ? ' sc-apart' : ''}${id ? ' sc-stop' : ''}`} id={id}>
      <Rule />
      <header>
        {kicker && <p className="sc-kicker">{kicker}</p>}
        <h2>{title}</h2>
      </header>
      {children}
    </section>
  );
}

/** The parts of a sheet, by name, each a way to it. In a saved page these are ordinary links. */
export function Contents({ lang, of }: { lang: ReportLang; of: (readonly [string, string] | false | null | undefined)[] }) {
  const to = (id: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    goTo(e.currentTarget.closest('.sc'), id);
  };
  return (
    <nav className="sc-contents" aria-label={S.contents[lang]}>
      <b>{S.contents[lang]}</b>
      <ol>{of.filter((x) => !!x).map(([id, title]) => <li key={id}><a href={`#${id}`} onClick={to(id)}>{title}</a></li>)}</ol>
    </nav>
  );
}
/** The four quarters in a line each: the whole year before the first long paragraph. */
function Glance({ lang, quarters, now }: { lang: ReportLang; quarters: string[]; /** the month now, 1 to 12; 0 outside the year */ now: number }) {
  if (!quarters.some(Boolean)) return null;
  return (
    <section className="sc-glance">
      <h2>{S.glance[lang]}</h2>
      <ol>
        {quarters.map((q, i) => q && (
          <li key={i} className={now && Math.ceil(now / 3) === i + 1 ? 'now' : undefined}>
            <b>{lang === 'zh' ? `${i * 3 + 1} 至 ${i * 3 + 3} 月` : `${monthName(i * 3 + 1, 'en').slice(0, 3)} to ${monthName(i * 3 + 3, 'en').slice(0, 3)}`}</b>
            <span>{q}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The sheet itself: the head with the emblem, whatever it holds, and the foot with the seal. */
export function Sheet({ lang, look, title, over, under, children, foot }: { lang: ReportLang; look: Look; title: string; over: string; under?: ReactNode; children: ReactNode; foot: ReactNode }) {
  const zh = lang === 'zh';
  return (
    <article className={`sc sc-${look}`} lang={zh ? 'zh-CN' : 'en'}>
      <header className="sc-head sc-stop" id="sc-top" data-title={S.top[lang]}>
        {zh && <p className="sc-label" aria-hidden="true">{[...'丁未新年'].map((c) => <span key={c}>{c}</span>)}</p>}
        <Emblem />
        <p className="sc-kicker">{over}</p>
        <h1>{title}</h1>
        {under}
        <ShareSpot id="title" />
      </header>
      {children}
      <footer className="sc-foot">
        <Rule />
        <div className="sc-seal" aria-hidden="true" />
        {foot}
      </footer>
    </article>
  );
}

// ---------------------------------------------------------------- what several texts share

/** What the engine found a part of life to rest on, one line a tradition: who speaks, which way, and how they stand together. */
export function Voices({ thread, lang, told }: { thread: Pick<NewYearThread, 'relation' | 'voices' | 'lead'>; lang: ReportLang; /** why one leads was said above already */ told?: boolean }) {
  return (
    <div className="sc-voices">
      <p className={`sc-relation ${thread.relation}`}>{T[thread.relation === 'differ' ? 'differs' : thread.relation][lang]}</p>
      <ul>
        {thread.voices.map((v) => (
          <li key={v.system}>
            <b>{SYSTEM[v.system][lang]}</b> <span>{PACE_NAME[PACE[v.lean]][lang]}</span> <small>{LEANING[v.lean][lang]}</small>
          </li>
        ))}
      </ul>
      {thread.lead && <p className="sc-first">{lang === 'zh' ? `先听${SYSTEM[thread.lead.system].zh}${told ? '' : `：${thread.lead.why.zh}`}。` : `Follow ${SYSTEM[thread.lead.system].en} first${told ? '' : `: ${thread.lead.why.en}`}.`}</p>}
    </div>
  );
}

export const Basis = ({ facts, lang }: { facts: NewYearFact[]; lang: ReportLang }) =>
  facts.length ? <ul className="sc-basis" aria-label={T.basisOf[lang]}>{facts.map((f) => <li key={f.id}>{f.said[lang]}</li>)}</ul> : null;

const Lines = ({ of }: { of: string[] }) => <>{of.filter(Boolean).map((t, i) => <p key={i}>{t}</p>)}</>;
/** A line that is there only where something was written: a text is shown however uneven it came out. */
const Line = ({ of, as = '', before = '' }: { of: string | undefined; as?: string; before?: string }) => (of?.trim() ? <p className={as || undefined}>{before}{of}</p> : null);
/** A list of names and what stands under them; a name with nothing under it is left out, and so is an empty list. */
export function Rows({ of }: { of: (readonly [label: string, value: string | undefined, more?: ReactNode])[] }) {
  const own = of.filter(([, value]) => value?.trim());
  return own.length ? <dl>{own.map(([label, value, more], i) => <div key={`${label}-${i}`}><dt>{label}</dt><dd>{value}{more}</dd></div>)}</dl> : null;
}

/** Each with what to do in it; one that was written without the other half stands alone. */
export const Situations = ({ of }: { of: { when: string; then: string }[] }) =>
  of.length ? <dl>{of.map((s, i) => <div key={i}>{s.when && <dt>{s.when}</dt>}{s.then && <dd>{s.then}</dd>}</div>)}</dl> : null;

/** What is said about the text itself: that it came out short, what was taken out, and what the chart does not bear out. */
export function AboutText({ of, lang, say = (t) => t }: { of: Beside; lang: ReportLang; say?: (t: string) => string }) {
  const { short, left, unsure } = of;
  if (!short && !left && !unsure?.length) return null;
  return (
    <section className="sc-about" aria-label={T.about[lang]}>
      {short && <p><b>{T.aboutShort[lang]}</b></p>}
      {!!left && <p>{leftWords(left, lang)}</p>}
      {!!unsure?.length && (
        <details>
          <summary>{unsureWords(unsure.length, lang)}</summary>
          <p>{T.aboutUnsure[lang]}</p>
          <ul>{unsure.map((u, i) => <li key={i}>{say(u.sentence)}<small>{say(u.why)}</small></li>)}</ul>
        </details>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- one person's year

export interface YearScrollProps {
  lang: ReportLang;
  look: Look;
  name: string;
  report: NewYearReport;
  facts: NewYearFacts;
  focus: AreaId;
  readings?: SavedReading[];
  /** the day it was written */
  at?: number;
  /** under each text, the chart facts it rests on */
  basis: boolean;
  /** the month now in the year of the report, 1 to 12; 0 or absent: outside it */
  now?: number;
}

export function YearScroll({ lang, look, name, report, facts, focus, readings = [], at, basis, now = 0 }: YearScrollProps) {
  const zh = lang === 'zh';
  const by = new Map(facts.facts.map((f) => [f.id, f]));
  const rests = (refs: string[]) => basis && <Basis lang={lang} facts={refs.flatMap((id) => by.get(id) ?? [])} />;
  const called = calledIn(facts, { love: report.love?.situation, health: report.health });
  const own = new Set<AreaId>([...(report.love ? ['relationships' as const] : []), ...(report.health ? ['routines' as const] : [])]);
  const areas = [...report.areas].sort((a, b) => Number(b.id === focus) - Number(a.id === focus)).filter((a) => !own.has(a.id) && (a.headline || a.opportunity || a.constraint || a.action || a.example));
  const months = report.months.filter((m) => m.observation || m.action);
  const systems = report.systems.filter((s) => s.text);
  const threads = new Map((facts.threads ?? []).map((t) => [t.id, t]));
  const rows = glanceOf(facts, lang);
  const short = shortOf(facts, lang);
  const wrote = new Map(systems.map((s) => [s.system === 'astro' ? 'western' : s.system, s] as const));
  const leads = (report.together?.threads ?? []).map((t) => threads.get(t.id)?.lead?.why.en);
  const silent = report.together ? areas.filter((a) => !threads.has(a.id)) : [];
  return (
    <Sheet
      lang={lang} look={look} title={report.title} over={T.edition[lang]}
      under={name ? <p className="sc-for">{zh ? `写给${name}` : `For ${name}`}</p> : null}
      foot={(
        <>
          <p>{T.generated[lang]}{zh ? '。' : '. '}{T.culture[lang]}</p>
          <p>{T.school[lang]}{zh ? '：' : ': '}{facts.school.said[lang]}</p>
          {at ? <p>{zh ? `紫析 · ${new Date(at).toISOString().slice(0, 10)}` : `ZiXi · ${new Date(at).toISOString().slice(0, 10)}`}</p> : null}
        </>
      )}
    >
      <p className="sc-fine sc-framing">{T.framing[lang]}</p>
      {facts.zodiac && <ZodiacCard view={facts.zodiac} lang={lang} />}
      <Contents
        lang={lang}
        of={[
          !!facts.zodiac && ['sc-zodiac', T.zodiacTitle[lang]], (short.length > 0 || rows.length > 1) && ['sc-page', T.ybPage[lang]], ['sc-letter', S.letter[lang]], !!report.together && ['sc-together', T.togetherTitle[lang]], !!report.classics?.length && ['sc-classics', T.classicsTitle[lang]], !!report.love && ['sc-love', T.loveTitle[lang]],
          !!report.health && ['sc-health', T.healthTitle[lang]], areas.length > 0 && ['sc-areas', (own.size ? T.otherAreas : T.tabAreas)[lang]], (months.length > 0 || report.seasons.some(Boolean)) && ['sc-months', T.tabMonths[lang]],
          (rows.length > 1 || systems.length > 0 || facts.omitted.length > 0) && ['sc-charts', T.tabCharts[lang]], report.actions.length > 0 && ['sc-actions', T.yourActions[lang]],
          ...readings.map((r) => [`sc-r-${r.id}`, r.ask.question] as const),
        ]}
      />
      {(short.length > 0 || rows.length > 1) && (
        <Part title={T.ybPage[lang]} kicker={T.ybPageSub[lang]} id="sc-page">
          <InShort of={short} lang={lang} rests={rests} />
          <Glance lang={lang} quarters={report.seasons} now={now} />
        </Part>
      )}
      <section className="sc-letter sc-stop" id="sc-letter" data-title={S.letter[lang]}>
        <p className="sc-hello">{zh ? `${name ? `${name}，` : ''}新年好。` : `Happy New Year${name ? `, ${name}` : ''}.`}</p>
        <Lines of={report.letter} />
        {report.overlooked && <aside><b>{T.overlooked[lang]}</b><p>{report.overlooked}</p></aside>}
      </section>
      <AboutText of={report} lang={lang} />

      {report.together && (
        <Part title={T.togetherTitle[lang]} kicker={T.togetherSub[lang]} id="sc-together">
          <Line of={report.together.opening} />
          {report.together.threads.filter((t) => t.text || t.ask || threads.has(t.id)).map((t, i) => (
            <section key={t.id} className="sc-thread">
              <h3>{areaName(t.id, called)[lang]}</h3>
              {threads.has(t.id) && <Voices thread={threads.get(t.id)!} lang={lang} told={leads.indexOf(leads[i]) < i} />}
              <Line of={t.text} />
              <Line of={t.ask} as="sc-ask" />
              {threads.has(t.id) && rests(threads.get(t.id)!.voices.flatMap((v) => v.refs))}
            </section>
          ))}
          {silent.length > 0 && <p className="sc-fine">{zh ? `${silent.map((a) => areaName(a.id, called).zh).join('、')}：${T.silent.zh}` : `${silent.map((a) => areaName(a.id, called).en).join(', ')}: ${T.silent.en}`}</p>}
          <section className="sc-thread">
            <h3>{T.turnsTitle[lang]}</h3>
            <Turns facts={facts} lang={lang} />
            <Line of={report.together.dates} />
          </section>
          <p className="sc-fine">{T.leaningNote[lang]}</p>
        </Part>
      )}

      {report.classics && report.classics.length > 0 && (
        <Part title={T.classicsTitle[lang]} kicker={T.classicsSub[lang]} id="sc-classics">
          <p className="sc-fine">{T.classicsNote[lang]}</p>
          <OldPassages books={report.classics} lang={lang} rests={rests} />
        </Part>
      )}

      <Chapters report={report} facts={facts} lang={lang} basis={basis} />

      {areas.length > 0 && <Part title={own.size ? T.otherAreas[lang] : T.tabAreas[lang]} id="sc-areas">
        {areas.map((a) => (
          <section key={a.id} className="sc-area">
            <p className="sc-kicker">{areaName(a.id, called)[lang]}</p>
            {a.headline && <h3>{a.headline}</h3>}
            <Rows of={[[T.opportunity[lang], a.opportunity], [T.constraint[lang], a.constraint], [T.action[lang], a.action], [T.example[lang], a.example]]} />
            {rests(a.refs)}
          </section>
        ))}
      </Part>}

      {(months.length > 0 || report.seasons.some(Boolean)) && <Part title={T.tabMonths[lang]} id="sc-months">
        {[0, 1, 2, 3].map((q) => [q, report.seasons[q] ?? ''] as const).filter(([q, season]) => season || months.some((m) => Math.ceil(m.month / 3) === q + 1)).map(([q, season]) => (
          <section key={q} className="sc-season">
            <h3><span>{zh ? `第${'一二三四'[q]}季度` : `Q${q + 1}`}</span> {season}</h3>
            <dl>
              {months.filter((m) => Math.ceil(m.month / 3) === q + 1).map((m) => (
                <div key={m.month} className={m.month === now ? 'sc-stop now' : undefined} {...(m.month === now ? { id: 'sc-month', 'data-title': `${S.month[lang]}${zh ? '：' : ': '}${monthName(m.month, lang)}` } : {})}>
                  <dt>{monthName(m.month, lang)}{m.month === now && <small data-page-only="">{S.now[lang]}</small>}</dt>
                  <dd><Line of={m.observation} /><Line of={m.action} as="sc-ask" />{rests(m.refs)}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </Part>}

      {(rows.length > 1 || systems.length > 0 || facts.omitted.length > 0) && <Part title={T.tabCharts[lang]} kicker={T.chartsSub[lang]} id="sc-charts">
        {rows.length > 1 && <FourRows rows={rows} lang={lang} more={(of) => { const s = of !== 'zodiac' && wrote.get(of); return s ? <><p>{s.text}</p>{rests(s.refs)}</> : null; }} />}
        {systems.filter((s) => rows.length < 2 || !rows.some((r) => wrote.get(r.system as never) === s)).map((s) => <section key={s.system} className="sc-area"><h3>{SYSTEM[s.system][lang]}</h3><p>{s.text}</p>{rests(s.refs)}</section>)}
        {facts.omitted.length > 0 && <section className="sc-area"><h3>{T.omitted[lang]}</h3>{facts.omitted.map((o) => <p key={o.said.en}>{o.said[lang]}</p>)}</section>}
      </Part>}

      {report.actions.length > 0 && <Part title={T.yourActions[lang]} id="sc-actions">
        <ol className="sc-actions">{report.actions.map((a, i) => <li key={i}>{a.title && <b>{a.title}</b>}<Line of={a.detail} /><ShareSpot id={`try:${i}`} /></li>)}</ol>
      </Part>}

      {readings.map((r) => (
        <Part key={r.id} id={`sc-r-${r.id}`} title={r.ask.question} kicker={T.tabReadings[lang]} apart>
          <Lines of={r.reading.answer} />
          {r.reading.basis.text && <><h3>{T.basis[lang]}</h3><p>{r.reading.basis.text}</p></>}
          {rests(r.reading.basis.refs)}
          {r.reading.classics && <><h3>{T.classicsTitle[lang]}</h3><OldPassages books={r.reading.classics} lang={lang} rests={rests} /></>}
          <Situations of={r.reading.situations} />
          {r.reading.words && <><h3>{T.words[lang]}</h3><Script of={r.reading.words} lang={lang} /></>}
          {r.reading.check && <><h3>{T.check[lang]}</h3><p>{r.reading.check}</p></>}
          <AboutText of={r.reading} lang={lang} />
        </Part>
      ))}
    </Sheet>
  );
}

/** The sections on love and on health, for those who asked for them: each opens with the report's own words on that part of life. */
export function Chapters({ report, facts, lang, basis, only }: { report: NewYearReport; facts: NewYearFacts; lang: ReportLang; basis: boolean; only?: 'love' | 'health' }) {
  const { love, health } = report;
  const by = new Map(facts.facts.map((f) => [f.id, f]));
  const chapter = (id: AreaId, title: string, kicker: string, text: string[], rows: [string, string][], refs: string[], quiet: string, note?: string) => {
    const head = report.areas.find((a) => a.id === id);
    const thread = facts.threads?.find((t) => t.id === id);
    return (
      <Part title={title} kicker={kicker} id={`sc-${id === 'relationships' ? 'love' : 'health'}`}>
        {note && <p className="sc-note">{note}</p>}
        {head?.headline && <h3 className="sc-lead">{head.headline}</h3>}
        {thread ? <Voices thread={thread} lang={lang} /> : facts.threads && <p className="sc-fine">{quiet}</p>}
        <Lines of={text} />
        <Rows of={[[T.opportunity[lang], head?.opportunity], [T.constraint[lang], head?.constraint], [T.action[lang], head?.action], [T.example[lang], head?.example], ...rows]} />
        {basis && <Basis lang={lang} facts={[...new Set([...refs, ...(thread?.voices.flatMap((v) => v.refs) ?? [])])].flatMap((x) => by.get(x) ?? [])} />}
      </Part>
    );
  };
  return (
    <>
      {love && only !== 'health' && chapter('relationships', T.loveTitle[lang], T.loveSub[lang], love.text, [[T.notice[lang], love.notice], [T.words[lang], love.say], [T.twoWeeks[lang], love.tryThis], [T.goodDays[lang], love.dates], [T.forYourself[lang], love.ask]], love.refs, T.loveQuiet[lang])}
      {health && only !== 'love' && chapter('routines', T.healthTitle[lang], T.healthSub[lang], health.text, [[T.rested[lang], health.rest], [T.energy[lang], health.energy], [T.twoWeeks[lang], health.tryThis], [T.goodDays[lang], health.dates], [T.forYourself[lang], health.ask]], health.refs, T.healthQuiet[lang], T.notMedical[lang])}
    </>
  );
}

// ---------------------------------------------------------------- several people's year

export interface GroupScrollProps {
  lang: ReportLang;
  look: Look;
  report: GroupReport;
  facts: GroupFacts;
  /** kept on this device only */
  names: Partial<Record<MemberKey, string>>;
  at?: number;
  /** the chart details, which can give away a birthday */
  basis: boolean;
  now?: number;
}

export function GroupScroll({ lang, look, report, facts, names, at, basis, now = 0 }: GroupScrollProps) {
  const zh = lang === 'zh';
  const say = (t: string): string => namesPut(basis ? t : withoutBirthdays(t, facts, lang), names);
  const list = (keys: MemberKey[]): string => keys.map((k) => say(`{${k}}`)).join(zh ? '、' : ', ');
  const by = new Map(groupEvidence(facts).map((f) => [f.id, f]));
  const rests = (refs: string[]) => basis && <Basis lang={lang} facts={refs.flatMap((id) => by.get(id) ?? []).map((f) => ({ ...f, said: { zh: say(f.said.zh), en: say(f.said.en) } }))} />;
  const member = new Map(facts.members.map((m) => [m.key, m]));
  const signed = facts.members.filter((m) => m.facts.zodiac);
  const tables = facts.members.map((m) => ({ key: m.key, short: shortOf(m.facts, lang, { dates: basis }), rows: glanceOf(m.facts, lang, { dates: basis }).filter((r) => r.system !== 'zodiac') })).filter((t) => t.short.length + t.rows.length > 0);
  const pairs = new Map(facts.pairs.map((p) => [p.id, p]));
  const threads = new Map(facts.threads.map((t) => [t.id, t]));
  const sides = (t: GroupThread) => (
    <ul className="sc-sides">
      {([[T.groupForward, t.forward], [T.groupSteady, t.steady], [T.groupBoth, t.both]] as const).filter(([, k]) => k.length).map(([label, k]) => <li key={label.en}><b>{label[lang]}</b> <span>{list([...k])}</span></li>)}
    </ul>
  );
  const pair = (p: GroupReport['pairs'][number]) => (
    <>
      {pairs.has(p.id) && <Voices thread={pairs.get(p.id)!} lang={lang} />}
      <Line of={say(p.text)} />
      <Line of={say(p.tryThis)} as="sc-ask" before={`${T.groupTry[lang]}${zh ? '：' : ': '}`} />
      {rests(pairs.get(p.id)?.facts.map((f) => f.id) ?? [])}
    </>
  );
  return (
    <Sheet
      lang={lang} look={look} title={say(report.title)} over={T.edition[lang]}
      under={<p className="sc-for">{zh ? `写给${list(facts.members.map((m) => m.key))}` : `For ${list(facts.members.map((m) => m.key))}`}</p>}
      foot={(
        <>
          <p>{T.generated[lang]}{zh ? '。' : '. '}{T.culture[lang]}</p>
          {facts.kind === 'team' && <p>{T.groupTeam[lang]}</p>}
          <p>{T.school[lang]}{zh ? '：' : ': '}{facts.school[lang]}</p>
          {at ? <p>{zh ? `紫析 · ${new Date(at).toISOString().slice(0, 10)}` : `ZiXi · ${new Date(at).toISOString().slice(0, 10)}`}</p> : null}
        </>
      )}
    >
      <p className="sc-fine sc-framing">{T.framing[lang]}</p>
      {signed.length > 0 && <section className="zo-group sc-stop" id="sc-zodiac" data-title={T.zodiacGroup[lang]}><h2>{T.zodiacGroup[lang]}</h2>{signed.map((m) => <ZodiacCard key={m.key} view={m.facts.zodiac!} lang={lang} who={say(`{${m.key}}`)} />)}<FolkNote lang={lang} /></section>}
      <Contents
        lang={lang}
        of={[
          signed.length > 0 && ['sc-zodiac', T.zodiacGroup[lang]], tables.length > 0 && ['sc-page', T.ybPage[lang]], ['sc-letter', S.letter[lang]], ['sc-people', T.groupPeople[lang]], report.love ? ['sc-love', T.loveTitle[lang]] : ['sc-pairs', T.groupPairs[lang]], !!report.classics?.length && ['sc-classics', T.classicsTitle[lang]],
          ['sc-together', T.groupTogether[lang]], ['sc-quarters', T.groupQuarters[lang]], report.agreements.length > 0 && ['sc-agree', T.groupAgree[lang]], report.talk.length > 0 && ['sc-talk', T.groupTalk[lang]],
        ]}
      />
      {tables.length > 0 && (
        <Part title={T.ybPage[lang]} kicker={T.ybPageSubAll[lang]} id="sc-page">
          {tables.map(({ key, short, rows }) => <section key={key} className="sc-area"><h3>{say(`{${key}}`)}</h3><InShort of={short} lang={lang} />{(basis || !short.length) && <FourRows rows={rows} lang={lang} brief />}</section>)}
          <Glance lang={lang} quarters={report.quarters.map((q) => say(q.theme))} now={now} />
        </Part>
      )}
      <section className="sc-letter sc-stop" id="sc-letter" data-title={S.letter[lang]}>
        <p className="sc-hello">{zh ? '新年好。' : 'Happy New Year.'}</p>
        <Lines of={report.letter.map(say)} />
        {report.overlooked && <aside><b>{T.overlooked[lang]}</b><p>{say(report.overlooked)}</p></aside>}
      </section>
      <AboutText of={report} lang={lang} say={say} />

      <Part title={T.groupPeople[lang]} id="sc-people">
        {report.people.map((p) => (
          <section key={p.key} className="sc-area">
            <h3>{say(`{${p.key}}`)}</h3>
            {member.get(p.key)?.time !== 'exact' && <p className="sc-fine">{T[member.get(p.key)?.time === 'unknown' ? 'groupUnknown' : 'groupRough'][lang]}</p>}
            <Line of={say(p.text)} />
            <Line of={say(p.ask)} as="sc-ask" before={`${T[report.people.length === 2 ? 'coupleAsk' : 'groupAsk'][lang]}${zh ? '：' : ': '}`} />
            {p.health && <dl><div><dt>{T.groupRest[lang]}</dt><dd>{say(p.health)}{report.people.find((q) => q.health) === p && <small>{T.notMedical[lang]}</small>}</dd></div></dl>}
            {rests(p.refs)}
          </section>
        ))}
      </Part>

      {report.love ? (
        <Part title={T.loveTitle[lang]} kicker={T.groupLoveSub[lang]} id="sc-love">
          {facts.love?.refs.length ? sides(facts.love) : null}
          <Lines of={report.love.text.map(say)} />
          <Rows of={[[T.closer[lang], say(report.love.closer)], [T.careful[lang], say(report.love.careful)], [T.words[lang], say(report.love.say)], [T.evening[lang], say(report.love.evening)]]} />
          {report.pairs.map((p) => <section key={p.id} className="sc-thread">{<h3>{list(pairs.get(p.id)?.between ?? [])}</h3>}{pair(p)}</section>)}
        </Part>
      ) : (
        <Part title={T.groupPairs[lang]} id="sc-pairs">
          {report.pairs.map((p) => <section key={p.id} className="sc-thread"><h3>{pairs.get(p.id)?.between.map((k) => say(`{${k}}`)).join(zh ? '与' : ' and ')}</h3>{pair(p)}</section>)}
        </Part>
      )}

      {report.classics && report.classics.length > 0 && (
        <Part title={T.classicsTitle[lang]} kicker={T.classicsSubAll[lang]} id="sc-classics">
          <p className="sc-fine">{T.classicsNote[lang]}</p>
          <OldPassages books={report.classics} lang={lang} say={say} rests={rests} head={(b) => (b.who ? list(b.who) : T.classicsAll[lang])} />
        </Part>
      )}

      <Part title={T.groupTogether[lang]} kicker={T.groupTogetherSub[lang]} id="sc-together">
        <Line of={say(report.together.opening)} />
        {report.together.threads.map((t) => (
          <section key={t.id} className="sc-thread">
            <h3>{groupArea(t.id, facts.kind)[lang]}</h3>
            {threads.has(t.id) && sides(threads.get(t.id)!)}
            <Line of={say(t.text)} />
            <Line of={say(t.plan)} as="sc-ask" before={`${T.groupPlan[lang]}${zh ? '：' : ': '}`} />
            {rests(threads.get(t.id)?.refs ?? [])}
          </section>
        ))}
        {report.together.dates && <section className="sc-thread"><h3>{T.turnsTitle[lang]}</h3><p>{say(report.together.dates)}</p></section>}
        <p className="sc-fine">{T.leaningNote[lang]}</p>
      </Part>

      <Part title={T.groupQuarters[lang]} id="sc-quarters">
        {report.quarters.map((q, i) => (q.theme || q.text || q.plan) && (
          <section key={i} className="sc-season">
            <h3><span>{zh ? `第${'一二三四'[i]}季度` : `Q${i + 1}`}</span> {say(q.theme)}</h3>
            <Line of={say(q.text)} />
            <Line of={say(q.plan)} as="sc-ask" before={`${T.groupTodo[lang]}${zh ? '：' : ': '}`} />
            {rests(q.refs)}
          </section>
        ))}
      </Part>

      {report.agreements.length > 0 && <Part title={T.groupAgree[lang]} id="sc-agree">
        <ol className="sc-actions">{report.agreements.map((a, i) => <li key={i}>{a.title && <b>{say(a.title)}</b>}<Line of={say(a.detail)} /><ShareSpot id={`try:${i}`} /></li>)}</ol>
      </Part>}
      {report.talk.length > 0 && <Part title={T.groupTalk[lang]} id="sc-talk">
        <ol className="sc-actions">{report.talk.map((t, i) => <li key={i}><p>{say(t)}</p></li>)}</ol>
      </Part>}
    </Sheet>
  );
}

const shortDay = (d: string, lang: ReportLang): string => {
  const [, m, n] = d.split('-').map(Number) as [number, number, number];
  return lang === 'zh' ? `${m} 月 ${n} 日` : `${monthName(m, 'en')} ${n}`;
};
export function Turns({ facts, lang }: { facts: NewYearFacts; lang: ReportLang }) {
  const by = new Map(facts.facts.map((f) => [f.id, f]));
  return (
    <ol className="sc-turns">
      {(facts.turns ?? []).map((t) => (
        <li key={t.ref}>
          <b>{shortDay(t.date, lang)}</b>
          <span>{SYSTEM[t.system][lang]}{lang === 'zh' ? '：' : ': '}{T[t.ref.startsWith('as.') ? 'turnBirthday' : t.ref.includes('decade') ? 'turnDecade' : 'turnYear'][lang]}{t.at ? (lang === 'zh' ? `（北京时间 ${t.at.slice(11)}）` : ` (${t.at.slice(11)}, Beijing time)`) : ''}</span>
          {by.get(t.ref)?.theme && !t.ref.startsWith('as.') ? <small>{by.get(t.ref)!.theme![lang]}</small> : null}
        </li>
      ))}
    </ol>
  );
}
