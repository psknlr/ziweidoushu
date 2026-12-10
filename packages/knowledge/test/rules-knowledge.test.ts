/**
 * 规则层知识集成测试:
 * - 覆盖:随机样例盘的每个八字/星座信号(本命 + 流年)都至少命中一条知识条目;
 * - 检索:retrieveForReading 本命按维度限额、流年单独配额且排在本命之后;
 * - 技法:resolveSkill 在纯八字/纯星座解读时把专题技法映射为同题技法;
 * - Prompt:规则层纪律与版本号。
 */
import { describe, expect, test } from 'vitest';
import {
  astroSignals, astroYearSignals, baziSignals, baziYearSignals, computeAstro, computeBaZi, type Signal,
} from '@ziwei/core';
import {
  ALL_ENTRIES, buildAstroPrompt, buildBaZiPrompt, dimensionOf, isYearFocusSkill, PROMPT_VERSION, READING_LIMITS,
  READING_MAX_PER_DIMENSION, READING_YEAR_LIMITS, resolveSkill, retrieveForReading, retrieveSignals,
} from '@ziwei/knowledge';

/** 可复现的伪随机(线性同余) */
function lcg(seed: number) {
  let x = seed;
  return () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648;
}

const uncovered = (signals: Signal[]) =>
  signals.filter((s) => retrieveSignals([s], ALL_ENTRIES, { limit: 1, minScore: 0 }).length === 0).map((s) => s.entities.join('.'));

describe('规则层信号全覆盖', () => {
  test('八字:40 个随机命盘的本命与流年信号均有知识条目', () => {
    const rand = lcg(20261210);
    const missing = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const year = 1940 + Math.floor(rand() * 70);
      const b = computeBaZi({
        year, month: 1 + Math.floor(rand() * 12), day: 1 + Math.floor(rand() * 28), hour: Math.floor(rand() * 24), minute: 0,
        gender: rand() < 0.5 ? 'male' : 'female',
      });
      for (const id of uncovered([...baziSignals(b), ...baziYearSignals(b, year + 20 + Math.floor(rand() * 40))])) missing.add(id);
    }
    expect([...missing]).toEqual([]);
  });

  test('星座:40 个随机星盘的本命与流年信号均有知识条目', () => {
    const rand = lcg(19900115);
    const missing = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const year = 1940 + Math.floor(rand() * 70);
      const a = computeAstro({
        year, month: 1 + Math.floor(rand() * 12), day: 1 + Math.floor(rand() * 28), hour: Math.floor(rand() * 24), minute: 0,
        gender: 'female', latitude: -35 + rand() * 90, longitude: -120 + rand() * 260,
      });
      for (const id of uncovered([...astroSignals(a), ...astroYearSignals(a, year + 20 + Math.floor(rand() * 40))])) missing.add(id);
    }
    expect([...missing]).toEqual([]);
  });

  test('条目规模:八字 ≥ 150、星座 ≥ 390', () => {
    expect(ALL_ENTRIES.filter((e) => e.domain === 'bazi').length).toBeGreaterThanOrEqual(150);
    expect(ALL_ENTRIES.filter((e) => e.domain === 'astro').length).toBeGreaterThanOrEqual(390);
  });
});

describe('retrieveForReading', () => {
  const bazi = computeBaZi({ year: 1990, month: 1, day: 15, hour: 8, minute: 30, gender: 'male' });
  const astro = computeAstro({ year: 1990, month: 1, day: 15, hour: 8, minute: 30, gender: 'male', latitude: 39.9042, longitude: 116.4074 });

  test('八字:本命条目在前(按维度限额),流年条目在后且不超配额', () => {
    const natal = retrieveForReading({ system: 'bazi', bazi });
    expect(natal.length).toBeLessThanOrEqual(READING_LIMITS.bazi);
    const ids = natal.map((r) => r.entry.id);
    expect(ids).toContain('bazi.qiongtong.geng'); // 隆冬调候为急
    expect(ids).toContain('bazi.verdict.formed');
    const perDim = new Map<string, number>();
    for (const r of natal) {
      const d = dimensionOf(r.entry)!;
      perDim.set(d, (perDim.get(d) ?? 0) + 1);
    }
    for (const n of perDim.values()) expect(n).toBeLessThanOrEqual(READING_MAX_PER_DIMENSION);

    const withYear = retrieveForReading({ system: 'bazi', bazi, year: 2026 });
    expect(withYear.slice(0, natal.length).map((r) => r.entry.id)).toEqual(ids);
    const yearly = withYear.slice(natal.length);
    expect(yearly.length).toBeGreaterThan(0);
    expect(yearly.length).toBeLessThanOrEqual(READING_YEAR_LIMITS[0]);
    for (const r of yearly) expect(['flowGod', 'flow', 'suiyun', 'flowYong']).toContain(r.entry.entities[1]);

    const focus = retrieveForReading({ system: 'bazi', bazi, year: 2026, yearFocus: true });
    expect(focus.length - natal.length).toBeGreaterThan(yearly.length);
    expect(focus.length - natal.length).toBeLessThanOrEqual(READING_YEAR_LIMITS[1]);
  });

  test('星座:命主星条目进入本命前列,流年召回小限与年主星', () => {
    const r = retrieveForReading({ system: 'astro', astro, year: 2026 }).map((x) => x.entry.id);
    expect(r).toContain('astro.ruler.saturn');
    expect(r).toContain('astro.profection.1');
    expect(r).toContain('astro.timeLord.saturn');
  });

  test('紫微单体系不受流年参数影响(流年信号只来自八字/星座)', () => {
    expect(retrieveForReading({ system: 'ziwei', year: 2026 })).toEqual([]);
  });

  test('流年为主的技法', () => {
    expect(isYearFocusSkill('bazi-dayun')).toBe(true);
    expect(isYearFocusSkill('astro-year')).toBe(true);
    expect(isYearFocusSkill('annual')).toBe(true);
    expect(isYearFocusSkill('bazi')).toBe(false);
    expect(isYearFocusSkill(undefined)).toBe(false);
  });
});

describe('resolveSkill', () => {
  test('纯八字/纯星座把专题技法映射为同题技法,紫微与多体系原样', () => {
    expect(resolveSkill('marriage', 'bazi')?.id).toBe('bazi-marriage');
    expect(resolveSkill('business', 'bazi')?.id).toBe('bazi-career');
    expect(resolveSkill('parents', 'bazi')?.id).toBe('bazi-family');
    expect(resolveSkill('annual', 'bazi')?.id).toBe('bazi-dayun');
    expect(resolveSkill('marriage', 'astro')?.id).toBe('astro-love');
    expect(resolveSkill('health', 'astro')?.id).toBe('astro-health');
    expect(resolveSkill('decadal', 'astro')?.id).toBe('astro-year');
    expect(resolveSkill('bazi-dayun', 'astro')?.id).toBe('astro-year');
    expect(resolveSkill('marriage', 'ziwei')?.id).toBe('marriage');
    expect(resolveSkill('marriage', 'both')?.id).toBe('marriage');
    expect(resolveSkill('friends', 'bazi')?.id).toBe('bazi');
  });

  test('未知 id 与空值返回 undefined', () => {
    expect(resolveSkill('no-such-skill', 'bazi')).toBeUndefined();
    expect(resolveSkill(undefined, 'astro')).toBeUndefined();
    expect(resolveSkill('', 'astro')).toBeUndefined();
  });
});

describe('规则层 Prompt 纪律', () => {
  const bazi = computeBaZi({ year: 1990, month: 1, day: 15, hour: 8, minute: 30, gender: 'male' });
  const astro = computeAstro({ year: 1990, month: 1, day: 15, hour: 8, minute: 30, gender: 'male', latitude: 39.9042, longitude: 116.4074 });

  test('八字 Prompt 引用规则层事实并要求直接引用、不得重算', () => {
    const skill = resolveSkill('marriage', 'bazi');
    const prompt = buildBaZiPrompt(bazi, retrieveForReading({ system: 'bazi', bazi, year: 2026, topics: skill?.topics }), { skill, year: 2026 });
    expect(prompt).toContain('格局成败');
    expect(prompt).toContain('确定性算出');
    expect(prompt).toContain('本次解读技法:八字婚恋');
    expect(prompt).toContain('既看妻宫,又看妻星');
  });

  test('星座 Prompt 含宫主星事实与状态评估纪律', () => {
    const skill = resolveSkill('career', 'astro');
    const prompt = buildAstroPrompt(astro, retrieveForReading({ system: 'astro', astro, topics: skill?.topics }), { skill });
    expect(prompt).toContain('宫主星(整宫制·传统守护)');
    expect(prompt).toContain('五级本质尊贵');
    expect(prompt).toContain('本次解读技法:星座事业');
  });

  test('Prompt 版本已升级(缓存键随之失效)', () => {
    expect(PROMPT_VERSION).toBe('0.5.0');
  });
});
