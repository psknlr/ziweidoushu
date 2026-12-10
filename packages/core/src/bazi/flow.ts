/**
 * 岁运(大运、流年)与原局互动的确定性分析 —— 让模型引用而不是自行推算干支关系:
 * - 流年/大运 × 原局四柱:天干五合/相冲、地支六合/六冲/相刑(含自刑)/相害/相破、
 *   伏吟(干支全同)、地支伏吟(地支相同,流年值年支即「本命年」)、反吟(天克地冲:地支六冲且天干相克)、
 *   引动三合局/三会方(流运之支补齐原局两支)
 * - 岁运(流年 × 大运):岁运并临(干支全同)、天克地冲、冲合刑
 * - 流年干支对扶抑用神的喜忌(以引擎用神为尺,仅供参考)
 * 只列事实与古法名目,不作事件预言。
 */
import { ZH_CN, type BranchKey, type StemKey } from '../keys.js';
import type { Signal } from '../types.js';
import { yearGanzhi } from './calendar.js';
import {
  BRANCH_ELEMENT, ELEMENT_ZH, HAI, HIDDEN_STEMS, LIU_CHONG, LIU_HE, PILLAR_POSITIONS, PILLAR_ZH, PO, SAN_HE, SAN_HUI,
  STEM_CHONG, STEM_ELEMENT, STEM_HE, TEN_GOD_ZH, XING_GROUPS, ZI_XING, controls, tenGodOf,
  type ElementKey, type PillarPos,
} from './tables.js';
import type { BaZiChart, DaYun, LiuNian } from './types.js';

const zh = (k: string) => ZH_CN[k] ?? k;
const gz = (s: StemKey, b: BranchKey) => `${zh(s)}${zh(b)}`;

/** 某公历年的流年(以立春为界的年柱)及其十神、虚岁与所处大运 */
export function liuNianOf(bazi: BaZiChart, year: number): LiuNian {
  const [stem, branch] = yearGanzhi(year);
  const birthYear = Number(bazi.meta.localTime.slice(0, 4));
  const age = year - birthYear + 1;
  const dy = [...bazi.yun.daYun].reverse().find((d) => year >= d.startYear);
  return {
    year,
    stem,
    branch,
    stemTenGod: tenGodOf(bazi.dayMaster.stem, stem),
    branchMainTenGod: tenGodOf(bazi.dayMaster.stem, HIDDEN_STEMS[branch][0]!),
    age,
    daYunIndex: dy?.index ?? 0,
  };
}

export type FlowKind =
  | 'fuyin' | 'zhiFuyin' | 'fanyin' | 'stemHe' | 'stemChong' | 'liuHe' | 'liuChong' | 'xing' | 'hai' | 'po' | 'sanHe' | 'sanHui';

export const FLOW_KIND_ZH: Record<FlowKind, string> = {
  fuyin: '伏吟', zhiFuyin: '地支伏吟', fanyin: '反吟(天克地冲)', stemHe: '天干五合', stemChong: '天干相冲', liuHe: '六合',
  liuChong: '六冲', xing: '相刑', hai: '相害', po: '相破', sanHe: '引动三合局', sanHui: '引动三会方',
};

export interface FlowHit {
  flow: 'liunian' | 'dayun';
  kind: FlowKind;
  /** 涉及的原局柱位 */
  targets: PillarPos[];
  element?: ElementKey;
  note: string;
}

export type SuiYunKind = 'binglin' | 'fanyin' | 'stemHe' | 'stemChong' | 'liuHe' | 'liuChong' | 'xing';
export const SUIYUN_KIND_ZH: Record<SuiYunKind, string> = {
  binglin: '岁运并临', fanyin: '岁运天克地冲', stemHe: '岁运天干合', stemChong: '岁运天干冲', liuHe: '岁运地支合',
  liuChong: '岁运地支冲', xing: '岁运相刑',
};
export interface SuiYunHit {
  kind: SuiYunKind;
  note: string;
}

export type YongMark = 'favorable' | 'unfavorable' | 'neutral';
export const YONG_MARK_ZH: Record<YongMark, string> = { favorable: '喜', unfavorable: '忌', neutral: '闲' };

export interface BaZiYear {
  year: number;
  liuNian: LiuNian;
  /** 当年所行大运(起运前为 undefined) */
  daYun?: DaYun;
  hits: FlowHit[];
  suiYun: SuiYunHit[];
  yong: { stem: YongMark; branch: YongMark; overall: 'favorable' | 'unfavorable' | 'mixed' };
}

type Pair = readonly [BranchKey, BranchKey];
const branchPair = (list: readonly Pair[], a: BranchKey, b: BranchKey) => list.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
const stemHeOf = (a: StemKey, b: StemKey) => STEM_HE.find(([x, y]) => (x === a && y === b) || (x === b && y === a));
const stemChong = (a: StemKey, b: StemKey) => STEM_CHONG.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
const stemKe = (a: StemKey, b: StemKey) => controls(STEM_ELEMENT[a], STEM_ELEMENT[b]) || controls(STEM_ELEMENT[b], STEM_ELEMENT[a]);
const xingOf = (a: BranchKey, b: BranchKey): string | undefined => {
  if (a === b) return ZI_XING.has(a) ? '自刑' : undefined;
  return XING_GROUPS.some((g) => g.includes(a) && g.includes(b)) ? '相刑' : undefined;
};

/** 一根流运之柱(流年或大运)与原局四柱的全部互动 */
export function flowInteractions(bazi: BaZiChart, flow: FlowHit['flow'], fs: StemKey, fb: BranchKey): FlowHit[] {
  const out: FlowHit[] = [];
  const label = flow === 'liunian' ? '流年' : '大运';
  for (const pos of PILLAR_POSITIONS) {
    const p = bazi.pillars[pos];
    const head = `${label}${gz(fs, fb)}×${PILLAR_ZH[pos]}${gz(p.stem, p.branch)}`;
    const push = (kind: FlowKind, note: string, element?: ElementKey) =>
      out.push({ flow, kind, targets: [pos], ...(element ? { element } : {}), note: `${head}:${note}` });
    if (fs === p.stem && fb === p.branch) push('fuyin', '干支全同(伏吟)');
    else if (fb === p.branch) push('zhiFuyin', `地支同为${zh(fb)}(地支伏吟${pos === 'year' && flow === 'liunian' ? ',即本命年/值太岁' : ''})`);
    const chong = branchPair(LIU_CHONG, fb, p.branch);
    const chongTag = pos === 'month' ? '冲提纲' : pos === 'day' ? '冲夫妻宫' : pos === 'year' && flow === 'liunian' ? '冲太岁' : '';
    // 天克地冲已含「干克」与「支冲」:同柱不再另列天干相冲与六冲(信号层另带 liuChong 实体,六冲知识仍可召回)
    const fan = !!chong && stemKe(fs, p.stem);
    if (fan) push('fanyin', `天克地冲(${zh(fs)}${zh(p.stem)}相克、${zh(fb)}${zh(p.branch)}相冲${chongTag ? `,${chongTag}` : ''})`);
    const he = stemHeOf(fs, p.stem);
    if (he) push('stemHe', `${zh(fs)}${zh(p.stem)}五合(合化${ELEMENT_ZH[he[2]]}须月令与引化相助,否则只论合绊)`, he[2]);
    if (!fan && stemChong(fs, p.stem)) push('stemChong', `${zh(fs)}${zh(p.stem)}相冲`);
    if (branchPair(LIU_HE, fb, p.branch)) push('liuHe', `${zh(fb)}${zh(p.branch)}六合`);
    if (chong && !fan) push('liuChong', `${zh(fb)}${zh(p.branch)}相冲${chongTag ? `(${chongTag})` : ''}`);
    const xing = xingOf(fb, p.branch);
    if (xing) push('xing', `${zh(fb)}${zh(p.branch)}${xing}`);
    if (branchPair(HAI, fb, p.branch)) push('hai', `${zh(fb)}${zh(p.branch)}相害`);
    if (branchPair(PO, fb, p.branch)) push('po', `${zh(fb)}${zh(p.branch)}相破`);
  }
  // 三合 / 三会:流运之支补齐原局另两支(原局已全者不重复)
  for (const [kind, groups] of [['sanHe', SAN_HE], ['sanHui', SAN_HUI]] as const) {
    for (const g of groups) {
      if (!g.members.includes(fb)) continue;
      const others = g.members.filter((m) => m !== fb);
      const holders = others.map((m) => PILLAR_POSITIONS.filter((pos) => bazi.pillars[pos].branch === m));
      const natalHasFlowBranch = PILLAR_POSITIONS.some((pos) => bazi.pillars[pos].branch === fb);
      if (holders.every((h) => h.length > 0) && !natalHasFlowBranch) {
        out.push({
          flow,
          kind,
          targets: [...new Set(holders.flat())],
          element: g.element,
          note: `${label}${zh(fb)}会原局${others.map(zh).join('')},${kind === 'sanHe' ? `三合${ELEMENT_ZH[g.element]}局` : `三会${ELEMENT_ZH[g.element]}方`}`,
        });
      }
    }
  }
  return out;
}

function suiYunHits(ln: LiuNian, dy: DaYun): SuiYunHit[] {
  const out: SuiYunHit[] = [];
  const head = `流年${gz(ln.stem, ln.branch)}×大运${gz(dy.stem, dy.branch)}`;
  if (ln.stem === dy.stem && ln.branch === dy.branch) out.push({ kind: 'binglin', note: `${head}:干支全同,岁运并临` });
  const chong = branchPair(LIU_CHONG, ln.branch, dy.branch);
  if (chong && stemKe(ln.stem, dy.stem)) out.push({ kind: 'fanyin', note: `${head}:天克地冲` });
  const he = stemHeOf(ln.stem, dy.stem);
  if (he) out.push({ kind: 'stemHe', note: `${head}:${zh(ln.stem)}${zh(dy.stem)}五合` });
  if (stemChong(ln.stem, dy.stem)) out.push({ kind: 'stemChong', note: `${head}:${zh(ln.stem)}${zh(dy.stem)}相冲` });
  if (branchPair(LIU_HE, ln.branch, dy.branch)) out.push({ kind: 'liuHe', note: `${head}:${zh(ln.branch)}${zh(dy.branch)}六合` });
  if (chong) out.push({ kind: 'liuChong', note: `${head}:${zh(ln.branch)}${zh(dy.branch)}相冲` });
  const xing = xingOf(ln.branch, dy.branch);
  if (xing) out.push({ kind: 'xing', note: `${head}:${zh(ln.branch)}${zh(dy.branch)}${xing}` });
  return out;
}

export function baziYear(bazi: BaZiChart, year: number): BaZiYear {
  const liuNian = liuNianOf(bazi, year);
  const daYun = bazi.yun.daYun.find((d) => d.index === liuNian.daYunIndex && d.index > 0);
  const fav = new Set(bazi.yongShen.favorable);
  const unf = new Set(bazi.yongShen.unfavorable);
  const mark = (e: ElementKey): YongMark => (fav.has(e) ? 'favorable' : unf.has(e) ? 'unfavorable' : 'neutral');
  const stem = mark(STEM_ELEMENT[liuNian.stem]);
  const branch = mark(BRANCH_ELEMENT[liuNian.branch]);
  const marks = [stem, branch];
  const overall = marks.includes('favorable') && !marks.includes('unfavorable')
    ? 'favorable'
    : marks.includes('unfavorable') && !marks.includes('favorable')
      ? 'unfavorable'
      : 'mixed';
  return {
    year,
    liuNian,
    ...(daYun ? { daYun } : {}),
    hits: [
      ...flowInteractions(bazi, 'liunian', liuNian.stem, liuNian.branch),
      ...(daYun ? flowInteractions(bazi, 'dayun', daYun.stem, daYun.branch) : []),
    ],
    suiYun: daYun ? suiYunHits(liuNian, daYun) : [],
    yong: { stem, branch, overall },
  };
}

const OVERALL_ZH = { favorable: '整体偏喜', unfavorable: '整体偏忌', mixed: '喜忌参半' } as const;

/** 岁运事实 → 文字行(接在 describeBaZi 的流年行之后) */
export function describeYear(bazi: BaZiChart, y: BaZiYear): string[] {
  const lines: string[] = [];
  const ln = y.liuNian;
  const list = (flow: FlowHit['flow']) => y.hits.filter((h) => h.flow === flow).map((h) => h.note);
  const lnHits = list('liunian');
  lines.push(`流年与原局:${lnHits.length ? lnHits.join(';') : '无合冲刑害伏反吟'}`);
  if (y.daYun) {
    const dyHits = list('dayun');
    lines.push(`大运与原局:${dyHits.length ? dyHits.join(';') : '无合冲刑害伏反吟'}`);
    lines.push(`岁运:${y.suiYun.length ? y.suiYun.map((s) => s.note).join(';') : '流年与大运无并临冲合'}`);
  }
  lines.push(
    `流年喜忌(以引擎扶抑用神为尺,仅供参考):天干${zh(ln.stem)}${ELEMENT_ZH[STEM_ELEMENT[ln.stem]]}为${YONG_MARK_ZH[y.yong.stem]}、` +
      `地支${zh(ln.branch)}${ELEMENT_ZH[BRANCH_ELEMENT[ln.branch]]}为${YONG_MARK_ZH[y.yong.branch]} → ${OVERALL_ZH[y.yong.overall]};` +
      `流年天干${TEN_GOD_ZH[ln.stemTenGod]}、地支本气${TEN_GOD_ZH[ln.branchMainTenGod]}`,
  );
  return lines;
}

const KIND_WEIGHT: Record<FlowKind, number> = {
  fanyin: 76, fuyin: 70, liuChong: 68, sanHe: 60, sanHui: 60, zhiFuyin: 54, stemHe: 54, liuHe: 54, xing: 54,
  stemChong: 50, hai: 48, po: 40,
};
/** 柱位加权:月令为格局之根;《子平真诠·论行运》「冲年月则急,冲日时则缓也」,日柱为自身与配偶宫亦重 */
const POS_BONUS: Record<PillarPos, number> = { month: 8, day: 7, year: 5, hour: 0 };

/**
 * 岁运 → 检索信号(与 baziSignals 同一契约)。实体刻意不复用原局维度名(subset 匹配下
 * ['bazi','tenGod',x] 会误中含 tenGod 的岁运信号):
 * - ['bazi','flowGod','liunian'|'dayun',<十神>]   流年/大运天干十神
 * - ['bazi','flow','liunian'|'dayun',<kind>,<柱位>...]  岁运与原局互动(条目可写通用 ['bazi','flow',kind] 或带柱位)
 * - ['bazi','suiyun',<kind>]                     流年与大运之间
 * - ['bazi','flowYong',<favorable|unfavorable|mixed>]  流年干支对扶抑用神的喜忌
 */
export function baziYearSignals(bazi: BaZiChart, year: number): Signal[] {
  const y = baziYear(bazi, year);
  const out: Signal[] = [];
  out.push({ entities: ['bazi', 'flowGod', 'liunian', y.liuNian.stemTenGod], weight: 76, kind: 'bazi', note: `流年${TEN_GOD_ZH[y.liuNian.stemTenGod]}` });
  if (y.daYun) out.push({ entities: ['bazi', 'flowGod', 'dayun', y.daYun.stemTenGod], weight: 70, kind: 'bazi', note: `大运${TEN_GOD_ZH[y.daYun.stemTenGod]}` });
  for (const h of y.hits) {
    let weight = KIND_WEIGHT[h.kind] + Math.max(...h.targets.map((t) => POS_BONUS[t])) - (h.flow === 'dayun' ? 6 : 0);
    if (h.flow === 'liunian' && h.kind === 'zhiFuyin' && h.targets.includes('year')) weight = 64; // 本命年
    // 天克地冲同时是六冲:带上 liuChong 实体,使六冲的通用/柱位条目(如冲太岁、冲提纲)一并可召回
    const extra = h.kind === 'fanyin' ? ['liuChong'] : [];
    out.push({ entities: ['bazi', 'flow', h.flow, h.kind, ...extra, ...h.targets], weight, kind: 'bazi', note: h.note });
  }
  for (const s of y.suiYun) {
    const weight = s.kind === 'binglin' ? 80 : s.kind === 'fanyin' ? 76 : s.kind === 'liuChong' ? 64 : 50;
    out.push({ entities: ['bazi', 'suiyun', s.kind], weight, kind: 'bazi', note: s.note });
  }
  out.push({ entities: ['bazi', 'flowYong', y.yong.overall], weight: 68, kind: 'bazi', note: OVERALL_ZH[y.yong.overall] });
  return out.sort((a, b) => b.weight - a.weight);
}
