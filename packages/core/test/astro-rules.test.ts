/**
 * 西洋占星规则层测试:用表格的内在约束(埃及界五星度数合计 = 各星「大年」、每座 30°)与
 * 公开的传统占星表(多罗修斯三分性、迦勒底序之面、托勒密庙旺)核对,再以样例盘校验宗派、
 * 燃烧/日光下、出界、希腊点与整宫制宫主星。
 */
import { describe, expect, test } from 'vitest';
import {
  astroRules, astroYearSignals, boundRuler, computeAstro, describeAstro, EGYPTIAN_BOUNDS, essentialDignity, faceRuler,
  SIGNS, TRIPLICITY_RULERS,
} from '@ziwei/core';

// 1990-01-15 08:30 北京:日盘;太阳摩羯 24°35′、月亮处女 11°29′、上升水瓶 10°12′
const a90 = computeAstro({ year: 1990, month: 1, day: 15, hour: 8, minute: 30, gender: 'male', latitude: 39.9042, longitude: 116.4074 });
// 1985-07-03 22:00 上海:太阳在地平线下 → 夜盘
const a85 = computeAstro({ year: 1985, month: 7, day: 3, hour: 22, minute: 0, gender: 'female', latitude: 31.23, longitude: 121.47 });

describe('传统尊贵表', () => {
  test('埃及界:每座五段止于 30°,五星合计恰为大年(土 57、木 79、火 66、金 82、水 76)', () => {
    const totals: Record<string, number> = {};
    for (const sign of SIGNS) {
      const bounds = EGYPTIAN_BOUNDS[sign];
      expect(bounds).toHaveLength(5);
      let prev = 0;
      for (const [planet, end] of bounds) {
        expect(end).toBeGreaterThan(prev);
        totals[planet] = (totals[planet] ?? 0) + (end - prev);
        prev = end;
      }
      expect(prev).toBe(30);
    }
    expect(totals).toEqual({ saturn: 57, jupiter: 79, mars: 66, venus: 82, mercury: 76 });
  });

  test('界与面:白羊 0–6° 木星界、12–20° 水星界;白羊首面火星、次面太阳,金牛首面水星,双鱼末面火星(迦勒底序循环)', () => {
    expect(boundRuler('aries', 3)).toBe('jupiter');
    expect(boundRuler('aries', 13)).toBe('mercury');
    expect(boundRuler('capricorn', 11.7)).toBe('jupiter');
    expect(faceRuler('aries', 5)).toBe('mars');
    expect(faceRuler('aries', 15)).toBe('sun');
    expect(faceRuler('aries', 25)).toBe('venus');
    expect(faceRuler('taurus', 5)).toBe('mercury');
    expect(faceRuler('pisces', 25)).toBe('mars');
  });

  test('多罗修斯三分性主星(日 / 夜 / 参与)', () => {
    expect(TRIPLICITY_RULERS.fire).toEqual(['sun', 'jupiter', 'saturn']);
    expect(TRIPLICITY_RULERS.earth).toEqual(['venus', 'moon', 'mars']);
    expect(TRIPLICITY_RULERS.air).toEqual(['saturn', 'mercury', 'jupiter']);
    expect(TRIPLICITY_RULERS.water).toEqual(['venus', 'mars', 'moon']);
  });

  test('五级尊贵与游走:日在摩羯 24°35′ 得本面;水星摩羯 11°43′ 游走;庙旺陷弱', () => {
    const sun = essentialDignity('sun', 'capricorn', 24.58);
    expect(sun.face).toBe(true);
    expect(sun.peregrine).toBe(false);
    expect(essentialDignity('mercury', 'capricorn', 11.72).peregrine).toBe(true);
    expect(essentialDignity('saturn', 'capricorn', 17).domicile).toBe(true);
    expect(essentialDignity('jupiter', 'cancer', 3).exaltation).toBe(true);
    expect(essentialDignity('venus', 'virgo', 10).fall).toBe(true);
    expect(essentialDignity('mars', 'libra', 5).detriment).toBe(true);
  });
});

describe('样例盘规则层', () => {
  const rules = astroRules(a90);

  test('宗派:北京早晨为日盘、上海夜间为夜盘', () => {
    expect(rules.sect).toBe('day');
    expect(rules.sectLight).toBe('sun');
    expect(astroRules(a85).sect).toBe('night');
  });

  test('与日关系与出界:金星、土星燃烧,水星在日光下,天王星出界', () => {
    const cond = Object.fromEntries(rules.conditions.map((c) => [c.key, c]));
    expect(cond['venus']?.solar?.phase).toBe('combust');
    expect(cond['saturn']?.solar?.phase).toBe('combust');
    expect(cond['mercury']?.solar?.phase).toBe('underBeams');
    expect(cond['uranus']?.outOfBounds).toBe(true);
    expect(cond['saturn']?.joy).toBe(true); // 土星喜乐于 12 宫
  });

  test('希腊点:日盘福点 = 上升 + 月 − 日(处女座 8 宫),精神点反之(双子座 5 宫)', () => {
    expect(rules.lots?.fortune.sign).toBe('virgo');
    expect(rules.lots?.fortune.house).toBe(8);
    expect(rules.lots?.spirit.sign).toBe('gemini');
    expect(rules.lots?.spirit.house).toBe(5);
  });

  test('整宫制宫主星:一宫为上升星座;七宫狮子由太阳守护,太阳落 12 宫', () => {
    expect(rules.houseRulers).toHaveLength(12);
    expect(rules.houseRulers[0]!.sign).toBe(a90.ascendant!.sign);
    expect(rules.houseRulers[6]).toEqual({ house: 7, sign: 'leo', ruler: 'sun', rulerHouse: 12 });
  });

  test('事实块含宗派、尊贵、宫主星与年主星状态;流年信号含小限与年主星', () => {
    const text = describeAstro(a90, 2026);
    expect(text).toContain('宗派:日盘');
    expect(text).toContain('本质尊贵');
    expect(text).toContain('宫主星(整宫制·传统守护)');
    expect(text).toContain('年主星土星本命状态');
    const ids = astroYearSignals(a90, 2026).map((s) => s.entities.join('.'));
    expect(ids).toContain('astro.profection.1');
    expect(ids).toContain('astro.timeLord.saturn');
  });
});
