/**
 * 单盘解读的检索装配:网关与前端直连通道共用,保证两条通道「同源同规则」。
 *
 * - 本命:按体系合并信号(紫微 features.signals、八字 baziSignals、星座 astroSignals),
 *   八字/星座条目按维度限额(maxPerDimension),避免单一维度(如十几条相位)挤占名额;
 * - 流年:指定 year 时另行检索岁运信号(baziYearSignals)与小限/过境信号(astroYearSignals),
 *   单独配额、排在本命条目之后,不与本命知识抢名额;以流年为主的技法配额加倍。
 */
import {
  astroSignals, astroYearSignals, baziSignals, baziYearSignals,
  type AstroChart, type BaZiChart, type ChartFeatures, type Signal,
} from '@ziwei/core';
import { ALL_ENTRIES } from './entries/index.js';
import { retrieveSignals, type RetrievedEntry } from './retrieval.js';
import type { KnowledgeEntry, Topic } from './schema.js';

export type ReadingSystem = 'ziwei' | 'bazi' | 'both' | 'astro' | 'all';

export interface ReadingInput {
  system: ReadingSystem;
  /** 紫微盘特征(ziwei/both/all 需要) */
  features?: ChartFeatures;
  bazi?: BaZiChart;
  astro?: AstroChart;
  /** 流年:追加岁运(八字)与小限、过境(星座)检索 */
  year?: number;
  /** 以流年为主的技法(见 isYearFocusSkill):流年条目配额加倍 */
  yearFocus?: boolean;
  topics?: Topic[];
  school?: string;
}

/** 本命条目上限(按体系) */
export const READING_LIMITS: Record<ReadingSystem, number> = { ziwei: 8, bazi: 14, astro: 14, both: 16, all: 20 };
/** 八字/星座每个维度的本命条目上限 */
export const READING_MAX_PER_DIMENSION = 3;
/** 流年条目配额:[常规, 流年为主] */
export const READING_YEAR_LIMITS: readonly [number, number] = [4, 8];

const YEAR_FOCUS_SKILLS = new Set(['bazi-dayun', 'astro-year', 'annual', 'decadal']);
/** 该技法是否以流年/大运为主 */
export const isYearFocusSkill = (skillId?: string): boolean => !!skillId && YEAR_FOCUS_SKILLS.has(skillId);

const usesZiwei = (s: ReadingSystem) => s === 'ziwei' || s === 'both' || s === 'all';
const usesBazi = (s: ReadingSystem) => s === 'bazi' || s === 'both' || s === 'all';
const usesAstro = (s: ReadingSystem) => s === 'astro' || s === 'all';

/** 本命信号(按体系合并) */
export function natalReadingSignals(input: ReadingInput): Signal[] {
  const { system, features, bazi, astro } = input;
  return [
    ...(usesZiwei(system) && features ? features.signals : []),
    ...(usesBazi(system) && bazi ? baziSignals(bazi) : []),
    ...(usesAstro(system) && astro ? astroSignals(astro) : []),
  ];
}

/** 流年信号(八字岁运 + 星座小限/过境);无 year 时为空 */
export function yearReadingSignals(input: ReadingInput): Signal[] {
  const { system, bazi, astro, year } = input;
  if (year === undefined) return [];
  return [
    ...(usesBazi(system) && bazi ? baziYearSignals(bazi, year) : []),
    ...(usesAstro(system) && astro ? astroYearSignals(astro, year) : []),
  ];
}

/** 单盘解读检索:本命条目在前、流年条目在后(去重) */
export function retrieveForReading(input: ReadingInput, entries: readonly KnowledgeEntry[] = ALL_ENTRIES): RetrievedEntry[] {
  const common = { topics: input.topics, ...(input.school ? { school: input.school } : {}) };
  const natal = retrieveSignals(natalReadingSignals(input), entries, {
    ...common,
    limit: READING_LIMITS[input.system],
    maxPerDimension: READING_MAX_PER_DIMENSION,
  });
  const yearSignals = yearReadingSignals(input);
  if (yearSignals.length === 0) return natal;
  const seen = new Set(natal.map((r) => r.entry.id));
  const yearly = retrieveSignals(yearSignals, entries, {
    ...common,
    limit: READING_YEAR_LIMITS[input.yearFocus ? 1 : 0] + natal.length,
    maxPerDimension: input.yearFocus ? 4 : 2,
  })
    .filter((r) => !seen.has(r.entry.id))
    .slice(0, READING_YEAR_LIMITS[input.yearFocus ? 1 : 0]);
  return [...natal, ...yearly];
}
