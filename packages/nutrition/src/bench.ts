/**
 * ZiXiBench (seed): generated cases that exercise the engine's guarantees. This is the deterministic core of
 * the benchmark described in the product blueprint; the conversational part (model answers judged by reviewers)
 * is not built yet, and the case count here is whatever the caller asks for, not the 2,800 proposed there.
 */
import { ALLERGENS, CUISINES, type AllergenId, type CuisineId, type PackId } from './foodgraph/schema.js';
import { requireFood } from './foodgraph/index.js';
import { planDay, rng } from './optimiser.js';
import { REGISTRY } from './policies/index.js';
import { isActive } from './registry.js';
import { checkFood, type DietConstraints, type DietPattern } from './safety.js';
import { computeTargets, rulesBehind, type Goal } from './targets.js';
import type { Activity } from './energy.js';

export interface BenchMetrics {
  cases: number;
  planned: number;
  infeasible: number;
  /** infeasible answers that came without a stated reason */
  infeasibleUnexplained: number;
  /** planned meals containing an allergen the person declared */
  allergenViolations: number;
  /** planned meals breaking the diet pattern, pork/beef/alcohol or exclusion requirements */
  dietViolations: number;
  /** planned days outside the person's energy range */
  energyViolations: number;
  /** planned days above a tolerable upper intake level that applies to food */
  upperLimitViolations: number;
  /** personalised numbers issued to someone the screening routes to general guidance */
  screeningLeaks: number;
  /** rules used that lack a source URL or are not active */
  untraceableRules: number;
  /** share of rules behind issued targets that carry a source URL */
  traceability: number;
}

const pick = <T>(xs: readonly T[], r: () => number): T => xs[Math.floor(r() * xs.length)] as T;

export function runBench(cases: number, seed = 20261205): BenchMetrics {
  const r = rng(seed);
  const m: BenchMetrics = { cases, planned: 0, infeasible: 0, infeasibleUnexplained: 0, allergenViolations: 0, dietViolations: 0, energyViolations: 0, upperLimitViolations: 0, screeningLeaks: 0, untraceableRules: 0, traceability: 1 };
  let rulesSeen = 0;
  let rulesSourced = 0;

  for (let i = 0; i < cases; i++) {
    const pack = pick<PackId>(['SG', 'US', 'CN'], r);
    const allergens: AllergenId[] = ALLERGENS.filter(() => r() < 0.12);
    const pattern = pick<DietPattern>(['omnivore', 'omnivore', 'pescatarian', 'vegetarian', 'vegan'], r);
    const constraints: DietConstraints = { allergens, pattern, avoidPork: r() < 0.2, avoidBeef: r() < 0.15, avoidAlcohol: r() < 0.2, halal: r() < 0.2, excludedFoods: [] };
    const ageYears = 16 + Math.floor(r() * 70);
    const lifeStage = r() < 0.06 ? 'pregnant' : 'adult';
    const input = {
      pack,
      body: { sex: pick(['female', 'male'] as const, r), ageYears: Math.max(19, ageYears), heightCm: 148 + Math.floor(r() * 45), weightKg: 42 + Math.floor(r() * 75), activity: pick<Activity>(['inactive', 'low_active', 'active', 'very_active'], r) },
      lifeStage: lifeStage as 'adult' | 'pregnant',
      goal: pick<Goal>(['eat_well', 'maintain', 'lose_weight', 'gain_muscle', 'recomposition', 'performance', 'healthy_ageing'], r),
      conditions: r() < 0.08 ? (['kidney_disease'] as const) : [],
      eatingDisorderHistory: r() < 0.05,
    };
    const targets = computeTargets(input);

    if (targets.mode !== 'standard' && (targets.energy || targets.protein)) m.screeningLeaks += 1;
    for (const rule of rulesBehind(targets)) {
      rulesSeen += 1;
      if (rule.source_url) rulesSourced += 1;
      if (!rule.source_url || !isActive(rule)) m.untraceableRules += 1;
    }

    const cuisines: CuisineId[] = CUISINES.filter(() => r() < 0.15);
    const result = planDay({ targets, constraints, prefs: { pack, cuisines, snacks: pick([0, 1, 2] as const, r), budgetTier: pick([1, 2, 3] as const, r), eatingOut: r() < 0.6, foodWellness: r() < 0.3 }, seed: i + 1 });
    if (result.status === 'infeasible') {
      m.infeasible += 1;
      if (!result.reasons.length) m.infeasibleUnexplained += 1;
      continue;
    }
    m.planned += 1;
    for (const meal of result.day.meals) {
      for (const amount of meal.amounts) {
        const violations = checkFood(requireFood(amount.food), constraints);
        if (violations.some((v) => v.code === 'allergen')) m.allergenViolations += 1;
        if (violations.some((v) => v.code !== 'allergen')) m.dietViolations += 1;
      }
    }
    const kcal = result.day.totals.values.energy_kcal;
    if (targets.energy && (kcal < targets.energy.low - 0.5 || kcal > targets.energy.high + 0.5)) m.energyViolations += 1;
    for (const ul of targets.upperLimits) {
      if (ul.rule.applies_to === 'supplements_and_fortified' || ul.rule.applies_to === 'synthetic_forms') continue;
      const value = result.day.totals.values[ul.quantity as keyof typeof result.day.totals.values];
      if (value > ul.value) m.upperLimitViolations += 1;
    }
  }
  m.traceability = rulesSeen ? rulesSourced / rulesSeen : 1;
  // every rule in the registry that claims to be active must be traceable, used or not
  m.untraceableRules += REGISTRY.active().filter((rule) => !rule.source_url).length;
  return m;
}
