/**
 * 加权检索(L4 RAG 管线的检索段)。
 *
 * score = 信号权重 × 实体覆盖率 × 条目 confidence × 流派匹配系数
 * (紫微知道 retrieveGuidance 的评分思想,简化为可测的纯函数。)
 */
import type { ChartFeatures, Signal } from '@ziwei/core';
import type { KnowledgeEntry, Topic } from './schema.js';

export interface RetrievalOptions {
  /** 限定话题;缺省不过滤 */
  topics?: Topic[];
  /** 用户流派;条目声明了不同流派时降权 */
  school?: string;
  /** 返回条数上限 */
  limit?: number;
  /** 分数下限(0-100) */
  minScore?: number;
  /**
   * 每个维度最多返回条数:八字/星座条目以 `${domain}.${entities[1]}` 为维度(如 astro.aspect、bazi.flow),
   * 防止同一维度(如十几条相位)挤占名额;紫微条目不受限。缺省不限。
   */
  maxPerDimension?: number;
}

export interface RetrievedEntry {
  entry: KnowledgeEntry;
  score: number;
  /** 命中的信号(解释可追溯:为什么召回了这条知识) */
  matchedSignals: Signal[];
}

const SCHOOL_MISMATCH_FACTOR = 0.5;

export function retrieve(
  features: ChartFeatures,
  entries: readonly KnowledgeEntry[],
  options: RetrievalOptions = {},
): RetrievedEntry[] {
  return retrieveSignals(features.signals, entries, options);
}

/** 以任意信号集检索(紫微信号、八字信号或二者合并) */
export function retrieveSignals(
  signals: readonly Signal[],
  entries: readonly KnowledgeEntry[],
  options: RetrievalOptions = {},
): RetrievedEntry[] {
  const { topics, school, limit = 8, minScore = 10, maxPerDimension } = options;

  const results: RetrievedEntry[] = [];
  for (const entry of entries) {
    if (topics && !entry.topics.some((t) => topics.includes(t))) continue;

    const matchedSignals = signals.filter((signal) => overlap(signal, entry) > 0);
    if (matchedSignals.length === 0) continue;

    const best = Math.max(...matchedSignals.map((s) => s.weight * overlap(s, entry)));
    const schoolFactor = entry.source.school && school && entry.source.school !== school ? SCHOOL_MISMATCH_FACTOR : 1;
    const score = best * entry.confidence * schoolFactor;
    if (score < minScore) continue;

    results.push({ entry, score: Math.round(score * 100) / 100, matchedSignals });
  }

  results.sort((a, b) => b.score - a.score);
  if (!maxPerDimension) return results.slice(0, limit);
  const used = new Map<string, number>();
  const out: RetrievedEntry[] = [];
  for (const r of results) {
    const dim = dimensionOf(r.entry);
    if (dim !== undefined) {
      const n = used.get(dim) ?? 0;
      if (n >= maxPerDimension) continue;
      used.set(dim, n + 1);
    }
    out.push(r);
    if (out.length >= limit) break;
  }
  return out;
}

/** 八字/星座条目的维度键(紫微条目返回 undefined,不参与维度限额) */
export function dimensionOf(entry: KnowledgeEntry): string | undefined {
  return entry.domain === 'bazi' || entry.domain === 'astro' ? `${entry.domain}.${entry.entities[1] ?? ''}` : undefined;
}

/**
 * 实体覆盖:精度优先,只认全覆盖(条目实体 ⊆ 信号实体 → 1,否则 0)。
 * 半覆盖会把"贪狼坐官禄"匹配到"贪狼坐财帛"、"廉贞坐命"匹配到"紫微坐命",
 * 星曜/宫位/格局 id 都是定位性实体,错一个语义就错。
 * 召回广度靠多粒度条目(星、星+宫、四化+宫…)与后续向量召回层解决,
 * 不靠放松符号匹配。
 */
function overlap(signal: Signal, entry: KnowledgeEntry): number {
  const signalSet = new Set(signal.entities);
  return entry.entities.every((e) => signalSet.has(e)) ? 1 : 0;
}
