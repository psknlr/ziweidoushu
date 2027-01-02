/**
 * New Year readings for several people, as this device keeps them: who is in them, the ones being written, and the ones
 * that are there (lib/newyear.ts does the same for one person's report).
 *
 * The names never leave the device. What is sent is a letter and the birth details for each person, and for everyone but
 * the one who asks, that they agreed; a name in the note is put as its letter first. The birth details are kept here only
 * until the text has arrived, and the finished reading does not hold them. Another account on the same browser does not
 * see any of it.
 */
import { MEMBERS, groupArea, groupEvidence, namesPut, withoutBirthdays, withoutMember, type BirthInput, type GroupFacts, type GroupKind, type GroupReport, type MemberKey, type ReportLang, type TimeCertainty } from '@ziwei/core';
import { localStore } from './local-store.js';
import { noteNewYear } from './newyear-status.js';
import { aboutText, FRAMING, NOT_MEDICAL, type Asked, type EndReason } from './newyear.js';
import { getTaoAccount, refreshQuota, zixiApi } from './taochronos.js';
import { classicsText, pageText, zodiacText } from './newyear-classics.js';

export type Names = Partial<Record<MemberKey, string>>;
export interface AskedPerson { name: string; input: BirthInput; time: TimeCertainty; spread?: number; health?: true; agreed: boolean }
export interface GroupAsked { kind: GroupKind; people: AskedPerson[]; preset: string; context?: string }
export interface WaitingGroup { id: string; user: string; at: number; lang: ReportLang; asked: GroupAsked; ended?: { reason: EndReason } }
export interface SavedGroup { id: string; user: string; at: number; lang: ReportLang; model: string; names: Names; facts: GroupFacts; report: GroupReport }
interface Shelf { groups: SavedGroup[]; waiting: WaitingGroup[] }

export const GROUPS_KEY = 'ziwei.newyear.groups.v1';
const EMPTY: Shelf = { groups: [], waiting: [] };
export function parseGroups(raw: string | null): Shelf {
  if (!raw) return EMPTY;
  try {
    const d = JSON.parse(raw) as Partial<Shelf>;
    return {
      groups: (Array.isArray(d.groups) ? d.groups : []).filter((g) => g && typeof g.id === 'string' && Array.isArray(g.report?.people) && Array.isArray(g.facts?.members)).map((g) => ({ ...g, names: g.names ?? {} })),
      waiting: (Array.isArray(d.waiting) ? d.waiting : []).filter((w) => w && typeof w.id === 'string' && Array.isArray(w.asked?.people)),
    };
  } catch {
    return EMPTY;
  }
}
export const groups = localStore<Shelf>(GROUPS_KEY, parseGroups);
export const groupsOf = (s: Shelf, user: string | null): Shelf => ({ groups: s.groups.filter((g) => g.user === user).sort((a, b) => b.at - a.at), waiting: s.waiting.filter((w) => w.user === user) });

const me = (): string | null => (getTaoAccount().state === 'in' ? (getTaoAccount().me?.user ?? null) : null);
export const namesOf = (people: Pick<AskedPerson, 'name'>[]): Names => Object.fromEntries(people.map((p, i) => [MEMBERS[i]!, p.name.trim()]));

/** A note with the names in it put as letters, the longest first, so that "Ann" is not found inside "Anna". */
export function marked(note: string, people: Pick<AskedPerson, 'name'>[]): string {
  const all = people.map((p, i) => ({ name: p.name.trim(), mark: `{${MEMBERS[i]!}}` })).filter((x) => x.name).sort((a, b) => b.name.length - a.name.length);
  const at = (name: string): RegExp => {
    const safe = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return /^[\x20-\x7e]+$/.test(name) ? new RegExp(`(?<![A-Za-z])${safe}(?![A-Za-z])`, 'gi') : new RegExp(safe, 'g');
  };
  // braces of the person's own would read as someone
  return all.reduce((t, { name, mark }) => t.replace(at(name), mark), note.replace(/[{}]/g, ' '));
}

const bodyOf = (w: WaitingGroup): unknown => {
  const { kind, people, preset, context } = w.asked;
  const note = marked(context ?? '', people).trim();
  return {
    requestId: w.id, type: 'group', lang: w.lang, preset, ...(note ? { context: note } : {}),
    group: { kind, people: people.map((p) => ({ input: p.input, time: p.time, ...(p.spread ? { spread: p.spread } : {}), ...(p.health ? { health: true } : {}), agreed: p.agreed })) },
  };
};

export async function askGroup(asked: GroupAsked, lang: ReportLang): Promise<Asked> {
  const user = me();
  if (!user) return { ok: false, why: 'sign_in' };
  const w: WaitingGroup = { id: crypto.randomUUID(), user, at: Date.now(), lang, asked };
  // kept first and sent second, and the same id asked again when no answer came (lib/newyear.ts: ask)
  groups.set((s) => ({ ...s, waiting: [...s.waiting.filter((x) => !(x.user === user && x.ended)), w] }));
  let r = await zixiApi('POST', '/api/newyear/read', bodyOf(w));
  if (r.status === 0 && me() === user) r = await zixiApi('POST', '/api/newyear/read', bodyOf(w));
  if (me() !== user) return { ok: false, why: 'sign_in' };
  noteNewYear(r.balance);
  const outcome = typeof r.outcome === 'string' ? r.outcome : '';
  if (outcome === 'ok' || outcome === 'reuse' || r.status === 0) {
    watchGroups();
    return { ok: true };
  }
  dropWaiting(w.id);
  void refreshQuota();
  if (r.status === 401) return { ok: false, why: 'sign_in' };
  if (r.status === 422) return { ok: false, why: 'out_of_scope', scope: String(r.scope ?? '') };
  if (outcome === 'invite_required' || outcome === 'gift_unavailable' || outcome === 'busy' || outcome === 'generation_off') return { ok: false, why: outcome };
  return { ok: false, why: 'unavailable' };
}

export const dropWaiting = (id: string): void => groups.set((s) => ({ ...s, waiting: s.waiting.filter((x) => x.id !== id) }));

interface Answer { state?: string; reason?: EndReason; gone?: boolean; result?: { kind: string; lang: ReportLang; facts: GroupFacts; report: GroupReport; model: string; at: number } }
async function look(w: WaitingGroup): Promise<boolean> {
  const r = await zixiApi('GET', `/api/newyear/jobs/${w.id}`);
  if (me() !== w.user || [0, 401, 409, 429].includes(r.status) || r.status >= 500) return true;
  const end = (reason: EndReason) => groups.set((s) => ({ ...s, waiting: s.waiting.map((x) => (x.id === w.id ? { ...x, ended: { reason } } : x)) }));
  if (r.status === 404) {
    if (Date.now() - w.at < 60_000) return true;
    end('timeout');
    return false;
  }
  const j = r as unknown as Answer;
  if (j.state === 'pending') return true;
  if (j.state === 'completed' && j.result?.kind === 'group') {
    const { lang, facts, report, model, at } = j.result;
    groups.set((s) => ({ waiting: s.waiting.filter((x) => x.id !== w.id), groups: [{ id: w.id, user: w.user, at, lang, model, names: namesOf(w.asked.people), facts, report }, ...s.groups.filter((x) => x.id !== w.id)] }));
  } else end(j.gone ? 'expired' : (j.reason ?? 'model'));
  void refreshQuota();
  return false;
}
let timer: ReturnType<typeof setTimeout> | undefined;
let looking = false;
/** Look at what is on its way now, and again every few seconds while something is. */
export function watchGroups(delay = 2500): void {
  clearTimeout(timer);
  timer = setTimeout(() => void (async () => {
    if (looking) return;
    looking = true;
    let more = false;
    try {
      more = (await Promise.all(groupsOf(groups.get(), me()).waiting.filter((w) => !w.ended).map(look))).some(Boolean);
    } finally {
      looking = false;
    }
    if (more && me()) watchGroups(typeof document !== 'undefined' && document.visibilityState === 'hidden' ? 15_000 : 5000);
  })(), delay);
}

/** The whole reading gone, here and on the server. False when the server could not be told; then it is all still here. */
export async function deleteGroup(id: string): Promise<boolean> {
  const r = await zixiApi('DELETE', `/api/newyear/jobs/${id}?report=1`);
  if (!r.ok && r.status !== 404) return false;
  groups.set((s) => ({ ...s, groups: s.groups.filter((g) => g.id !== id) }));
  return true;
}
/** One person gone from it: the server's copy of the whole goes first, and then their part of what is kept here. */
export async function takeOut(id: string, key: MemberKey): Promise<boolean> {
  const g = groups.get().groups.find((x) => x.id === id);
  const rest = g && withoutMember(g.report, g.facts, key, g.lang);
  if (!g || !rest) return false;
  const r = await zixiApi('DELETE', `/api/newyear/jobs/${id}`);
  if (!r.ok && r.status !== 404) return false;
  const { [key]: _, ...names } = g.names;
  groups.set((s) => ({ ...s, groups: s.groups.map((x) => (x.id === id ? { ...x, names, facts: rest.facts, report: rest.report } : x)) }));
  return true;
}

/** The reading as a text file, with the names in it and no birth details; what it rests on only where that was asked for. */
export function groupText(g: Pick<SavedGroup, 'lang' | 'names' | 'facts' | 'report' | 'at'>, basis = false): string {
  const { lang, report: r, facts } = g;
  const zh = lang === 'zh';
  const say = (t: string): string => namesPut(basis ? t : withoutBirthdays(t, facts, lang), g.names);
  const by = new Map(groupEvidence(facts).map((f) => [f.id, f.said[lang]]));
  const rests = (refs: string[]): string => (basis ? refs.flatMap((id) => by.get(id) ?? []).map((x) => `> ${x}`).join('\n') : '');
  const pairs = new Map(facts.pairs.map((p) => [p.id, p]));
  return [
    `# ${r.title}`,
    `${zh ? '紫析 2027 多人合读 · 内容由 AI 生成，仅供文化探索与自我思考' : 'ZiXi 2027 group reading · AI-generated, for cultural exploration and personal reflection'} · ${new Date(g.at).toISOString().slice(0, 10)}`,
    FRAMING[lang], ...facts.members.flatMap((m) => zodiacText(m.facts.zodiac, lang, `{${m.key}}`)), ...facts.members.flatMap((m) => pageText(m.facts, lang, `{${m.key}}`, basis)),
    ...r.letter, r.overlooked,
    ...r.people.flatMap((p, i) => [`## {${p.key}}`, p.text, p.ask, ...(p.health ? [p.health, ...(r.people.findIndex((q) => q.health) === i ? [NOT_MEDICAL[lang]] : [])] : []), rests(p.refs)]),
    ...(r.love ? [`## ${zh ? '感情' : 'Love'}`, ...r.love.text, r.love.closer, r.love.careful, `> ${r.love.say}`, r.love.evening] : []),
    ...r.pairs.flatMap((p) => [`## ${(pairs.get(p.id)?.between ?? []).map((k) => `{${k}}`).join(zh ? '与' : ' and ')}`, p.text, p.tryThis, rests(pairs.get(p.id)?.facts.map((f) => f.id) ?? [])]),
    ...classicsText(r.classics, lang, rests, (b) => b.who?.map((k) => `{${k}}`).join(zh ? '、' : ', ') ?? (zh ? '大家' : 'All of you')),
    `## ${zh ? '放在一起看' : 'Side by side'}`, r.together.opening,
    ...r.together.threads.flatMap((t) => [`### ${groupArea(t.id, facts.kind)[lang]}`, t.text, t.plan]), r.together.dates,
    ...r.quarters.flatMap((q, i) => [`## ${zh ? `第 ${i + 1} 季度` : `Q${i + 1}`}: ${q.theme}`, q.text, q.plan, rests(q.refs)]),
    `## ${zh ? '值得说定的事' : 'Worth agreeing on'}`, ...r.agreements.map((a) => `- ${a.title}: ${a.detail}`),
    `## ${zh ? '饭桌上聊聊' : 'For the table'}`, ...r.talk.map((t) => `- ${t}`),
    ...aboutText(r, lang),
    `---\n${facts.school[lang]}`,
  ].filter(Boolean).map(say).join('\n\n') + '\n';
}
