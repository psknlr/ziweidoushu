/**
 * Discover → 2027 → For several people: a couple, a family, friends or a team, two to six of them (lib/newyear-group.ts
 * asks and keeps, packages/core/src/newyear/group.ts says what may be read). The first person is the one who asks; every
 * other one is ticked as having agreed, one by one. The screens themselves take what they show, so that a test can draw them.
 */
import { useEffect, useMemo, useState } from 'react';
import { GROUP_KINDS, GROUP_NAME, GROUP_SIZE, MEMBERS, ageAt, groupRefused, namesPut, type BirthInput, type GroupKind, type MemberKey, type ReportLang, type TimeCertainty } from '@ziwei/core';
import { useLang } from '../../lib/i18n.js';
import { saveTextFile } from '../../lib/export-file.js';
import { priceNow, useNewYear } from '../../lib/newyear-status.js';
import { askGroup, deleteGroup, dropWaiting, groupText, groups, groupsOf, takeOut, watchGroups, type GroupAsked, type SavedGroup } from '../../lib/newyear-group.js';
import { toast } from '../../lib/toast.js';
import { Chip, OrbitArt, TimeChoice, Writing, type ProfileChoice } from './parts.js';
import { GroupScroll } from './Scroll.js';
import { groupHasMinor, groupLinesOf, type ShareSource } from '../../lib/share-lines.js';
import { Kept } from './SheetTools.js';
import { SAMPLE_COUPLE_REPORT, SAMPLE_GROUP_REPORT, SAMPLE_NAMES, sampleCoupleFacts, sampleGroupFacts } from './group-sample.js';
import { SourceList } from './Classics.js';
import { T, costWords, creditsLine, endedWords, refusedWords } from './words.js';

// ---------------------------------------------------------------- who is in it

export interface PersonForm { id: number; name: string; /** a saved profile's id, or '' for details typed here */ profile: string; date: string; hour: string; gender: 'female' | 'male' | ''; city: string; time: TimeCertainty | ''; spread: number; agreed: boolean; health: boolean }
export const newPerson = (id: number): PersonForm => ({ id, name: '', profile: '', date: '', hour: '', gender: '', city: '', time: '', spread: 120, agreed: false, health: false });
export interface GroupForm { kind: GroupKind; people: PersonForm[]; context: string }
export const EMPTY_GROUP: GroupForm = { kind: 'family', people: [newPerson(1), newPerson(2)], context: '' };

/** The birth details of one person, or null while something is missing. */
export function inputOf(p: PersonForm, profiles: ProfileChoice[]): BirthInput | null {
  if (p.profile) return profiles.find((x) => x.id === p.profile)?.input ?? null;
  const [year, month, day] = p.date.split('-').map(Number);
  if (!year || !month || !day || year < 1900 || !p.gender || !p.time || (p.time !== 'unknown' && !/^\d{2}:\d{2}$/.test(p.hour))) return null;
  const [hour, minute] = p.time === 'unknown' ? [12, 0] : (p.hour.split(':').map(Number) as [number, number]);
  return { year, month, day, hour, minute, gender: p.gender, ...(p.city.trim() ? { city: p.city.trim().slice(0, 80) } : {}) };
}
const child = (i: BirthInput | null): boolean => !!i && ageAt(i, 2027) < 18;

/** What is asked for, or what stands in the way of it. */
export function askedOf(form: GroupForm, profiles: ProfileChoice[], preset: string): { asked: GroupAsked } | { missing: true } | { refused: 'size' | 'adults_only' } {
  const inputs = form.people.map((p) => inputOf(p, profiles));
  const known = inputs.filter((i): i is BirthInput => !!i);
  const no = known.length === inputs.length ? groupRefused(form.kind, known.map((input) => ({ input })), 2027) : null;
  if (no) return { refused: no };
  if (known.length < inputs.length || form.people.some((p) => !p.name.trim() || !p.time || !p.agreed)) return { missing: true };
  return {
    asked: {
      kind: form.kind, preset, ...(form.context.trim() ? { context: form.context.trim() } : {}),
      people: form.people.map((p, i) => ({ name: p.name.trim(), input: inputs[i]!, time: p.time as TimeCertainty, ...(p.time === 'approximate' && p.spread !== 120 ? { spread: p.spread } : {}), ...(p.health && !child(inputs[i]!) ? { health: true as const } : {}), agreed: p.agreed })),
    },
  };
}

export function GroupConfirm({ lang, form, onForm, profiles, preset, cost, unlimited, available, busy, problem, onCreate, onBack }: {
  lang: ReportLang; form: GroupForm; onForm: (f: GroupForm) => void; profiles: ProfileChoice[]; preset: string;
  /** earned credits it costs, 0: free; null: not to be had now */
  cost: number | null; unlimited: boolean; available: number; busy: boolean; problem: string | null; onCreate: (a: GroupAsked) => void; onBack: () => void;
}) {
  const zh = lang === 'zh';
  const put = (id: number, patch: Partial<PersonForm>) => onForm({ ...form, people: form.people.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  const most = form.kind === 'couple' ? 2 : GROUP_SIZE.most;
  const state = askedOf(form, profiles, preset);
  const young = form.people.some((p) => child(inputOf(p, profiles)));
  return (
    <section className="ny-page">
      <form
        className="ny-form"
        onSubmit={(e) => {
          e.preventDefault();
          if ('asked' in state && !busy && cost !== null) onCreate(state.asked);
        }}
      >
        <h2>{T.groupTitle[lang]}</h2>
        <fieldset>
          <legend>{T.groupKind[lang]}</legend>
          <div className="ny-chips">{GROUP_KINDS.map((k) => <Chip key={k} on={form.kind === k} onClick={() => onForm({ ...form, kind: k, people: form.people.slice(0, k === 'couple' ? 2 : GROUP_SIZE.most) })}>{GROUP_NAME[k][lang]}</Chip>)}</div>
          {form.kind === 'team' && <p className="ny-fine">{T.groupTeam[lang]}</p>}
        </fieldset>
        {form.people.map((p, i) => {
          const input = inputOf(p, profiles);
          const who = i ? (zh ? `第 ${i + 1} 位` : `Person ${i + 1}`) : T.groupMe[lang];
          return (
            <fieldset key={p.id} className="ny-person" aria-label={who}>
              <div className="ny-person-head"><b><i aria-hidden="true">{MEMBERS[i]}</i>{who}</b>{form.people.length > 2 && i > 0 && <button type="button" className="ny-text" onClick={() => onForm({ ...form, people: form.people.filter((x) => x.id !== p.id) })}>{T.groupTake[lang]}</button>}</div>
              <div className="ny-two">
                <label>{T.groupName[lang]}<input type="text" maxLength={30} value={p.name} onChange={(e) => put(p.id, { name: e.target.value })} /></label>
                <label>
                  {T.groupFrom[lang]}
                  <select value={p.profile} onChange={(e) => { const c = profiles.find((x) => x.id === e.target.value); put(p.id, { profile: e.target.value, agreed: false, ...(c && !p.name.trim() ? { name: c.label.slice(0, 30) } : {}) }); }}>
                    <option value="">{T.groupTyped[lang]}</option>
                    {profiles.map((c) => <option key={c.id} value={c.id}>{c.label} · {c.born}</option>)}
                  </select>
                </label>
              </div>
              {!p.profile && (
                <div className="ny-two">
                  <label>{T.groupDate[lang]}<input type="date" min="1900-01-01" max="2026-12-31" value={p.date} onChange={(e) => put(p.id, { date: e.target.value, agreed: false })} /></label>
                  <label>{T.groupCity[lang]}<input type="text" maxLength={80} value={p.city} onChange={(e) => put(p.id, { city: e.target.value })} /><small>{T.groupCityNote[lang]}</small></label>
                  <label>
                    {T.groupSex[lang]}
                    <select value={p.gender} onChange={(e) => put(p.id, { gender: e.target.value as PersonForm['gender'] })}>
                      <option value="" disabled>—</option><option value="female">{T.female[lang]}</option><option value="male">{T.male[lang]}</option>
                    </select>
                    <small>{T.groupSexNote[lang]}</small>
                  </label>
                  {p.time !== 'unknown' && <label>{T.groupHour[lang]}<input type="time" value={p.hour} onChange={(e) => put(p.id, { hour: e.target.value })} /></label>}
                </div>
              )}
              <TimeChoice lang={lang} time={p.time} spread={p.spread} onTime={(time) => put(p.id, { time })} onSpread={(spread) => put(p.id, { spread })} />
              <label className="ny-check"><input type="checkbox" checked={p.agreed} onChange={(e) => put(p.id, { agreed: e.target.checked })} />{i ? (child(input) ? T.groupAgreedChild : T.groupAgreed)[lang] : T.groupOwn[lang]}</label>
              {!child(input) && <label className="ny-check"><input type="checkbox" checked={p.health} onChange={(e) => put(p.id, { health: e.target.checked })} />{T[i ? 'groupHealthOther' : 'groupHealth'][lang]}</label>}
            </fieldset>
          );
        })}
        {form.people.length < most && <button type="button" className="chip-btn" onClick={() => onForm({ ...form, people: [...form.people, newPerson(Math.max(...form.people.map((p) => p.id)) + 1)] })}>＋ {T.groupAdd[lang]}</button>}
        <p className="ny-fine">{T.groupNameNote[lang]}</p>
        {young && form.kind === 'family' && <p className="ny-fine">{T.groupChildren[lang]}</p>}
        <label>
          {T.groupContext[lang]}
          <textarea rows={3} maxLength={500} value={form.context} onChange={(e) => onForm({ ...form, context: e.target.value })} />
          <small>{T.groupContextNote[lang]}</small>
        </label>
        <p className="ny-fine">{T.groupStore[lang]}</p>
        {'refused' in state && <p className="z-note bad" role="alert">{state.refused === 'adults_only' ? T.groupAdults[lang] : T.groupLead[lang]}</p>}
        {problem && <p className="z-note bad" role="alert">{problem}</p>}
        <button type="submit" className="ny-gold" disabled={!('asked' in state) || busy || cost === null}>{cost ? costWords(cost, lang) : T.groupNew[lang]}</button>
        <p className="ny-under">{unlimited ? T.svip[lang] : `${creditsLine(available, lang)}${zh ? '。' : '. '}${T.intact[lang]}${zh ? '。' : '.'}`}</p>
        <button type="button" className="ny-link" onClick={onBack}>{T.sampleBack[lang]}</button>
      </form>
      <SourceList lang={lang} />
    </section>
  );
}

// ---------------------------------------------------------------- one that is written

export function GroupSheet({ group, mine, busy, onTakeOut, onDelete }: { group: Pick<SavedGroup, 'lang' | 'names' | 'facts' | 'report'> & { at?: number }; mine: boolean; busy?: boolean; onTakeOut?: (k: MemberKey) => void; onDelete?: () => void }) {
  const { lang } = group;
  const [basis, setBasis] = useState(false);
  const [out, setOut] = useState<MemberKey | 'all' | null>(null);
  const say = (t: string): string => namesPut(t, group.names);
  const share = useMemo<ShareSource>(() => ({
    lang, ...(mine ? {} : { sample: true }), ...(groupHasMinor(group.facts) ? { noNames: true } : {}),
    members: group.facts.members.flatMap((m) => (group.names[m.key]?.trim() ? [{ key: m.key, name: group.names[m.key]!.trim() }] : [])),
    lines: (agreed) => groupLinesOf(group.report, group.facts, lang, group.names, agreed),
  }), [lang, mine, group.facts, group.names, group.report]);
  const now = new Date().getFullYear() === 2027 ? new Date().getMonth() + 1 : 0;
  return (
    <div className="ny-sheet">
      <Kept
        lang={lang} title={say(group.report.title)} file="zixi-2027-group" text={() => void saveTextFile('zixi-2027-group.md', groupText({ at: 0, ...group }, basis), 'text/markdown')}
        extra={<label className="ny-check ny-basis"><input type="checkbox" checked={basis} onChange={(e) => setBasis(e.target.checked)} /><span>{T.groupShow[lang]}<small>{T.groupShowNote[lang]}</small></span></label>}
        share={share}
      >
        {(look) => <GroupScroll lang={lang} look={look} now={now} report={group.report} facts={group.facts} names={group.names} basis={basis} {...(group.at ? { at: group.at } : {})} />}
      </Kept>
      {group.report.classics && <div className="ny-page ny-strip"><SourceList lang={lang} /></div>}
      {mine && (
        <>
          <div className="ny-row ny-tools">
            {group.facts.members.length > 2 && (
              <label className="ny-inline">
                {T.groupRemoveOne[lang]}
                <select value="" disabled={busy} onChange={(e) => setOut(e.target.value as MemberKey)}>
                  <option value="" disabled>{T.groupTake[lang]}</option>
                  {group.facts.members.map((m) => <option key={m.key} value={m.key}>{group.names[m.key] || m.key}</option>)}
                </select>
              </label>
            )}
            <button type="button" className="chip-btn danger" disabled={busy} onClick={() => setOut('all')}>{T.remove[lang]}</button>
          </div>
          {out && (
            <div className="ny-box" role="alertdialog" aria-label={T.remove[lang]}>
              <p>{out === 'all' ? T.groupRemoveAsk[lang] : <><b>{group.names[out] || out}</b>{lang === 'zh' ? '：' : ': '}{T.groupRemoveOneAsk[lang]}</>}</p>
              <div className="ny-row">
                <button type="button" className="chip-btn danger" disabled={busy} onClick={() => { if (out === 'all') onDelete?.(); else onTakeOut?.(out); setOut(null); }}>{T.removeYes[lang]}</button>
                <button type="button" className="chip-btn" autoFocus onClick={() => setOut(null)}>{T.keep[lang]}</button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- the whole of it

export function GroupView({ user, choices, preset, onSignIn }: { user: string | null; choices: ProfileChoice[]; preset: string; onSignIn: () => void }) {
  const lang = useLang();
  const { balance, offer } = useNewYear();
  const all = groups.use();
  const { groups: mine, waiting } = useMemo(() => groupsOf(all, user), [all, user]);
  const [form, setForm] = useState<GroupForm | null>(null);
  const [sample, setSample] = useState<'family' | 'couple' | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (user) watchGroups(0);
  }, [user]);

  if (sample) {
    const family = sample === 'family';
    return (
      <div className="ny-wrap">
        <div className="ny-row ny-sample"><button type="button" className="chip-btn" onClick={() => setSample(null)}>‹ {T.sampleBack[lang]}</button><span>{T.groupSampleNote[lang]}</span></div>
        <GroupSheet group={{ lang, names: SAMPLE_NAMES[lang], facts: family ? sampleGroupFacts() : sampleCoupleFacts(), report: (family ? SAMPLE_GROUP_REPORT : SAMPLE_COUPLE_REPORT)[lang] }} mine={false} />
      </div>
    );
  }
  const now = waiting[0];
  const start = async (asked: GroupAsked) => {
    setBusy(true);
    setProblem(null);
    const r = await askGroup(asked, lang);
    setBusy(false);
    if (r.ok) setForm(null);
    else setProblem(r.why === 'invite_required' ? T.groupNoCredit[lang] : refusedWords(r, lang));
  };
  if (now) {
    const again = () => {
      dropWaiting(now.id);
      void start(now.asked);
    };
    return <Writing lang={lang} kind="group" ended={now.ended ? endedWords(now.ended.reason, lang) : null} onAgain={again} onClose={() => dropWaiting(now.id)} />;
  }
  const cost = balance ? priceNow(balance.group, balance) : null;
  if (form && user) {
    return <GroupConfirm lang={lang} form={form} onForm={setForm} profiles={choices} preset={preset} cost={cost} unlimited={balance?.unlimited ?? false} available={balance?.available ?? 0} busy={busy || !balance} problem={problem} onCreate={(a) => void start(a)} onBack={() => setForm(null)} />;
  }
  const shown = mine.find((g) => g.id === open);
  if (shown) {
    const act = async (done: Promise<boolean>, back: boolean) => {
      setBusy(true);
      const ok = await done;
      setBusy(false);
      if (!ok) toast(T.removeFailed[lang], { tone: 'error' });
      else if (back) setOpen(null);
    };
    return (
      <div className="ny-wrap">
        <div className="ny-row ny-sample"><button type="button" className="chip-btn" onClick={() => setOpen(null)}>‹ {T.sampleBack[lang]}</button></div>
        <GroupSheet key={shown.id} group={shown} mine busy={busy} onTakeOut={(k) => void act(takeOut(shown.id, k), false)} onDelete={() => void act(deleteGroup(shown.id), true)} />
      </div>
    );
  }
  const offered = balance ? balance.group : offer?.group;
  const on = (balance ?? offer)?.generationOn && !!offered;
  return (
    <section className="ny-page ny-hero">
      <OrbitArt size={120} />
      <h2>{T.groupTitle[lang]}</h2>
      <p className="ny-lead">{T.groupLead[lang]}</p>
      {mine.map((g) => (
        <button key={g.id} type="button" className="ny-ask" onClick={() => setOpen(g.id)}><small>{GROUP_NAME[g.facts.kind][g.lang]} · {g.facts.members.map((m) => g.names[m.key] || m.key).join(g.lang === 'zh' ? '、' : ', ')}</small>{namesPut(g.report.title, g.names)}</button>
      ))}
      {!on ? <p className="ny-fine">{T.groupOff[lang]}</p>
        : !user ? <button type="button" className="ny-gold" onClick={onSignIn}>{T.signIn[lang]}</button>
        : <button type="button" className="ny-gold" disabled={cost === null} onClick={() => { setProblem(null); setForm(EMPTY_GROUP); }}>{T.groupNew[lang]}</button>}
      {on && user && balance && <p className="ny-fine">{cost === 0 ? (balance.unlimited ? T.svip[lang] : T.groupFirstFree[lang]) : cost === null ? T.groupNoCredit[lang] : costWords(cost, lang)}</p>}
      <div className="ny-row">
        <span className="ny-fine">{T.groupSamples[lang]}</span>
        <button type="button" className="ny-link" onClick={() => setSample('family')}>{T.groupSampleFamily[lang]}</button>
        <button type="button" className="ny-link" onClick={() => setSample('couple')}>{T.groupSampleCouple[lang]}</button>
      </div>
      <p className="ny-fine">{T.culture[lang]}</p>
    </section>
  );
}
