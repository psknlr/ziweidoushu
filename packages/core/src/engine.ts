/**
 * ZiweiEngine —— 实例化排盘引擎。
 *
 * 修正 iztro 最大的架构隐患:模块级全局可变配置。
 * 每个引擎实例持有一份冻结的 SchoolConfig 快照;每次公开方法调用前,
 * 先「清空并重放」iztro 全局配置(applySchool),使多实例、多流派
 * 并存互不污染(JS 单线程内调用序列化即等价于实例隔离)。
 *
 * 注意:iztro 的 config() 对 mutagens/brightness 只增不清,
 * 因此必须先删除全局残留再应用本实例配置,否则跨实例泄漏。
 */
import { astro } from 'iztro';
import { setLanguage } from 'iztro/lib/i18n';
import { adaptAstrolabe, adaptHoroscope } from './adapter.js';
import { resolveSchool, type SchoolConfig } from './config.js';
import { ZH_CN, type Gender } from './keys.js';
import { analyze } from './analyzer/index.js';
import { fillBorrowedStars } from './analyzer/borrow.js';
import { normalizeBirth } from './solar-time.js';
import { lookupCity } from './cities.js';
import type { Astrolabe, ChartFeatures, HoroscopeSnapshot, NormalizedInput } from './types.js';
import type { PatternDef } from './analyzer/patterns.js';
import { baziFromAstrolabe, type BaZiChart } from './bazi/index.js';
import { astroFromAstrolabe, type AstroChart } from './astro/index.js';

export interface BirthInput {
  /** 公历出生时刻(本地时区标准时) */
  year: number;
  month: number;
  day: number;
  hour: number;
  minute?: number;
  gender: Gender;
  /** 出生城市(离线库查询;查不到且未给经度则不做真太阳时校正) */
  city?: string;
  /** 出生地东经,显式给出时优先于 city */
  longitude?: number;
  /** 出生地北纬(星座盘上升/天顶用),显式给出时优先于 city */
  latitude?: number;
  /** 民用时区偏移(分钟),星座盘换算 UTC 用;默认 480(UTC+8) */
  utcOffsetMinutes?: number;
  /** 是否做真太阳时校正,默认在能取得经度时开启 */
  useTrueSolarTime?: boolean;
  /** 闰月修正(闰月十五之后算下月),默认 true */
  fixLeap?: boolean;
  /** 扣除中国 1986-1991 夏令时(钟表时快 1 小时),默认 true */
  applyChinaDst?: boolean;
}

export class ZiweiEngine {
  readonly school: SchoolConfig;

  constructor(config?: Partial<SchoolConfig> | string) {
    this.school = resolveSchool(config);
  }

  /**
   * 低层入口:直接以「阳历日期 + 时辰索引」排盘(不做真太阳时处理)。
   * @param solarDate 'YYYY-M-D'
   * @param timeIndex 0-12(0 早子时,12 晚子时)
   */
  bySolar(solarDate: string, timeIndex: number, gender: Gender, fixLeap = true): Astrolabe {
    const input: NormalizedInput = {
      solarDate,
      timeIndex,
      gender,
      fixLeap,
      trueSolarTime: { enabled: false },
    };
    return this.computeChart(input, gender);
  }

  /**
   * 高层入口:出生时刻 + 出生地 → 归一化(可选真太阳时校正) → 排盘。
   * 校正记录随盘返回(meta.input.trueSolarTime);
   * 若校正改变了时辰,UI 必须显著提示(record.timeIndexChanged)。
   */
  fromBirth(input: BirthInput): Astrolabe {
    const city = input.city !== undefined ? lookupCity(input.city) : undefined;
    const longitude = input.longitude ?? city?.longitude;
    const latitude = input.latitude ?? city?.latitude;
    const useTst = input.useTrueSolarTime ?? longitude !== undefined;

    // 夏令时扣除与真太阳时校正统一在 normalizeBirth 完成(不做 TST 时不传经度)
    const normalized = normalizeBirth({
      year: input.year,
      month: input.month,
      day: input.day,
      hour: input.hour,
      minute: input.minute,
      ...(useTst ? { longitude } : {}),
      applyChinaDst: input.applyChinaDst ?? true,
    });

    const normalizedInput: NormalizedInput = {
      solarDate: normalized.solarDate,
      timeIndex: normalized.timeIndex,
      gender: input.gender,
      fixLeap: input.fixLeap ?? true,
      trueSolarTime: normalized.record,
    };
    const chart = this.computeChart(normalizedInput, input.gender);
    // 出生地与时区不参与 chartHash(不改变紫微/八字排盘),仅供星座盘使用
    if (longitude !== undefined && latitude !== undefined) chart.meta.location = { latitude, longitude };
    if (input.utcOffsetMinutes !== undefined) chart.meta.utcOffsetMinutes = input.utcOffsetMinutes;
    return chart;
  }

  /**
   * 运限快照:大限/小限/流年/流月/流日/流时。
   * 使用**盘上记录的配置快照**(chart.meta.school)而非引擎当前配置,
   * 保证任何时候对同一张盘的运限推算可复现。
   */
  horoscope(chart: Astrolabe, targetDate: string | Date, timeIndexOfTarget?: number): HoroscopeSnapshot {
    applySchool(chart.meta.school);
    // a year is asked of one chart many times over: the chart is laid out once (the school is set again each time, above)
    if (this.raw?.hash !== chart.meta.chartHash || this.raw.school !== chart.meta.school) {
      const { solarDate, timeIndex, fixLeap } = chart.meta.input;
      this.raw = { hash: chart.meta.chartHash, school: chart.meta.school, chart: astro.bySolar(solarDate, timeIndex, genderZh(chart.gender), fixLeap, 'zh-CN') };
    }
    return adaptHoroscope(this.raw.chart.horoscope(targetDate, timeIndexOfTarget));
  }

  private raw?: { hash: string; school: SchoolConfig; chart: ReturnType<typeof astro.bySolar> };

  /** 盘面分析:三方四正 + 格局 + RAG 信号(可注入扩展格局库) */
  features(chart: Astrolabe, patternDefs?: readonly PatternDef[]): ChartFeatures {
    return analyze(chart, patternDefs);
  }

  /**
   * 八字(四柱):与紫微盘共用同一归一化出生时刻(夏令时/真太阳时已处理),
   * 晚子时日柱归属沿用流派 dayDivide;按 chartHash 缓存。
   */
  bazi(chart: Astrolabe): BaZiChart {
    const cached = this.baziCache.get(chart.meta.chartHash);
    if (cached) return cached;
    const out = baziFromAstrolabe(chart);
    if (this.baziCache.size > 64) this.baziCache.clear();
    this.baziCache.set(chart.meta.chartHash, out);
    return out;
  }

  private readonly baziCache = new Map<string, BaZiChart>();

  /**
   * 星座(西洋占星)盘:取标准民用时(非真太阳时)换算 UTC,出生地来自 chart.meta.location;
   * 按 chartHash + 位置缓存。
   */
  astro(chart: Astrolabe): AstroChart {
    const loc = chart.meta.location;
    const key = `${chart.meta.chartHash}|${loc ? `${loc.latitude},${loc.longitude}` : '-'}|${chart.meta.utcOffsetMinutes ?? 480}`;
    const cached = this.astroCache.get(key);
    if (cached) return cached;
    const out = astroFromAstrolabe(chart, undefined, chart.meta.utcOffsetMinutes);
    if (this.astroCache.size > 64) this.astroCache.clear();
    this.astroCache.set(key, out);
    return out;
  }

  private readonly astroCache = new Map<string, AstroChart>();

  private computeChart(input: NormalizedInput, gender: Gender): Astrolabe {
    applySchool(this.school);
    const raw = astro.bySolar(input.solarDate, input.timeIndex, genderZh(gender), input.fixLeap, 'zh-CN');
    const chart = adaptAstrolabe(raw, input, this.school, gender);
    applyClassicalBrightnessRules(chart);
    return fillBorrowedStars(chart);
  }
}

function genderZh(gender: Gender): '男' | '女' {
  return ZH_CN[gender] as '男' | '女';
}

/**
 * 古籍亮度规则(对无十二宫庙陷表的星曜):
 * 《紫微斗数全书》:禄存无落陷,不论何宫均作入庙论。
 * (左辅右弼天魁天钺"无庙陷、恒作吉论"以星性标签呈现,不伪造亮度。)
 */
function applyClassicalBrightnessRules(chart: Astrolabe): void {
  for (const palace of chart.palaces) {
    for (const star of palace.minorStars) {
      if (star.key === 'lucunMin' && !star.brightness) star.brightness = 'miao';
    }
  }
}

/** 清空 iztro 全局残留并重放本实例配置(实例隔离的关键) */
function applySchool(school: SchoolConfig): void {
  setLanguage('zh-CN');
  const live = astro.getConfig();
  for (const key of Object.keys(live.mutagens)) {
    delete (live.mutagens as Record<string, unknown>)[key];
  }
  for (const key of Object.keys(live.brightness)) {
    delete (live.brightness as Record<string, unknown>)[key];
  }
  astro.config({
    // key 直接传入:iztro config() 会 kot 归一化,注册表 key 原样通过
    mutagens: school.mutagens as never,
    brightness: school.brightness as never,
    yearDivide: school.yearDivide,
    horoscopeDivide: school.horoscopeDivide,
    ageDivide: school.ageDivide,
    dayDivide: school.dayDivide,
    algorithm: school.algorithm,
  });
}
