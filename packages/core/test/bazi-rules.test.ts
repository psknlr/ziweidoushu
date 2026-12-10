/**
 * 八字规则层测试:《穷通宝鉴》十干×十二月调候表、调候判定、十神组合、
 * 《子平真诠》格局成败,以及岁运与原局的互动(天克地冲去重、岁运并临、三合补局)。
 * 表格内容已与公开原文(维基文库本《穷通宝鉴》、luckclub.cn《子平真诠》分章)核对;此处锁定为回归基线。
 */
import { describe, expect, test } from 'vitest';
import {
  assessPatternVerdict, baziRules, baziYear, baziYearSignals, climateTiaoHou, computeBaZi, describeBaZi, detectCombos,
  MONTH_BRANCH_ORDER, QIONG_TONG, QIONG_TONG_NOTES,
} from '@ziwei/core';

const b90 = computeBaZi({ year: 1990, month: 1, day: 15, hour: 8, minute: 30, gender: 'male' }); // 己巳 丁丑 庚辰 庚辰
const b72 = computeBaZi({ year: 1972, month: 11, day: 8, hour: 23, minute: 10, gender: 'male' }); // 壬子 辛亥 癸卯 甲子

describe('《穷通宝鉴》调候表', () => {
  test('十干 × 十二月 = 120 格,每格 1–5 干,月序自寅起', () => {
    expect(MONTH_BRANCH_ORDER[0]).toBe('yinEarthly');
    expect(MONTH_BRANCH_ORDER[11]).toBe('chouEarthly');
    const stems = Object.keys(QIONG_TONG);
    expect(stems).toHaveLength(10);
    let cells = 0;
    for (const s of stems) {
      for (const m of MONTH_BRANCH_ORDER) {
        const cell = QIONG_TONG[s as keyof typeof QIONG_TONG][m];
        expect(cell.length).toBeGreaterThanOrEqual(1);
        expect(cell.length).toBeLessThanOrEqual(5);
        cells++;
      }
    }
    expect(cells).toBe(120);
  });

  test('核对格:甲寅丙癸、乙子专用丙、庚丑丙丁甲、甲午癸为先', () => {
    expect(QIONG_TONG.jiaHeavenly.yinEarthly).toEqual(['bingHeavenly', 'guiHeavenly']);
    expect(QIONG_TONG.yiHeavenly.ziEarthly).toEqual(['bingHeavenly']);
    expect(QIONG_TONG.gengHeavenly.chouEarthly).toEqual(['bingHeavenly', 'dingHeavenly', 'jiaHeavenly']);
    expect(QIONG_TONG.jiaHeavenly.wuEarthly[0]).toBe('guiHeavenly');
    // 校勘注记的键均为合法的「日干+月支」
    for (const k of Object.keys(QIONG_TONG_NOTES)) expect(k).toMatch(/^[甲乙丙丁戊己庚辛壬癸][寅卯辰巳午未申酉戌亥子丑]$/);
  });

  test('调候判定:隆冬取火、盛夏取水,春秋不论;丙丁日冬月表中无火则不强加', () => {
    expect(climateTiaoHou('gengHeavenly', 'chouEarthly')?.element).toBe('fire');
    expect(climateTiaoHou('jiaHeavenly', 'wuEarthly')?.element).toBe('water');
    expect(climateTiaoHou('gengHeavenly', 'yinEarthly')).toBeUndefined();
    expect(climateTiaoHou('bingHeavenly', 'ziEarthly')).toBeUndefined();
  });
});

describe('十神组合与格局成败', () => {
  test('1990-01-15 庚金:官印相生(有利)、印重身强(不利),正印格成格', () => {
    const combos = detectCombos(b90);
    const byKey = Object.fromEntries(combos.map((c) => [c.key, c.tone]));
    expect(byKey['guanYinXiangSheng']).toBe('favorable');
    expect(byKey['yinZhongShenQiang']).toBe('unfavorable');
    const verdict = assessPatternVerdict(b90);
    expect(verdict.status).toBe('formed');
    expect(verdict.reasons.some((r) => r.kind === 'cheng')).toBe(true);
    const rules = baziRules(b90);
    expect(rules.daySit).toEqual({ stem: 'wuHeavenly', tenGod: 'pianYin' });
  });

  test('事实块含调候次第、十神组合、格局成败与日支坐神', () => {
    const text = describeBaZi(b90, 2026);
    expect(text).toContain('调候(《穷通宝鉴》庚生丑月');
    expect(text).toContain('十神组合:官印相生');
    expect(text).toContain('格局成败(《子平真诠·论用神成败救应》');
    expect(text).toContain('日支(夫妻宫)辰坐戊偏印');
  });
});

describe('岁运与原局互动', () => {
  test('1972 壬子年柱逢 2026 丙午流年:天克地冲(冲太岁),同柱不再重复列干冲与六冲', () => {
    const y = baziYear(b72, 2026);
    const yearHits = y.hits.filter((h) => h.flow === 'liunian' && h.targets.includes('year'));
    expect(yearHits.map((h) => h.kind)).toEqual(['fanyin']);
    expect(yearHits[0]!.note).toContain('冲太岁');
    // 信号带上 liuChong 实体,六冲的通用/柱位知识仍可召回
    const sig = baziYearSignals(b72, 2026).find((s) => s.entities.includes('fanyin'));
    expect(sig?.entities).toEqual(['bazi', 'flow', 'liunian', 'fanyin', 'liuChong', 'year']);
  });

  test('岁运并临:1996 丙子流年行丙子大运', () => {
    const y = baziYear(b90, 1996);
    expect(y.daYun?.stem).toBe('bingHeavenly');
    expect(y.daYun?.branch).toBe('ziEarthly');
    expect(y.suiYun.map((s) => s.kind)).toContain('binglin');
  });

  test('三合补局:癸酉大运之酉会原局巳(年)丑(月)成金局', () => {
    const y = baziYear(b90, 2026);
    const sanHe = y.hits.find((h) => h.flow === 'dayun' && h.kind === 'sanHe');
    expect(sanHe?.element).toBe('metal');
    expect(sanHe?.targets.sort()).toEqual(['month', 'year']);
  });

  test('岁运信号实体不与原局维度撞名(flowGod / flow / suiyun / flowYong)', () => {
    for (const s of baziYearSignals(b90, 2026)) {
      expect(['flowGod', 'flow', 'suiyun', 'flowYong']).toContain(s.entities[1]);
    }
  });
});
