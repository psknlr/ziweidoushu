/**
 * Energy estimation (Z-AMONO stage 1). The result is always a RANGE with the methods that produced it: a
 * prediction equation describes the average person of a given size and activity, and an individual's needs
 * can sit well away from it.
 *
 * Inputs are physiological only: sex, age, height, weight, activity (and a measured resting metabolic rate
 * when the person has one). Country, culture and ancestry are not parameters of anything in this file.
 */
import type { Sex } from './registry.js';

export type Activity = 'inactive' | 'low_active' | 'active' | 'very_active';

export interface BodyProfile {
  sex: Sex;
  ageYears: number;
  heightCm: number;
  weightKg: number;
  activity: Activity;
  /** resting metabolic rate measured by indirect calorimetry, kcal/day */
  measuredRmrKcal?: number;
}

export interface EnergyMethod {
  id: 'nasem_eer_2023' | 'mifflin_st_jeor' | 'henry_oxford' | 'measured_rmr';
  label: { en: string; zh: string };
  kcal: number;
  source: string;
  source_url: string;
}

export interface EnergyEstimate {
  /** kcal/day, rounded to 10 */
  central: number;
  low: number;
  high: number;
  methods: EnergyMethod[];
  note: { en: string; zh: string };
}

export const ACTIVITY_LABELS: Record<Activity, { en: string; zh: string; hint: { en: string; zh: string } }> = {
  inactive: { en: 'Inactive', zh: '久坐', hint: { en: 'Daily living only; little planned activity', zh: '仅日常起居,很少专门运动' } },
  low_active: { en: 'Low active', zh: '轻度活动', hint: { en: 'Daily living plus roughly 30–60 minutes of moderate activity', zh: '日常起居之外,每天约 30–60 分钟中等强度活动' } },
  active: { en: 'Active', zh: '活跃', hint: { en: 'Daily living plus at least 60 minutes of moderate activity', zh: '日常起居之外,每天至少 60 分钟中等强度活动' } },
  very_active: { en: 'Very active', zh: '非常活跃', hint: { en: 'Physically demanding work or long daily training', zh: '体力劳动或每天长时间训练' } },
};

/**
 * NASEM (2023) Dietary Reference Intakes for Energy: total energy expenditure prediction equations for adults
 * aged 19 and over (age in years, height in cm, weight in kg). Coefficients: [intercept, age, height, weight].
 */
export const NASEM_EER_2023: Record<Sex, Record<Activity, readonly [number, number, number, number]>> = {
  male: {
    inactive: [753.07, -10.83, 6.5, 14.1],
    low_active: [581.47, -10.83, 8.3, 14.94],
    active: [1004.82, -10.83, 6.52, 15.91],
    very_active: [-517.88, -10.83, 15.61, 19.11],
  },
  female: {
    inactive: [584.9, -7.01, 5.72, 11.71],
    low_active: [575.77, -7.01, 6.6, 12.14],
    active: [710.25, -7.01, 6.54, 12.34],
    very_active: [511.83, -7.01, 9.07, 12.56],
  },
};
export const NASEM_EER_URL = 'https://nap.nationalacademies.org/read/26818/chapter/7';

/**
 * Standard error of the predicted value of the NASEM 2023 adult equations, kcal/day (the report's table of
 * prediction errors, at mean age, height and weight). The report notes that a 95% prediction interval is the
 * predicted value ± 1.96 × SE; the range shown to a person here is ± 1 SE, which about two in three people of the
 * same size and activity fall inside.
 */
export const NASEM_EER_SE: Record<Sex, number> = { male: 342, female: 241 };

export function nasemEer2023(p: BodyProfile): number {
  const [intercept, age, height, weight] = NASEM_EER_2023[p.sex][p.activity];
  return intercept + age * p.ageYears + height * p.heightCm + weight * p.weightKg;
}

/** Mifflin MD, St Jeor ST et al., Am J Clin Nutr 1990;51:241-7: resting energy expenditure, kcal/day. */
export function mifflinStJeorRmr(p: Pick<BodyProfile, 'sex' | 'ageYears' | 'heightCm' | 'weightKg'>): number {
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.ageYears + (p.sex === 'male' ? 5 : -161);
}
export const MIFFLIN_URL = 'https://pubmed.ncbi.nlm.nih.gov/2305711/';

/**
 * Henry CJK, Public Health Nutr 2005;8(7A):1133-52 ("Oxford" equations), weight-only version in kcal/day as
 * tabulated by the UK Scientific Advisory Committee on Nutrition, Dietary Reference Values for Energy (2011),
 * Appendix 4, Table 19: basal metabolic rate = coefficient × weight (kg) + constant. Bands: 18-30, 30-60, over 60.
 */
export const HENRY_OXFORD: Record<Sex, readonly (readonly [maxAge: number, perKg: number, constant: number])[]> = {
  male: [
    [30, 16.0, 545],
    [60, 14.2, 593],
    [Infinity, 13.5, 514],
  ],
  female: [
    [30, 13.1, 558],
    [60, 9.7, 694],
    [Infinity, 10.1, 569],
  ],
};
export const HENRY_URL = 'https://assets.publishing.service.gov.uk/media/5a7edb37ed915d74e33f2d8f/SACN_Dietary_Reference_Values_for_Energy.pdf';

export function henryOxfordBmr(p: Pick<BodyProfile, 'sex' | 'ageYears' | 'weightKg'>): number {
  const band = HENRY_OXFORD[p.sex].find(([maxAge]) => p.ageYears < maxAge) ?? HENRY_OXFORD[p.sex][2];
  const [, perKg, constant] = band as readonly [number, number, number];
  return perKg * p.weightKg + constant;
}

/**
 * Activity multipliers applied to a resting rate. These are the conventional factors used in practice with
 * resting-rate equations; they are a convention, not a published requirement, which is one reason the result is
 * reported as a range.
 */
export const ACTIVITY_FACTORS: Record<Activity, number> = { inactive: 1.2, low_active: 1.375, active: 1.55, very_active: 1.725 };

/** Half-width of the range when the centre is a measured resting rate, as a share of the value (a design choice: the activity factor is the uncertain part). */
export const MEASURED_MARGIN = 0.1;

const round10 = (n: number) => Math.round(n / 10) * 10;

export function validateBody(p: BodyProfile): string[] {
  const problems: string[] = [];
  if (!(p.ageYears >= 19 && p.ageYears <= 100)) problems.push('age must be between 19 and 100 for the adult equations');
  if (!(p.heightCm >= 120 && p.heightCm <= 230)) problems.push('height must be between 120 and 230 cm');
  if (!(p.weightKg >= 30 && p.weightKg <= 300)) problems.push('weight must be between 30 and 300 kg');
  if (p.measuredRmrKcal !== undefined && !(p.measuredRmrKcal >= 600 && p.measuredRmrKcal <= 4000)) problems.push('measured resting rate must be between 600 and 4,000 kcal/day');
  return problems;
}

export function estimateEnergy(p: BodyProfile): EnergyEstimate {
  const problems = validateBody(p);
  if (problems.length) throw new RangeError(problems.join('; '));

  const methods: EnergyMethod[] = [
    {
      id: 'nasem_eer_2023',
      label: { en: 'NASEM 2023 energy equation', zh: 'NASEM 2023 能量方程' },
      kcal: nasemEer2023(p),
      source: 'National Academies of Sciences, Engineering, and Medicine. Dietary Reference Intakes for Energy. 2023.',
      source_url: NASEM_EER_URL,
    },
    {
      id: 'mifflin_st_jeor',
      label: { en: 'Mifflin–St Jeor resting rate × activity factor', zh: 'Mifflin–St Jeor 静息代谢 × 活动系数' },
      kcal: mifflinStJeorRmr(p) * ACTIVITY_FACTORS[p.activity],
      source: 'Mifflin MD, St Jeor ST, et al. Am J Clin Nutr. 1990;51(2):241-247.',
      source_url: MIFFLIN_URL,
    },
    {
      id: 'henry_oxford',
      label: { en: 'Henry (Oxford) basal rate × activity factor', zh: 'Henry(Oxford)基础代谢 × 活动系数' },
      kcal: henryOxfordBmr(p) * ACTIVITY_FACTORS[p.activity],
      source: 'Henry CJK. Public Health Nutr. 2005;8(7A):1133-1152, as tabulated in SACN, Dietary Reference Values for Energy (2011), Table 19.',
      source_url: HENRY_URL,
    },
  ];
  if (p.measuredRmrKcal !== undefined) {
    methods.unshift({
      id: 'measured_rmr',
      label: { en: 'Measured resting rate × activity factor', zh: '实测静息代谢 × 活动系数' },
      kcal: p.measuredRmrKcal * ACTIVITY_FACTORS[p.activity],
      source: 'Resting metabolic rate measured by indirect calorimetry (entered by the person).',
      source_url: NASEM_EER_URL,
    });
  }

  // a measurement of the person outranks an equation for the average person; otherwise the centre is the NASEM
  // equation (the only one here that predicts total expenditure directly) and the range is its standard error
  const eer = nasemEer2023(p);
  const measured = p.measuredRmrKcal !== undefined ? p.measuredRmrKcal * ACTIVITY_FACTORS[p.activity] : null;
  const central = measured ?? eer;
  const half = measured !== null ? measured * MEASURED_MARGIN : NASEM_EER_SE[p.sex];
  const low = central - half;
  const high = central + half;

  return {
    central: round10(central),
    low: round10(low),
    high: round10(high),
    methods: methods.map((m) => ({ ...m, kcal: round10(m.kcal) })),
    note: {
      en: 'An estimate for a person of this size and activity, shown as a range (about two in three such people fall inside it). Your own needs may sit above or below; trends in your weight and how you feel are better guides than any single number.',
      zh: '这是按身高、体重与活动量估算的区间(同等身材与活动量的人约有三分之二落在其中)。你的实际需要可能更高或更低;比起任何单一数字,体重趋势与自身感受更值得参考。',
    },
  };
}

export const bmi = (weightKg: number, heightCm: number) => weightKg / (heightCm / 100) ** 2;
