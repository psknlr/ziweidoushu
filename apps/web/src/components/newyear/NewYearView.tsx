/**
 * Discover → 2027: the free annual report and its in-depth readings (lib/newyear.ts asks and keeps, the site decides:
 * cloud/zixi/src/newyear-ledger.ts). A visitor reads a sample; someone signed in confirms their own profile once,
 * waits, and then has a report to reread, export, ask about and delete.
 */
import { useEffect, useMemo, useState } from 'react';
import { FROM_REPORT, asksOf, type BirthInput, type ReadingAsk, type ReportLang } from '@ziwei/core';
import { tr, useLang } from '../../lib/i18n.js';
import { saveTextFile } from '../../lib/export-file.js';
import type { Profile } from '../../lib/profiles.js';
import { refreshQuota, useTaoAccount } from '../../lib/taochronos.js';
import { localDate, newTaskOn } from '../../lib/tasks.js';
import { toast } from '../../lib/toast.js';
import { tasksStore } from '../../lib/zixi-stores.js';
import { priceNow, useNewYear, type NewYearBalance } from '../../lib/newyear-status.js';
import { askReading, askReport, attachChart, deleteReport, dismiss, fetchReport, keepDraft, kick, reportText, shelf, shelfOf, type ReportChart, type SavedReport, type Waiting } from '../../lib/newyear.js';
import type { NavigateTarget } from '../TodayView.js';
import { Confirm, EMPTY_FORM, Evidence, ReadingText, Readings, ReportView, Welcome, grown, Writing, type ConfirmForm, type ReportTab } from './parts.js';
import { SAMPLE_ASK, SAMPLE_NAME, SAMPLE_READING, SAMPLE_REPORT, sampleFacts } from './sample.js';
import { CastleEntry } from './CastleEntry.js';
import { GroupView } from './GroupView.js';
import { Signs } from './Signs.js';
import { GoOn } from './YearBook.js';
import { YearScroll } from './Scroll.js';
import { linesOf, type ShareSource } from '../../lib/share-lines.js';
import { Kept } from './SheetTools.js';
import { ReadingPrices } from './ReadingPrices.js';
import { T, costWords, endedWords, refusedWords } from './words.js';
import './newyear.css';

export interface NewYearViewProps {
  profiles: Profile[];
  /** the chart open now, saved or not */
  lastInput: BirthInput | null;
  preset: string;
  contact: string;
  onNavigate: (target: NavigateTarget) => void;
  /** puts a question into the chat box, for its writer to send */
  onAsk?: ((text: string) => void) | undefined;
}

const born = (i: BirthInput): string => `${i.year}-${String(i.month).padStart(2, '0')}-${String(i.day).padStart(2, '0')}`;
const same = (a: BirthInput, b: BirthInput): boolean => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
const CURRENT = 'current';

function PlayOption({ onNavigate }: Pick<NewYearViewProps, 'onNavigate'>) {
  const zh = useLang() === 'zh';
  return <aside className="ny-alternate">
    <span>{zh ? '也可以先玩一局，再看年报' : 'Play a round before your outlook'}</span>
    <CastleEntry onNavigate={onNavigate} />
  </aside>;
}

export function NewYearView(props: NewYearViewProps) {
  const lang = useLang();
  const { balance } = useNewYear();
  const [who, setWho] = useState<'me' | 'several' | 'sign'>('me');
  return (
    <div className="ny-wrap" id="ny-shop">
      {(!balance?.hasReport || balance.unlimited) && <PlayOption onNavigate={props.onNavigate} />}
      <div className="seg ny-who" role="group">
        {([['me', T.meTab], ['several', T.groupTab], ['sign', T.signTab]] as const).map(([id, label]) => (
          <button key={id} type="button" className={who === id ? 'seg-btn active' : 'seg-btn'} aria-pressed={who === id} onClick={() => setWho(id)}>{tr(lang, label)}</button>
        ))}
      </div>
      {who === 'sign' ? <Signs mine={props.lastInput ?? props.profiles[0]?.input} onFull={() => setWho('me')} onAsk={props.onAsk} /> : who === 'several' ? <Several {...props} /> : <YearContent {...props} />}
    </div>
  );
}

/** The profiles of this device, and the chart that is open when it is none of them. */
function useChoices(profiles: Profile[], lastInput: BirthInput | null) {
  const lang = useLang();
  return useMemo(() => {
    const list = profiles.map((p) => ({ id: p.id, label: p.name, born: born(p.input), input: p.input }));
    return lastInput && !profiles.some((p) => same(p.input, lastInput)) ? [...list, { id: CURRENT, label: tr(lang, T.open), born: born(lastInput), input: lastInput }] : list;
  }, [profiles, lastInput, lang]);
}
function Several({ profiles, lastInput, preset, onNavigate }: NewYearViewProps) {
  const { state, me } = useTaoAccount();
  return <GroupView user={state === 'in' ? (me?.user ?? null) : null} choices={useChoices(profiles, lastInput)} preset={preset} onSignIn={() => onNavigate({ view: 'you' })} />;
}

/** What the next annual report would be, and what it takes: with the three read together where that can be had; null: none now. */
export function planOf(b: Pick<NewYearBalance, 'gift' | 'combined' | 'available' | 'unlimited'>): { combined: boolean; cost: number } | null {
  const price = priceNow(b.combined, b);
  if (price === 0) return { combined: true, cost: 0 };
  if (b.unlimited || b.gift === 'ready') return { combined: false, cost: 0 };
  return price === null ? null : { combined: true, cost: price };
}

function YearContent({ profiles, lastInput, preset, contact, onNavigate, onAsk }: NewYearViewProps) {
  const lang = useLang();
  const { state, me } = useTaoAccount();
  const user = state === 'in' ? (me?.user ?? null) : null;
  const { balance, offer } = useNewYear();
  const all = shelf.use();
  const { reports, waiting, draft } = useMemo(() => shelfOf(all, user), [all, user]);
  const [sample, setSample] = useState(false);
  const [form, setForm] = useState<ConfirmForm>(EMPTY_FORM);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (!user) return;
    kick(0);
    void refreshQuota();
  }, [user]);

  const choices = useChoices(profiles, lastInput);
  const generationOn = (balance ?? offer)?.generationOn ?? false;

  if (sample) return <Sample onBack={() => setSample(false)} />;
  const toSample = () => setSample(true);
  if (!user) return <Welcome lang={lang} off={state === 'none' || (!!offer && !offer.generationOn)} onSignIn={() => onNavigate({ view: 'you' })} onSample={toSample} />;

  const writing = waiting.find((w) => w.kind === 'report');
  if (writing) {
    const again = async () => {
      if (!writing.chart) return;
      dismiss(writing.id);
      const r = await askReport(writing.name, writing.chart, writing.lang);
      if (!r.ok) setProblem(refusedWords(r, lang));
    };
    return <Writing lang={lang} kind="report" ended={writing.ended ? endedWords(writing.ended.reason, lang) : null} onAgain={() => void again()} onClose={() => dismiss(writing.id)} />;
  }

  // one that nothing was used for is shown while it is the newest: the site counts another, or none
  const report = balance?.report && !balance.unlimited && !reports[0]?.uncounted ? reports.find(r => r.id === balance.report) : reports[0];
  const plan = balance && generationOn ? planOf(balance) : null;
  if (report && !creating) {
    return <MyReport onAsk={onAsk} key={report.id} report={report} upgrade={plan && (report.uncounted || (plan.combined && !report.report.together)) ? plan.cost : null} waiting={waiting.filter((w) => w.kind === 'reading' && w.report === report.id)} draft={draft?.report === report.id ? draft.ask : null} choices={choices} contact={contact} onNavigate={onNavigate} onAnother={() => setCreating(true)} />;
  }

  // the site knows a report this device does not have
  if (balance && !creating && balance.gift !== 'ready' && !(balance.unlimited && !balance.report)) {
    const bring = async () => {
      setBusy(true);
      const r = await fetchReport(balance.report!);
      setBusy(false);
      if (r === 'gone') setGone(true);
      else if (r === 'unavailable') toast(refusedWords({ ok: false, why: 'unavailable' }, lang), { tone: 'error' });
    };
    return (
      <section className="ny-page ny-hero">
        <h2>{tr(lang, T.name)}</h2>
        <ReadingPrices lang={lang} shop />
        {balance.hasReport && !balance.unlimited && <PlayOption onNavigate={onNavigate} />}
        <p className="ny-lead">{tr(lang, balance.gift === 'held' ? T.cardWaitingSub : balance.report ? (gone ? T.fetchGone : T.elsewhere) : T.used)}</p>
        {balance.report && !gone && <button type="button" className="ny-gold" disabled={busy} onClick={() => void bring()}>{tr(lang, T.fetch)}</button>}
        {plan && <button type="button" className="ny-link" onClick={() => setCreating(true)}>{tr(lang, T.another)}</button>}
        <button type="button" className="ny-link" onClick={toSample}>{tr(lang, T.sample)}</button>
      </section>
    );
  }
  if (balance && !generationOn) return <Welcome lang={lang} off onSignIn={() => undefined} onSample={toSample} />;

  const create = async () => {
    const chosen = choices.find((c) => c.id === form.profile);
    if (!chosen || !form.time) return;
    const chart: ReportChart = { input: chosen.input, preset, time: form.time, focus: form.focus, ...(form.context.trim() ? { context: form.context.trim() } : {}),
      ...(form.time === 'approximate' && form.spread !== 120 ? { spread: form.spread } : {}), ...(plan?.combined ? { combined: true as const } : {}),
      ...(form.love && grown(chosen.input) ? { love: form.love } : {}), ...(form.health ? { health: true as const } : {}),
    };
    setBusy(true);
    setProblem(null);
    const r = await askReport(form.name.trim(), chart, lang);
    setBusy(false);
    if (r.ok) setCreating(false);
    else setProblem(refusedWords(r, lang));
  };
  return <Confirm lang={lang} profiles={choices} form={form} onForm={setForm} unlimited={balance?.unlimited ?? false} cost={plan?.cost ?? 0} busy={busy || !plan} problem={problem} onCreate={() => void create()} onProfile={() => onNavigate({ view: 'discover', discover: 'profile' })} onSample={toSample} />;
}

const monthNow = (): number => (new Date().getFullYear() === 2027 ? new Date().getMonth() + 1 : 0);
const inAMonth = (): string => {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return localDate(d);
};

function MyReport({ report, upgrade, waiting, draft, choices, contact, onNavigate, onAnother, onAsk }: {
  onAsk?: NewYearViewProps['onAsk'];
  report: SavedReport; /** earned credits for a new one with the three read together, 0: free; null: nothing to offer */ upgrade: number | null; waiting: Waiting[]; draft: ReadingAsk | null; choices: { id: string; label: string; born: string; input: BirthInput }[]; contact: string;
  onNavigate: (t: NavigateTarget) => void; onAnother: () => void;
}) {
  const lang = report.lang;
  const { balance } = useNewYear();
  const [tab, setTab] = useState<ReportTab>('scroll');
  const [expert, setExpert] = useState(false);
  const [refs, setRefs] = useState<string[] | null>(null);
  const [ask, setAsk] = useState<ReadingAsk | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);

  const put = (a: ReadingAsk | null) => {
    setProblem(null);
    setAsk(a);
    if (a) setTab('readings');
  };
  const start = async (a: ReadingAsk | null = ask, usePaid = false) => {
    if (!a || busy) return;
    setBusy(true);
    setProblem(null);
    const r = await askReading(report, { ...a, question: a.question.trim() }, lang, usePaid);
    setBusy(false);
    if (r.ok) setAsk(null);
    else setProblem(refusedWords(r, lang));
  };
  const invite = () => onNavigate({ view: 'you', anchor: 'invite' });
  const save = () => {
    if (!ask) return;
    keepDraft({ user: report.user, report: report.id, ask });
    toast(T.savedToast[lang], { tone: 'success' });
    setAsk(null);
    if (balance?.campaignOn) invite();
  };
  const addAction = (title: string, on: string) => {
    tasksStore.set((list) => [...list, newTaskOn(title, on)]);
    toast(T.added[lang], { tone: 'success' });
  };
  const pendingPaid = waiting.some(w => w.usePaid && !w.ended);
  const remove = async () => {
    if (pendingPaid || busy) return;
    setBusy(true);
    const ok = await deleteReport(report.id);
    setBusy(false);
    setRemoving(false);
    if (!ok) toast(T.removeFailed[lang], { tone: 'error' });
  };
  // what they told it about their life is known only where the report was asked for; elsewhere each line is looked at first
  const share = useMemo<ShareSource>(() => {
    const told = report.chart && !report.chart.again ? (report.chart.context ?? '') : undefined;
    const lines = linesOf(report.report, report.facts, lang, told);
    return { lang, lines: () => lines };
  }, [report.report, report.facts, report.chart, lang]);
  const rechoose = report.chart || report.restorable ? undefined : (
    <label>
      {T.again1[lang]}
      <select
        value=""
        onChange={(e) => {
          const c = choices.find((x) => x.id === e.target.value);
          if (c) attachChart(report.id, { input: c.input, preset: report.facts.school.preset, time: report.facts.time, focus: report.focus, again: true });
        }}
      >
        <option value="" disabled>{T.choose[lang]}</option>
        {choices.map((c) => <option key={c.id} value={c.id}>{c.label} · {c.born}</option>)}
      </select>
    </label>
  );
  return (
    <div className="ny-wrap">
      {upgrade !== null && (
        <div className="ny-box ny-upgrade">
          <div>{report.uncounted ? <p>{T.uncounted[lang]}</p> : <><b>{T.upgrade[lang]}</b><p>{T.upgradeSub[lang]}</p></>}</div>
          <button type="button" className="ny-gold" onClick={onAnother}>{upgrade ? costWords(upgrade, lang) : T.upgradeFree[lang]}</button>
        </div>
      )}
      {balance?.hasReport && !balance.unlimited && (tab !== 'readings' || !ask) &&
        <ReadingPrices key={report.readings.length} lang={lang} shop />}
      {balance?.hasReport && !balance.unlimited && <PlayOption onNavigate={onNavigate} />}
      <ReportView
        lang={lang} name={report.name} report={report.report} facts={report.facts} focus={report.focus} tab={tab} onTab={setTab} expert={expert} onExpert={setExpert}
        onEvidence={setRefs} onAsk={put} onAction={addAction} checkIn={inAMonth()} now={monthNow()}
        scroll={(
          <Kept lang={lang} title={report.report.title} file="zixi-2027" text={() => void saveTextFile('zixi-2027.md', reportText(report), 'text/markdown')} extra={<Details lang={lang} on={expert} onChange={setExpert} />} share={share}>
            {(look) => <YearScroll lang={lang} look={look} now={monthNow()} name={report.name} report={report.report} facts={report.facts} focus={report.focus} readings={report.readings} at={report.at} basis={expert} />}
          </Kept>
        )}
        after={onAsk && <GoOn asks={asksOf(report.facts, lang, new Date().toISOString().slice(0, 10))} lang={lang} onAsk={onAsk} head={FROM_REPORT} />}
        readings={
          <Readings
            lang={lang} report={report.report} focus={report.focus} readings={report.readings} ask={ask} onAskChange={put} saved={draft}
            available={balance?.available ?? 0} perReferral={balance?.perReferral ?? 0} campaignOn={balance?.campaignOn ?? false} unlimited={balance?.unlimited ?? false} generationOn={balance?.generationOn ?? false}
            busy={busy || !balance} problem={problem} rechoose={rechoose} shopAbove={balance?.hasReport}
            paid={balance?.hasReport && !pendingPaid ? { user: report.user, onUse: () => void start(ask, true) } : undefined}
            waiting={waiting.map((w) => (
              <Writing
                key={w.id} lang={lang} kind="reading" paid={w.usePaid} ended={w.ended ? endedWords(w.ended.reason, lang) : null} picks={w.ended?.pickOne ?? []} onClose={() => dismiss(w.id)}
                onAgain={() => { dismiss(w.id); if (w.usePaid) put(w.ask ?? null); else void start(w.ask); }}
                onPick={(q) => { dismiss(w.id); put({ kind: w.ask?.kind ?? 'topic', ...(w.ask ?? {}), question: q.slice(0, 300) }); }}
              />
            ))}
            minor={!!report.facts.minor} love={report.chart?.love ?? report.report.love?.situation} open={open} onOpen={setOpen} onStart={() => void start()} onSaveQuestion={save} onInvite={invite} onEvidence={setRefs}
          />
        }
      />
      <div className="ny-row ny-tools">
        {tab !== 'scroll' && <button type="button" className="chip-btn" onClick={() => setTab('scroll')}>{T.export[lang]}</button>}
        {balance?.unlimited && balance.generationOn && <button type="button" className="chip-btn" onClick={onAnother}>{T.another[lang]}</button>}
        <button type="button" className="chip-btn danger" disabled={busy || pendingPaid} onClick={() => setRemoving(true)}>{T.remove[lang]}</button>
      </div>
      {removing && (
        <div className="ny-box" role="alertdialog" aria-label={T.remove[lang]}>
          <p>{T.removeAsk[lang]}</p>
          <div className="ny-row">
            <button type="button" className="chip-btn danger" disabled={busy || pendingPaid} onClick={() => void remove()}>{T.removeYes[lang]}</button>
            <button type="button" className="chip-btn" autoFocus onClick={() => setRemoving(false)}>{T.keep[lang]}</button>
          </div>
        </div>
      )}
      <p className="ny-fine">{T.wrong[lang]} <a className="link" href={`mailto:${contact}`}>{contact}</a></p>
      {refs && <Evidence facts={report.facts} refs={refs} lang={lang} onClose={() => setRefs(null)} />}
    </div>
  );
}

const Details = ({ lang, on, onChange }: { lang: ReportLang; on: boolean; onChange: (v: boolean) => void }) => (
  <label className="ny-check ny-basis"><input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} /><span>{T.groupShow[lang]}</span></label>
);

function Sample({ onBack }: { onBack: () => void }) {
  const lang = useLang();
  const facts = useMemo(sampleFacts, []);
  const [tab, setTab] = useState<ReportTab>('scroll');
  const [expert, setExpert] = useState(false);
  const [refs, setRefs] = useState<string[] | null>(null);
  const share = useMemo<ShareSource>(() => { const lines = linesOf(SAMPLE_REPORT[lang], facts, lang, ''); return { lang, sample: true, lines: () => lines }; }, [lang, facts]);
  return (
    <div className="ny-wrap">
      <div className="ny-row ny-sample"><button type="button" className="chip-btn" onClick={onBack}>‹ {T.sampleBack[lang]}</button><span>{T.sampleNote[lang]}</span></div>
      <ReportView
        lang={lang} name={SAMPLE_NAME[lang]} report={SAMPLE_REPORT[lang]} facts={facts} focus="career" tab={tab} onTab={setTab} expert={expert} onExpert={setExpert} onEvidence={setRefs} checkIn="" now={0}
        scroll={(
          <Kept lang={lang} title={SAMPLE_REPORT[lang].title} file="zixi-2027-sample" extra={<Details lang={lang} on={expert} onChange={setExpert} />} share={share}>
            {(look) => <YearScroll lang={lang} look={look} now={monthNow()} name={SAMPLE_NAME[lang]} report={SAMPLE_REPORT[lang]} facts={facts} focus="career" basis={expert} />}
          </Kept>
        )}
        readings={<div className="ny-readings"><section className="ny-box"><h4>{SAMPLE_ASK[lang].question}</h4><ReadingText lang={lang} reading={SAMPLE_READING[lang]} onEvidence={setRefs} /></section></div>}
      />
      {refs && <Evidence facts={facts} refs={refs} lang={lang} onClose={() => setRefs(null)} />}
    </div>
  );
}
