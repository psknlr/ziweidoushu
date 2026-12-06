/**
 * Z-AMONO (ZiXi adaptive multi-objective nutrition optimiser), stages 3-7: choose the meals of a day.
 *
 * Two kinds of requirement are kept strictly apart:
 *
 *  - HARD constraints are outside the score and are never traded: every ingredient passes the person's allergen,
 *    diet and exclusion checks; energy is inside the target range (when the person has one); no tolerable upper
 *    intake level is exceeded; the day is inside the chosen budget tier. If no plan satisfies them the answer is
 *    "infeasible" with the reasons and the choices the PERSON could make. The engine never relaxes one itself.
 *  - SOFT objectives are combined with fixed, published weights (out of 100): nutrition 30, guideline agreement
 *    20, preference 15, cultural fit 15, affordability 10, diversity 5, seasonality 5, minus up to 10 for repeating
 *    recent meals. The seasonality objective is where the tradition lenses of the personal plan come in (the
 *    constitution the person chose, the season, the weather, chart symbolism). Without them it is neutral.
 *    When the person switched them on it counts for 15 points instead of 5, taken from preference, cultural
 *    fit, affordability and diversity (PERSONAL_WEIGHTS): the 50 points for nutrition and guideline agreement
 *    are never touched, and the lenses only ever choose between days that satisfy every hard constraint.
 *
 * The search is a seeded random-restart hill climb, so the same request gives the same plan.
 */
import { NUTRIENTS, type NutrientId } from './ontology.js';
import { RECIPES, costTier, getRecipe, recipeAmounts, requireFood, sumNutrients, type Amount, type NutrientTotals } from './foodgraph/index.js';
import type { CuisineId, FoodGroup, Meal, PackId, Recipe } from './foodgraph/schema.js';
import { REGISTRY } from './policies/index.js';
import { ALLERGEN_LABELS, checkRecipe, type DietConstraints, type DietPattern, type Notice, type Violation } from './safety.js';
import type { NutritionTargets } from './targets.js';

export const WEIGHTS = { nutrition: 30, evidence: 20, preference: 15, cultural: 15, affordability: 10, diversity: 5, seasonality: 5, repetition: 10 } as const;
export type Objective = Exclude<keyof typeof WEIGHTS, 'repetition'>;
export type ObjectiveWeights = Readonly<Record<keyof typeof WEIGHTS, number>>;
/**
 * The weights when the person switched tradition lenses on: 15 points for how well the dishes match them, taken
 * from preference, cultural fit, affordability and diversity. Nutrition and guideline agreement keep their 50.
 */
export const PERSONAL_WEIGHTS = { nutrition: 30, evidence: 20, preference: 12, cultural: 12, affordability: 8, diversity: 3, seasonality: 15, repetition: 10 } as const;

export const PORTION_SCALES = [0.75, 1, 1.25, 1.5] as const;
/** Highest weight-averaged cost tier a budget level accepts. */
export const BUDGET_CEILING: Record<1 | 2 | 3, number> = { 1: 1.45, 2: 2.05, 3: 3 };

export interface MealPrefs {
  pack: PackId;
  /** cuisines the person chose; empty: no preference stated */
  cuisines: readonly CuisineId[];
  likedRecipes?: readonly string[];
  /** foods the person would rather not have: a preference, not an exclusion */
  dislikedFoods?: readonly string[];
  snacks: 0 | 1 | 2;
  budgetTier: 1 | 2 | 3;
  /** include hawker and other eating-out dishes */
  eatingOut: boolean;
  /** include food-wellness (traditional culinary) dishes */
  foodWellness: boolean;
}

export interface PlanRequest {
  targets: NutritionTargets;
  constraints: DietConstraints;
  prefs: MealPrefs;
  /** recipe ids eaten recently, oldest first */
  history?: readonly string[];
  seed?: number;
  /**
   * How well each food matches the tradition lenses the person switched on, −1 … 1 by food id (personal.ts).
   * It moves the seasonality objective and nothing else: no target, limit or hard constraint reads it.
   */
  tradition?: { scores: Readonly<Record<string, number>> };
}

export interface PlannedMeal {
  slot: Meal;
  recipe: Recipe;
  scale: number;
  amounts: Amount[];
  nutrients: NutrientTotals;
}

export interface DayPlan {
  meals: PlannedMeal[];
  totals: NutrientTotals;
  costTier: number;
}

export interface ScoreBreakdown {
  /** each 0..1 */
  parts: Record<Objective, number>;
  repetition: number;
  /** 0..100 */
  total: number;
  /** the weights this score was computed with */
  weights: ObjectiveWeights;
}

export interface QA {
  question: { en: string; zh: string };
  answer: { en: string; zh: string };
}

export interface PlanOk {
  status: 'ok';
  day: DayPlan;
  score: ScoreBreakdown;
  /** things the person should know that are not failures: limits exceeded softly, unknown data, cautions */
  notices: Notice[];
  explanation: QA[];
  /** policy ids behind the hard and soft checks */
  rules: string[];
}

export interface PlanInfeasible {
  status: 'infeasible';
  reasons: Notice[];
  /** choices only the person can make; the engine applies none of them itself */
  relaxations: { code: string; en: string; zh: string }[];
}

export type PlanResult = PlanOk | PlanInfeasible;

// ------------------------------------------------------------------------------------------------ helpers

/** Small seeded generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Candidate {
  recipe: Recipe;
  base: NutrientTotals;
  costGrams: number;
  costWeighted: number;
  groups: Set<FoodGroup>;
  grainsG: number;
  processedMeat: boolean;
  deepFried: boolean;
  plantOrFishProtein: boolean;
  foods: Set<string>;
  amounts: readonly Amount[];
}

const candidateCache = new Map<string, Candidate>();

function candidate(recipe: Recipe): Candidate {
  const hit = candidateCache.get(recipe.id);
  if (hit) return hit;
  const amounts = recipeAmounts(recipe);
  const base = sumNutrients(amounts);
  let costGrams = 0;
  let costWeighted = 0;
  let processedMeat = false;
  let deepFried = false;
  let plantOrFishProtein = false;
  const groups = new Set<FoodGroup>();
  for (const a of amounts) {
    const food = requireFood(a.food);
    groups.add(food.group);
    if (food.group !== 'beverages' && food.group !== 'herbs_spices') {
      costGrams += a.grams;
      costWeighted += a.grams * food.costTier;
    }
    if (food.tags?.includes('processed_meat')) processedMeat = true;
    if (food.tags?.includes('deep_fried')) deepFried = true;
    if (food.group === 'legumes' || food.group === 'soy_products' || food.group === 'nuts_seeds' || food.group === 'fish_seafood') plantOrFishProtein = true;
  }
  const made: Candidate = {
    recipe,
    base,
    costGrams,
    costWeighted,
    groups,
    grainsG: (base.gramsByGroup.grains_whole ?? 0) + (base.gramsByGroup.grains_refined ?? 0),
    processedMeat,
    deepFried,
    plantOrFishProtein,
    foods: new Set(amounts.map((a) => a.food)),
    amounts,
  };
  candidateCache.set(recipe.id, made);
  return made;
}

interface Pick {
  slot: Meal;
  c: Candidate;
  scale: number;
}

const slotsFor = (prefs: MealPrefs): Meal[] => ['breakfast', 'lunch', 'dinner', ...Array.from({ length: prefs.snacks }, () => 'snack' as const)];

function eligibleKinds(slot: Meal, prefs: MealPrefs): Recipe['kind'][] {
  const kinds: Recipe['kind'][] = slot === 'snack' ? ['snack', 'home'] : ['home'];
  if (prefs.eatingOut) kinds.push('hawker');
  if (prefs.foodWellness) kinds.push('medicinal');
  return kinds;
}

interface Pool {
  slot: Meal;
  candidates: Candidate[];
  /** why recipes that suit the slot were removed, by constraint code */
  removed: Record<string, number>;
  considered: number;
}

function buildPool(slot: Meal, request: PlanRequest): Pool {
  const kinds = eligibleKinds(slot, request.prefs);
  const removed: Record<string, number> = {};
  const candidates: Candidate[] = [];
  let considered = 0;
  for (const recipe of RECIPES) {
    if (!recipe.meals.includes(slot) || !kinds.includes(recipe.kind)) continue;
    considered += 1;
    const check = checkRecipe(recipe, request.constraints);
    if (check.ok) candidates.push(candidate(recipe));
    else for (const code of new Set(check.violations.map((v: Violation) => v.code))) removed[code] = (removed[code] ?? 0) + 1;
  }
  return { slot, candidates, removed, considered };
}

// The search evaluates tens of thousands of candidate days, so these stay plain loops.
function total(picks: readonly Pick[], f: (c: Candidate) => number): number {
  let sum = 0;
  for (const p of picks) sum += f(p.c) * p.scale;
  return sum;
}
function value(picks: readonly Pick[], n: NutrientId): number {
  let sum = 0;
  for (const p of picks) sum += p.c.base.values[n] * p.scale;
  return sum;
}
/** Share of the day (by energy) for which a nutrient's value is known. */
function coverage(picks: readonly Pick[], n: NutrientId): number {
  let energy = 0;
  let known = 0;
  for (const p of picks) {
    const kcal = p.c.base.values.energy_kcal * p.scale;
    energy += kcal;
    known += kcal * p.c.base.coverage[n];
  }
  return energy > 0 ? known / energy : 0;
}

/** What one request asks of every candidate day, worked out once instead of once per candidate. */
interface Ctx {
  /** tolerable upper intake levels that apply to ordinary food */
  upperLimits: { n: NutrientId; max: number }[];
  /** grams of vegetables and fruit a day the guidelines ask for */
  vegFruitTarget: number;
  recent: readonly string[];
  /** how well each recipe matches the tradition lenses, −1 … 1; null when none is in play */
  tradition: ((recipeId: string, amounts: readonly Amount[]) => number) | null;
  weights: ObjectiveWeights;
}

/**
 * How well a dish matches the tradition lenses, −1 … 1: the mean of its ingredients' scores, each weighted by
 * the square root of its grams so that a few slices of ginger count for something next to a bowl of rice.
 * Water and ingredients the lenses have no view on count as neutral.
 */
export function traditionFit(amounts: readonly { food: string; grams: number }[], scores: Readonly<Record<string, number>>): number {
  let sum = 0;
  let weight = 0;
  for (const a of amounts) {
    if (a.food === 'water' || a.grams <= 0) continue;
    const w = Math.sqrt(a.grams);
    weight += w;
    sum += w * (scores[a.food] ?? 0);
  }
  return weight > 0 ? Math.max(-1, Math.min(1, sum / weight)) : 0;
}

function makeCtx(request: PlanRequest): Ctx {
  const vegFruitRule = REGISTRY.active().find((r) => r.nutrient_id === 'veg_fruit_g' && r.reference_type === 'GUIDELINE_TARGET');
  return {
    // limits that apply to supplements or synthetic forms say nothing about a day of ordinary food
    upperLimits: request.targets.upperLimits.filter((ul) => ul.rule.applies_to !== 'supplements_and_fortified' && ul.rule.applies_to !== 'synthetic_forms').map((ul) => ({ n: ul.quantity as NutrientId, max: ul.value })),
    vegFruitTarget: vegFruitRule?.value ?? 400,
    recent: (request.history ?? []).slice(-6),
    tradition: traditionOf(request),
    weights: weightsFor(request),
  };
}

const hasTradition = (request: { tradition?: PlanRequest['tradition'] }): boolean => Boolean(request.tradition && Object.keys(request.tradition.scores).length);

/** The objective weights a request is scored with. */
export const weightsFor = (request: { tradition?: PlanRequest['tradition'] }): ObjectiveWeights => (hasTradition(request) ? PERSONAL_WEIGHTS : WEIGHTS);

function traditionOf(request: PlanRequest): Ctx['tradition'] {
  const scores = request.tradition?.scores;
  if (!scores || !hasTradition(request)) return null;
  const cache = new Map<string, number>();
  return (recipeId, amounts) => {
    let fit = cache.get(recipeId);
    if (fit === undefined) {
      fit = traditionFit(amounts, scores);
      cache.set(recipeId, fit);
    }
    return fit;
  };
}

// ------------------------------------------------------------------------------------------- hard constraints

type HardFailure = 'energy_low' | 'energy_high' | 'upper_limit' | 'budget';

const NO_FAILURES: { code: HardFailure; detail: string }[] = [];

function hardFailures(picks: readonly Pick[], request: PlanRequest, ctx: Ctx = makeCtx(request)): { code: HardFailure; detail: string }[] {
  let out = NO_FAILURES;
  const fail = (code: HardFailure, detail: string) => {
    if (out === NO_FAILURES) out = [];
    out.push({ code, detail });
  };
  const { targets, prefs } = request;
  if (targets.energy) {
    const kcal = value(picks, 'energy_kcal');
    if (kcal < targets.energy.low) fail('energy_low', String(Math.round(kcal)));
    if (kcal > targets.energy.high) fail('energy_high', String(Math.round(kcal)));
  }
  for (const ul of ctx.upperLimits) if (value(picks, ul.n) > ul.max) fail('upper_limit', ul.n);
  let grams = 0;
  let weighted = 0;
  for (const p of picks) {
    grams += p.c.costGrams * p.scale;
    weighted += p.c.costWeighted * p.scale;
  }
  const tier = grams > 0 ? weighted / grams : 1;
  if (tier > BUDGET_CEILING[prefs.budgetTier]) fail('budget', tier.toFixed(2));
  return out;
}

// ---------------------------------------------------------------------------------------------- soft objectives

const clamp = (n: number) => Math.max(0, Math.min(1, n));

function scoreParts(picks: readonly Pick[], request: PlanRequest, ctx: Ctx = makeCtx(request)): ScoreBreakdown {
  const { targets, prefs } = request;

  // nutrition: adequacy against "aim for" references, moderation against limits
  const adequacy: number[] = [];
  for (const ref of targets.references) {
    const n = ref.quantity as NutrientId;
    if (coverage(picks, n) < 0.5) continue; // too much of the day is unknown to judge this nutrient
    adequacy.push(clamp(value(picks, n) / ref.value));
  }
  if (targets.protein) adequacy.push(clamp(value(picks, 'protein_g') / targets.protein.low));
  if (targets.fibre) adequacy.push(clamp(value(picks, 'fibre_g') / targets.fibre.min));
  const moderation: number[] = [];
  for (const limit of targets.limits) {
    const intake =
      limit.quantity === 'sodium_mg'
        ? value(picks, 'sodium_mg')
        : limit.quantity === 'sat_fat_g'
          ? value(picks, 'sat_fat_g')
          : limit.quantity === 'added_sugars_g'
            ? total(picks, (c) => c.base.addedSugarsG)
            : limit.quantity === 'added_sugars_g_per_meal'
              ? Math.max(...picks.map((p) => p.c.base.addedSugarsG * p.scale))
              : null;
    if (intake === null) continue;
    moderation.push(intake <= limit.max ? 1 : clamp(1 - (intake - limit.max) / limit.max));
  }
  const mean = (xs: number[], empty: number) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : empty);
  const nutrition = 0.65 * mean(adequacy, 0.5) + 0.35 * mean(moderation, 1);

  // guideline agreement: food-pattern advice shared by the launch markets' guidelines
  const vegFruit = total(picks, (c) => c.base.vegetablesG + c.base.fruitG);
  const grains = total(picks, (c) => c.grainsG);
  const wholegrain = total(picks, (c) => c.base.wholegrainG);
  const pattern = [
    clamp(vegFruit / ctx.vegFruitTarget),
    grains > 0 ? clamp(wholegrain / (0.5 * grains)) : 0.5,
    picks.some((p) => p.c.plantOrFishProtein) ? 1 : 0.4,
    picks.some((p) => p.c.processedMeat) ? 0 : 1,
    picks.some((p) => p.c.deepFried) ? 0.4 : 1,
  ];
  const evidence = mean(pattern, 0.5);

  // preference
  const liked = prefs.likedRecipes ?? [];
  const disliked = prefs.dislikedFoods ?? [];
  const likedShare = picks.filter((p) => liked.includes(p.c.recipe.id)).length / picks.length;
  const dislikedShare = picks.filter((p) => disliked.some((f) => p.c.foods.has(f))).length / picks.length;
  const preference = clamp(0.5 + 0.5 * likedShare - 0.5 * dislikedShare);

  // cultural fit: the cuisines the person CHOSE, and dishes that are everyday options where they live
  const mains = picks.filter((p) => p.slot !== 'snack');
  const cuisineMatch = prefs.cuisines.length ? mains.filter((p) => p.c.recipe.cuisines.some((c) => prefs.cuisines.includes(c))).length / Math.max(1, mains.length) : 0.5;
  const familiar = picks.filter((p) => p.c.recipe.packs.includes(prefs.pack)).length / picks.length;
  const cultural = 0.7 * cuisineMatch + 0.3 * familiar;

  // affordability
  const grams = total(picks, (c) => c.costGrams);
  const tier = grams > 0 ? total(picks, (c) => c.costWeighted) / grams : 1;
  const affordability = clamp(1 - (tier - 1) / 2);

  // diversity
  const groups = new Set<FoodGroup>();
  for (const p of picks) for (const g of p.c.groups) groups.add(g);
  const diversity = 0.6 * clamp(groups.size / 8) + 0.4 * (new Set(picks.map((p) => p.c.recipe.id)).size / picks.length);

  // seasonality: the seed database carries no seasonal produce data, so without the personal plan's tradition
  // lenses this objective is neutral for every plan; with them it is 0.5 plus the day's mean fit, kept in 0..1
  let seasonality = 0.5;
  if (ctx.tradition) {
    let fit = 0;
    for (const p of picks) fit += ctx.tradition(p.c.recipe.id, p.c.amounts);
    seasonality = clamp(0.5 + fit / picks.length);
  }

  const repetition = picks.filter((p) => ctx.recent.includes(p.c.recipe.id)).length / picks.length;

  const parts = { nutrition, evidence, preference, cultural, affordability, diversity, seasonality };
  const w = ctx.weights;
  const sum = (Object.keys(parts) as Objective[]).reduce((s, k) => s + w[k] * parts[k], 0) - w.repetition * repetition;
  return { parts, repetition, total: Math.max(0, sum), weights: w };
}

// ------------------------------------------------------------------------------------------------------ search

/** Choose portion scales for fixed recipes so that energy lands as near the centre of the target as it can. */
function fitScales(picks: Pick[], request: PlanRequest): void {
  const energy = request.targets.energy;
  if (!energy) return;
  for (let pass = 0; pass < 3; pass++) {
    for (const pick of picks) {
      let best = pick.scale;
      let bestGap = Infinity;
      for (const scale of PORTION_SCALES) {
        pick.scale = scale;
        const gap = Math.abs(value(picks, 'energy_kcal') - energy.central);
        if (gap < bestGap) {
          bestGap = gap;
          best = scale;
        }
      }
      pick.scale = best;
    }
  }
}

function evaluate(picks: Pick[], request: PlanRequest, ctx: Ctx): { feasible: boolean; score: number; failures: { code: HardFailure; detail: string }[] } {
  const failures = hardFailures(picks, request, ctx);
  return { feasible: failures.length === 0, score: failures.length === 0 ? scoreParts(picks, request, ctx).total : -1, failures };
}

function toDay(picks: readonly Pick[]): DayPlan {
  const meals: PlannedMeal[] = picks.map((p) => {
    const amounts = recipeAmounts(p.c.recipe, [], p.scale);
    return { slot: p.slot, recipe: p.c.recipe, scale: p.scale, amounts, nutrients: sumNutrients(amounts) };
  });
  const all = meals.flatMap((m) => m.amounts);
  return { meals, totals: sumNutrients(all), costTier: costTier(all) };
}

const fmt = (n: number) => String(Math.round(n));

function infeasible(pools: Pool[], request: PlanRequest, tally: Record<HardFailure, number>, sampled: number): PlanInfeasible {
  const reasons: Notice[] = [];
  const relaxations: PlanInfeasible['relaxations'] = [];
  const { targets, prefs } = request;

  for (const pool of pools) {
    if (pool.candidates.length) continue;
    const why = Object.entries(pool.removed)
      .sort((a, b) => b[1] - a[1])
      .map(([code, n]) => `${code} (${n})`)
      .join(', ');
    reasons.push({
      code: `no_candidates_${pool.slot}`,
      severity: 'block',
      en: `No ${pool.slot} in the database satisfies all your requirements. Of ${pool.considered} suitable dishes, the exclusions that removed them were: ${why || 'none available for these settings'}.`,
      zh: `数据库中没有同时满足你所有要求的${{ breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' }[pool.slot]}。在 ${pool.considered} 道合适的菜里,被以下排除条件筛掉:${why || '当前设置下没有可选项'}。`,
    });
  }
  if (!reasons.length && targets.energy) {
    const min = pools.reduce((s, p) => s + Math.min(...p.candidates.map((c) => c.base.values.energy_kcal)) * PORTION_SCALES[0], 0);
    const max = pools.reduce((s, p) => s + Math.max(...p.candidates.map((c) => c.base.values.energy_kcal)) * (PORTION_SCALES[PORTION_SCALES.length - 1] ?? 1), 0);
    if (max < targets.energy.low) {
      reasons.push({ code: 'energy_unreachable_low', severity: 'block', en: `With ${pools.length} eating occasions the allowed dishes reach at most about ${fmt(max)} kcal, below your range of ${targets.energy.low}–${targets.energy.high}.`, zh: `按 ${pools.length} 个进餐时段,可选菜品最多约 ${fmt(max)} 千卡,低于你的区间 ${targets.energy.low}–${targets.energy.high}。` });
      relaxations.push({ code: 'add_snack', en: 'Add a snack to the day.', zh: '给这一天增加一次加餐。' });
    } else if (min > targets.energy.high) {
      reasons.push({ code: 'energy_unreachable_high', severity: 'block', en: `Even the smallest portions of the allowed dishes come to about ${fmt(min)} kcal, above your range of ${targets.energy.low}–${targets.energy.high}.`, zh: `可选菜品即使取最小份量也有约 ${fmt(min)} 千卡,高于你的区间 ${targets.energy.low}–${targets.energy.high}。` });
      relaxations.push({ code: 'fewer_snacks', en: 'Plan fewer snacks.', zh: '减少加餐次数。' });
    }
  }
  if (!reasons.length) {
    const worst = (Object.entries(tally) as [HardFailure, number][]).sort((a, b) => b[1] - a[1])[0];
    const code = worst && worst[1] > 0 ? worst[0] : 'energy_low';
    const text: Record<HardFailure, { en: string; zh: string }> = {
      energy_low: { en: 'the combinations that satisfy your other requirements fall short of your energy range', zh: '满足其他要求的组合达不到你的能量区间' },
      energy_high: { en: 'the combinations that satisfy your other requirements exceed your energy range', zh: '满足其他要求的组合超出了你的能量区间' },
      upper_limit: { en: 'the combinations tried exceed a tolerable upper intake level', zh: '尝试过的组合超出了某项可耐受最高摄入量' },
      budget: { en: 'the combinations that meet your nutrition targets cost more than the budget level you chose', zh: '能达到营养目标的组合超出了你选择的预算档位' },
    };
    reasons.push({ code: `constraint_${code}`, severity: 'block', en: `No plan satisfied every hard requirement: in ${sampled} combinations tried, ${text[code].en}.`, zh: `没有方案能同时满足全部硬性要求:在尝试的 ${sampled} 个组合里,${text[code].zh}。` });
    if (code === 'budget' && prefs.budgetTier < 3) relaxations.push({ code: 'raise_budget', en: 'Choose a higher budget level.', zh: '选择更高的预算档位。' });
    if (code === 'energy_low') relaxations.push({ code: 'add_snack', en: 'Add a snack to the day.', zh: '给这一天增加一次加餐。' });
    if (code === 'energy_high') relaxations.push({ code: 'fewer_snacks', en: 'Plan fewer snacks.', zh: '减少加餐次数。' });
  }
  if (!prefs.eatingOut) relaxations.push({ code: 'allow_eating_out', en: 'Include hawker and eating-out dishes.', zh: '把小贩中心等外食菜品纳入选择。' });
  if (request.constraints.excludedFoods.length) relaxations.push({ code: 'review_exclusions', en: 'Review the foods you have excluded.', zh: '检查一下你排除的食物。' });
  relaxations.push({ code: 'keep_safety', en: 'Allergen and diet requirements are never relaxed automatically.', zh: '过敏原与饮食要求不会被自动放宽。' });
  return { status: 'infeasible', reasons, relaxations };
}

const PATTERN_NAMES: Record<DietPattern, { en: string; zh: string }> = {
  omnivore: { en: 'no pattern', zh: '不限' },
  pescatarian: { en: 'pescatarian', zh: '鱼素' },
  vegetarian: { en: 'vegetarian', zh: '蛋奶素' },
  vegan: { en: 'vegan', zh: '纯素' },
};

/** The quantities a guideline limit can be set on, in words. */
const LIMIT_NAMES: Record<string, { en: string; zh: string }> = {
  sodium_mg: { en: 'sodium', zh: '钠' },
  sat_fat_g: { en: 'saturated fat', zh: '饱和脂肪' },
  added_sugars_g: { en: 'added sugars', zh: '添加糖' },
};

function explain(day: DayPlan, score: ScoreBreakdown, request: PlanRequest, notices: Notice[]): QA[] {
  const { targets, constraints, prefs } = request;
  const v = day.totals.values;
  // where calorie numbers are switched off for this person, the explanation carries none either
  const showEnergy = targets.eligibility.showEnergyNumbers;
  const names = (lang: 'en' | 'zh') => day.meals.map((m) => `${(m.recipe.names as Record<string, string | undefined>)[lang] ?? m.recipe.names.en}${m.scale !== 1 ? ` ×${m.scale}` : ''}`).join(lang === 'zh' ? '、' : ', ');
  const noAlcohol = constraints.avoidAlcohol && !constraints.halal;
  const requirementsEn = [
    constraints.allergens.length ? `none of your allergens (${constraints.allergens.map((a) => ALLERGEN_LABELS[a].en.toLowerCase()).join(', ')})` : null,
    constraints.pattern !== 'omnivore' ? `${PATTERN_NAMES[constraints.pattern].en} throughout` : null,
    constraints.halal ? 'no pork or alcohol' : null,
    noAlcohol ? 'no alcohol' : null,
  ]
    .filter(Boolean)
    .join('; ');
  const requirementsZh = [
    constraints.allergens.length ? `不含你的过敏原(${constraints.allergens.map((a) => ALLERGEN_LABELS[a].zh).join('、')})` : null,
    constraints.pattern !== 'omnivore' ? `全天符合${PATTERN_NAMES[constraints.pattern].zh}` : null,
    constraints.halal ? '不含猪肉与酒精' : null,
    noAlcohol ? '不含酒精' : null,
  ]
    .filter(Boolean)
    .join(';');
  const unknown = (Object.keys(day.totals.coverage) as NutrientId[]).filter((n) => day.totals.coverage[n] < 0.5);
  const unknownNames = (lang: 'en' | 'zh') => `${unknown.slice(0, 6).map((n) => NUTRIENTS[n]?.names[lang] ?? n).join(lang === 'zh' ? '、' : ', ')}${unknown.length > 6 ? '…' : ''}`;
  return [
    {
      question: { en: 'What is recommended?', zh: '推荐的是什么?' },
      answer: {
        en: `${names('en')}. About ${showEnergy ? `${fmt(v.energy_kcal)} kcal, ` : ''}${fmt(v.protein_g)} g protein, ${fmt(v.fibre_g)} g fibre.`,
        zh: `${names('zh')}。约${showEnergy ? ` ${fmt(v.energy_kcal)} 千卡、` : ''}蛋白质 ${fmt(v.protein_g)} 克、膳食纤维 ${fmt(v.fibre_g)} 克。`,
      },
    },
    {
      question: { en: 'Why does it suit you?', zh: '为什么适合你?' },
      answer: {
        en: `${targets.energy ? `Energy is inside your range of ${targets.energy.low}–${targets.energy.high} kcal. ` : ''}${requirementsEn ? `Every ingredient was checked: ${requirementsEn}. ` : ''}${prefs.cuisines.length ? `It leans towards the cuisines you chose (${prefs.cuisines.join(', ')}). ` : ''}Overall score ${fmt(score.total)}/100.`,
        zh: `${targets.energy ? `能量落在你的区间 ${targets.energy.low}–${targets.energy.high} 千卡之内。` : ''}${requirementsZh ? `每样食材都已核对:${requirementsZh}。` : ''}${prefs.cuisines.length ? `优先选择了你挑选的菜系。` : ''}综合得分 ${fmt(score.total)}/100。`,
      },
    },
    {
      question: { en: 'What is it based on?', zh: '依据是什么?' },
      answer: {
        en: `Your targets come from ${new Set(targets.references.map((r) => r.rule.guideline_version)).size || 'the listed'} guideline source(s) in the policy registry; food composition is USDA FoodData Central (SR Legacy). Cultural or astrological content played no part in the numbers.${hasTradition(request) ? ` Among days that already met every requirement, up to ${score.weights.seasonality} of the 100 points went to how well the dishes match the lenses you switched on (constitution, season, weather, chart symbolism); today that part scored ${fmt(score.parts.seasonality * score.weights.seasonality)}. The 50 points for nutrition and guideline agreement are the same with or without them.` : ''}`,
        zh: `目标来自营养政策库中登记的指南来源;食物成分取自 USDA FoodData Central(SR Legacy)。任何文化或命理内容都不参与这些数字的计算。${hasTradition(request) ? `在已满足全部要求的方案之间,100 分中最多有 ${score.weights.seasonality} 分取决于菜品与你开启的视角(体质、时令、天气、命盘象征)的相合程度;今天这一项得 ${fmt(score.parts.seasonality * score.weights.seasonality)} 分。营养与指南符合度的 50 分,无论是否开启都不变。` : ''}`,
      },
    },
    {
      question: { en: 'What is uncertain?', zh: '哪些地方不确定?' },
      answer: {
        en: `Dishes are standard-recipe estimates: a real plate can differ by 20% or more, especially in oil, sauces and salt.${unknown.length ? ` The source has no values for part of this day for: ${unknownNames('en')}; those totals are lower bounds.` : ''}${targets.energy ? ' Your energy range is itself an estimate.' : ''}`,
        zh: `菜品是按标准做法估算的,实际一盘可能相差 20% 以上,油、酱料和盐尤其如此。${unknown.length ? `数据源对这一天的部分食物缺少以下数值:${unknownNames('zh')};这些合计只是下限。` : ''}${targets.energy ? '你的能量区间本身也是估算。' : ''}`,
      },
    },
    {
      question: { en: 'What can you change?', zh: '可以怎么调整?' },
      answer: {
        en: `Swap any meal for an alternative that still passes your requirements, change portions, or regenerate. ${notices.some((n) => n.code.startsWith('limit_')) ? 'To bring a flagged limit down, try the ordering tips (less gravy, less sauce, no added sugar).' : ''}`,
        zh: `任何一餐都可以换成同样符合要求的备选,也可以调整份量或重新生成。${notices.some((n) => n.code.startsWith('limit_')) ? '想把超出的限量降下来,可以试试点餐建议(少汁、少酱、不加糖)。' : ''}`,
      },
    },
  ];
}

function softNotices(day: DayPlan, request: PlanRequest): Notice[] {
  const out: Notice[] = [];
  const { targets } = request;
  for (const limit of targets.limits) {
    const intake = limit.quantity === 'sodium_mg' ? day.totals.values.sodium_mg : limit.quantity === 'sat_fat_g' ? day.totals.values.sat_fat_g : limit.quantity === 'added_sugars_g' ? day.totals.addedSugarsG : null;
    if (intake !== null && intake > limit.max) {
      const name = LIMIT_NAMES[limit.quantity] ?? { en: limit.quantity.replace(/_/g, ' '), zh: limit.quantity };
      const unit = limit.unit.replace(/\/day$/, '');
      out.push({
        code: `limit_${limit.quantity}`,
        severity: 'caution',
        en: `Estimated ${name.en} for this day is about ${fmt(intake)} ${unit}, above the guideline level of ${fmt(limit.max)} ${unit}.`,
        zh: `这一天估算的${name.zh}约为 ${fmt(intake)} ${unit},高于指南水平 ${fmt(limit.max)} ${unit}。`,
      });
    }
  }
  for (const meal of day.meals) {
    const check = checkRecipe(meal.recipe, request.constraints);
    for (const caution of check.cautions) if (!out.some((n) => n.code === caution.code)) out.push(caution);
  }
  return out;
}

/** Plan one day. Deterministic for a given request. */
export function planDay(request: PlanRequest): PlanResult {
  const slots = slotsFor(request.prefs);
  const pools = slots.map((slot) => buildPool(slot, request));
  const tally: Record<HardFailure, number> = { energy_low: 0, energy_high: 0, upper_limit: 0, budget: 0 };
  let sampled = 0;
  if (pools.some((p) => p.candidates.length === 0)) return infeasible(pools, request, tally, sampled);

  const random = rng(request.seed ?? 1);
  const ctx = makeCtx(request);
  let best: Pick[] | null = null;
  let bestScore = -1;

  const consider = (picks: Pick[]) => {
    sampled += 1;
    const result = evaluate(picks, request, ctx);
    if (!result.feasible) for (const f of result.failures) tally[f.code] += 1;
    return result;
  };

  const RESTARTS = 24;
  for (let restart = 0; restart < RESTARTS; restart++) {
    const picks: Pick[] = pools.map((pool) => ({ slot: pool.slot, c: pool.candidates[Math.floor(random() * pool.candidates.length)] as Candidate, scale: 1 }));
    fitScales(picks, request);
    let current = consider(picks);

    for (let pass = 0; pass < 3; pass++) {
      let improved = false;
      for (let i = 0; i < picks.length; i++) {
        const pool = pools[i] as Pool;
        const pick = picks[i] as Pick;
        const original = { c: pick.c, scale: pick.scale };
        let localBest = { ...original, score: current.feasible ? current.score : -1, feasible: current.feasible };
        for (const c of pool.candidates) {
          // a day does not repeat a dish
          if (c !== original.c && picks.some((p, j) => j !== i && p.c === c)) continue;
          for (const scale of request.targets.energy ? PORTION_SCALES : [1]) {
            pick.c = c;
            pick.scale = scale;
            const result = consider(picks);
            if (result.feasible && result.score > localBest.score + 1e-9) localBest = { c, scale, score: result.score, feasible: true };
          }
        }
        pick.c = localBest.c;
        pick.scale = localBest.scale;
        if (localBest.c !== original.c || localBest.scale !== original.scale) {
          improved = true;
          current = { feasible: localBest.feasible, score: localBest.score, failures: [] };
        }
      }
      if (!improved) break;
    }
    if (current.feasible && current.score > bestScore + 1e-9) {
      bestScore = current.score;
      best = picks.map((p) => ({ ...p }));
    }
  }

  if (!best) return infeasible(pools, request, tally, sampled);
  const day = toDay(best);
  const score = scoreParts(best, request);
  const notices = softNotices(day, request);
  const rules = [...new Set([...request.targets.references, ...request.targets.upperLimits].map((r) => r.rule.policy_id).concat(request.targets.limits.flatMap((l) => l.basis.rules)))];
  return { status: 'ok', day, score, notices, explanation: explain(day, score, request, notices), rules };
}

/** Plan several days in a row; each day sees the previous ones as recent history. */
export function planWeek(request: PlanRequest, days = 7): PlanResult[] {
  const history = [...(request.history ?? [])];
  const out: PlanResult[] = [];
  for (let d = 0; d < days; d++) {
    const result = planDay({ ...request, history, seed: (request.seed ?? 1) * 31 + d });
    out.push(result);
    if (result.status === 'ok') history.push(...result.day.meals.map((m) => m.recipe.id));
  }
  return out;
}

/**
 * Other dishes for one meal of a planned day that keep the whole day inside every hard constraint, best first.
 */
export function alternativesFor(request: PlanRequest, day: DayPlan, index: number, limit = 4): { recipe: Recipe; scale: number; score: number }[] {
  const meal = day.meals[index];
  if (!meal) return [];
  const pool = buildPool(meal.slot, request);
  const picks: Pick[] = day.meals.map((m) => ({ slot: m.slot, c: candidate(m.recipe), scale: m.scale }));
  const target = picks[index] as Pick;
  const ctx = makeCtx(request);
  const out: { recipe: Recipe; scale: number; score: number }[] = [];
  for (const c of pool.candidates) {
    if (day.meals.some((m) => m.recipe.id === c.recipe.id)) continue;
    let bestScale = 0;
    let bestScore = -1;
    for (const scale of request.targets.energy ? PORTION_SCALES : [1]) {
      target.c = c;
      target.scale = scale;
      const result = evaluate(picks, request, ctx);
      if (result.feasible && result.score > bestScore) {
        bestScore = result.score;
        bestScale = scale;
      }
    }
    if (bestScale) out.push({ recipe: c.recipe, scale: bestScale, score: bestScore });
  }
  return out.sort((a, b) => b.score - a.score || a.recipe.id.localeCompare(b.recipe.id)).slice(0, limit);
}

/** Rebuild a day after the person replaced one meal. */
export function replaceMeal(day: DayPlan, index: number, recipe: Recipe, scale: number): DayPlan {
  const picks: Pick[] = day.meals.map((m, i) => (i === index ? { slot: m.slot, c: candidate(recipe), scale } : { slot: m.slot, c: candidate(m.recipe), scale: m.scale }));
  return toDay(picks);
}

/** A planned day in the small form worth storing: which dish, in which slot, at what portion. */
export interface StoredMeal {
  slot: Meal;
  recipe: string;
  scale: number;
}

export const storeDay = (day: DayPlan): StoredMeal[] => day.meals.map((m) => ({ slot: m.slot, recipe: m.recipe.id, scale: m.scale }));

/** Rebuild a stored day against the current FoodGraph; null when a dish no longer exists. */
export function restoreDay(meals: readonly StoredMeal[]): DayPlan | null {
  const picks: Pick[] = [];
  for (const m of meals) {
    const recipe = getRecipe(m.recipe);
    if (!recipe) return null;
    picks.push({ slot: m.slot, c: candidate(recipe), scale: Number.isFinite(m.scale) && m.scale > 0 ? m.scale : 1 });
  }
  return picks.length ? toDay(picks) : null;
}

/**
 * Check a day the person has changed by hand against the same hard constraints the planner uses, and score it.
 * A changed day is never silently accepted: what it breaks is returned.
 */
export function reviewDay(request: PlanRequest, day: DayPlan): { feasible: boolean; score: ScoreBreakdown; notices: Notice[]; explanation: QA[]; violations: Notice[] } {
  const picks: Pick[] = day.meals.map((m) => ({ slot: m.slot, c: candidate(m.recipe), scale: m.scale }));
  const violations: Notice[] = [];
  for (const meal of day.meals) {
    const check = checkRecipe(meal.recipe, request.constraints);
    for (const v of check.violations) {
      const food = requireFood(v.food);
      violations.push({
        code: `constraint:${meal.recipe.id}:${v.food}:${v.code}`,
        severity: 'block',
        en: `${meal.recipe.names.en} contains ${food.names.en}, which your requirements exclude (${v.detail}).`,
        zh: `${meal.recipe.names.zh ?? meal.recipe.names.en}含有${food.names.zh ?? food.names.en},与你的饮食要求冲突(${v.detail})。`,
      });
    }
  }
  const range = request.targets.energy ? `${request.targets.energy.low}–${request.targets.energy.high}` : '';
  for (const f of hardFailures(picks, request)) {
    const text: Record<HardFailure, { en: string; zh: string }> = {
      energy_low: { en: `The day comes to about ${f.detail} kcal, below your range of ${range}.`, zh: `这一天约 ${f.detail} 千卡,低于你的区间 ${range}。` },
      energy_high: { en: `The day comes to about ${f.detail} kcal, above your range of ${range}.`, zh: `这一天约 ${f.detail} 千卡,高于你的区间 ${range}。` },
      upper_limit: { en: `${NUTRIENTS[f.detail as NutrientId]?.names.en ?? f.detail} is above the tolerable upper intake level.`, zh: `${NUTRIENTS[f.detail as NutrientId]?.names.zh ?? f.detail}超过了可耐受最高摄入量。` },
      budget: { en: 'The day costs more than the budget level you chose.', zh: '这一天的花费超出了你选择的预算档位。' },
    };
    violations.push({ code: f.code, severity: 'block', ...text[f.code] });
  }
  const score = scoreParts(picks, request);
  const notices = softNotices(day, request);
  return { feasible: violations.length === 0, score, notices, explanation: explain(day, score, request, notices), violations };
}
