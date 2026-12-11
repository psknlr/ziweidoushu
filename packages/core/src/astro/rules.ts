/**
 * 西洋占星专业规则层(确定性,只产出事实,不作吉凶):
 * 宗派(日盘/夜盘)、五级本质尊贵(入庙/擢升/三分性/界/面)与游走(Peregrine)、
 * 偶然状态(角宫/续宫/果宫、喜乐宫、日核心/燃烧/在日光下、出界、逆行)、
 * 互容(Mutual Reception)与希腊点(福点 / 精神点)。
 *
 * 表格依据(公开通行的传统占星表,已与公开资料逐项核对):
 * - 入庙/擢升/落陷/落弱:托勒密《四书》(Tetrabiblos)I.17-19,与 William Lilly《Christian Astrology》(1647) p.104 同表
 * - 三分性主星:多罗修斯(Dorotheus of Sidon)体系 —— 火象 日/木/土、土象 金/月/火、风象 土/水/木、水象 金/火/月
 *   (日间主 / 夜间主 / 参与主;托勒密与 Lilly 改水象为火星日夜同主,本库按多罗修斯)
 * - 界(Bounds / Terms):「埃及界」,托勒密《四书》I.20 所载;五星所辖度数合计恰为各星「大年」:
 *   土 57、木 79、火 66、金 82、水 76(合 360),测试据此校验
 * - 面(Faces / Decans):迦勒底序(土木火日金水月)自白羊 0° 火星起,每 10° 一面(Lilly 表)
 * - 喜乐宫(Joys):水星 1 宫、月亮 3 宫、金星 5 宫、火星 6 宫、太阳 9 宫、木星 11 宫、土星 12 宫(希腊占星)
 * - 日核心 ≤ 0°17′、燃烧 ≤ 8°30′、在日光下 ≤ 17°(Lilly 口径;以黄经差计)
 * - 出界:赤纬绝对值大于当日黄赤交角(太阳可达的最大赤纬)
 * - 宗派:太阳在地平线上为日盘(太阳黄经距上升点逆时针 180°-360°);日盘木星为本宗派吉星、土星为本宗派凶星,
 *   火星为「逆宗派凶星」;夜盘金星为本宗派吉星、火星为本宗派凶星,土星为逆宗派凶星(Chris Brennan《Hellenistic Astrology》)
 * - 福点:日盘 上升 + 月 − 日,夜盘 上升 + 日 − 月;精神点反之(Vettius Valens / Paulus Alexandrinus)
 */
import { obliquity } from './compute.js';
import {
  PLANETS, RULER_TRADITIONAL, SIGN_ELEMENT, SIGNS, signIndex, signOfLongitude,
  type Element4, type PlanetKey, type SignKey,
} from './tables.js';
import type { AstroChart, PlanetPosition, SignPosition } from './types.js';

export type Sect = 'day' | 'night';
export type HouseClass = 'angular' | 'succedent' | 'cadent';
export type SolarPhase = 'cazimi' | 'combust' | 'underBeams';
export type TriplicityRole = 'day' | 'night' | 'participating';
export type SectRole = 'benefic-of-sect' | 'malefic-of-sect' | 'benefic-contrary' | 'malefic-contrary';

/** 七颗古典行星(本质尊贵与燃烧等规则只对它们成立) */
export const CLASSICAL_PLANETS = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'] as const;
export type ClassicalPlanet = (typeof CLASSICAL_PLANETS)[number];
const isClassical = (k: string): k is ClassicalPlanet => (CLASSICAL_PLANETS as readonly string[]).includes(k);

/** 擢升:星座 → 擢升之星(无则缺省) */
export const EXALTATION_RULER: Partial<Record<SignKey, ClassicalPlanet>> = {
  aries: 'sun', taurus: 'moon', cancer: 'jupiter', virgo: 'mercury', libra: 'saturn', capricorn: 'mars', pisces: 'venus',
};

/** 三分性主星(多罗修斯):[日间主, 夜间主, 参与主] */
export const TRIPLICITY_RULERS: Record<Element4, [ClassicalPlanet, ClassicalPlanet, ClassicalPlanet]> = {
  fire: ['sun', 'jupiter', 'saturn'],
  earth: ['venus', 'moon', 'mars'],
  air: ['saturn', 'mercury', 'jupiter'],
  water: ['venus', 'mars', 'moon'],
};

type BoundRow = [ClassicalPlanet, number][];
/** 埃及界:每星座五段 [界主, 该段终止度数] */
export const EGYPTIAN_BOUNDS: Record<SignKey, BoundRow> = {
  aries: [['jupiter', 6], ['venus', 12], ['mercury', 20], ['mars', 25], ['saturn', 30]],
  taurus: [['venus', 8], ['mercury', 14], ['jupiter', 22], ['saturn', 27], ['mars', 30]],
  gemini: [['mercury', 6], ['jupiter', 12], ['venus', 17], ['mars', 24], ['saturn', 30]],
  cancer: [['mars', 7], ['venus', 13], ['mercury', 19], ['jupiter', 26], ['saturn', 30]],
  leo: [['jupiter', 6], ['venus', 11], ['saturn', 18], ['mercury', 24], ['mars', 30]],
  virgo: [['mercury', 7], ['venus', 17], ['jupiter', 21], ['mars', 28], ['saturn', 30]],
  libra: [['saturn', 6], ['mercury', 14], ['jupiter', 21], ['venus', 28], ['mars', 30]],
  scorpio: [['mars', 7], ['venus', 11], ['mercury', 19], ['jupiter', 24], ['saturn', 30]],
  sagittarius: [['jupiter', 12], ['venus', 17], ['mercury', 21], ['saturn', 26], ['mars', 30]],
  capricorn: [['mercury', 7], ['jupiter', 14], ['venus', 22], ['saturn', 26], ['mars', 30]],
  aquarius: [['mercury', 7], ['venus', 13], ['jupiter', 20], ['mars', 25], ['saturn', 30]],
  pisces: [['venus', 12], ['jupiter', 16], ['mercury', 19], ['mars', 28], ['saturn', 30]],
};

/** 迦勒底序(由远及近):土 木 火 日 金 水 月 */
export const CHALDEAN_ORDER: readonly ClassicalPlanet[] = ['saturn', 'jupiter', 'mars', 'sun', 'venus', 'mercury', 'moon'];

/** 面(十度区间)主星:白羊第一面为火星,此后按迦勒底序循环 */
export function faceRuler(sign: SignKey, degree: number): ClassicalPlanet {
  const decan = Math.min(2, Math.floor(degree / 10));
  const idx = (signIndex(sign) * 3 + decan + CHALDEAN_ORDER.indexOf('mars')) % 7;
  return CHALDEAN_ORDER[idx]!;
}

export function boundRuler(sign: SignKey, degree: number): ClassicalPlanet {
  const row = EGYPTIAN_BOUNDS[sign];
  return (row.find(([, end]) => degree < end) ?? row[row.length - 1]!)[0];
}

/** 喜乐宫(整宫制宫位) */
export const PLANETARY_JOY: Record<ClassicalPlanet, number> = {
  mercury: 1, moon: 3, venus: 5, mars: 6, sun: 9, jupiter: 11, saturn: 12,
};

export const COMBUST_ORB = 8.5;
export const UNDER_BEAMS_ORB = 17;
export const CAZIMI_ORB = 17 / 60;

const DOMICILE_SIGNS = (p: ClassicalPlanet): SignKey[] => SIGNS.filter((s) => RULER_TRADITIONAL[s] === p);
const DETRIMENT_SIGNS = (p: ClassicalPlanet): SignKey[] => DOMICILE_SIGNS(p).map((s) => SIGNS[(signIndex(s) + 6) % 12]!);
const EXALT_SIGN = (p: ClassicalPlanet): SignKey | undefined => SIGNS.find((s) => EXALTATION_RULER[s] === p);
const FALL_SIGN = (p: ClassicalPlanet): SignKey | undefined => {
  const e = EXALT_SIGN(p);
  return e ? SIGNS[(signIndex(e) + 6) % 12] : undefined;
};

export interface EssentialDignity {
  /** 所在星座的各级主星(五级尊贵的「主人」,论寄宿与互容用) */
  rulers: {
    domicile: ClassicalPlanet;
    exaltation?: ClassicalPlanet;
    triplicity: [ClassicalPlanet, ClassicalPlanet, ClassicalPlanet];
    bound: ClassicalPlanet;
    face: ClassicalPlanet;
  };
  domicile: boolean;
  exaltation: boolean;
  /** 该行星在此为三分性主星时的身份 */
  triplicity: TriplicityRole | null;
  bound: boolean;
  face: boolean;
  detriment: boolean;
  fall: boolean;
  /** 游走:入庙、擢升、三分性(日/夜/参与任一)、界、面皆无 */
  peregrine: boolean;
}

export function essentialDignity(planet: ClassicalPlanet, sign: SignKey, degree: number): EssentialDignity {
  const trip = TRIPLICITY_RULERS[SIGN_ELEMENT[sign]];
  const exalt = EXALTATION_RULER[sign];
  const bound = boundRuler(sign, degree);
  const face = faceRuler(sign, degree);
  const tripIdx = trip.indexOf(planet);
  const triplicity: TriplicityRole | null = tripIdx === 0 ? 'day' : tripIdx === 1 ? 'night' : tripIdx === 2 ? 'participating' : null;
  const domicile = RULER_TRADITIONAL[sign] === planet;
  const exaltation = exalt === planet;
  return {
    rulers: { domicile: RULER_TRADITIONAL[sign] as ClassicalPlanet, ...(exalt ? { exaltation: exalt } : {}), triplicity: trip, bound, face },
    domicile,
    exaltation,
    triplicity,
    bound: bound === planet,
    face: face === planet,
    detriment: DETRIMENT_SIGNS(planet).includes(sign),
    fall: FALL_SIGN(planet) === sign,
    peregrine: !domicile && !exaltation && triplicity === null && bound !== planet && face !== planet,
  };
}

export const houseClassOf = (house: number): HouseClass =>
  [1, 4, 7, 10].includes(house) ? 'angular' : [2, 5, 8, 11].includes(house) ? 'succedent' : 'cadent';

const norm360 = (d: number): number => ((d % 360) + 360) % 360;
const separation = (a: number, b: number): number => {
  const d = Math.abs(norm360(a - b));
  return d > 180 ? 360 - d : d;
};
const round = (n: number, p = 2): number => Math.round(n * 10 ** p) / 10 ** p;
const RAD = Math.PI / 180;

/** 黄经/黄纬 → 赤纬 */
export function declinationOf(longitude: number, latitude: number, eps: number): number {
  const l = longitude * RAD;
  const b = latitude * RAD;
  const e = eps * RAD;
  return Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l)) / RAD;
}

/** 宗派:太阳在地平线上(黄经距上升点逆时针 180°-360°)为日盘;无上升则无法判定 */
export function sectOf(chart: AstroChart): Sect | undefined {
  if (!chart.ascendant) return undefined;
  const sun = chart.planets.find((p) => p.key === 'sun')!;
  return norm360(sun.longitude - chart.ascendant.longitude) >= 180 ? 'day' : 'night';
}

export function sectRoleOf(planet: PlanetKey, sect: Sect): SectRole | undefined {
  const table: Record<Sect, Partial<Record<PlanetKey, SectRole>>> = {
    day: { jupiter: 'benefic-of-sect', saturn: 'malefic-of-sect', venus: 'benefic-contrary', mars: 'malefic-contrary' },
    night: { venus: 'benefic-of-sect', mars: 'malefic-of-sect', jupiter: 'benefic-contrary', saturn: 'malefic-contrary' },
  };
  return table[sect][planet];
}

export interface PlanetCondition {
  key: PlanetKey;
  /** 本质尊贵(仅七颗古典行星) */
  essential?: EssentialDignity;
  houseClass: HouseClass;
  /** 落在喜乐宫(仅七颗古典行星) */
  joy: boolean;
  /** 与太阳的关系(水金火木土) */
  solar?: { phase: SolarPhase; distance: number };
  declination: number;
  outOfBounds: boolean;
  retrograde: boolean;
  sectRole?: SectRole;
}

export interface Reception {
  a: ClassicalPlanet;
  b: ClassicalPlanet;
  /** domicile=互在对方庙宫;exaltation=互在对方擢升宫;mixed=一庙一旺 */
  kind: 'domicile' | 'exaltation' | 'mixed';
}

export interface AstroLot extends SignPosition {
  house: number;
}

/** 宫主星(整宫制 + 传统守护):第 house 宫的星座 sign 由 ruler 守护,ruler 落在本命第 rulerHouse 宫 */
export interface HouseRuler {
  house: number;
  sign: SignKey;
  ruler: ClassicalPlanet;
  rulerHouse: number;
}

export interface AstroRules {
  /** 无出生地(无上升)时为 undefined */
  sect?: Sect;
  sectLight?: 'sun' | 'moon';
  /** 当日黄赤交角(出界判定阈值) */
  obliquity: number;
  conditions: PlanetCondition[];
  receptions: Reception[];
  lots?: { fortune: AstroLot; spirit: AstroLot };
  /** 十二宫宫主星(整宫制;无上升时以太阳星座为一宫,即太阳盘) */
  houseRulers: HouseRuler[];
}

function solarPhase(planet: PlanetPosition, sunLon: number): PlanetCondition['solar'] {
  if (planet.key === 'sun' || planet.key === 'moon' || !isClassical(planet.key)) return undefined;
  const d = separation(planet.longitude, sunLon);
  if (d <= CAZIMI_ORB) return { phase: 'cazimi', distance: round(d) };
  if (d <= COMBUST_ORB) return { phase: 'combust', distance: round(d) };
  if (d <= UNDER_BEAMS_ORB) return { phase: 'underBeams', distance: round(d) };
  return undefined;
}

function receptionsOf(planets: PlanetPosition[]): Reception[] {
  const classical = planets.filter((p): p is PlanetPosition & { key: ClassicalPlanet } => isClassical(p.key));
  const out: Reception[] = [];
  for (let i = 0; i < classical.length; i++) {
    for (let j = i + 1; j < classical.length; j++) {
      const a = classical[i]!;
      const b = classical[j]!;
      const aInB = { dom: RULER_TRADITIONAL[a.sign] === b.key, ex: EXALTATION_RULER[a.sign] === b.key };
      const bInA = { dom: RULER_TRADITIONAL[b.sign] === a.key, ex: EXALTATION_RULER[b.sign] === a.key };
      let kind: Reception['kind'] | undefined;
      if (aInB.dom && bInA.dom) kind = 'domicile';
      else if (aInB.ex && bInA.ex) kind = 'exaltation';
      else if ((aInB.dom && bInA.ex) || (aInB.ex && bInA.dom)) kind = 'mixed';
      if (kind) out.push({ a: a.key, b: b.key, kind });
    }
  }
  return out;
}

function lotOf(longitude: number, firstHouse: SignKey): AstroLot {
  const lon = norm360(longitude);
  const sign = signOfLongitude(lon);
  return { sign, degree: round(lon % 30), longitude: round(lon, 4), house: ((signIndex(sign) - signIndex(firstHouse) + 12) % 12) + 1 };
}

/** 由星盘计算全部专业规则事实 */
export function astroRules(chart: AstroChart): AstroRules {
  const eps = obliquity(new Date(chart.meta.utc));
  const sect = sectOf(chart);
  const sun = chart.planets.find((p) => p.key === 'sun')!;
  const moon = chart.planets.find((p) => p.key === 'moon')!;

  const isPlanet = (p: PlanetPosition): p is PlanetPosition & { key: PlanetKey } => (PLANETS as readonly string[]).includes(p.key);
  const conditions: PlanetCondition[] = chart.planets.filter(isPlanet).map((p) => {
    const declination = round(declinationOf(p.longitude, p.latitude ?? 0, eps));
    const solar = solarPhase(p, sun.longitude);
    const sectRole = sect ? sectRoleOf(p.key, sect) : undefined;
    return {
      key: p.key,
      ...(isClassical(p.key) ? { essential: essentialDignity(p.key, p.sign, p.degree) } : {}),
      houseClass: houseClassOf(p.house),
      joy: isClassical(p.key) && chart.ascendant !== undefined && PLANETARY_JOY[p.key] === p.house,
      ...(solar ? { solar } : {}),
      declination,
      outOfBounds: Math.abs(declination) > eps,
      retrograde: p.retrograde,
      ...(sectRole ? { sectRole } : {}),
    };
  });

  let lots: AstroRules['lots'];
  if (chart.ascendant && sect) {
    const asc = chart.ascendant.longitude;
    const fortune = sect === 'day' ? asc + moon.longitude - sun.longitude : asc + sun.longitude - moon.longitude;
    const spirit = sect === 'day' ? asc + sun.longitude - moon.longitude : asc + moon.longitude - sun.longitude;
    lots = { fortune: lotOf(fortune, chart.ascendant.sign), spirit: lotOf(spirit, chart.ascendant.sign) };
  }

  return {
    ...(sect ? { sect, sectLight: sect === 'day' ? 'sun' : 'moon' } : {}),
    obliquity: round(eps, 4),
    conditions,
    receptions: receptionsOf(chart.planets),
    ...(lots ? { lots } : {}),
    houseRulers: houseRulersOf(chart),
  };
}

/** 整宫制宫主星:一宫为上升星座(无上升取太阳星座),每宫一座,取传统守护星及其落宫 */
export function houseRulersOf(chart: AstroChart): HouseRuler[] {
  const first = chart.ascendant?.sign ?? chart.bigThree.sun;
  const start = signIndex(first);
  return SIGNS.map((_, i) => {
    const sign = SIGNS[(start + i) % 12]!;
    const ruler = RULER_TRADITIONAL[sign] as ClassicalPlanet;
    const pos = chart.planets.find((p) => p.key === ruler)!;
    return { house: i + 1, sign, ruler, rulerHouse: pos.house };
  });
}

// ---------------------------------------------------------------- 中文词表
export const SECT_ZH: Record<Sect, string> = { day: '日盘(太阳在地平线上)', night: '夜盘(太阳在地平线下)' };
export const HOUSE_CLASS_ZH: Record<HouseClass, string> = { angular: '角宫', succedent: '续宫', cadent: '果宫' };
export const SOLAR_PHASE_ZH: Record<SolarPhase, string> = { cazimi: '日核心', combust: '燃烧', underBeams: '在日光下' };
export const TRIPLICITY_ROLE_ZH: Record<TriplicityRole, string> = { day: '三分性日间主', night: '三分性夜间主', participating: '三分性参与主' };
export const SECT_ROLE_ZH: Record<SectRole, string> = {
  'benefic-of-sect': '本宗派吉星', 'malefic-of-sect': '本宗派凶星', 'benefic-contrary': '逆宗派吉星', 'malefic-contrary': '逆宗派凶星',
};
export const RECEPTION_ZH: Record<Reception['kind'], string> = { domicile: '庙宫互容', exaltation: '擢升互容', mixed: '庙旺互容' };
