/**
 * A year read for several people at once: two to six, as a couple, a family, friends or a team.
 *
 * Each person's chart is computed on its own, by the same rules as an annual report (facts.ts). What is added here is what
 * lies between them: for every pair, one finding a tradition; and for each part of life, who is asked to move ahead this year
 * and who to hold steady. That is all a group can be told from charts. There is no score of how well people fit, no
 * ranking, and nothing of what anyone feels or will do.
 *
 * People are letters here, {A} to {F}. Their names stay on the device of the person who entered them: the page puts them
 * in when it shows the text (namesPut). Someone under eighteen has a place in a family only, and is not read for work,
 * money or relationships.
 *
 * Love is the subject of a couple's reading, which has a chapter on it. Among family and friends the same part of life is
 * called getting along; at work, and wherever someone under eighteen reads along, nothing that speaks of love is given to
 * the model or accepted from it (`plain`).
 */
import type { ZiweiEngine, BirthInput } from '../engine.js';
import { sihuaForStem } from '../analyzer/sihua.js';
import { aspectBetween, type PointKey } from '../astro/index.js';
import { ASPECT_ZH } from '../astro/tables.js';
import { HAI, LIU_CHONG, LIU_HE, STEM_HE, XING_GROUPS, tenGodOf } from '../bazi/tables.js';
import type { BranchKey } from '../keys.js';
import type { Astrolabe } from '../types.js';
import { ASPECT_EN, AREAS, HUA_LEAN, HUA_NAME, LEANING, PACE, PACE_NAME, PALACE_AREAS, TEN_GOD_LEAN, TEN_GOD_NAME, TEN_GOD_THEME, ALONG_NAME, LOVE_NAME, areaName, ganzhiName, palaceName, pointName, starName, stemName, type AreaId, type Bi, type Leaning } from './names.js';
import { ROMANCE, ROMANCE_WORDS, ageAt, withoutLove, yearFacts, type NewYearFact, type NewYearFacts, type NewYearSystem, type TimeCertainty } from './facts.js';
import { faultsOf, sentencesOf, without, type Field } from './claims.js';
import { describeBackground, type Background } from './background.js';
import { byArea, idsOf, isData, rows, text, texts } from './loose.js';
import { printedShort, FORBIDDEN, RULES, factLine, WELL, SYSTEM_NAME, lengthOf, quoted, taken, titled, verdict, wanting, wholeProblems, type Beside, type ChatLine, type Checked, type ReportLang } from './report.js';
import type { Relation, Voice } from './threads.js';
import { LAYER, type Lead } from './ledger.js';
import { monthsOver } from './timeline.js';
import { polished, repeats } from './lint.js';
import { ZODIAC_NAME } from './zodiac.js';
import { CLASSICS_SHAPE, classicFields, classicsForGroup, classicsWish, classicsWithout, describeClassics, filledClassics, misquoted, putClassic, readClassics, type OldBook } from './classics.js';

export type GroupKind = 'couple' | 'family' | 'friends' | 'team';
export const GROUP_KINDS: GroupKind[] = ['couple', 'family', 'friends', 'team'];
/** Six people are fifteen pairs: beyond that, no one's part says anything of its own. */
export const GROUP_SIZE = { least: 2, most: 6 } as const;
export const MEMBERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
export type MemberKey = (typeof MEMBERS)[number];

export interface GroupPerson {
  input: BirthInput; time: TimeCertainty; spread?: number;
  /** this person chose to have a part on rest and pace, and for the others to read it. Never for someone under eighteen */
  health?: boolean;
}
export interface GroupMember { key: MemberKey; time: TimeCertainty; minor: boolean; health?: true; facts: NewYearFacts }
/** Two people: what each tradition finds between them, and how the three stand to each other. */
export interface GroupPair { id: string; between: [MemberKey, MemberKey]; relation: Relation; voices: Voice[]; facts: NewYearFact[] }
/** One part of life: who is asked to move ahead, who to hold steady, and for whom the traditions differ. */
export interface GroupThread { id: AreaId; forward: MemberKey[]; steady: MemberKey[]; both: MemberKey[]; refs: string[];
  /** for each one whose traditions differ here: which of them to follow first, and why (./ledger.ts) */
  leads?: Partial<Record<MemberKey, Lead>> }
export interface GroupTurn { date: string; at?: string; system: NewYearSystem; who: MemberKey[]; refs: string[] }
export interface GroupFacts { year: number; kind: GroupKind; members: GroupMember[]; pairs: GroupPair[]; threads: GroupThread[]; turns: GroupTurn[]; disagreements: Bi[]; school: Bi;
  /** a couple's own: the part of life that their chapter on love rests on */
  love?: GroupThread;
  /** at work, or with someone under eighteen among them: no word of love */
  plain?: true;
  /** the moment the text was written for, Beijing time (facts.ts) */
  asOf?: string }

export interface GroupReport extends Beside {
  title: string;
  letter: string[];
  people: { key: MemberKey; text: string; ask: string; /** only where the person chose it */ health?: string; refs: string[] }[];
  pairs: { id: string; text: string; tryThis: string }[];
  together: { opening: string; threads: { id: AreaId; text: string; plan: string }[]; dates: string };
  /** a couple's chapter on love */
  love?: { text: string[]; closer: string; careful: string; say: string; evening: string };
  quarters: { theme: string; text: string; plan: string; refs: string[] }[];
  agreements: { title: string; detail: string }[];
  /** what the old books say of the year they share, of each one's year, and of two charts that meet */
  classics?: OldBook[];
  /** for the table: questions to talk over, none with an answer in a chart */
  talk: string[];
  overlooked: string;
}

const ADULT_AREAS: AreaId[] = ['career', 'finances', 'relationships'];

/** Why a group may not be read, or null. */
export function groupRefused(kind: GroupKind, people: Pick<GroupPerson, 'input'>[], year: number): 'size' | 'adults_only' | null {
  if (people.length < GROUP_SIZE.least || people.length > (kind === 'couple' ? 2 : GROUP_SIZE.most)) return 'size';
  const minors = people.map((p) => ageAt(p.input, year) < 18);
  return minors[0] || (kind !== 'family' && minors.some(Boolean)) ? 'adults_only' : null;
}

// ---------------------------------------------------------------- what lies between two people

const inPairs = (list: readonly (readonly BranchKey[])[], a: BranchKey, b: BranchKey): boolean => list.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

interface Charted extends GroupMember { chart: Astrolabe }

function pairOf(engine: ZiweiEngine, a: Charted, b: Charted, plain: boolean): GroupPair {
  const id = `${a.key}-${b.key}`;
  let facts: NewYearFact[] = [];
  const A = `{${a.key}}`;
  const B = `{${b.key}}`;
  const [pa, pb] = [engine.bazi(a.chart).pillars.day, engine.bazi(b.chart).pillars.day];

  // BaZi: what each one's day stem is to the other, and what the two day pillars do to each other
  const [ab, ba] = [tenGodOf(pa.stem, pb.stem), tenGodOf(pb.stem, pa.stem)];
  facts.push({
    id: `${id}:bz.stems`, system: 'bazi', lean: TEN_GOD_LEAN[ab],
    said: {
      zh: `${B}的日主${stemName(pb.stem).zh}对${A}为${TEN_GOD_NAME[ab].zh}，${A}的日主${stemName(pa.stem).zh}对${B}为${TEN_GOD_NAME[ba].zh}`,
      en: `${B}’s Day Master ${stemName(pb.stem).en} is ${TEN_GOD_NAME[ab].en} to ${A}; ${A}’s Day Master ${stemName(pa.stem).en} is ${TEN_GOD_NAME[ba].en} to ${B}`,
    },
    theme: { zh: `${B}带给${A}的题目：${TEN_GOD_THEME[ab].zh}。${A}带给${B}的题目：${TEN_GOD_THEME[ba].zh}`, en: `What ${B} brings up for ${A}: ${TEN_GOD_THEME[ab].en}. What ${A} brings up for ${B}: ${TEN_GOD_THEME[ba].en}` },
    fields: { toA: ab, toB: ba }, rule: 'bz.pair-day-stems', areas: [],
  });
  const he = STEM_HE.some(([x, y]) => (x === pa.stem && y === pb.stem) || (x === pb.stem && y === pa.stem));
  const meets = inPairs(LIU_HE, pa.branch, pb.branch) ? 'liuHe' : inPairs(LIU_CHONG, pa.branch, pb.branch) ? 'liuChong' : inPairs(HAI, pa.branch, pb.branch) ? 'hai' : XING_GROUPS.some((g) => pa.branch !== pb.branch && g.includes(pa.branch) && g.includes(pb.branch)) ? 'xing' : '';
  const branch: [Bi, Bi, Leaning] | null =
    inPairs(LIU_HE, pa.branch, pb.branch) ? [{ zh: '地支六合', en: 'the branches combine' }, { zh: '容易凑到一处：想一想哪些事适合两个人一起做', en: 'things come together easily: ask what suits the two of you to do side by side' }, 'share']
    : inPairs(LIU_CHONG, pa.branch, pb.branch) ? [{ zh: '地支相冲', en: 'the branches oppose' }, { zh: '节奏相反：想一想哪些事要提前说好先后', en: 'opposite rhythms: ask what needs an agreed order' }, 'care']
    : inPairs(HAI, pa.branch, pb.branch) || XING_GROUPS.some((g) => pa.branch !== pb.branch && g.includes(pa.branch) && g.includes(pb.branch)) ? [{ zh: '地支相碰（刑或害）', en: 'the branches rub against each other' }, { zh: '小处容易磕碰：想一想哪句话要说得更直接', en: 'small things catch: ask what should be said more plainly' }, 'care']
    : pa.branch === pb.branch ? [{ zh: '地支相同', en: 'the same branch' }, { zh: '习惯相近：想一想两个人会不会漏掉同一件事', en: 'similar habits: ask what both of you might overlook' }, 'share'] : null;
  if (he || branch) {
    const how: Bi = { zh: [he ? '天干五合' : '', branch?.[0].zh ?? ''].filter(Boolean).join('，'), en: [he ? 'the stems combine' : '', branch?.[0].en ?? ''].filter(Boolean).join(', ') };
    facts.push({
      id: `${id}:bz.days`, system: 'bazi', lean: branch?.[2] ?? 'share',
      said: { zh: `${A}的日柱${ganzhiName(pa.stem, pa.branch).zh}与${B}的日柱${ganzhiName(pb.stem, pb.branch).zh}：${how.zh}`, en: `${A}’s day pillar ${ganzhiName(pa.stem, pa.branch).en} and ${B}’s day pillar ${ganzhiName(pb.stem, pb.branch).en}: ${how.en}` },
      theme: branch?.[1] ?? { zh: '想一想哪些事适合两个人一起做', en: 'ask what suits the two of you to do side by side' }, fields: { a: ganzhiName(pa.stem, pa.branch).zh, b: ganzhiName(pb.stem, pb.branch).zh, ...(he ? { stems: 'stemHe' } : {}), ...(meets ? { branches: meets } : {}) }, rule: 'bz.pair-day-pillars', areas: [],
    });
  }

  // Zi Wei Dou Shu: where the star that takes Lu, and the one that takes Ji, in one's birth year stands in the other's chart
  for (const [from, to] of [[a, b], [b, a]] as const) {
    if (to.time !== 'exact') continue;
    const stars = sihuaForStem(from.chart.ganzhi.year.stem, engine.school);
    for (const [i, hua] of [[0, 'sihuaLu'], [3, 'sihuaJi']] as const) {
      const palace = to.chart.palaces.find((p) => [...p.majorStars, ...p.minorStars].some((s) => s.key === stars[i]));
      if (!palace) continue;
      facts.push({
        id: `${id}:zw.${from.key}-${hua.slice(5).toLowerCase()}`, system: 'ziwei', lean: HUA_LEAN[hua],
        said: {
          zh: `{${from.key}}的生年${starName(stars[i]).zh}${HUA_NAME[hua].zh}，落在{${to.key}}的${palaceName(palace.name).zh}`,
          en: `${starName(stars[i]).en} takes ${HUA_NAME[hua].en} by {${from.key}}’s birth year, and stands in {${to.key}}’s ${palaceName(palace.name).en}`,
        },
        theme: hua === 'sihuaLu'
          ? { zh: `想一想{${from.key}}在这方面能给{${to.key}}什么方便`, en: `ask what {${from.key}} can make easier for {${to.key}} here` }
          : { zh: `想一想这方面哪些话，{${from.key}}和{${to.key}}要说得更清楚`, en: `ask what {${from.key}} and {${to.key}} need to say more clearly here` },
        fields: { star: stars[i], transformation: hua, palace: palace.name }, rule: 'zw.pair-birth-year', areas: PALACE_AREAS[palace.name],
      });
    }
  }

  // Western astrology: the closest angles between the two charts, from points that the times given can settle
  const [xa, xb] = [engine.astro(a.chart), engine.astro(b.chart)];
  const points = (time: TimeCertainty): PointKey[] => (time === 'exact' ? ['sun', 'moon', 'mercury', 'venus', 'mars', 'ascendant'] : ['sun', 'venus', 'mars']);
  const spot = (x: typeof xa, k: PointKey): number | undefined => (k === 'ascendant' ? x.ascendant : x.planets.find((p) => p.key === k))?.longitude;
  points(a.time)
    .flatMap((p) => points(b.time).flatMap((q) => {
      const [lp, lq] = [spot(xa, p), spot(xb, q)];
      const hit = lp === undefined || lq === undefined ? undefined : aspectBetween(p, lp, q, lq, 0.5);
      return hit && hit.orb <= 3 ? [{ ...hit, p, q }] : [];
    }))
    .sort((x, y) => Number(y.p === 'sun' || y.q === 'sun') - Number(x.p === 'sun' || x.q === 'sun') || x.orb - y.orb)
    .slice(0, 2)
    .forEach((hit, i) => {
      const hard = hit.type === 'square' || hit.type === 'opposition';
      facts.push({
        id: `${id}:as.${i + 1}`, system: 'astro', lean: hard ? 'care' : hit.type === 'conjunction' ? 'share' : 'open',
        said: { zh: `${A}的${pointName(hit.p).zh}与${B}的${pointName(hit.q).zh}${ASPECT_ZH[hit.type]}（四度以内）`, en: `${A}’s ${pointName(hit.p).en} ${ASPECT_EN[hit.type]} ${B}’s ${pointName(hit.q).en} (within four degrees)` },
        theme: hard ? { zh: '两种做法对着来：想一想怎样轮流', en: 'two ways of doing things face each other: ask how to take turns' } : { zh: '两种做法合得上：想一想可以一起开个头的事', en: 'two ways of doing things fit: ask what you could begin together' },
        fields: { a: hit.p, b: hit.q, aspect: hit.type }, rule: 'as.pair-aspect', areas: [],
      });
    });

  if (plain) facts = facts.filter((f) => !ROMANCE.en.test(f.said.en) && !ROMANCE.zh.test(f.said.zh));
  const voices = (['ziwei', 'bazi', 'astro'] as const).flatMap((system): Voice[] => {
    const own = facts.filter((f) => f.system === system);
    // a pillar that meets says more of the two than a name for it does
    const first = own.find((f) => f.id.endsWith('bz.days')) ?? own[0];
    return first ? [{ system, lean: first.lean!, refs: own.map((f) => f.id) }] : [];
  });
  const relation: Relation = voices.length === 1 ? 'single' : voices.every((v) => PACE[v.lean] === PACE[voices[0]!.lean]) ? 'agree' : 'differ';
  return { id, between: [a.key, b.key], relation, voices, facts };
}

// ---------------------------------------------------------------- the whole group

/** What a group's text may use of one person: their year, not their months, and of the birth chart only what the year is read from. */
const OF_ONE = /^(?:zw\.(?:natal\.0|year|hua\.|decade)|bz\.(?:day|year$|decade|meet|zodiac)|as\.(?:sun|before|after|pass))/;

/** And a couple's, for their chapter on love. */
const OF_LOVE = /^(?:zw\.natal\.3|bz\.partner|as\.venus|as\.seventh)$/;
/** And of someone who chose a part on rest and pace. */
const OF_REST = /^(?:zw\.rest|as\.sixth)$/;

export function groupFacts(engine: ZiweiEngine, kind: GroupKind, people: GroupPerson[], year: number, asOf?: string): GroupFacts {
  const plain = kind === 'team' || people.some((p) => ageAt(p.input, year) < 18);
  const charted = people.map((p, i): Charted => {
    const key = MEMBERS[i]!;
    const minor = ageAt(p.input, year) < 18;
    const all = yearFacts(engine, p.input, year, p.time, p.spread, asOf);
    const facts = plain ? withoutLove(all) : all;
    const chart = engine.fromBirth(p.time === 'unknown' ? { ...p.input, hour: 12, minute: 0, useTrueSolarTime: false } : p.input);
    const kept = facts.facts.filter((f) => (OF_ONE.test(f.id) || (kind === 'couple' && OF_LOVE.test(f.id)) || (p.health && !minor && OF_REST.test(f.id))) && f.id !== 'zw.year.before').map((f) => ({ ...f, id: `${key}:${f.id}` }));
    const threads = (facts.threads ?? []).filter((t) => !minor || !ADULT_AREAS.includes(t.id)).map((t) => ({ ...t, voices: t.voices.map((v) => ({ ...v, refs: v.refs.map((r) => `${key}:${r}`) })) }));
    return { key, time: p.time, minor, ...(p.health && !minor ? { health: true as const } : {}), chart, facts: { ...facts, facts: kept, threads, turns: (facts.turns ?? []).map((t) => ({ ...t, ref: `${key}:${t.ref}` })), ...(facts.zodiac ? { zodiac: { ...facts.zodiac, refs: facts.zodiac.refs.map((r) => `${key}:${r}`) } } : {}) } };
  });
  const pairs = charted.flatMap((a, i) => charted.slice(i + 1).map((b) => pairOf(engine, a, b, plain)));
  const spoken = AREAS.flatMap((id): GroupThread[] => {
    const out: GroupThread = { id, forward: [], steady: [], both: [], refs: [] };
    for (const m of charted) {
      const t = m.facts.threads?.find((x) => x.id === id);
      if (!t) continue;
      out[t.relation === 'differ' ? 'both' : PACE[t.voices[0]!.lean]].push(m.key);
      if (t.lead) (out.leads ??= {})[m.key] = t.lead;
      out.refs.push(...t.voices.map((v) => v.refs[0]!));
    }
    return out.refs.length && !(plain && id === 'relationships') ? [out] : [];
  });
  const threads = spoken.filter((t) => kind !== 'couple' || t.id !== 'relationships');
  const love = kind === 'couple' ? spoken.find((t) => t.id === 'relationships') ?? { id: 'relationships' as const, forward: [], steady: [], both: [], refs: [] } : undefined;
  const turns: GroupTurn[] = [];
  for (const m of charted) {
    for (const t of m.facts.turns ?? []) {
      const same = turns.find((x) => x.date === t.date && x.system === t.system && x.refs[0]!.slice(2) === t.ref.slice(2));
      if (same) { same.who.push(m.key); same.refs.push(t.ref); } else turns.push({ date: t.date, ...(t.at ? { at: t.at } : {}), system: t.system, who: [m.key], refs: [t.ref] });
    }
  }
  turns.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return {
    year, kind, ...(love ? { love } : {}), ...(plain ? { plain: true as const } : {}), members: charted.map(({ chart: _, ...m }) => m), pairs, threads, turns,
    disagreements: charted.find((m) => m.facts.disagreements.length)?.facts.disagreements ?? [], school: charted[0]!.facts.school.said, ...(asOf ? { asOf } : {}),
  };
}

/** Everything a group's text may rest on, in one list. */
export const groupEvidence = (g: GroupFacts): NewYearFact[] => [...g.members.flatMap((m) => m.facts.facts), ...g.pairs.flatMap((p) => p.facts)];

// ---------------------------------------------------------------- what the model is told

export const GROUP_NAME: Record<GroupKind, Bi> = { couple: { zh: '两个人', en: 'A couple' }, family: { zh: '家人', en: 'Family' }, friends: { zh: '朋友', en: 'Friends' }, team: { zh: '同事', en: 'A team' } };
const ABOUT: Record<GroupKind, Bi> = {
  couple: { zh: '这是一对伴侣。写他们怎样分配时间、钱和决定，怎样把话说开;感情单独成章。一律称"对方"或照写记号,不假设已婚、同住或有孩子。不得评价两人合不合适，不得谈分开、结婚或生育。', en: 'They are a couple: there are only two of them, so write “the other” or the mark, never “the others”. Write about how they share time, money and decisions, and how they can talk things over; love has a chapter of its own. Do not assume that they are married, live together or have children. Never judge whether they suit each other, and say nothing of parting, marrying or having children.' },
  family: { zh: '这是一家人。写谁来做什么、怎样相聚、怎样留出各自的空间。不把谁写成麻烦，不评价孩子的才能、性格或成绩。', en: 'They are a family. Write about who does what, when to be together and how to leave each other room. Never make anyone the problem, and never judge a child’s talent, character or marks.' },
  friends: { zh: '这是一群朋友。写怎样见面、怎样一起做成一件事、怎样照顾到不常说话的人。', en: 'They are friends. Write about meeting, about doing one thing together, and about those who speak up less.' },
  team: { zh: '这是一个工作团队。写怎样分工、交接和求助。不得比较谁更能干，不得用于招聘、考核、薪酬或去留。', en: 'They work together. Write about dividing work, handing over and asking for help. Never compare who is more able, and nothing may serve hiring, reviews, pay or who stays.' },
};
const GROUP_RULES: Record<ReportLang, string[]> = {
  en: [
    'This text is for several people who will read it together. They appear only as {A}, {B} and so on: write exactly these marks, braces included, wherever you mean a person, and "you" for all of them. Never invent a name, a gender or a relation that you were not told.',
    'Nobody is the stronger or the weaker one. Give no score, percentage, rank or verdict on how well people fit, and never say what anyone secretly feels, wants or will do. A difference is something to arrange, not a fault.',
    'Where a birth time is missing or rough, say once what was left out for that person, and never fill the gap.',
  ],
  zh: [
    '这篇文字写给几个会一起读的人。人物只以 {A}、{B} 等记号出现:凡是指某个人,就照写这个记号,连花括号一起;指所有人时用"你们"。不得编造姓名、性别或没有告诉你的关系。',
    '没有谁更强、谁更弱。不打分、不写百分比、不排名、不判断合不合适;不说某人心里怎么想、想要什么、将来会怎样。不同之处是需要安排的事,不是谁的错。',
    '某人的出生时间未知或只是大概时,说明一次为其略去了什么,不得补上。',
  ],
};
const PLAIN: Bi = {
  zh: '这份合读里不谈恋爱、约会、婚姻或身体吸引,一个字也不提,即使补充里说到了。',
  en: 'This reading says nothing at all of romance, dating, marriage or attraction, even where the added note brings it up.',
};
const GROUP_SHAPE = (love: boolean, classics: boolean): string => `{
  "title": string,
  "letter": [string, string, ...],
  "people": [{ "key": "A", "text": string, "ask": string, "health": string, "refs": [id] }],
  "pairs": [{ "id": "A-B", "text": string, "tryThis": string }],
  "together": { "opening": string, "threads": [{ "id": area id, "text": string, "plan": string }], "dates": string },
${love ? '  "love": { "text": [string, string, ...], "closer": string, "careful": string, "say": string, "evening": string },\n' : ''}${classics ? CLASSICS_SHAPE : ''}  "quarters": [{ "theme": string, "text": string, "plan": string, "refs": [id] }],
  "agreements": [{ "title": string, "detail": string }],
  "talk": [string, string, string],
  "overlooked": string
}`;

export interface GroupAsk { lang: ReportLang; context?: string }

const TIME: Record<TimeCertainty, Bi> = { exact: { zh: '出生时间准确', en: 'birth time known' }, approximate: { zh: '出生时间大概', en: 'birth time rough' }, unknown: { zh: '出生时间未知', en: 'birth time unknown' } };
/** What this group's sixth part of life is called: getting along, except in a couple's own chapter. */
export const groupArea = (id: AreaId, kind: GroupKind): Bi => areaName(id, { relationships: kind === 'couple' ? LOVE_NAME : ALONG_NAME });
const people = (keys: MemberKey[]): string => keys.map((k) => `{${k}}`).join(', ');

export function describeGroup(g: GroupFacts, lang: ReportLang): string {
  const zh = lang === 'zh';
  const line = (f: NewYearFact): string => `[${f.id}] ${f.said[lang]}${f.theme ? (zh ? `。传统联想:${f.theme.zh}` : `. Traditional theme: ${f.theme.en}`) : ''}`;
  const over = monthsOver(g);
  return [
    `${zh ? '流派' : 'School'}: ${g.school[lang]}`,
    ...g.members.flatMap((m) => [
      `## {${m.key}} · ${TIME[m.time][lang]}${m.minor ? (zh ? ' · 未成年:只写相处、学习的乐趣与作息' : ' · under eighteen: write only of time together, the pleasure of learning and daily rhythm') : ''}`,
      ...m.facts.facts.map(factLine(lang, m.facts)), ...m.facts.omitted.map((o) => (zh ? `略去:${o.said.zh}` : `Left out: ${o.said.en}`)), ...printedShort(m.facts, lang, `{${m.key}}`),
    ]),
    zh ? '## 两两之间' : '## Between two people',
    ...g.pairs.flatMap((p) => [`${p.id} · ${p.relation === 'agree' ? (zh ? '几家步调一致' : 'the traditions keep the same pace') : p.relation === 'differ' ? (zh ? '几家步调不同' : 'the traditions differ in pace') : zh ? '只有一家谈到' : 'one tradition speaks'}: ${p.voices.map((v) => `${SYSTEM_NAME[v.system][lang]} → ${LEANING[v.lean][lang]}`).join('; ')}`, ...p.facts.map(line)]),
    zh ? '## 六个方面里,今年谁往前走、谁稳一稳(由引擎比对得出)' : '## Each part of life: who is asked to move ahead this year and who to hold steady (compared by the engine)',
    ...[...g.threads, ...(g.love?.refs.length ? [g.love] : [])].map((t) => `${t.id} (${groupArea(t.id, g.kind)[lang]}): ${[[PACE_NAME.forward[lang], t.forward], [PACE_NAME.steady[lang], t.steady], [zh ? '几家说法不同' : 'the traditions differ for', t.both]].filter(([, k]) => k!.length).map(([n, k]) => `${n as string}: ${people(k as MemberKey[])}`).join('; ')} [${t.refs.join('] [')}]${Object.entries(t.leads ?? {}).map(([k, l]) => (zh ? `;{${k}} 先听${SYSTEM_NAME[l!.system].zh}:${l!.why.zh}` : `; for {${k}} follow ${SYSTEM_NAME[l!.system].en} first: ${l!.why.en}`)).join('')}`),
    zh ? '## 换年与换运的日子' : '## Days on which a calendar or cycle turns',
    ...g.turns.map((t) => `${t.at ?? t.date} · ${SYSTEM_NAME[t.system][lang]} · ${people(t.who)} [${t.refs.join('] [')}]`),
    ...g.disagreements.map((d) => d[lang]),
    ...(g.asOf ? [zh ? '## 写作日期' : '## The day of writing', zh ? `北京时间 ${g.asOf}。在这一天之前(含当天)结束的已经删去,不得写成还没发生。${over.length >= 3 ? `第 ${Array.from({ length: Math.floor(over.length / 3) }, (_, i) => i + 1).join('、')} 季度已经过去:text 写成回看,plan 写现在还能补做的一件事。` : ''}` : `${g.asOf}, Beijing time. What ended on or before this day has been left out; never write of it as still to come.${over.length >= 3 ? ` Quarter ${Array.from({ length: Math.floor(over.length / 3) }, (_, i) => i + 1).join(', ')} is over: write its text as a look back, and as plan one thing that can still be done now.` : ''}`] : []),
    zh ? '## 三家各管哪一层' : '## What each tradition is asked for',
    zh ? `八字${LAYER.bazi.zh};紫微斗数${LAYER.ziwei.zh};西方占星${LAYER.astro.zh}。一个人的几家说法不同时,按上面写明的先后:先听的定主张,另一家写成什么时候换过来,不折中。` : `BaZi ${LAYER.bazi.en}; Zi Wei Dou Shu ${LAYER.ziwei.en}; Western astrology ${LAYER.astro.en}. Where one person’s traditions differ, keep to the order given: the first sets the advice, the other becomes when to change over. Do not blend them.`,
    ...(g.members.some((m) => m.facts.zodiac) ? [zh ? '## 生肖' : '## The zodiac', zh ? `页面最前面已经为每个人印好生肖卡(${g.members.flatMap((m) => (m.facts.zodiac ? [`{${m.key}} 属${ZODIAC_NAME[m.facts.zodiac.sign].zh}`] : [])).join(',')})。它与年柱那条依据是同一件事,只算一次。letter 里最多用一句话承接,随即转到各人的整张盘;其他地方不再谈属相和太岁,更不得用属相说谁和谁合不合。` : `The page already prints a zodiac card for each of them at the top (${g.members.flatMap((m) => (m.facts.zodiac ? [`{${m.key}}: ${ZODIAC_NAME[m.facts.zodiac.sign].en}`] : [])).join(', ')}). It is the same thing as the fact on the year pillar and counts once. The letter may pick it up in one sentence at most and then turns to each whole chart; nowhere else speak of the signs or of Tai Sui, and never use them to say who suits whom.`] : []),
    zh ? '同一件事只在一处讲透,别处只点名,并说一件新的事。' : 'Explain each thing in one place only; anywhere else name it and say something new.',
  ].join('\n');
}

const keyed = (g: GroupFacts): string => g.members.filter((m) => m.health).map((m) => m.key).join(', ');
export function groupMessages(g: GroupFacts, ask: GroupAsk, more?: Background): ChatLine[] {
  const zh = ask.lang === 'zh';
  const keys = g.members.map((m) => m.key).join(', ');
  const pairs = g.pairs.map((p) => p.id).join(', ');
  const areas = g.threads.map((t) => t.id).join(', ');
  const chosen = classicsForGroup(g);
  const wish = (lang: ReportLang): string[] => (chosen.length ? [`${classicsWish(chosen, lang, true)}${lang === 'zh' ? ' key 为 all 和 end 的写给所有人;写到某个人就照写其记号。' : ' The ones with the keys “all” and “end” are for everyone; where you mean a person, write their mark.'}`] : []);
  const wants = zh
    ? [
        `为这几个人写一份 ${g.year} 年的合读。篇幅没有上限:每一部分都写到把话说完整为止,不要为了简短而省略、概括或中途收尾。JSON 结构:`, GROUP_SHAPE(!!g.love, chosen.length > 0),
        '- title:一句话的共同主题。letter:至少三段,写给所有人:这一年你们一起面对什么,哪里容易各走各的,先一起试哪一件可以反悔的小事。',
        `- people:依次写 ${keys},每人一段:先说今年对这个人来说是怎样的一年、别人会看到什么变化,再说这个人给大家带来什么、需要别人留意什么;一段里最多提两个落点,放在句尾当理由;ask 是其他人可以问这个人的一个问题。refs 只引用这个人自己的依据。health:${keyed(g) ? `只为 ${keyed(g)} 写一段休息与节奏(本人同意给大家看);` : ''}其他人一律留空字符串,也不得在别处谈谁的健康。`,
        `- pairs:依次写 ${pairs},一对也不少:先说这两个人在一起时什么容易、什么费劲,像在说认识的人;再说各家凭什么这样看,一致在哪里、不同在哪里;tryThis 是两个人本月就能试的一件小事。`,
        `- together:opening 说明三家怎样合在一起看一群人。threads 依次写 ${areas}:谁往前走,谁稳一稳,怎样搭配;plan 是一个具体分工。dates:把各人的换年、换运、生日排在一起,说明哪几天值得一起坐下来谈。`,
        ...(g.love ? ['- love:写给两个人的感情一章,写足、写细。text:至少三段,三家各问这段感情里的什么(各人看伴侣的位置、金星、第 7 宫,以及线索 relationships),一致或不同在哪里。closer:什么让两个人容易靠近。careful:什么要轻一点、慢一点说。say:一段谁先开口都合适的话。evening:一个花不了多少钱、可以一起过的晚上。不写谁付出得多,不预言结婚、分手或变心。'] : []),
        ...wish('zh'),
        '- quarters:四个季度,各有主题、说明、一件共同的事,并引用落在这个季度里的依据。agreements:至少三条可以当场说定的约定。talk:三个适合在桌上聊的问题。overlooked:大家可能都没看到的一点。',
      ]
    : [
        `Write one reading of ${g.year} for these people together. There is no upper limit on its length: develop every part until what it has to say is said in full, and never shorten, summarise or break off to save space. The JSON shape:`, GROUP_SHAPE(!!g.love, chosen.length > 0),
        '- title: the theme they share, in one line. letter: at least three paragraphs to all of them: what you face together this year, where you may each go your own way, and one small step to try first that can be undone.',
        `- people: ${keys}, in that order, a part for each: what kind of year it is for this person and what the others will notice of it, what they bring to the others, and what they need the others to notice, with at most two placements named, each after the thing it explains; ask is one question the others could put to them. refs: this person’s own evidence only. health: ${keyed(g) ? `a paragraph on rest and pace for ${keyed(g)} only, who agreed that the others may read it; ` : ''}an empty string for everyone else, and say nothing anywhere of how anyone’s health is.`,
        `- pairs: ${pairs}, every one of them: first what comes easily to these two and what takes effort, as one would say it of people one knows; then what each tradition bases that on, where they agree and where they don’t; tryThis is one small thing the two could try this month.`,
        `- together: opening says how three traditions are read for a group. threads: ${areas}, in that order: who moves ahead, who holds steady, and how the two can work together; plan is one concrete division of it. dates: put everyone’s turning days and birthdays side by side, and say on which of them it is worth sitting down together.`,
        ...(g.love ? ['- love: the couple’s chapter on love, written fully and with care. text: at least three paragraphs on what each tradition asks about love here (each one’s place for a partner, Venus, house 7, and the relationships thread), and where they agree or differ. closer: what makes it easy for the two to come near. careful: what should be said more softly or more slowly. say: words that suit whichever of them speaks first. evening: an evening together that costs little. Never weigh who gives more, and never predict a marriage, a parting or a change of heart.'] : []),
        ...wish('en'),
        '- quarters: four, each with a theme, a text, one thing to do together, and evidence that falls within that quarter. agreements: at least three that could be settled on the spot. talk: three questions for the table. overlooked: one thing all of them may be missing.',
      ];
  return [
    { role: 'system', content: [...RULES[ask.lang].filter((r) => !/Address the reader as|用"你"称呼/.test(r)), zh ? '语言平实、温和、具体。术语第一次出现时顺手解释。不喊口号,不用感叹号。' : 'Plain, warm, specific sentences. Explain a term the first time it appears. No slogans, no exclamation marks.', ...GROUP_RULES[ask.lang], ABOUT[g.kind][ask.lang], ...(g.plain ? [PLAIN[ask.lang]] : []), ...(g.members.some((m) => m.health) ? [WELL[ask.lang]] : []), '', zh ? '# 依据' : '# Evidence', describeGroup(g, ask.lang), ...describeBackground(more, ask.lang), ...(chosen.length ? [describeClassics(chosen, ask.lang)] : [])].join('\n') },
    { role: 'user', content: [...wants, '', `<reader>${quoted(ask.context) || (zh ? '(没有补充)' : '(nothing was added)')}</reader>`].join('\n') },
  ];
}

// ---------------------------------------------------------------- what is accepted

/** What a text about people who know each other never says, besides what no text here says. */
const NEVER: Record<ReportLang, RegExp> = {
  en: /\b(?:incompatible|(?:in)?compatibility (?:score|rating)|(?:bad|perfect|poor) match|doomed|meant for each other|should (?:break up|divorce|separate|be fired|be let go)|(?:weakest|strongest|best|worst) (?:member|person|link|performer)|rank(?:s|ed) (?:first|last|higher|lower)|\d+ out of (?:10|100)|(?:secretly|deep down) (?:feels?|wants?|resents?|loves?|hates?))\b/i,
  zh: /八字不合|属相不合|命里相克|克(?:夫|妻|父|母|子)|旺(?:夫|妻)|不宜(?:结婚|同住|共事|合作)|(?:应该|最好|趁早)(?:分手|离婚|分开|辞退|开除)|天生一对|最(?:弱|差|强)的(?:人|一个|成员)|\d{1,3}\s?分(?:的)?(?:匹配|契合|满分)|(?:匹配|契合)度\s?\d|(?:心里其实|暗地里|内心深处)/,
};
const either = (lang: ReportLang, plain: boolean): RegExp => new RegExp(`${FORBIDDEN[lang].source}|${NEVER[lang].source}${plain ? `|${ROMANCE_WORDS[lang].source}` : ''}`, 'i');
const LEAST_GROUP: Record<ReportLang, number> = { en: 700, zh: 1100 };

const restOf = (g: GroupFacts, key: MemberKey): string[] => g.members.find((m) => m.key === key)?.facts.facts.filter((f) => f.areas.includes('routines')).map((f) => f.id) ?? [];
export function groupFields(r: GroupReport, g: GroupFacts): Field[] {
  const pairs = new Map(g.pairs.map((p) => [p.id, p]));
  const both = (id: string): string[] => {
    const p = pairs.get(id);
    return p ? [...p.facts.map((f) => f.id), ...g.members.filter((m) => p.between.includes(m.key)).flatMap((m) => m.facts.facts.map((f) => f.id))] : [];
  };
  return [
    { path: 'title', text: r.title },
    ...r.letter.map((t, i) => ({ path: `letter.${i}`, text: t })),
    ...r.people.flatMap((p) => [{ path: `people.${p.key}.text`, text: p.text, refs: p.refs }, { path: `people.${p.key}.ask`, text: p.ask }, ...(p.health ? [{ path: `people.${p.key}.health`, text: p.health, refs: [...p.refs, ...restOf(g, p.key)] }] : [])]),
    ...r.pairs.flatMap((p) => [{ path: `pairs.${p.id}.text`, text: p.text, refs: both(p.id) }, { path: `pairs.${p.id}.tryThis`, text: p.tryThis }]),
    { path: 'together.opening', text: r.together.opening },
    ...r.together.threads.flatMap((t) => [{ path: `together.${t.id}.text`, text: t.text }, { path: `together.${t.id}.plan`, text: t.plan }]),
    { path: 'together.dates', text: r.together.dates },
    ...(r.love ? [...r.love.text.map((t, i) => ({ path: `love.text.${i}`, text: t })), ...(['closer', 'careful', 'say', 'evening'] as const).map((k) => ({ path: `love.${k}`, text: r.love![k] }))] : []),
    ...classicFields(r.classics),
    ...r.quarters.flatMap((q, i) => [{ path: `quarters.${i}.theme`, text: q.theme }, { path: `quarters.${i}.text`, text: q.text, refs: q.refs }, { path: `quarters.${i}.plan`, text: q.plan }]),
    ...r.agreements.flatMap((a, i) => [{ path: `agreements.${i}.title`, text: a.title }, { path: `agreements.${i}.detail`, text: a.detail }]),
    ...r.talk.map((t, i) => ({ path: `talk.${i}`, text: t })),
    { path: 'overlooked', text: r.overlooked },
  ].filter((f) => f.text);
}

/** The keys by which a group's reading is known, in whatever it may have been wrapped (loose.ts: readLoose). */
export const GROUP_KEYS = ['letter', 'people', 'pairs', 'together', 'quarters', 'agreements', 'talk', 'title'] as const;
const SOMEONE: Bi = { zh: '你们中的一位', en: 'one of you' };

/** What an answer still lacks and where (report.ts: checkReport). Nothing is refused here. */
export function checkGroup(raw: unknown, g: GroupFacts, ask: GroupAsk, more: Background = {}): Checked<GroupReport> {
  if (!isData(raw)) return { ok: null, problems: ['the answer is not a JSON object'] };
  const { lang } = ask;
  const evidence = groupEvidence(g);
  const by = new Map(evidence.map((f) => [f.id, f]));
  const { faults, need, pad } = wanting(lang);
  // a mark that stands for nobody here is no name, and is not shown as one
  const own = (t: string): string => t.replace(/\{([^{}]*)\}/g, (mark, k: string) => (g.members.some((m) => m.key === k) ? mark : g.members.some((m) => m.key === k.trim().toUpperCase()) ? `{${k.trim().toUpperCase()}}` : SOMEONE[lang]));
  const one = (v: unknown): string => own(text(v));
  const many = (v: unknown): string[] => texts(v).map(own);
  const keyOf = (v: unknown): string => text(v).replace(/[{}\s]/g, '').replace(/[–—_与和&]/g, '-').toUpperCase();
  const t = isData(raw.together) ? raw.together : {};
  const l = isData(raw.love) ? raw.love : {};
  const people = rows(raw.people, 'key');
  const pairs = rows(raw.pairs);
  const named = people.some((p) => g.members.some((m) => m.key === keyOf(p.key)));
  const threads = byArea(t.threads, g.threads.map((x) => x.id));
  const quarters = rows(raw.quarters, 'quarter').slice(0, 4);
  while (quarters.length < 4) quarters.push({});
  const within = (r: string, i: number): boolean => by.get(r)!.months?.some((x) => Math.ceil(x / 3) === i + 1) ?? true;
  const report: GroupReport = {
    title: need(one(raw.title), 'title'),
    letter: pad(many(raw.letter), 2, 'letter'),
    people: g.members.map(({ key, health, facts }, i) => {
      const p = named ? people.find((x) => keyOf(x.key) === key) : people[i];
      const refs = idsOf(p?.refs, by, key).filter((r) => r.startsWith(`${key}:`));
      if (!refs.length) refs.push((facts.facts.find((f) => f.id.endsWith(':bz.year')) ?? facts.facts[0]!).id);
      return { key, text: need(one(p?.text), `people.${key}.text`), ask: need(one(p?.ask), `people.${key}.ask`), ...(health ? { health: need(one(p?.health), `people.${key}.health`) } : {}), refs };
    }),
    pairs: g.pairs.map(({ id, between: [a, b] }, i) => {
      const p = pairs.find((x) => [`${a}-${b}`, `${b}-${a}`].includes(keyOf(x.id))) ?? (pairs.length === g.pairs.length && !pairs.some((x) => keyOf(x.id)) ? pairs[i] : undefined);
      return { id, text: need(one(p?.text), `pairs.${id}.text`), tryThis: need(one(p?.tryThis), `pairs.${id}.tryThis`) };
    }),
    together: {
      opening: need(one(t.opening), 'together.opening'),
      threads: g.threads.map(({ id }) => ({ id, text: need(one(threads.get(id)?.text), `together.${id}.text`), plan: need(one(threads.get(id)?.plan), `together.${id}.plan`) })),
      dates: need(one(t.dates), 'together.dates'),
    },
    ...(g.love ? { love: { text: pad(many(l.text), 2, 'love.text'), closer: need(one(l.closer), 'love.closer'), careful: need(one(l.careful), 'love.careful'), say: need(one(l.say), 'love.say'), evening: need(one(l.evening), 'love.evening') } } : {}),
    quarters: quarters.map((q, i) => {
      const refs = idsOf(q.refs, by).filter((r) => within(r, i));
      const dated = evidence.find((f) => f.months && within(f.id, i));
      if (!refs.length && dated) refs.push(dated.id);
      return { theme: need(one(q.theme), `quarters.${i}.theme`), text: need(one(q.text), `quarters.${i}.text`), plan: need(one(q.plan), `quarters.${i}.plan`), refs };
    }),
    agreements: titled(raw.agreements, 3, 'agreements', (v, path) => need(own(v), path)),
    talk: pad(many(raw.talk), 3, 'talk'),
    overlooked: need(one(raw.overlooked), 'overlooked'),
  };
  const chosen = classicsForGroup(g);
  const old = readClassics(raw.classics, chosen, lang);
  for (const b of old.books) { b.year = own(b.year); b.you = own(b.you); }
  if (chosen.length) report.classics = old.books;
  for (const f of groupFields(report, g)) { const t = polished(f.text, f.path, lang); if (t !== f.text) put(report, f.path, t); }
  const fields = groupFields(report, g);
  const lend = (field: Field, fact: NewYearFact): void => {
    const [part, key] = field.path.split('.') as [string, string];
    const into = part === 'people' && fact.id.startsWith(`${key}:`) ? report.people.find((p) => p.key === key) : part === 'quarters' && within(fact.id, Number(key)) ? report.quarters[Number(key)] : undefined;
    if (into && !into.refs.includes(fact.id)) into.refs.push(fact.id);
  };
  faults.push(...old.faults, ...misquoted(fields, chosen, lang, ask.context), ...faultsOf(fields, evidence, {
    lang, forbidden: either(lang, !!g.plain), lend, also: more.chart, ...(ask.context === undefined ? {} : { context: g.kind === 'couple' ? `${ask.context} (partner 伴侣)` : ask.context }),
  }), ...repeats(fields, lang));
  return verdict(report, fields, faults, wholeProblems(fields.map((f) => ({ ...f, text: f.text.replace(/\{[A-F]\}/g, '') })), lang, LEAST_GROUP[lang]));
}

function put(r: GroupReport, path: string, value: string | string[]): void {
  const [part, key, field] = path.split('.') as [string, string | undefined, string | undefined];
  const into = (o: object | undefined, k: string): void => {
    const box = o as Record<string, unknown> | undefined;
    if (box && box[k] !== undefined && Array.isArray(box[k]) === Array.isArray(value)) box[k] = value;
  };
  const i = Number(key);
  if (part === 'title' || part === 'overlooked') into(r, part);
  else if (part === 'letter' || part === 'talk') into(r[part], String(i));
  else if (part === 'people') into(r.people.find((p) => p.key === key), field ?? 'refs');
  else if (part === 'pairs') into(r.pairs.find((p) => p.id === key), field ?? 'text');
  else if (part === 'together') key === 'opening' || key === 'dates' ? into(r.together, key) : into(r.together.threads.find((t) => t.id === key), field ?? 'text');
  else if (part === 'love' && r.love) key === 'text' ? into(r.love.text, field ?? '0') : into(r.love, key ?? 'say');
  else if (part === 'classics') { if (typeof value === 'string') putClassic(r.classics, key, field, value); }
  else if (part === 'quarters') into(r.quarters[i], field ?? 'refs');
  else if (part === 'agreements') into(r.agreements[i], field ?? 'detail');
}

export function fixGroup(draft: GroupReport, raw: unknown): GroupReport {
  const next = structuredClone(draft);
  if (!isData(raw)) return next;
  for (const [path, value] of Object.entries(isData(raw.fixes) ? raw.fixes : {})) if (text(value)) put(next, path, text(value));
  for (const [path, value] of Object.entries(isData(raw.refs) ? raw.refs : {})) if (texts(value).length) put(next, path.endsWith('.refs') ? path : `${path}.refs`, [...new Set(texts(value))]);
  return next;
}

const INSTEAD: Record<ReportLang, { title: string; text: string }> = {
  en: { title: 'Your 2027, side by side', text: 'What would each of you say here? Go round the table once before reading on.' },
  zh: { title: '你们的 2027', text: '这一点，你们各自会怎么说？先轮流说一句，再往下读。' },
};
/** A draft made into what is delivered, whatever the model left wrong (report.ts: mendReport). */
export function mendGroup(draft: GroupReport, g: GroupFacts, ask: GroupAsk, more: Background = {}): GroupReport {
  const { text: next, beside } = taken(draft, (r) => checkGroup(r, g, ask, more), (r) => groupFields(r, g), put, ask.lang, LEAST_GROUP[ask.lang]);
  const chosen = classicsForGroup(g);
  if (chosen.length) next.classics = filledClassics(next.classics, chosen, groupEvidence(g), ask.lang);
  next.title ||= INSTEAD[ask.lang].title;
  next.letter = next.letter.filter(Boolean);
  next.talk = next.talk.filter(Boolean);
  next.agreements = next.agreements.filter((a) => a.title || a.detail);
  if (next.love) next.love.text = next.love.text.filter(Boolean);
  return { ...next, ...beside };
}

// ---------------------------------------------------------------- names, and one person taken out

/** The text as its readers see it: each mark replaced by the name kept on their own device. */
export const namesPut = (t: string, names: Partial<Record<MemberKey, string>>): string =>
  t.replace(/\{([A-F])\}(?=(\d)?)/g, (_, k: MemberKey, digit?: string) => {
    const name = names[k]?.trim() || k;
    // a Chinese name and the figure after it are set apart, as the letter was not
    return digit && /\p{Script=Han}$/u.test(name) ? name + ' ' : name;
  });

/**
 * The same reading with one person gone: their part, their pairs, their facts, and every sentence that names them. Null
 * when fewer than two people would be left.
 */
export function withoutMember(report: GroupReport, g: GroupFacts, key: MemberKey, lang: ReportLang): { report: GroupReport; facts: GroupFacts } | null {
  const members = g.members.filter((m) => m.key !== key);
  if (members.length < 2 || members.length === g.members.length) return null;
  const mark = `{${key}}`;
  const gone = (id: string): boolean => id.split(':')[0]!.split('-').includes(key);
  const less = <T,>(list: T[]): T[] => list.filter((x) => (x as unknown) !== key);
  const facts: GroupFacts = {
    ...g, members, pairs: g.pairs.filter((p) => !p.between.includes(key)),
    threads: g.threads.map((t) => ({ ...t, forward: less(t.forward), steady: less(t.steady), both: less(t.both), refs: t.refs.filter((r) => !gone(r)), ...(t.leads ? { leads: Object.fromEntries(Object.entries(t.leads).filter(([k]) => k !== key)) } : {}) })).filter((t) => t.refs.length),
    turns: g.turns.map((t) => ({ ...t, who: less(t.who), refs: t.refs.filter((r) => !gone(r)) })).filter((t) => t.who.length),
  };
  const next: GroupReport = {
    ...structuredClone(report),
    ...(report.unsure ? { unsure: report.unsure.filter((u) => !u.sentence.includes(mark) && !u.path.split('.').some((k) => k.split('-').includes(key))) } : {}),
    people: report.people.filter((p) => p.key !== key), pairs: report.pairs.filter((p) => !gone(p.id)),
    quarters: report.quarters.map((q) => ({ ...q, refs: q.refs.filter((r) => !gone(r)) })),
  };
  const books = classicsWithout(next.classics, key);
  if (books) next.classics = books;
  next.together = { ...next.together, threads: next.together.threads.filter((t) => facts.threads.some((x) => x.id === t.id)) };
  for (const field of groupFields(next, facts)) {
    if (!field.text.includes(mark)) continue;
    put(next, field.path, without(field.text, sentencesOf(field.text).filter((s) => s.includes(mark)).map((s) => ({ path: field.path, sentence: s.trim(), why: '', kind: 'shape' as const }))) || INSTEAD[lang].text);
  }
  return { report: next, facts };
}

/** How long a group's text is, for the page's own use. */
export const groupLength = (r: GroupReport, g: GroupFacts, lang: ReportLang): number => lengthOf(groupFields(r, g).map((f) => f.text).join('\n'), lang);
