/**
 * ZiXi Nutritional Digital Twin (ZNDT): what the engine knows about one person, kept as five INDEPENDENT
 * dimensions so that one can never stand in for another:
 *
 *   1. country of residence  -> which guideline jurisdiction and local features apply
 *   2. cultural identity     -> which cultural content the person wants to see; never an input to a number
 *   3. self-reported ancestry-> used only by narrowly defined, cited screening notes, and only with consent
 *   4. individual physiology -> the only inputs to energy and nutrient targets
 *   5. personal goals        -> how targets are adjusted inside the safety policy
 *
 * Cuisine preference is a choice the person makes; it is not derived from dimensions 1-3.
 */
import { bmi, type Activity, type BodyProfile } from './energy.js';
import type { CuisineId, PackId } from './foodgraph/schema.js';
import type { MealPrefs } from './optimiser.js';
import { PACKS, bmiCategory } from './packs.js';
import type { LifeStage, Sex } from './registry.js';
import { NO_CONSTRAINTS, type ConditionId, type DietConstraints, type MedicationClass, type Notice } from './safety.js';
import type { Goal, Pace, TargetInput } from './targets.js';
import type { WeightEntry } from './adaptive.js';
import type { Climate, Hemisphere } from './solar-terms.js';
import { wellnessEligibility } from './wellness.js';

export interface NourishProfile {
  version: 1;
  /** 1. country of residence */
  residence: PackId;
  hemisphere: Hemisphere;
  climate: Climate;
  /** 2. cultural identity, in the person's own words; optional and never used in a calculation */
  culturalIdentity: string;
  /** 3. self-reported ancestry; `screeningConsent` must be true before any screening note may use it */
  ancestry: { asian: boolean; screeningConsent: boolean };
  /** 4. physiology */
  sex: Sex | null;
  birthYear: number | null;
  heightCm: number | null;
  weightKg: number | null;
  activity: Activity | null;
  lifeStage: LifeStage;
  measuredRmrKcal: number | null;
  /** 5. goal */
  goal: Goal;
  constraints: DietConstraints;
  conditions: ConditionId[];
  medications: MedicationClass[];
  eatingDisorderHistory: boolean;
  /** the person answered the health screening questions (so "none" is an answer, not a gap) */
  screeningAnswered: boolean;
  cuisines: CuisineId[];
  snacks: 0 | 1 | 2;
  budgetTier: 1 | 2 | 3;
  eatingOut: boolean;
  /** the person switched the traditional food-wellness layer on */
  foodWellness: boolean;
  likedRecipes: string[];
  dislikedFoods: string[];
  weights: WeightEntry[];
  /**
   * A weight target, when the person set one. Only its pace reaches the targets, and only with the goal
   * `lose_weight`; the target itself is checked and projected in weight-goal.ts.
   */
  weightGoal?: { targetKg: number; pace: Pace; startKg: number; startDate: string } | null;
  updatedAt: string;
}

const PLACE: Record<PackId, { hemisphere: Hemisphere; climate: Climate }> = {
  SG: { hemisphere: 'north', climate: 'tropical' },
  US: { hemisphere: 'north', climate: 'temperate' },
  CN: { hemisphere: 'north', climate: 'temperate' },
};

export function emptyProfile(residence: PackId, now = new Date()): NourishProfile {
  return {
    version: 1,
    residence,
    ...PLACE[residence],
    culturalIdentity: '',
    ancestry: { asian: false, screeningConsent: false },
    sex: null,
    birthYear: null,
    heightCm: null,
    weightKg: null,
    activity: null,
    lifeStage: 'adult',
    measuredRmrKcal: null,
    goal: 'eat_well',
    constraints: { ...NO_CONSTRAINTS },
    conditions: [],
    medications: [],
    eatingDisorderHistory: false,
    screeningAnswered: false,
    cuisines: [],
    snacks: 1,
    budgetTier: 2,
    eatingOut: residence === 'SG',
    foodWellness: false,
    likedRecipes: [],
    dislikedFoods: [],
    weights: [],
    updatedAt: now.toISOString(),
  };
}

export const ageOf = (p: Pick<NourishProfile, 'birthYear'>, now = new Date()): number | null => (p.birthYear ? now.getFullYear() - p.birthYear : null);

export function bodyOf(p: NourishProfile, now = new Date()): BodyProfile | null {
  const age = ageOf(p, now);
  if (!p.sex || age === null || !p.heightCm || !p.weightKg || !p.activity) return null;
  return { sex: p.sex, ageYears: age, heightCm: p.heightCm, weightKg: p.weightKg, activity: p.activity, ...(p.measuredRmrKcal ? { measuredRmrKcal: p.measuredRmrKcal } : {}) };
}

/** The engine's target input for a profile; null while the physiology or the health screening is incomplete. */
export function toTargetInput(p: NourishProfile, now = new Date()): TargetInput | null {
  const body = bodyOf(p, now);
  if (!body || !p.screeningAnswered) return null;
  return {
    pack: p.residence,
    body,
    lifeStage: p.lifeStage,
    goal: p.goal,
    ...(p.goal === 'lose_weight' && p.weightGoal ? { pace: p.weightGoal.pace } : {}),
    conditions: p.conditions,
    medications: p.medications,
    eatingDisorderHistory: p.eatingDisorderHistory,
  };
}

/**
 * Meal preferences for the planner. Medicinal-style dishes are offered only when the person switched food
 * wellness on AND the wellness screening allows them: never under 18, in pregnancy or while breastfeeding, on an
 * anticoagulant, or with a condition that needs a care team.
 */
export const toMealPrefs = (p: NourishProfile, now = new Date()): MealPrefs => ({
  pack: p.residence,
  cuisines: p.cuisines,
  likedRecipes: p.likedRecipes,
  dislikedFoods: p.dislikedFoods,
  snacks: p.snacks,
  budgetTier: p.budgetTier,
  eatingOut: p.eatingOut,
  foodWellness: p.foodWellness && wellnessEligibility({ ageYears: ageOf(p, now), lifeStage: p.lifeStage, conditions: p.conditions, medications: p.medications }).medicinalRecipes,
});

/**
 * The requirements every check applies for this person: what they entered, plus what their life stage adds.
 * In pregnancy and while breastfeeding, food made with alcohol is left out. Dietary guidelines advise against
 * alcohol in pregnancy and call not drinking the safest choice while breastfeeding, and a recipe estimate cannot
 * say how much alcohol is left after cooking. Returns the person's own object when nothing is added.
 */
export const effectiveConstraints = (p: NourishProfile): DietConstraints => (p.lifeStage !== 'adult' && !p.constraints.avoidAlcohol ? { ...p.constraints, avoidAlcohol: true } : p.constraints);

export type QuestionId = 'allergies' | 'screening' | 'body' | 'activity' | 'goal' | 'cuisines' | 'budget';

/**
 * Progressive profiling: what to ask next, most valuable first. Safety questions come before anything that
 * produces a number, and nothing is asked that the engine would not use.
 */
export function nextQuestions(p: NourishProfile, answered: readonly QuestionId[] = []): QuestionId[] {
  const out: QuestionId[] = [];
  if (!answered.includes('allergies')) out.push('allergies');
  if (!p.screeningAnswered) out.push('screening');
  // body data and activity are optional: once the person has passed them by, they are not asked again
  if (!answered.includes('body') && (!p.sex || !p.birthYear || !p.heightCm || !p.weightKg)) out.push('body');
  if (!answered.includes('activity') && !p.activity) out.push('activity');
  if (!answered.includes('goal')) out.push('goal');
  if (!p.cuisines.length && !answered.includes('cuisines')) out.push('cuisines');
  if (!answered.includes('budget')) out.push('budget');
  return out;
}

export function completeness(p: NourishProfile, answered: readonly QuestionId[] = []): number {
  const all: QuestionId[] = ['allergies', 'screening', 'body', 'activity', 'goal', 'cuisines', 'budget'];
  return (all.length - nextQuestions(p, answered).length) / all.length;
}

/**
 * Screening notes: information to take to a professional, never a diagnosis and never a trigger for a
 * weight-loss plan. Body-mass-index categories come from the country of residence. The single ancestry-based
 * note is the American Diabetes Association's screening criterion and appears only for the US pack, only when
 * the person reported Asian ancestry AND agreed to its use for screening notes.
 */
export function screeningNotes(p: NourishProfile, now = new Date()): Notice[] {
  const body = bodyOf(p, now);
  if (!body || body.ageYears < 18 || p.lifeStage !== 'adult' || p.eatingDisorderHistory) return [];
  const pack = PACKS[p.residence];
  const value = bmi(body.weightKg, body.heightCm);
  const out: Notice[] = [];
  const category = bmiCategory(pack, value);
  if (category) {
    out.push({
      code: 'bmi_category',
      severity: 'info',
      en: `Body mass index ${value.toFixed(1)}: "${category.label.en}" in the screening categories used in ${pack.name.en}. BMI is a screening measure, not a diagnosis; it does not distinguish muscle from fat.`,
      zh: `体质指数 ${value.toFixed(1)}:按${pack.name.zh}采用的筛查分类属于"${category.label.zh}"。BMI 只是筛查指标而非诊断,无法区分肌肉与脂肪。`,
    });
  }
  if (p.residence === 'US' && p.ancestry.asian && p.ancestry.screeningConsent && value >= 23 && value < 25) {
    out.push({
      code: 'ada_screening_bmi',
      severity: 'info',
      en: 'The American Diabetes Association suggests considering screening for prediabetes and type 2 diabetes from a BMI of 23 in people of Asian ancestry who have other risk factors. You may wish to raise this with your doctor.',
      zh: '美国糖尿病协会建议:有亚裔血统且具备其他风险因素者,BMI 达到 23 时即可考虑筛查糖尿病前期与 2 型糖尿病。你可以就此咨询医生。',
    });
  }
  return out;
}
