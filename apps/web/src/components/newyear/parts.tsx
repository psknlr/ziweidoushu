/**
 * The New Year edition's screens, drawn from what they are given: no store, no request, so that each can be looked at
 * on its own (a test renders every one in both languages). What they do is decided in ./NewYearView.tsx.
 */
import { useState, type ReactNode } from 'react';
import { AREAS, GLOSSARY, LOVE_SITUATIONS, ageAt, areaName, calledIn, factsForMonth, LEANING, PACE, PACE_NAME, type BirthInput, type LoveSituation, type AreaId, type NewYearFact, type NewYearFacts, type NewYearReading, type NewYearReport, type ReadingAsk, type ReportLang, type TimeCertainty } from '@ziwei/core';
import type { Text } from '../../lib/i18n.js';
import type { SavedReading } from '../../lib/newyear.js';
import { PaidReading, ReadingPrices } from './ReadingPrices.js';
import { AboutText, Basis, Chapters, Rows, Situations } from './Scroll.js';
import { OldPassages, SourceList } from './Classics.js';
import { Script } from './Zodiac.js';
import { copyText } from '../../lib/clipboard.js';
import { toast } from '../../lib/toast.js';
import { SYSTEM, T, buyWords, costWords, creditsLine, earnLine, monthName } from './words.js';

/** The night, its orbits and the moon of the New Year pages. */
export function OrbitArt({ size = 150 }: { size?: number }) {
  const ticks = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const r = i % 6 === 0 ? 68 : 71;
    return `M${(80 + Math.cos(a) * r).toFixed(1)} ${(80 + Math.sin(a) * r).toFixed(1)}L${(80 + Math.cos(a) * 74).toFixed(1)} ${(80 + Math.sin(a) * 74).toFixed(1)}`;
  }).join('');
  return (
    <svg className="ny-orbit" viewBox="0 0 160 160" width={size} height={size} aria-hidden="true" fill="none">
      <circle cx="80" cy="80" r="74" stroke="#cbb9ff" strokeOpacity="0.45" strokeWidth="0.8" />
      <path d={ticks} stroke="#cbb9ff" strokeOpacity="0.6" strokeWidth="0.8" />
      <circle cx="80" cy="80" r="50" stroke="#cbb9ff" strokeOpacity="0.18" strokeWidth="0.8" />
      {[-24, 24, 0].map((a) => (
        <ellipse key={a} cx="80" cy="80" rx="70" ry="30" transform={`rotate(${a} 80 80)`} stroke="#cbb9ff" strokeOpacity={a ? 0.65 : 0.25} strokeWidth="0.9" />
      ))}
      <path d="M86 65a16 16 0 1 0 9 22a13.5 13.5 0 0 1-9-22z" fill="#eed9a9" />
      <path d="M97 62l1.4 3.6 3.6 1.4-3.6 1.4-1.4 3.6-1.4-3.6-3.6-1.4 3.6-1.4z" fill="#eed9a9" />
      {[[34, 44, 2], [128, 52, 2.4], [116, 118, 1.8], [50, 124, 2.2], [84, 7, 2.4]].map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r} fill="#eed9a9" />
      ))}
    </svg>
  );
}

const line = (lang: ReportLang, t: Text): string => t[lang];

// ---------------------------------------------------------------- before there is a report

export function Welcome({ lang, off, onSignIn, onSample }: { lang: ReportLang; off: boolean; onSignIn: () => void; onSample: () => void }) {
  return (
    <section className="ny-page ny-hero">
      <OrbitArt />
      <h2>{line(lang, T.name)}</h2>
      <p className="ny-sub">{line(lang, T.letter)}</p>
      <p className="ny-lead">{line(lang, off ? T.off : T.guestLead)}</p>
      {!off && <button type="button" className="ny-gold" onClick={onSignIn}>{line(lang, T.signIn)}</button>}
      <button type="button" className="ny-link" onClick={onSample}>{line(lang, T.sample)}</button>
      <p className="ny-fine">{line(lang, T.culture)}</p>
      <SourceList lang={lang} />
      <ReadingPrices lang={lang} />
    </section>
  );
}

export interface ProfileChoice { id: string; label: string; born: string; input?: BirthInput }
export interface ConfirmForm {
  profile: string; own: boolean; name: string; focus: AreaId; time: TimeCertainty | ''; context: string;
  /** minutes either side of an approximate time */
  spread: number;
  /** '' : no section on it */
  love: LoveSituation | '';
  health: boolean;
}
export const EMPTY_FORM: ConfirmForm = { profile: '', own: false, name: '', focus: 'career', time: '', context: '', spread: 120, love: '', health: false };
export const formReady = (f: ConfirmForm): boolean => !!f.profile && f.own && !!f.time && f.context.length <= 600;
/** Whether someone is of age when the year begins: below that, love is not offered. */
export const grown = (input: BirthInput | undefined): boolean => !input || ageAt(input, 2027) >= 18;

/** How sure a time of birth is, and for a rough one, how rough. */
export function TimeChoice({ lang, time, spread, onTime, onSpread }: { lang: ReportLang; time: TimeCertainty | ''; spread: number; onTime: (t: TimeCertainty) => void; onSpread: (m: number) => void }) {
  const note = time === 'approximate' ? T.timeApproxNote : time === 'unknown' ? T.timeUnknownNote : null;
  return (
    <fieldset>
      <legend>{line(lang, T.time)}</legend>
      <div className="ny-chips">
        {([['exact', T.timeExact], ['approximate', T.timeApprox], ['unknown', T.timeUnknown]] as const).map(([v, label]) => <Chip key={v} on={time === v} onClick={() => onTime(v)}>{line(lang, label)}</Chip>)}
      </div>
      {time === 'approximate' && (
        <div className="ny-chips" role="group" aria-label={line(lang, T.rangeTitle)}>
          <small>{line(lang, T.rangeTitle)}</small>
          {([[30, T.range30], [60, T.range60], [120, T.range120]] as const).map(([m, label]) => <Chip key={m} on={spread === m} onClick={() => onSpread(m)}>{line(lang, label)}</Chip>)}
        </div>
      )}
      {note && <p className="ny-fine">{line(lang, note)}</p>}
    </fieldset>
  );
}
export const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" className={on ? 'chip-btn active' : 'chip-btn'} aria-pressed={on} onClick={onClick}>{children}</button>
);
const LOVE_WORDS: Record<LoveSituation, Text> = { single: T.loveSingle, together: T.loveTogether, unsaid: T.loveUnsaid };
/** Single, with someone, or rather not said: asked, never guessed. */
export function LoveChoice({ lang, love, onLove, optional }: { lang: ReportLang; love: LoveSituation | ''; onLove: (l: LoveSituation | '') => void; optional: boolean }) {
  return (
    <div className="ny-chips">
      {LOVE_SITUATIONS.map((l) => <Chip key={l} on={love === l} onClick={() => onLove(l)}>{line(lang, LOVE_WORDS[l])}</Chip>)}
      {optional && <Chip on={!love} onClick={() => onLove('')}>{line(lang, T.loveNone)}</Chip>}
    </div>
  );
}

export function Confirm({ lang, profiles, form, onForm, unlimited, cost = 0, busy, problem, onCreate, onProfile, onSample }: {
  lang: ReportLang; profiles: ProfileChoice[]; form: ConfirmForm; onForm: (f: ConfirmForm) => void; unlimited: boolean; /** earned credits it costs; 0: free */ cost?: number; busy: boolean; problem: string | null;
  onCreate: () => void; onProfile: () => void; onSample: () => void;
}) {
  const set = (patch: Partial<ConfirmForm>) => onForm({ ...form, ...patch });
  if (!profiles.length) {
    return (
      <section className="ny-page ny-hero">
        <OrbitArt />
        <h2>{line(lang, T.name)}</h2>
        <p className="ny-lead">{line(lang, T.noProfile)}</p>
        <button type="button" className="ny-gold" onClick={onProfile}>{line(lang, T.toProfile)}</button>
        <button type="button" className="ny-link" onClick={onSample}>{line(lang, T.sample)}</button>
        <ReadingPrices lang={lang} />
      </section>
    );
  }
  const adult = grown(profiles.find((p) => p.id === form.profile)?.input);
  const called = calledIn({ ...(adult ? {} : { minor: true as const }) }, { love: 'unsaid', health: true });
  return (
    <section className="ny-page ny-confirm">
      <div className="ny-side">
        <OrbitArt />
        <h2>{line(lang, T.name)}</h2>
        <p className="ny-sub">{line(lang, T.letter)}</p>
      </div>
      <form
        className="ny-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (formReady(form) && !busy) onCreate();
        }}
      >
        <label>
          {line(lang, T.profile)}
          {/* never chosen for them when there are several: the last chart opened may be a friend's */}
          <select value={form.profile} onChange={(e) => set({ profile: e.target.value, own: false })}>
            <option value="" disabled>{line(lang, T.choose)}</option>
            {profiles.map((p) => <option key={p.id} value={p.id}>{p.label} · {p.born}</option>)}
          </select>
        </label>
        <label className="ny-check">
          <input type="checkbox" checked={form.own} disabled={!form.profile} onChange={(e) => set({ own: e.target.checked })} />
          {line(lang, T.own)}
        </label>
        <TimeChoice lang={lang} time={form.time} spread={form.spread} onTime={(time) => set({ time })} onSpread={(spread) => set({ spread })} />
        <fieldset>
          <legend>{line(lang, T.priority)}</legend>
          <div className="ny-chips">
            {/* love or health as the priority is a choice of that section too */}
            {AREAS.map((a) => <Chip key={a} on={form.focus === a} onClick={() => set({ focus: a, ...(a === 'relationships' && adult && !form.love ? { love: 'unsaid' as const } : {}), ...(a === 'routines' ? { health: true } : {}) })}>{areaName(a, called)[lang]}</Chip>)}
          </div>
        </fieldset>
        {adult && (
          <fieldset className="ny-choice">
            <legend>{line(lang, T.askLove)}</legend>
            <small>{line(lang, T.askLoveNote)}</small>
            <LoveChoice lang={lang} love={form.love} onLove={(love) => set({ love, ...(!love && form.focus === 'relationships' ? { focus: 'career' as const } : {}) })} optional />
            {form.love && <small>{line(lang, T.loveNoPromise)}</small>}
          </fieldset>
        )}
        <fieldset className="ny-choice">
          <legend>{line(lang, T.askHealth)}</legend>
          <small>{line(lang, T.askHealthNote)}</small>
          <div className="ny-chips">
            <Chip on={form.health} onClick={() => set({ health: true })}>{line(lang, T.healthYes)}</Chip>
            <Chip on={!form.health} onClick={() => set({ health: false, ...(form.focus === 'routines' ? { focus: 'career' as const } : {}) })}>{line(lang, T.healthNo)}</Chip>
          </div>
        </fieldset>
        <label>
          {line(lang, T.context)}
          <textarea rows={3} maxLength={600} value={form.context} onChange={(e) => set({ context: e.target.value })} />
          <small>{line(lang, T.contextNote)}</small>
        </label>
        <label>
          {line(lang, T.nickname)}
          <input type="text" maxLength={30} value={form.name} onChange={(e) => set({ name: e.target.value })} />
          <small>{line(lang, T.nicknameNote)}</small>
        </label>
        <p className="ny-fine">{line(lang, T.store)}</p>
        {problem && <p className="z-note bad" role="alert">{problem}</p>}
        <button type="submit" className="ny-gold" disabled={!formReady(form) || busy}>{cost ? costWords(cost, lang) : line(lang, unlimited ? T.createVip : T.create)}</button>
        <p className="ny-under">{unlimited ? line(lang, T.svip) : cost ? line(lang, T.intact) : `${line(lang, T.onceOnly)}${lang === 'zh' ? '' : ' '}${line(lang, T.intact)}${lang === 'zh' ? '。' : '.'}`}</p>
        <button type="button" className="ny-link" onClick={onSample}>{line(lang, T.sample)}</button>
      </form>
      <SourceList lang={lang} />
      <ReadingPrices lang={lang} />
    </section>
  );
}

export function Writing({ lang, kind, ended, onAgain, onClose, picks, onPick, paid }: {
  paid?: boolean;
  lang: ReportLang; kind: 'report' | 'reading' | 'group'; ended?: string | null; onAgain?: () => void; onClose?: () => void; picks?: string[]; onPick?: (q: string) => void;
}) {
  return (
    <section className={kind === 'reading' ? 'ny-box ny-writing' : 'ny-page ny-hero'} role="status">
      {kind !== 'reading' && <OrbitArt />}
      <h2>{line(lang, kind === 'report' ? T.waitTitle : kind === 'group' ? T.groupWait : T.waitReading)}</h2>
      {ended ? <p className="ny-lead">{ended}</p> : (
        <>
          <span className="ny-dots" aria-hidden="true"><i /><i /><i /></span>
          <p className="ny-lead">{line(lang, T.waitNote)}</p>
          {paid && <p className="ny-fine">{lang === 'zh' ? '扣次结果待确认时，会暂存已生成的解读以便恢复。请勿重复提交。交付后服务器保留结果 24 小时。'
            : 'While redemption is pending, the generated reading is held for recovery. Do not resubmit. The server retains it for 24 hours after delivery.'}</p>}
        </>
      )}
      {picks?.map((q) => <button key={q} type="button" className="ny-ask" onClick={() => onPick?.(q)}>{q}</button>)}
      {ended && (
        <div className="ny-row">
          {onAgain && !picks?.length && <button type="button" className="ny-gold" onClick={onAgain}>{line(lang, T.again)}</button>}
          {onClose && <button type="button" className="ny-link" onClick={onClose}>{line(lang, T.dismiss)}</button>}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- what a text rests on

const day = (d: string, lang: ReportLang): string => {
  const [y, m, n] = d.split('-').map(Number);
  return lang === 'zh' ? `${y} 年 ${m} 月 ${n} 日` : new Date(Date.UTC(y!, m! - 1, n!)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
};
export const span = (f: Pick<NewYearFact, 'from' | 'to'>, lang: ReportLang): string =>
  !f.from ? T.wholeYear[lang] : !f.to || f.to === f.from ? day(f.from, lang) : `${day(f.from, lang)} ${lang === 'zh' ? '至' : 'to'} ${day(f.to, lang)}`;
export const factsOf = (facts: NewYearFacts, refs: readonly string[]): NewYearFact[] => refs.flatMap((id) => facts.facts.filter((f) => f.id === id));

export function FactCard({ fact, lang }: { fact: NewYearFact; lang: ReportLang }) {
  return (
    <article className="ny-fact">
      <header><b>{SYSTEM[fact.system][lang]}</b><span>{span(fact, lang)}</span></header>
      <p>{fact.said[lang]}</p>
      {fact.detail && <p className="ny-theme"><span>{line(lang, T.behind)}</span> {fact.detail[lang]}</p>}
      {fact.derived && <small>{line(lang, T.derived)}</small>}
      {fact.theme && (
        <>
          <p className="ny-theme"><span>{line(lang, T.theme)}</span> {fact.theme[lang]}</p>
          <small>{line(lang, T.unreviewed)}</small>
        </>
      )}
      <details>
        <summary>{line(lang, T.fields)}</summary>
        <dl>
          {Object.entries(fact.fields).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          <div><dt>{line(lang, T.rule)}</dt><dd>{fact.rule}</dd></div>
          <div><dt>ID</dt><dd>{fact.id}</dd></div>
        </dl>
      </details>
    </article>
  );
}

export function Evidence({ facts, refs, lang, onClose }: { facts: NewYearFacts; refs: readonly string[]; lang: ReportLang; onClose: () => void }) {
  return (
    <div className="modal-mask" role="dialog" aria-modal="true" aria-label={line(lang, T.evidence)} onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="modal panel ny-evidence">
        <h2>{line(lang, T.evidence)}</h2>
        <p className="ny-fine">{line(lang, T.school)}{lang === 'zh' ? '：' : ': '}{facts.school.said[lang]}</p>
        <div className="ny-facts">{factsOf(facts, refs).map((f) => <FactCard key={f.id} fact={f} lang={lang} />)}</div>
        <div className="btn-row modal-actions"><button type="button" className="btn ghost" autoFocus onClick={onClose}>{line(lang, T.close)}</button></div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the report

export type ReportTab = 'scroll' | 'letter' | 'together' | 'classics' | 'love' | 'health' | 'areas' | 'months' | 'charts' | 'readings';
export const REPORT_TABS: [ReportTab, Text][] = [
  ['scroll', T.tabScroll], ['letter', T.tabLetter], ['together', T.tabTogether], ['classics', T.tabClassics], ['love', T.tabLove], ['health', T.tabHealth], ['areas', T.tabAreas], ['months', T.tabMonths], ['charts', T.tabCharts], ['readings', T.tabReadings],
];
/** The tabs of one report: a section it does not have is not offered. */
export const tabsOf = (r: NewYearReport): [ReportTab, Text][] => REPORT_TABS.filter(([id]) => (id !== 'together' && id !== 'classics' && id !== 'love' && id !== 'health') || !!r[id]).map(([id, label]) => (id === 'areas' && (r.love || r.health) ? [id, T.otherAreas] : [id, label]));

export interface ReportViewProps {
  lang: ReportLang;
  name: string;
  report: NewYearReport;
  facts: NewYearFacts;
  focus: AreaId;
  tab: ReportTab;
  onTab: (t: ReportTab) => void;
  expert: boolean;
  onExpert: (on: boolean) => void;
  onEvidence: (refs: string[]) => void;
  /** ask about a passage, a month or a topic; absent: a sample, nothing can be asked */
  onAsk?: ((ask: ReadingAsk) => void) | undefined;
  onAction?: ((title: string, on: string) => void) | undefined;
  /** the day a check-in is offered for, a month from now */
  checkIn: string;
  /** the current month in 2027, 1 to 12; 0 outside it */
  now: number;
  readings: ReactNode;
  /** the whole of it as one sheet, in the look that was chosen (NewYearView.tsx) */
  scroll: ReactNode;
  /** what follows the whole text on its own tab: the questions it leaves open */
  after?: ReactNode;
}

export function ReportView(p: ReportViewProps) {
  const { lang, report, facts, expert } = p;
  const why = (refs: string[], passage: string, area?: AreaId) => (
    <>
      {expert && <ul className="ny-refs">{factsOf(facts, refs).map((f) => <li key={f.id}>{f.said[lang]} <span>{span(f, lang)}</span></li>)}</ul>}
      <div className="ny-row ny-why">
        <button type="button" className="ny-text" onClick={() => p.onEvidence(refs)}>{line(lang, T.why)}</button>
        {p.onAsk && <button type="button" className="ny-text" onClick={() => p.onAsk!({ kind: 'followup', question: '', passage: passage.slice(0, 8000), ...(area ? { area } : {}) })}>{line(lang, T.askThis)}</button>}
      </div>
    </>
  );
  // the reader's own priority first
  const called = calledIn(facts, { love: report.love?.situation, health: report.health });
  const areas = [...report.areas].sort((a, b) => Number(b.id === p.focus) - Number(a.id === p.focus)).filter((a) => !(a.id === 'relationships' && report.love) && !(a.id === 'routines' && report.health));
  const threads = new Map((facts.threads ?? []).map((t) => [t.id, t]));
  const tabs = tabsOf(report);
  const strip = (
    <div className="ny-tabs" role="tablist">
      {tabs.map(([id, label]) => (
        <button key={id} type="button" role="tab" aria-selected={p.tab === id} className={p.tab === id ? 'active' : undefined} onClick={() => p.onTab(id)}>{line(lang, label)}</button>
      ))}
    </div>
  );
  if (p.tab === 'scroll') return <div className="ny-sheet"><div className="ny-page ny-strip">{strip}</div>{p.scroll}{p.after}<div className="ny-page ny-strip"><SourceList lang={lang} /></div></div>;
  return (
    <article className="ny-page ny-report" lang={lang === 'zh' ? 'zh-CN' : 'en'}>
      <header className="ny-head">
        <span className="ny-kicker">{line(lang, T.ahead)}</span>
        <h2>{report.title}</h2>
      </header>
      {strip}
      {p.tab !== 'readings' && (
        <div className="seg small ny-mode" role="group">
          <button type="button" className={expert ? 'seg-btn' : 'seg-btn active'} aria-pressed={!expert} onClick={() => p.onExpert(false)}>{line(lang, T.plain)}</button>
          <button type="button" className={expert ? 'seg-btn active' : 'seg-btn'} aria-pressed={expert} onClick={() => p.onExpert(true)}>{line(lang, T.expert)}</button>
        </div>
      )}

      {p.tab === 'letter' && (
        <div className="ny-letter">
          <p className="ny-hello">{lang === 'zh' ? `${p.name ? `${p.name}，` : ''}新年好。` : `Happy New Year${p.name ? `, ${p.name}` : ''}.`}</p>
          {report.letter.map((t, i) => <p key={i}>{t}</p>)}
          {report.overlooked && <aside><b>{line(lang, T.overlooked)}</b><p>{report.overlooked}</p></aside>}
          <AboutText of={report} lang={lang} />
          {why(report.systems.map((s) => s.refs[0]!).filter(Boolean), report.letter.join('\n'))}
          <button type="button" className="ny-text gold" onClick={() => p.onTab('charts')}>{line(lang, T.explore)} ›</button>
          {report.actions.length > 0 && <h3>{line(lang, T.yourActions)}</h3>}
          <ol className="ny-actions">{report.actions.map((a, i) => <Action key={i} lang={lang} action={a} checkIn={p.checkIn} onAdd={p.onAction} />)}</ol>
        </div>
      )}

      {p.tab === 'together' && report.together && (
        <div className="ny-areas">
          {report.together.opening && <p className="ny-lead">{report.together.opening}</p>}
          {report.together.threads.map((t) => (
            <section key={t.id}>
              <h3>{areaName(t.id, called)[lang]}</h3>
              {threads.has(t.id) && (
                <ul className="ny-voices">
                  <li><b>{line(lang, T[threads.get(t.id)!.relation === 'differ' ? 'differs' : threads.get(t.id)!.relation])}</b></li>
                  {threads.get(t.id)!.voices.map((v) => <li key={v.system}><span>{SYSTEM[v.system][lang]}</span> {LEANING[v.lean][lang]} <small>{PACE_NAME[PACE[v.lean]][lang]}</small></li>)}
                  {threads.get(t.id)!.lead && <li>{lang === 'zh' ? `先听${SYSTEM[threads.get(t.id)!.lead!.system].zh}：${threads.get(t.id)!.lead!.why.zh}` : `Follow ${SYSTEM[threads.get(t.id)!.lead!.system].en} first: ${threads.get(t.id)!.lead!.why.en}`}</li>}
                </ul>
              )}
              {t.text && <p>{t.text}</p>}
              {t.ask && <p className="ny-do">{t.ask}</p>}
              {why(threads.get(t.id)?.voices.flatMap((v) => v.refs) ?? [], `${t.text}\n${t.ask}`, t.id)}
            </section>
          ))}
          {report.together.dates && <section><h3>{line(lang, T.turnsTitle)}</h3><p>{report.together.dates}</p></section>}
          <p className="ny-fine">{line(lang, T.leaningNote)}</p>
        </div>
      )}

      {p.tab === 'classics' && report.classics && (
        <div className="sc ny-chapter">
          <section className="sc-part">
            <header><p className="sc-kicker">{T.classicsSub[lang]}</p><h2>{T.classicsTitle[lang]}</h2></header>
            <p className="sc-fine">{T.classicsNote[lang]}</p>
            <OldPassages books={report.classics} lang={lang} rests={(refs) => expert && <Basis lang={lang} facts={factsOf(facts, refs)} />} />
          </section>
          {why([...new Set(report.classics.flatMap((b) => b.refs))], report.classics.map((b) => `${b.year}\n${b.you}`).join('\n'))}
          <SourceList lang={lang} />
        </div>
      )}

      {(p.tab === 'love' || p.tab === 'health') && report[p.tab] && (
        <div className="sc ny-chapter">
          <Chapters report={report} facts={facts} lang={lang} basis={expert} only={p.tab} />
          {why(report[p.tab]!.refs, report[p.tab]!.text.join('\n'), p.tab === 'love' ? 'relationships' : 'routines')}
        </div>
      )}

      {p.tab === 'areas' && (
        <div className="ny-areas">
          {areas.map((a) => (
            <section key={a.id} className={a.id === p.focus ? 'first' : undefined}>
              <span className="ny-kicker">{areaName(a.id, called)[lang]}</span>
              {a.headline && <h3>{a.headline}</h3>}
              <Rows of={[[line(lang, T.opportunity), a.opportunity], [line(lang, T.constraint), a.constraint], [line(lang, T.action), a.action], [line(lang, T.example), a.example]]} />
              {why(a.refs, [a.headline, a.opportunity, a.constraint, a.action, a.example].filter(Boolean).join('\n'), a.id)}
            </section>
          ))}
        </div>
      )}

      {p.tab === 'months' && (
        <div className="ny-months">
          {[0, 1, 2, 3].map((q) => [q, report.seasons[q] ?? ''] as const).map(([q, season]) => (
            <section key={q}>
              <h3><span className="ny-kicker">{lang === 'zh' ? `第${'一二三四'[q]}季度` : `Q${q + 1}`}</span>{season}</h3>
              {report.months.filter((m) => Math.ceil(m.month / 3) === q + 1).map((m) => (
                <div key={m.month} className={m.month === p.now ? 'ny-month now' : 'ny-month'}>
                  <b>{monthName(m.month, lang)}</b>
                  <div>
                    {m.observation && <p>{m.observation}</p>}
                    {m.action && <p className="ny-do">{m.action}</p>}
                    {expert && <ul className="ny-refs">{factsOf(facts, m.refs).map((f) => <li key={f.id}>{f.said[lang]}</li>)}</ul>}
                    <details>
                      <summary>{line(lang, T.dates)}</summary>
                      <ul className="ny-refs">
                        {factsForMonth(facts, m.month).filter((f) => f.months && f.from && f.id.includes('.month.')).map((f) => <li key={f.id}>{f.said[lang]}</li>)}
                      </ul>
                      <p className="ny-fine">{line(lang, T.datesNote)}</p>
                    </details>
                    <div className="ny-row ny-why">
                      <button type="button" className="ny-text" onClick={() => p.onEvidence(m.refs)}>{line(lang, T.why)}</button>
                      {p.onAsk && <button type="button" className="ny-text" onClick={() => p.onAsk!({ kind: 'month', month: m.month, question: '' })}>{line(lang, T.askMonth)}</button>}
                    </div>
                  </div>
                </div>
              ))}
            </section>
          ))}
        </div>
      )}

      {p.tab === 'charts' && (
        <div className="ny-charts">
          {report.systems.filter((s) => s.text).map((s) => (
            <section key={s.system}>
              <h3>{SYSTEM[s.system][lang]}</h3>
              <p>{s.text}</p>
              {why(s.refs, s.text)}
            </section>
          ))}
          {facts.disagreements.length > 0 && <section><h3>{line(lang, T.differ)}</h3>{facts.disagreements.map((d) => <p key={d.en}>{d[lang]}</p>)}</section>}
          {facts.omitted.length > 0 && <section><h3>{line(lang, T.omitted)}</h3>{facts.omitted.map((o) => <p key={o.said.en}>{o.said[lang]}</p>)}</section>}
          <section>
            <h3>{line(lang, T.glossary)}</h3>
            <dl className="ny-glossary">{GLOSSARY.map((g) => <div key={g.term.en}><dt>{g.term[lang]}</dt><dd>{g.means[lang]}</dd></div>)}</dl>
          </section>
          <p className="ny-fine">{line(lang, T.school)}{lang === 'zh' ? '：' : ': '}{facts.school.said[lang]}</p>
        </div>
      )}

      {p.tab === 'readings' && p.readings}

      <footer className="ny-fine">{line(lang, T.generated)}{lang === 'zh' ? '。' : '. '}{line(lang, T.culture)}</footer>
    </article>
  );
}

function Action({ lang, action, checkIn, onAdd }: { lang: ReportLang; action: { title: string; detail: string }; checkIn: string; onAdd?: ((title: string, on: string) => void) | undefined }) {
  const [on, setOn] = useState(checkIn);
  const [open, setOpen] = useState(false);
  return (
    <li>
      {action.title && <b>{action.title}</b>}
      {action.detail && <p>{action.detail}</p>}
      {onAdd && action.title && (open ? (
        <div className="ny-row">
          <label className="ny-inline">{line(lang, T.checkOn)} <input type="date" value={on} onChange={(e) => setOn(e.target.value)} /></label>
          <button type="button" className="chip-btn accent" disabled={!on} onClick={() => { onAdd(action.title, on); setOpen(false); }}>{line(lang, T.toToday)}</button>
        </div>
      ) : <button type="button" className="ny-text" onClick={() => setOpen(true)}>{line(lang, T.toToday)}</button>)}
    </li>
  );
}

// ---------------------------------------------------------------- in-depth readings

export function ReadingText({ lang, reading, onEvidence }: { lang: ReportLang; reading: NewYearReading; onEvidence: (refs: string[]) => void }) {
  return (
    <div className="ny-reading" lang={lang === 'zh' ? 'zh-CN' : 'en'}>
      {reading.answer.map((t, i) => <p key={i}>{t}</p>)}
      {reading.basis.text && <><h4>{line(lang, T.basis)}</h4><p>{reading.basis.text}</p></>}
      <button type="button" className="ny-text" onClick={() => onEvidence(reading.basis.refs)}>{line(lang, T.why)}</button>
      {reading.classics && reading.classics.length > 0 && <div className="sc ny-chapter"><h3>{T.classicsTitle[lang]}</h3><OldPassages books={reading.classics} lang={lang} /></div>}
      <Situations of={reading.situations} />
      {reading.words && <><h4>{line(lang, T.words)}</h4><Script of={reading.words} lang={lang} copy={(text) => <button type="button" className="ny-text" onClick={() => void copyText(text).then((ok) => ok && toast(T.scriptCopied[lang], { tone: 'success' }))}>{line(lang, T.scriptCopy)}</button>} /></>}
      {reading.check && <><h4>{line(lang, T.check)}</h4><p>{reading.check}</p></>}
      <AboutText of={reading} lang={lang} />
    </div>
  );
}

export interface ReadingsProps {
  lang: ReportLang;
  report: NewYearReport;
  focus: AreaId;
  readings: SavedReading[];
  /** the question being put; null: none open */
  ask: ReadingAsk | null;
  onAskChange: (ask: ReadingAsk | null) => void;
  saved: ReadingAsk | null;
  available: number;
  perReferral: number;
  campaignOn: boolean;
  unlimited: boolean;
  generationOn: boolean;
  busy: boolean;
  problem: string | null;
  /** the birth details must be chosen again (a report brought from another device) */
  rechoose?: ReactNode;
  waiting?: ReactNode;
  open: string | null;
  onOpen: (id: string | null) => void;
  onStart: () => void;
  shopAbove?: boolean;
  paid?: { user: string; onUse: () => void };
  /** the reader is under eighteen: no question about love is offered */
  minor?: boolean;
  /** how they stand, as they said it for the report */
  love?: LoveSituation | undefined;
  onSaveQuestion: () => void;
  onInvite: () => void;
  onEvidence: (refs: string[]) => void;
}

export function Readings(p: ReadingsProps) {
  const { lang, ask } = p;
  const ready = !!ask?.question.trim();
  const called = calledIn({ ...(p.minor ? { minor: true as const } : {}) }, { love: 'unsaid', health: true });
  return (
    <div className="ny-readings">
      <p className="ny-balance">
        <b>{p.unlimited ? line(lang, T.svip) : (lang === 'zh' ? '赠送次数 · ' : 'Gift balance · ') + creditsLine(p.available, lang)}</b>
        {!p.unlimited && p.available === 0 && p.campaignOn && <span>{earnLine(p.perReferral, lang)}</span>}
        {!p.unlimited && p.available > 0 && <span>{line(lang, T.creditsNote)}</span>}
      </p>
      {!p.shopAbove && !p.unlimited && !ask && <ReadingPrices key={p.readings.length} lang={lang} shop />}
      {p.waiting}
      {p.saved && !ask && <button type="button" className="ny-ask saved" onClick={() => p.onAskChange(p.saved)}><small>{line(lang, T.savedQ)}</small>{p.saved.question}</button>}
      <h3>{line(lang, T.askTitle)}</h3>
      {!ask && (
        <>
          {p.report.questions.map((q) => (
            <button key={q.text} type="button" className="ny-ask" onClick={() => p.onAskChange({ kind: 'topic', area: q.area, question: q.text })}><small>{areaName(q.area, called)[lang]}</small>{q.text}</button>
          ))}
          <div className="ny-chips">
            <button type="button" className="chip-btn" onClick={() => p.onAskChange({ kind: 'topic', area: p.focus, question: '' })}>{line(lang, T.kindTopic)}</button>
            <button type="button" className="chip-btn" onClick={() => p.onAskChange({ kind: 'month', month: 1, question: '' })}>{line(lang, T.kindMonth)}</button>
          </div>
        </>
      )}
      {ask && (
        <form
          className="ny-form ny-box"
          onSubmit={(e) => {
            e.preventDefault();
            if (ready && !p.busy && !p.rechoose && p.generationOn && (p.unlimited || p.available > 0)) p.onStart();
          }}
        >
          {ask.kind === 'topic' && (
            <div className="ny-chips">
              {AREAS.map((a) => <Chip key={a} on={ask.area === a} onClick={() => { const { love: _, ...rest } = ask; p.onAskChange({ ...rest, area: a, ...(a === 'relationships' && p.love ? { love: p.love } : {}) }); }}>{areaName(a, called)[lang]}</Chip>)}
            </div>
          )}
          {ask.kind === 'topic' && ask.area === 'relationships' && !p.minor && <LoveChoice lang={lang} love={ask.love ?? 'unsaid'} onLove={(l) => p.onAskChange({ ...ask, love: l || 'unsaid' })} optional={false} />}
          {ask.kind === 'topic' && ask.area === 'routines' && <p className="ny-fine">{line(lang, T.askHealthNote)}</p>}
          {ask.kind === 'month' && (
            <label>
              {line(lang, T.kindMonth)}
              <select value={ask.month} onChange={(e) => p.onAskChange({ ...ask, month: Number(e.target.value) })}>
                {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{monthName(i + 1, lang)}</option>)}
              </select>
            </label>
          )}
          {ask.kind === 'followup' && <blockquote><small>{line(lang, T.passage)}</small>{ask.passage}</blockquote>}
          <label>
            {line(lang, T.question)}
            <textarea rows={2} maxLength={300} value={ask.question} autoFocus onChange={(e) => p.onAskChange({ ...ask, question: e.target.value })} />
          </label>
          {p.rechoose}
          {p.problem && <p className="z-note bad" role="alert">{p.problem}</p>}
          {!p.generationOn ? <p className="ny-fine">{line(lang, T.off)}</p>
            : p.unlimited ? <button type="submit" className="ny-gold" disabled={!ready || p.busy || !!p.rechoose}>{line(lang, T.startVip)}</button>
            : p.available > 0 ? <button type="submit" className="ny-gold" disabled={!ready || p.busy || !!p.rechoose}>{buyWords(ask, lang, p.minor)}</button>
            : <button type="button" className="ny-gold" disabled={!ready} onClick={p.onSaveQuestion}>{line(lang, p.campaignOn ? T.save : T.saveOnly)}</button>}
          {p.paid && p.generationOn && !p.unlimited && p.available === 0 &&
            <PaidReading key={p.paid.user} lang={lang} user={p.paid.user} disabled={!ready || p.busy || !!p.rechoose} onUse={p.paid.onUse} />}
          <button type="button" className="ny-link" onClick={() => p.onAskChange(null)}>{line(lang, T.keepReading)}</button>
        </form>
      )}
      <h3>{line(lang, T.mine)}</h3>
      {!p.readings.length && <p className="ny-fine">{line(lang, T.noReadings)}</p>}
      {p.readings.map((r) => (
        <section key={r.id} className="ny-box">
          <small>{r.ask.kind === 'month' && r.ask.month ? monthName(r.ask.month, lang) : r.ask.area ? areaName(r.ask.area, called)[lang] : line(lang, T.kindFollow)}</small>
          <h4>{r.ask.question}</h4>
          {p.open === r.id && <ReadingText lang={r.lang} reading={r.reading} onEvidence={p.onEvidence} />}
          <div className="ny-row">
            <button type="button" className="chip-btn accent" onClick={() => p.onOpen(p.open === r.id ? null : r.id)}>{line(lang, p.open === r.id ? T.close : T.reread)}</button>
            <button type="button" className="chip-btn" onClick={() => p.onAskChange(r.ask)}>{line(lang, T.angle)}</button>
          </div>
        </section>
      ))}
      {!p.unlimited && p.available === 0 && p.campaignOn && !ask && <button type="button" className="ny-gold" onClick={p.onInvite}>{line(lang, T.invite)}</button>}
    </div>
  );
}
