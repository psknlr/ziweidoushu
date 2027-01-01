/**
 * Discover → 2027: the free annual report and its in-depth readings (lib/newyear.ts asks and keeps, the site decides:
 * cloud/zixi/src/newyear-ledger.ts). A visitor reads a sample; someone signed in confirms their own profile once,
 * waits, and then has a report to reread, export, ask about and delete.
 */
import { useEffect, useMemo, useState } from 'react';
import type { BirthInput, ReadingAsk } from '@ziwei/core';
import { tr, useLang } from '../../lib/i18n.js';
import { saveTextFile } from '../../lib/export-file.js';
import type { Profile } from '../../lib/profiles.js';
import { refreshQuota, useTaoAccount } from '../../lib/taochronos.js';
import { localDate, newTaskOn } from '../../lib/tasks.js';
import { toast } from '../../lib/toast.js';
import { tasksStore } from '../../lib/zixi-stores.js';
import { useNewYear } from '../../lib/newyear-status.js';
import { askReading, askReport, attachChart, deleteReport, dismiss, fetchReport, keepDraft, kick, reportText, shelf, shelfOf, type ReportChart, type SavedReport, type Waiting } from '../../lib/newyear.js';
import type { NavigateTarget } from '../TodayView.js';
import { Confirm, EMPTY_FORM, Evidence, ReadingText, Readings, ReportView, Welcome, Writing, type ConfirmForm, type ReportTab } from './parts.js';
import { SAMPLE_ASK, SAMPLE_NAME, SAMPLE_READING, SAMPLE_REPORT, sampleFacts } from './sample.js';
import { CastleEntry } from './CastleEntry.js';
import { ReadingPrices } from './ReadingPrices.js';
import { T, endedWords, refusedWords } from './words.js';
import './newyear.css';

export interface NewYearViewProps {
  profiles: Profile[];
  /** the chart open now, saved or not */
  lastInput: BirthInput | null;
  preset: string;
  contact: string;
  onNavigate: (target: NavigateTarget) => void;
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
  const { balance } = useNewYear();
  return (
    <div className="ny-wrap" id="ny-shop">
      {(!balance?.hasReport || balance.unlimited) && <PlayOption onNavigate={props.onNavigate} />}
      <YearContent {...props} />
    </div>
  );
}

function YearContent({ profiles, lastInput, preset, contact, onNavigate }: NewYearViewProps) {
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

  const choices = useMemo(() => {
    const list = profiles.map((p) => ({ id: p.id, label: p.name, born: born(p.input), input: p.input }));
    return lastInput && !profiles.some((p) => same(p.input, lastInput)) ? [...list, { id: CURRENT, label: tr(lang, T.open), born: born(lastInput), input: lastInput }] : list;
  }, [profiles, lastInput, lang]);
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

  const report = balance?.report && !balance.unlimited ? reports.find(r => r.id === balance.report) : reports[0];
  if (report && !creating) {
    return <MyReport key={report.id} report={report} waiting={waiting.filter((w) => w.kind === 'reading' && w.report === report.id)} draft={draft?.report === report.id ? draft.ask : null} choices={choices} contact={contact} onNavigate={onNavigate} onAnother={() => setCreating(true)} />;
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
        {balance.unlimited && <button type="button" className="ny-link" onClick={() => setCreating(true)}>{tr(lang, T.another)}</button>}
        <button type="button" className="ny-link" onClick={toSample}>{tr(lang, T.sample)}</button>
      </section>
    );
  }
  if (balance && !generationOn) return <Welcome lang={lang} off onSignIn={() => undefined} onSample={toSample} />;

  const create = async () => {
    const chosen = choices.find((c) => c.id === form.profile);
    if (!chosen || !form.time) return;
    const chart: ReportChart = { input: chosen.input, preset, time: form.time, focus: form.focus, ...(form.context.trim() ? { context: form.context.trim() } : {}) };
    setBusy(true);
    setProblem(null);
    const r = await askReport(form.name.trim(), chart, lang);
    setBusy(false);
    if (r.ok) setCreating(false);
    else setProblem(refusedWords(r, lang));
  };
  return <Confirm lang={lang} profiles={choices} form={form} onForm={setForm} unlimited={balance?.unlimited ?? false} busy={busy || !balance} problem={problem} onCreate={() => void create()} onProfile={() => onNavigate({ view: 'discover', discover: 'profile' })} onSample={toSample} />;
}

const monthNow = (): number => (new Date().getFullYear() === 2027 ? new Date().getMonth() + 1 : 0);
const inAMonth = (): string => {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return localDate(d);
};

function MyReport({ report, waiting, draft, choices, contact, onNavigate, onAnother }: {
  report: SavedReport; waiting: Waiting[]; draft: ReadingAsk | null; choices: { id: string; label: string; born: string; input: BirthInput }[]; contact: string;
  onNavigate: (t: NavigateTarget) => void; onAnother: () => void;
}) {
  const lang = report.lang;
  const { balance } = useNewYear();
  const [tab, setTab] = useState<ReportTab>('letter');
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
  const rechoose = report.chart || report.restorable ? undefined : (
    <label>
      {T.again1[lang]}
      <select
        value=""
        onChange={(e) => {
          const c = choices.find((x) => x.id === e.target.value);
          if (c) attachChart(report.id, { input: c.input, preset: report.facts.school.preset, time: report.facts.time, focus: report.focus });
        }}
      >
        <option value="" disabled>{T.choose[lang]}</option>
        {choices.map((c) => <option key={c.id} value={c.id}>{c.label} · {c.born}</option>)}
      </select>
    </label>
  );
  return (
    <div className="ny-wrap">
      {balance?.hasReport && !balance.unlimited && (tab !== 'readings' || !ask) &&
        <ReadingPrices key={report.readings.length} lang={lang} shop />}
      {balance?.hasReport && !balance.unlimited && <PlayOption onNavigate={onNavigate} />}
      <ReportView
        lang={lang} name={report.name} report={report.report} facts={report.facts} focus={report.focus} tab={tab} onTab={setTab} expert={expert} onExpert={setExpert}
        onEvidence={setRefs} onAsk={put} onAction={addAction} checkIn={inAMonth()} now={monthNow()}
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
            open={open} onOpen={setOpen} onStart={() => void start()} onSaveQuestion={save} onInvite={invite} onEvidence={setRefs}
          />
        }
      />
      <div className="ny-row ny-tools">
        <button type="button" className="chip-btn" onClick={() => void saveTextFile('zixi-2027.md', reportText(report), 'text/markdown')}>{T.export[lang]}</button>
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

function Sample({ onBack }: { onBack: () => void }) {
  const lang = useLang();
  const facts = useMemo(sampleFacts, []);
  const [tab, setTab] = useState<ReportTab>('letter');
  const [expert, setExpert] = useState(false);
  const [refs, setRefs] = useState<string[] | null>(null);
  return (
    <div className="ny-wrap">
      <div className="ny-row ny-sample"><button type="button" className="chip-btn" onClick={onBack}>‹ {T.sampleBack[lang]}</button><span>{T.sampleNote[lang]}</span></div>
      <ReportView
        lang={lang} name={SAMPLE_NAME[lang]} report={SAMPLE_REPORT[lang]} facts={facts} focus="career" tab={tab} onTab={setTab} expert={expert} onExpert={setExpert} onEvidence={setRefs} checkIn="" now={0}
        readings={<div className="ny-readings"><section className="ny-box"><h4>{SAMPLE_ASK[lang].question}</h4><ReadingText lang={lang} reading={SAMPLE_READING[lang]} onEvidence={setRefs} /></section></div>}
      />
      {refs && <Evidence facts={facts} refs={refs} lang={lang} onClose={() => setRefs(null)} />}
    </div>
  );
}
