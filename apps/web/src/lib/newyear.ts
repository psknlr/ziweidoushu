/**
 * The New Year edition in the page: the reports and readings this device keeps, the requests on their way, and the
 * questions a person has not spent a credit on yet.
 *
 * A report is written on the server (cloud/zixi/src/newyear-jobs.ts), which keeps its own copy for a day. This page
 * asks for it, waits for it — the wait survives a closed tab —, and keeps it on the device under the account it
 * belongs to: another account on the same browser does not see it. It is in the backup file with everything else
 * (keys that begin with `ziwei.`); deleting it is for good, and does not bring the free report back.
 */
import { areaName, calledIn, type AreaId, type Beside, type BirthInput, type LoveSituation, type NewYearFacts, type NewYearReading, type NewYearReport, type ReadingAsk, type ReportLang, type TimeCertainty } from '@ziwei/core';
import { localStore } from './local-store.js';
import { getTaoAccount, refreshQuota, zixiApi } from './taochronos.js';
import { getNewYear, noteNewYear } from './newyear-status.js';
import { classicsText, pageText, chartsText, zodiacText } from './newyear-classics.js';

export interface SavedReading { id: string; at: number; lang: ReportLang; ask: ReadingAsk; reading: NewYearReading }
/** The chart a report is of: what a reading must be asked with again, unchanged. */
export interface ReportChart { input: BirthInput; preset: string; time: TimeCertainty; focus: AreaId; context?: string;
  /** minutes either side of an approximate time, where it is not the usual two hours */
  spread?: number;
  combined?: true; love?: LoveSituation; health?: true;
  /** the birth details were chosen again for a report from another device: what was told with it is not known here */
  again?: true }
export interface SavedReport {
  id: string;
  /** the account it belongs to */
  user: string;
  /** the name the person gives the profile; never sent anywhere */
  name: string;
  at: number;
  lang: ReportLang;
  focus: AreaId;
  model: string;
  /** null: fetched on another device, where the birth details were not */
  chart: ReportChart | null;
  /** A server-matched copy can be used without transferring birth details. */
  restorable?: boolean;
  /** Nothing was used for it: it came out as a stub, or after its time. No reading can be asked of it, and another can be made. */
  uncounted?: true;
  facts: NewYearFacts;
  report: NewYearReport;
  readings: SavedReading[];
}
export type EndReason = 'timeout' | 'model' | 'check' | 'pick_one' | 'sign_in' | 'busy' | 'payment' | 'expired' | 'unknown';
export interface Waiting {
  id: string;
  user: string;
  kind: 'report' | 'reading';
  at: number;
  name: string;
  lang: ReportLang;
  chart: ReportChart | null;
  restoredFacts?: NewYearFacts;
  report?: string;
  ask?: ReadingAsk;
  /** Records the explicit opt-in for this request only. The watcher only ever reads a job. */
  usePaid?: true;
  /** An expired or unknown outcome does not establish whether a credit was used. */
  ended?: { reason: EndReason; pickOne?: string[] };
}
/** A question kept for when there is a credit for it. */
export interface Draft { user: string; report: string; ask: ReadingAsk }

export interface NewYearShelf { reports: SavedReport[]; waiting: Waiting[]; draft: Draft | null; /** credits earned as last told, by account */ told: Record<string, number> }
export const NEWYEAR_KEY = 'ziwei.newyear.v1';
const EMPTY: NewYearShelf = { reports: [], waiting: [], draft: null, told: {} };

export function parseShelf(raw: string | null): NewYearShelf {
  if (!raw) return EMPTY;
  try {
    const d = JSON.parse(raw) as Partial<NewYearShelf>;
    return {
      reports: (Array.isArray(d.reports) ? d.reports : []).filter((r) => r && typeof r.id === 'string' && r.report && Array.isArray(r.report.months) && Array.isArray(r.report.areas) && r.facts && Array.isArray(r.facts.facts)).map((r) => ({ ...r, readings: Array.isArray(r.readings) ? r.readings : [] })),
      waiting: (Array.isArray(d.waiting) ? d.waiting : []).filter((w) => w && typeof w.id === 'string' && (w.chart || (w.kind === 'reading' && w.restoredFacts))),
      draft: d.draft && typeof d.draft.report === 'string' && d.draft.ask ? d.draft : null,
      told: d.told && typeof d.told === 'object' ? d.told : {},
    };
  } catch {
    return EMPTY;
  }
}
export const shelf = localStore<NewYearShelf>(NEWYEAR_KEY, parseShelf);

/** What of the shelf is this account's, newest report first. */
export const shelfOf = (s: NewYearShelf, user: string | null): { reports: SavedReport[]; waiting: Waiting[]; draft: Draft | null } => ({
  reports: s.reports.filter((r) => r.user === user).sort((a, b) => b.at - a.at),
  waiting: s.waiting.filter((w) => w.user === user),
  draft: s.draft?.user === user ? s.draft : null,
});

export type Asked =
  | { ok: true }
  | { ok: false; why: 'sign_in' | 'invite_required' | 'report_required' | 'gift_unavailable' | 'profile_changed' | 'busy' | 'generation_off' | 'out_of_scope' | 'unavailable'; scope?: string; job?: string | null };

const me = (): string | null => (getTaoAccount().state === 'in' ? (getTaoAccount().me?.user ?? null) : null);

const bodyOf = (w: Waiting): unknown => ({
  requestId: w.id, type: w.kind, lang: w.lang,
  ...(w.chart ? { input: w.chart.input, preset: w.chart.preset, time: w.chart.time, focus: w.chart.focus, ...(w.chart.spread ? { spread: w.chart.spread } : {}) }
    : { restoredFacts: w.restoredFacts, preset: w.restoredFacts?.school.preset, time: w.restoredFacts?.time, focus: w.ask?.area ?? 'career' }),
  ...(w.chart?.context ? { context: w.chart.context } : {}),
  ...(w.kind === 'report' ? { ...(w.chart?.combined ? { combined: true } : {}), ...(w.chart?.love ? { love: w.chart.love } : {}), ...(w.chart?.health ? { health: true } : {}) } : {}),
  ...(w.kind === 'reading' ? { reportId: w.report, reading: w.ask, ...(w.usePaid === true && { usePaid: true }) } : {}),
});

/**
 * Ask for a report or a reading. The request is kept first and sent second: when the answer to it is lost, the same id
 * is asked again, and the site answers with the job it already is. Nothing is reserved twice.
 */
async function ask(w: Waiting): Promise<Asked> {
  shelf.set((s) => ({ ...s, waiting: [...s.waiting.filter((x) => x.id !== w.id && !(x.user === w.user && x.ended)), w] }));
  const drop = () => shelf.set((s) => ({ ...s, waiting: s.waiting.filter((x) => x.id !== w.id) }));
  let r = await zixiApi('POST', '/api/newyear/read', bodyOf(w));
  if (r.status === 0 && !w.usePaid && me() === w.user) r = await zixiApi('POST', '/api/newyear/read', bodyOf(w));
  if (me() !== w.user) return { ok: false, why: 'sign_in' };
  noteNewYear(r.balance);
  const outcome = typeof r.outcome === 'string' ? r.outcome : '';
  if (outcome === 'ok' || outcome === 'reuse') {
    kick();
    return { ok: true };
  }
  // no word at all: the request may have arrived. It stays, and the watcher finds out what became of it
  if (r.status === 0 || (w.usePaid && (r.status >= 500 && !outcome || (r.ok && !outcome)))) {
    kick();
    return { ok: true };
  }
  drop();
  void refreshQuota();
  if (r.status === 401) return { ok: false, why: 'sign_in' };
  if (r.status === 422) return { ok: false, why: 'out_of_scope', scope: String(r.scope ?? '') };
  const job = (r.job as { id?: unknown } | null)?.id;
  switch (outcome) {
    case 'invite_required': case 'report_required': case 'gift_unavailable': case 'profile_changed': case 'busy': case 'generation_off':
      return { ok: false, why: outcome, job: typeof job === 'string' ? job : null };
    default:
      return { ok: false, why: 'unavailable' };
  }
}

export function askReport(name: string, chart: ReportChart, lang: ReportLang): Promise<Asked> {
  const user = me();
  if (!user) return Promise.resolve({ ok: false, why: 'sign_in' });
  return ask({ id: crypto.randomUUID(), user, kind: 'report', at: Date.now(), name, lang, chart });
}

export async function askReading(of: SavedReport, reading: ReadingAsk, lang: ReportLang, usePaid = false): Promise<Asked> {
  const user = me();
  if (!user || user !== of.user) return { ok: false, why: 'sign_in' };
  const balance = getNewYear().balance;
  if (usePaid && (!balance?.generationOn || !balance.hasReport)) return { ok: false, why: 'unavailable' };
  const paid = usePaid === true && balance?.available === 0 && !balance.unlimited;
  if (paid && shelf.get().waiting.some(w => w.user === user && w.usePaid && !w.ended)) return { ok: false, why: 'busy' };
  if (!of.chart && !of.restorable) return { ok: false, why: 'profile_changed' };
  const r = await ask({ id: crypto.randomUUID(), user, kind: 'reading', at: Date.now(), name: of.name, lang, chart: of.chart, ...(!of.chart && { restoredFacts: of.facts }), report: of.id, ask: reading, ...(paid && { usePaid: true as const }) });
  if (me() !== user) return { ok: false, why: 'sign_in' };
  if (r.ok) keepDraft(null);
  else if (r.why === 'invite_required') keepDraft({ user, report: of.id, ask: reading });
  return r;
}

export const keepDraft = (draft: Draft | null): void => shelf.set((s) => ({ ...s, draft }));

interface JobAnswer { restorable?: boolean; uncounted?: boolean; state?: string; reason?: EndReason; pickOne?: string[]; gone?: boolean; result?: { kind: string; facts: NewYearFacts; report?: NewYearReport; reading?: NewYearReading; ask?: ReadingAsk; lang: ReportLang; focus?: AreaId; model: string; at: number } }

/** Look once at a job: its result is put on the shelf. Whether it is still under way. */
async function look(w: Waiting): Promise<boolean> {
  const r = await zixiApi('GET', `/api/newyear/jobs/${w.id}`);
  if (me() !== w.user || r.status === 409 || r.status === 401 || r.status === 0 || r.status === 429 || r.status >= 500) return true; // not now: asked again
  const done = (ended?: Waiting['ended']) => shelf.set((s) => ({ ...s, waiting: s.waiting.flatMap((x) => (x.id !== w.id ? [x] : ended ? [{ ...x, ended }] : [])) }));
  if (r.status === 404) {
    // the site never got it: a request sent into a dead connection, given a little time first
    if (Date.now() - w.at < 60_000) return true;
    done({ reason: w.usePaid ? 'unknown' : 'timeout' });
    return false;
  }
  const j = r as unknown as JobAnswer;
  if (j.state === 'pending' || (w.usePaid && j.state !== 'completed' && j.state !== 'released')) return true;
  if (j.state === 'completed' && j.result) {
    const { result } = j;
    shelf.set((s) => {
      const waiting = s.waiting.filter((x) => x.id !== w.id);
      if (result.report && w.chart) {
        const saved: SavedReport = { id: w.id, user: w.user, name: w.name, at: result.at, lang: result.lang, focus: result.focus ?? w.chart.focus, model: result.model, chart: w.chart, restorable: j.restorable, ...(j.uncounted ? { uncounted: true as const } : {}), facts: result.facts, report: result.report, readings: [] };
        return { ...s, waiting, reports: [saved, ...s.reports.filter((x) => x.id !== w.id)] };
      }
      if (!result.reading || !w.ask) return { ...s, waiting };
      const reading: SavedReading = { id: w.id, at: result.at, lang: result.lang, ask: w.ask, reading: result.reading };
      return { ...s, waiting, reports: s.reports.map((x) => (x.id === w.report ? { ...x, readings: [reading, ...x.readings.filter((y) => y.id !== w.id)] } : x)) };
    });
  } else done({ reason: j.gone ? 'expired' : (j.reason ?? (w.usePaid ? 'unknown' : 'model')), ...(j.pickOne ? { pickOne: j.pickOne } : {}) });
  void refreshQuota();
  return false;
}

let timer: ReturnType<typeof setTimeout> | undefined;
let looking = false;
/** Look at everything on its way now, and again every few seconds while something is. */
export function kick(delay = 2500): void {
  clearTimeout(timer);
  timer = setTimeout(() => void turn(), delay);
}
async function turn(): Promise<void> {
  if (looking) return;
  looking = true;
  let more = false;
  try {
    const user = me();
    const mine = shelf.get().waiting.filter((w) => w.user === user && !w.ended);
    more = (await Promise.all(mine.map(look))).some(Boolean);
  } finally {
    looking = false;
  }
  if (more && me()) kick(typeof document !== 'undefined' && document.visibilityState === 'hidden' ? 15_000 : 5000);
}

/** A report made on another device, while the site still has its copy (a day). */
export async function fetchReport(id: string): Promise<'ok' | 'gone' | 'unavailable'> {
  const user = me();
  if (!user) return 'unavailable';
  const r = await zixiApi('GET', `/api/newyear/jobs/${id}`);
  if (user !== me()) return 'unavailable';
  const j = r as unknown as JobAnswer;
  if (!r.ok) return r.status === 404 ? 'gone' : 'unavailable';
  if (!j.result?.report) return 'gone';
  const { result } = j;
  shelf.set((s) => ({
    ...s,
    reports: [{ id, user, name: s.reports.find(x => x.user === user && x.id === id)?.name ?? '', at: result.at,
      lang: result.lang, focus: result.focus ?? 'career', model: result.model, chart: null, restorable: j.restorable === true,
      facts: result.facts, report: result.report!, readings: s.reports.find(x => x.user === user && x.id === id)?.readings ?? [] },
      ...s.reports.filter(x => x.user !== user || x.id !== id)],
  }));
  return 'ok';
}

// Check the association with ZiXi only. Never put birth data or chart facts into payment requests.
export async function matchesReport(report: SavedReport): Promise<'ok' | 'mismatch' | 'unavailable'> {
  if (me() !== report.user) return 'unavailable';
  const data = report.chart
    ? { input: report.chart.input, preset: report.chart.preset, time: report.chart.time, ...(report.chart.spread ? { spread: report.chart.spread } : {}) }
    : { restoredFacts: report.facts, preset: report.facts.school.preset, time: report.facts.time };
  const r = await zixiApi('POST', '/api/newyear/match', { reportId: report.id, ...data });
  if (!r.ok || me() !== report.user) return 'unavailable';
  return r.matched === true ? 'ok' : 'mismatch';
}

/** The report given up: here, and what the site holds of it. False when the site could not be told; then nothing is deleted. */
export async function deleteReport(id: string): Promise<boolean> {
  const r = await zixiApi('DELETE', `/api/newyear/jobs/${id}?report=1`);
  if (!r.ok && r.status !== 404) return false;
  shelf.set((s) => ({ ...s, reports: s.reports.filter((x) => x.id !== id), draft: s.draft?.report === id ? null : s.draft }));
  void refreshQuota();
  return true;
}

export const dismiss = (id: string): void => shelf.set((s) => ({ ...s, waiting: s.waiting.filter((w) => w.id !== id) }));
export const rename = (id: string, name: string): void => shelf.set((s) => ({ ...s, reports: s.reports.map((r) => (r.id === id ? { ...r, name: name.trim().slice(0, 30) } : r)) }));
/** The birth details chosen again for a report that came from another device; the site checks that they are the same. */
export const attachChart = (id: string, chart: ReportChart): void => shelf.set((s) => ({ ...s, reports: s.reports.map((r) => (r.id === id ? { ...r, chart } : r)) }));

/** Credits that came since this device last said so; 0 the first time, and then remembered. */
export function newCredits(user: string, earned: number): number {
  const before = shelf.get().told[user];
  if (before === earned) return 0;
  shelf.set((s) => ({ ...s, told: { ...s.told, [user]: earned } }));
  return before === undefined ? 0 : Math.max(0, earned - before);
}

/** What every text says of itself, once, before its first word: on the page, in the saved file and in the text file. */
export const FRAMING: Record<ReportLang, string> = { en: 'Before you read: take this as a mirror for thinking, and not as a forecast. Three traditions reading one birth date are not three witnesses, and the parts on rest say nothing about your body.', zh: '读之前：请当作一面用来想事情的镜子，不是预告。几家读的是同一个生辰，说法一致也不算证明；谈作息的部分不说明身体状况。' };
/** Said with every text on health, by the page and never by the model. */
export const NOT_MEDICAL: Record<ReportLang, string> = {
  en: 'This is not medical advice, and no chart can show the state of anyone’s body. Please take symptoms, or anything that worries you, to a doctor.',
  zh: '这不是医疗建议，任何命盘都看不出身体状况。有不舒服，或者有担心的事，请去看医生。',
};
/** What is said about a text itself, for the file it is saved as. */
export function aboutText(of: Beside, lang: ReportLang): string[] {
  const zh = lang === 'zh';
  return [
    ...(of.left ? [zh ? `（有 ${of.left} 句话已略去：不预言疾病、生死、婚恋分合或钱财，不引用未经核对的古籍原文。）` : `(Left out: ${of.left} ${of.left === 1 ? 'sentence' : 'sentences'} that predicted illness, death, meeting, marrying, parting or money, or quoted an old book in unchecked words.)`] : []),
    ...(of.unsure?.length ? [zh ? '以下几句在命盘或你填写的内容里找不到依据，请留意着读：' : 'Not confirmed by the chart details or by what you told us; read with care:', of.unsure.map((u) => `- ${u.sentence}（${u.why}）`).join('\n')] : []),
  ];
}
/** A report and its readings as a text file: labelled as written by a model, with what each part rests on. */
export function reportText(r: SavedReport): string {
  const zh = r.lang === 'zh';
  const said = new Map(r.facts.facts.map((f) => [f.id, f.said[r.lang]]));
  const rests = (refs: string[]) => refs.map((id) => said.get(id)).filter(Boolean).map((x) => `> ${x}`).join('\n');
  const { report } = r;
  const called = calledIn(r.facts, { love: report.love?.situation, health: report.health });
  const area = (id: AreaId) => areaName(id, called)[r.lang];
  const threads = new Map((r.facts.threads ?? []).map((t) => [t.id, t.voices.flatMap((v) => v.refs)]));
  const { together, love, health } = report;
  return [
    `# ${report.title}`,
    zh ? `紫析 2027 年度报告 · 内容由 AI 生成，仅供文化探索与自我思考 · ${new Date(r.at).toISOString().slice(0, 10)}` : `ZiXi 2027 annual report · AI-generated, for cultural exploration and personal reflection · ${new Date(r.at).toISOString().slice(0, 10)}`,
    FRAMING[r.lang], ...zodiacText(r.facts.zodiac, r.lang), ...pageText(r.facts, r.lang),
    zh ? `${r.name ? `${r.name}，` : ''}新年好。` : `Happy New Year${r.name ? `, ${r.name}` : ''}.`,
    ...report.letter, report.overlooked,
    ...(together ? [`## ${zh ? '三盘合参' : 'Three charts, read together'}`, together.opening, ...together.threads.flatMap((t) => [`### ${area(t.id)}`, t.text, t.ask, rests(threads.get(t.id) ?? [])]), together.dates] : []),
    ...classicsText(report.classics, r.lang, rests),
    ...(love ? [`## ${zh ? '感情' : 'Love'}`, ...love.text, love.notice, `> ${love.say}`, love.tryThis, love.dates, love.ask, rests(love.refs)] : []),
    ...(health ? [`## ${zh ? '健康' : 'Health'}`, NOT_MEDICAL[r.lang], ...health.text, health.rest, health.energy, health.tryThis, health.dates, health.ask, rests(health.refs)] : []),
        ...report.areas.flatMap((a) => [`## ${area(a.id)}: ${a.headline}`, a.opportunity, a.constraint, a.action, a.example ?? '', rests(a.refs)]),
    ...[0, 1, 2, 3].flatMap((q) => [`## ${zh ? `第 ${q + 1} 季度` : `Q${q + 1}`}${report.seasons[q] ? `: ${report.seasons[q]}` : ''}`, ...report.months.filter((m) => Math.ceil(m.month / 3) === q + 1).map((m) => `- ${zh ? `${m.month} 月` : `Month ${m.month}`}: ${m.observation} ${m.action}\n${rests(m.refs).replace(/^/gm, '  ')}`)]),
    `## ${zh ? '可以做的事' : 'Actions'}`, ...report.actions.map((a) => `- ${a.title}: ${a.detail}`),
    ...r.readings.flatMap((x) => [`## ${x.ask.question}`, ...x.reading.answer, x.reading.basis.text, rests(x.reading.basis.refs), ...classicsText(x.reading.classics, r.lang, rests), ...x.reading.situations.map((s) => `- ${s.when}: ${s.then}`), `> ${x.reading.words}`, x.reading.check]),
    ...chartsText(r.facts, r.lang, (s) => { const own = report.systems.find((x) => x.system === s); return own ? [own.text, rests(own.refs)] : []; }),
    ...aboutText(report, r.lang),
    `---\n${r.facts.school.said[r.lang]}`,
  ].filter(Boolean).join('\n\n') + '\n';
}
