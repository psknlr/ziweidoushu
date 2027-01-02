/**
 * A personal reading on one page, and the questions it leaves open.
 *
 * Both are put together from the facts the reading was written from, and by no model: what stands here is right even where a
 * sentence of the text is not, it costs nothing, and a reading that was finished before this existed has it too. Facts that
 * were kept without one of the systems, or from before a field was added, give a shorter row and never a wrong one.
 */
import type { MutagenKey, PalaceKey, StarKey } from '../keys.js';
import { stemFromZh, type PillarPos, type TenGodKey } from '../bazi/tables.js';
import { HUA_NAME, LEANING, TEN_GOD_NAME, areaName, houseSaid, palaceName, starName, type AreaId, type Bi } from './names.js';
import { TAI_SUI, ZODIAC_NAME } from './zodiac.js';
import { LUNAR_NEW_YEAR, MONTHS_2027 } from './year2027.js';
import { YEAR_SYSTEM, dayName, yearSpans, type YearBook, type YearSystem } from './yearbook.js';
import type { NewYearFact, NewYearFacts, NewYearSystem } from './facts.js';
import type { ReportLang } from './report.js';

export type YearRow = YearBook['glance'][number];
const OF: Record<Exclude<YearSystem, 'zodiac'>, NewYearSystem> = { bazi: 'bazi', ziwei: 'ziwei', western: 'astro' };
const EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PILLAR: Record<PillarPos, Bi> = { year: { zh: '年柱', en: 'year' }, month: { zh: '月柱', en: 'month' }, day: { zh: '日柱', en: 'day' }, hour: { zh: '时柱', en: 'hour' } };
const HUA: MutagenKey[] = ['sihuaLu', 'sihuaQuan', 'sihuaKe', 'sihuaJi'];
const upper = (t: string): string => t.replace(/^[a-z]/, (c) => c.toUpperCase());

/** The facts by their own ids; in a group each id begins with whose it is. */
const byId = (facts: NewYearFacts): Map<string, NewYearFact> => new Map(facts.facts.map((f) => [f.id.replace(/^[A-F]:/, ''), f]));

/** The year by four traditions, a row each: what it says of this chart, what that rests on, and for how long. */
export function glanceOf(facts: NewYearFacts, lang: ReportLang, { dates = true }: { /** false: without the days that come from a birth date, which can give a birthday away */ dates?: boolean } = {}): YearRow[] {
  const zh = lang === 'zh';
  const all = byId(facts);
  const day = (d: string): string => { const [y, m, n] = d.split('-').map(Number) as [number, number, number]; const other = y === facts.year ? '' : zh ? `${y} 年 ` : `, ${y}`; return zh ? `${other}${m} 月 ${n} 日` : `${EN[m - 1]} ${n}${other}`; };
  const span = (f: NewYearFact | undefined): string => (!f?.from || !f.to ? (zh ? '整年' : 'all year') : zh ? `${day(f.from)} 至 ${day(f.to)}` : `${day(f.from)} to ${day(f.to)}`);
  // the facts of a year stop where their calendar page does; the year itself is said whole, as the general reading says it
  const solar = (f: NewYearFact | undefined): string => (f?.from === MONTHS_2027[0]!.from.slice(0, 10) ? yearSpans(lang).solar : span(f));
  const list = (of: string[]): string => (zh ? of.join('、') : of.length > 1 ? `${of.slice(0, -1).join(', ')} and ${of.at(-1)}` : (of[0] ?? ''));
  const missing = (s: NewYearSystem): string => facts.omitted.filter((o) => o.system === s).map((o) => o.said[lang]).join(zh ? '；' : '; ');
  const rows: YearRow[] = [];

  const z = facts.zodiac;
  if (z && !z.also) {
    const r = TAI_SUI[z.relations[0]!];
    rows.push({
      system: 'zodiac', says: zh ? `属${ZODIAC_NAME[z.sign].zh}，${r.folk.zh}。${r.means.zh}。` : `${ZODIAC_NAME[z.sign].en}. ${upper(r.folk.en)}. ${upper(r.means.en)}.`,
      rests: zh ? '年支与流年地支的关系，与八字合计一次' : 'your year branch and the year’s, counted once with BaZi', span: solar(all.get('bz.year')),
    });
  }

  const master = all.get('bz.day');
  const year = all.get('bz.year');
  if (master && year) {
    const name = dayName(stemFromZh(String(master.fields.dayMaster)))[lang];
    const god = TEN_GOD_NAME[year.fields.tenGod as TenGodKey]?.[lang];
    const pillars = [...new Set([...all].filter(([id, f]) => /^bz\.meet\.\d/.test(id) && f.fields.pillar).map(([, f]) => PILLAR[f.fields.pillar as PillarPos]?.[lang]).filter((x): x is string => !!x))];
    const next = all.get('bz.decade.after');
    rows.push({
      system: 'bazi',
      says: [
        zh ? `${name}日主，流年天干是${god}。` : `A ${name} day master, to whom the year’s stem is the ${god} star.`,
        year.detail ? (zh ? `${year.detail.zh}。` : `${upper(year.detail.en)}.`) : '',
        pillars.length ? (zh ? `流年与${list(pillars)}有牵动。` : `The year stirs your ${list(pillars)} ${pillars.length > 1 ? 'pillars' : 'pillar'}.`) : '',
        next?.from ? (zh ? `${dates ? day(next.from) : '年内'}换大运，天干转为${TEN_GOD_NAME[next.fields.tenGod as TenGodKey]?.zh ?? ''}。` : `A new ten-year period begins ${dates ? `on ${day(next.from)}` : 'this year'}, led by the ${TEN_GOD_NAME[next.fields.tenGod as TenGodKey]?.en ?? ''} star.`) : '',
      ].filter(Boolean).join(zh ? '' : ' '),
      rests: zh ? '完整四柱与流年、大运' : 'your four pillars, the year and the ten-year period', span: solar(year),
    });
  }

  const flow = all.get('zw.year');
  const stars = all.get('zw.year.stars');
  const hua = HUA.flatMap((k) => [...all.values()].filter((f) => f.fields.transformation === k && f.fields.palace && f.fields.star).slice(0, 1));
  if (flow?.fields.yearlyPalace || hua.length) {
    const palace = flow?.fields.yearlyPalace ? palaceName(flow.fields.yearlyPalace as PalaceKey)[lang] : '';
    const names = String(stars?.fields.stars ?? '').split(/[,、 ]+/).filter((s) => /^\w+Maj$/.test(s)).map((s) => starName(s as StarKey)[lang]);
    rows.push({
      system: 'ziwei',
      says: [
        palace ? (zh ? `流年命宫落在本命${palace}${names.length ? `，主星是${list(names)}` : ''}。` : `The year’s Life Palace falls in your natal ${palace}${names.length ? `, where ${list(names)} ${names.length > 1 ? 'sit' : 'sits'}` : ''}.`) : '',
        hua.length ? (zh ? `${hua.map((f) => `${starName(f.fields.star as StarKey).zh}${HUA_NAME[f.fields.transformation as MutagenKey].zh}入${palaceName(f.fields.palace as PalaceKey).zh}`).join('，')}。` : `${hua.map((f) => `${starName(f.fields.star as StarKey).en} ${HUA_NAME[f.fields.transformation as MutagenKey].en} in the ${palaceName(f.fields.palace as PalaceKey).en}`).join('; ')}.`) : '',
      ].filter(Boolean).join(zh ? '' : ' '),
      rests: zh ? '出生时辰定下的十二宫，与丁年四化' : 'the twelve palaces your birth hour sets, and the transformations of the year', span: flow?.from === LUNAR_NEW_YEAR ? yearSpans(lang).lunar : solar(flow),
    });
  } else if (missing('ziwei')) rows.push({ system: 'ziwei', says: `${missing('ziwei').replace(/[。.]$/, '')}${zh ? '。' : '.'}`, rests: zh ? '需要出生时辰' : 'it needs the hour of birth', span: zh ? '不计' : 'not counted' });

  const [a, b] = [all.get('as.before'), all.get('as.after')];
  const houses = [a, b].filter((f): f is NewYearFact => !!f?.fields.house);
  const sun = all.get('as.sun');
  if (houses.length) {
    const said = (f: NewYearFact): string => (zh ? `第 ${f.fields.house} 宫（${houseSaid(Number(f.fields.house)).zh}）` : `house ${f.fields.house} (${houseSaid(Number(f.fields.house)).en})`);
    rows.push({
      system: 'western',
      says: a && b
        ? (zh ? `生日之前小限在${said(a)}，${dates ? `${day(b.from!)}起` : '生日之后'}到${said(b)}。` : `Until your birthday the year is read from ${said(a)}, and ${dates ? `from ${day(b.from!)} on` : 'after it'} from ${said(b)}.`)
        : (zh ? `小限在${said(houses[0]!)}。` : `The year is read from ${said(houses[0]!)}.`),
      rests: zh ? '上升星座起算的整宫制，一岁一宫' : 'whole-sign houses from your ascendant, one for each year of age', span: zh ? `公历 ${facts.year} 年` : `the calendar year ${facts.year}`,
    });
  } else if (sun) rows.push({ system: 'western', says: zh ? `${sun.said.zh}。${missing('astro') ? `${missing('astro').replace(/。$/, '')}。` : ''}` : `${upper(sun.said.en)}.${missing('astro') ? ` ${upper(missing('astro').replace(/\.$/, ''))}.` : ''}`, rests: zh ? '出生日期' : 'the date of birth', span: zh ? '整年' : 'all year' });
  return rows;
}

const SAID: Record<NewYearSystem, YearSystem> = { ziwei: 'ziwei', bazi: 'bazi', astro: 'western' };
/** Questions a reading leaves its reader with, each with the facts it rests on. `today`: YYYY-MM-DD, for what comes next. */
export function asksOf(facts: NewYearFacts, lang: ReportLang, today?: string): { text: string; facts: string[] }[] {
  const zh = lang === 'zh';
  const all = new Map(facts.facts.map((f) => [f.id, f]));
  const line = (f: NewYearFact): string => `${YEAR_SYSTEM[SAID[f.system]][lang]}${zh ? '：' : ': '}${f.said[lang]}${f.lean ? (zh ? `（${LEANING[f.lean].zh}）` : ` (${LEANING[f.lean].en})`) : ''}`;
  const lines = (refs: string[]): string[] => [...new Set(refs)].flatMap((r) => all.get(r) ?? []).slice(0, 6).map(line);
  const name = (id: AreaId): string => (zh ? `“${areaName(id).zh}”` : areaName(id).en.toLowerCase());
  const asks: { text: string; facts: string[] }[] = [];
  const push = (text: string, of: string[]): void => { if (of.length) asks.push({ text, facts: of }); };
  const threads = (facts.threads ?? []).filter((t) => t.voices.length > 1);
  const agree = threads.find((t) => t.relation === 'agree');
  const differ = threads.find((t) => t.relation === 'differ');
  if (agree) push(zh ? `几家都说到${name(agree.id)}，而且方向一致。接下来三个月，我先做哪三件事？` : `Several traditions point the same way on ${name(agree.id)}. Which three things should I do in the next three months?`, lines(agree.voices.flatMap((v) => v.refs)));
  if (differ) push(zh ? `在${name(differ.id)}上几家说法不同${differ.lead ? `，你建议先听${YEAR_SYSTEM[SAID[differ.lead.system]].zh}` : ''}。放到实际安排里，该怎么取舍？` : `The traditions differ on ${name(differ.id)}${differ.lead ? `, and the reading follows ${YEAR_SYSTEM[SAID[differ.lead.system]].en} first` : ''}. How do I turn that into an actual plan?`, [...lines(differ.voices.flatMap((v) => v.refs)), ...(differ.lead ? [differ.lead.why[lang]] : [])]);
  const ji = facts.facts.find((f) => f.fields.transformation === 'sihuaJi' && f.fields.palace);
  if (ji) push(zh ? `${starName(ji.fields.star as StarKey).zh}化忌落在${palaceName(ji.fields.palace as PalaceKey).zh}，平常日子里该留意什么，又不必担心什么？` : `${starName(ji.fields.star as StarKey).en} Hua Ji falls in the ${palaceName(ji.fields.palace as PalaceKey).en}. What should I pay attention to day to day, and what need I not worry about?`, lines([ji.id]));
  const turn = (facts.turns ?? []).find((t) => t.date > (today ?? ''));
  if (turn) { const [, m, n] = turn.date.split('-').map(Number) as [number, number, number]; const d = zh ? `${m} 月 ${n} 日` : `${EN[m - 1]} ${n}`; push(zh ? `下一个转折在 ${d}。那之前我该收好哪些尾，那之后先开哪个头？` : `The next turn comes on ${d}. What should I finish before it, and what should I begin after it?`, lines([turn.ref])); }
  const year = facts.facts.find((f) => f.id.replace(/^[A-F]:/, '') === 'bz.year');
  if (year?.detail) push(zh ? '按我的日主强弱，今年这股力量该怎么用，用到什么程度就该停？' : 'Given how strong my day master is, how do I use this year’s energy, and where should I stop?', [line(year), year.detail[lang]]);
  return asks;
}
