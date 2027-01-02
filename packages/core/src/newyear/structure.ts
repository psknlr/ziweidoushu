/**
 * What stands behind a placement, told beside it: whether a star sits in a palace itself or is read across from the
 * opposite one, how bright it is, what the lord of the year is in the birth chart, and how the year's element meets a
 * Day Master. A text that is given "Mars rules your year" and no more can only say what it would say to anyone.
 *
 * All of it is the engine's. Each piece is a line for the reader (`detail`) and a field or two for the conditions that some
 * old passages carry (classics.ts: CONDITION).
 */
import { type BrightnessKey, type StemKey } from '../keys.js';
import type { BaZiChart } from '../bazi/types.js';
import { STEM_ELEMENT, type ElementKey } from '../bazi/tables.js';
import type { AstroChart } from '../astro/types.js';
import { ASPECT_ZH, type Dignity, type PlanetKey } from '../astro/tables.js';
import type { Palace, Star } from '../types.js';
import type { Bi } from './names.js';
import { ASPECT_EN, pointName, signName, starName } from './names.js';

type Fields = Record<string, string | number>;
export interface Structure { detail?: Bi; fields: Fields }
/** The fields that come from here: dropped with the line where the time of birth cannot settle them. */
export const STRUCTURE_FIELDS = ['derived', 'bright', 'lordSign', 'lordHouse', 'lordDignity', 'balance', 'helps', 'held'] as const;

const BRIGHT: Record<BrightnessKey, string> = { miao: 'at its brightest', wang: 'bright', de: 'well enough placed', li: 'well enough placed', ping: 'neither bright nor dim', bu: 'dim', xian: 'at its dimmest' };
const BRIGHT_ZH: Record<BrightnessKey, string> = { miao: '入庙，最亮', wang: '旺，明亮', de: '得地，够亮', li: '得利，够亮', ping: '平，不明不暗', bu: '不得地，偏暗', xian: '落陷，最暗' };
const majorsOf = (list: Star[]): Star[] => list.filter((s) => s.type === 'major');
/** A palace's own stars and how bright they are, or that it is empty and read across. */
export function palaceStructure(p: Palace): Structure {
  const own = majorsOf(p.majorStars);
  if (own.length) {
    const lit = own.filter((s) => s.brightness);
    return {
      fields: { derived: 'native', bright: own.map((s) => s.brightness ?? '').join(',') },
      detail: {
        zh: `主星坐守本宫${lit.length ? `，${lit.map((s) => `${starName(s.key).zh}${BRIGHT_ZH[s.brightness!]}`).join("；")}` : ''}`,
        en: `sits in the palace itself${lit.length ? `; ${lit.map((s) => `${starName(s.key).en} is ${BRIGHT[s.brightness!]}`).join(', ')}` : ''}`,
      },
    };
  }
  return p.borrowed?.stars.length
    ? { fields: { derived: 'borrowed' }, detail: { zh: '本宫没有主星，星是从对宫借来看的：分量要比坐守的轻', en: 'the palace has no major star of its own; these are read across from the opposite palace and weigh less than stars that sit here' } }
    : { fields: { derived: 'empty' } };
}

const DIGNITY: Record<Dignity, Bi> = { domicile: { zh: '入庙，得力', en: 'in its own sign, well placed' }, exaltation: { zh: '旺，得力', en: 'exalted, well placed' }, detriment: { zh: '落陷，不大顺手', en: 'in detriment, less at ease' }, fall: { zh: '失势，不大顺手', en: 'in fall, less at ease' } };
/** The lord of the year in the birth chart: its sign, house and dignity, and the two closest angles it makes there. */
export function lordStructure(astro: AstroChart, lord: PlanetKey): Structure {
  const p = astro.planets.find((x) => x.key === lord);
  if (!p) return { fields: {} };
  const near = astro.aspects.filter((a) => (a.a === lord || a.b === lord) && a.orb <= 4 && ![a.a, a.b].some((k) => k === 'ascendant' || k === 'midheaven')).sort((a, b) => a.orb - b.orb).slice(0, 2);
  const other = (a: (typeof near)[number]) => pointName(a.a === lord ? a.b : a.a);
  const L = pointName(lord);
  return {
    fields: { lordSign: p.sign, lordHouse: p.house, lordDignity: p.dignity ?? 'none' },
    detail: {
      zh: `年主星${L.zh}在本命盘里落${signName(p.sign).zh}、第 ${p.house} 宫${p.dignity ? `，${DIGNITY[p.dignity].zh}` : '，不特别得力也不落陷'}${near.length ? `；与${near.map((a) => `${other(a).zh}${ASPECT_ZH[a.type]}`).join('、与')}` : ''}`,
      en: `the lord of the year, ${L.en}, stands in natal ${signName(p.sign).en}, house ${p.house}${p.dignity ? `, ${DIGNITY[p.dignity].en}` : ', neither well nor badly placed'}${near.length ? `; ${near.map((a) => `${ASPECT_EN[a.type]} ${other(a).en}`).join(', ')}` : ''}`,
    },
  };
}

const ELEMENT: Record<ElementKey, Bi> = { wood: { zh: '木', en: 'Wood' }, fire: { zh: '火', en: 'Fire' }, earth: { zh: '土', en: 'Earth' }, metal: { zh: '金', en: 'Metal' }, water: { zh: '水', en: 'Water' } };
const LEVEL: Record<BaZiChart['strength']['level'], Bi> = { veryStrong: { zh: '很旺', en: 'very strong' }, strong: { zh: '偏旺', en: 'on the strong side' }, balanced: { zh: '大致平衡', en: 'about even' }, weak: { zh: '偏弱', en: 'on the weak side' }, veryWeak: { zh: '很弱', en: 'very weak' } };
/** How the year's stem meets the Day Master: by the common method of supporting what is weak and easing what is strong. */
export function balanceStructure(bazi: BaZiChart, stem: StemKey, qiSha: boolean): Structure {
  const el = STEM_ELEMENT[stem];
  const helps = bazi.yongShen.favorable.includes(el) ? 'yes' : bazi.yongShen.unfavorable.includes(el) ? 'no' : 'even';
  // "kept in hand": an Eating God among the other stems, or as the main stem of a branch
  const held = qiSha && Object.values(bazi.pillars).some((p) => p.stemTenGod === 'shiShen' || p.hidden[0]?.tenGod === 'shiShen');
  const E = ELEMENT[el];
  return {
    fields: { balance: bazi.strength.level, helps, ...(qiSha ? { held: held ? 'yes' : 'no' } : {}) },
    detail: {
      zh: `按通行的扶抑法，日主${LEVEL[bazi.strength.level].zh}；今年天干属${E.zh}，${helps === 'yes' ? '正是盘里补得上的一边，用起来顺手些' : helps === 'no' ? '是盘里已经够多的一边，用起来要收着些' : '不偏向哪一边'}${qiSha ? held ? '；盘里有食神，压力有处可用' : '；盘里没有食神来接住压力，要靠自己先定规矩' : ''}`,
      en: `by the common method the Day Master is ${LEVEL[bazi.strength.level].en}; this year’s stem is ${E.en}, ${helps === 'yes' ? 'the side this chart can use more of' : helps === 'no' ? 'the side this chart has enough of, so best used sparingly' : 'which tips it neither way'}${qiSha ? held ? '; an Eating God in the chart gives the pressure somewhere to go' : '; no Eating God stands ready to take the pressure, so the rules have to come from oneself' : ''}`,
    },
  };
}
