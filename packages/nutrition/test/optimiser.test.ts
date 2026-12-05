import { describe, expect, test } from 'vitest';
import {
  ALLERGENS,
  BUDGET_CEILING,
  NO_CONSTRAINTS,
  PORTION_SCALES,
  RECIPES,
  WEIGHTS,
  alternativesFor,
  checkFood,
  computeTargets,
  getRecipe,
  planDay,
  planWeek,
  replaceMeal,
  requireFood,
  restoreDay,
  reviewDay,
  rng,
  storeDay,
  type DietConstraints,
  type MealPrefs,
  type PlanOk,
  type PlanRequest,
  type TargetInput,
} from '../src/index.js';

const TODAY = { today: '2026-12-05' };
const person: TargetInput = { pack: 'SG', body: { sex: 'female', ageYears: 30, heightCm: 165, weightKg: 60, activity: 'low_active' }, lifeStage: 'adult', goal: 'maintain' };
const prefs: MealPrefs = { pack: 'SG', cuisines: [], snacks: 1, budgetTier: 2, eatingOut: true, foodWellness: false };
const request = (patch: { constraints?: Partial<DietConstraints>; prefs?: Partial<MealPrefs>; input?: Partial<TargetInput>; seed?: number; history?: string[] } = {}): PlanRequest => ({
  targets: computeTargets({ ...person, ...patch.input }, TODAY),
  constraints: { ...NO_CONSTRAINTS, ...patch.constraints },
  prefs: { ...prefs, ...patch.prefs },
  seed: patch.seed ?? 7,
  ...(patch.history ? { history: patch.history } : {}),
});
const ok = (r: ReturnType<typeof planDay>): PlanOk => {
  if (r.status !== 'ok') throw new Error(`expected a plan, got: ${r.reasons.map((n) => n.en).join(' | ')}`);
  return r;
};
const foodsOf = (plan: PlanOk) => plan.day.meals.flatMap((m) => m.amounts.map((a) => requireFood(a.food)));

describe('objective weights', () => {
  test('the seven objectives are weighted 30/20/15/15/10/5/5 and add up to 100', () => {
    const { repetition, ...objectives } = WEIGHTS;
    expect(objectives).toEqual({ nutrition: 30, evidence: 20, preference: 15, cultural: 15, affordability: 10, diversity: 5, seasonality: 5 });
    expect(Object.values(objectives).reduce((a, b) => a + b, 0)).toBe(100);
    expect(repetition).toBeGreaterThan(0);
  });
});

describe('planning a day', () => {
  test('a plan lands inside the energy range and covers each meal', () => {
    const req = request();
    const plan = ok(planDay(req));
    expect(plan.day.meals.map((m) => m.slot)).toEqual(['breakfast', 'lunch', 'dinner', 'snack']);
    expect(plan.day.totals.values.energy_kcal).toBeGreaterThanOrEqual(req.targets.energy!.low);
    expect(plan.day.totals.values.energy_kcal).toBeLessThanOrEqual(req.targets.energy!.high);
    expect(new Set(plan.day.meals.map((m) => m.recipe.id)).size).toBe(plan.day.meals.length);
    for (const m of plan.day.meals) expect(PORTION_SCALES).toContain(m.scale);
    expect(plan.score.total).toBeGreaterThan(40);
    expect(plan.score.total).toBeLessThanOrEqual(100);
    for (const part of Object.values(plan.score.parts)) {
      expect(part).toBeGreaterThanOrEqual(0);
      expect(part).toBeLessThanOrEqual(1);
    }
  });

  test('the same request always gives the same plan; a different seed may give another', () => {
    const a = ok(planDay(request()));
    const b = ok(planDay(request()));
    expect(storeDay(a.day)).toEqual(storeDay(b.day));
    expect(a.score.total).toBe(b.score.total);
    const random = rng(42);
    const first = [random(), random(), random()];
    const again = rng(42);
    expect([again(), again(), again()]).toEqual(first);
    for (const x of first) expect(x >= 0 && x < 1).toBe(true);
  });

  test('every plan explains itself with the same five questions, in both languages', () => {
    const plan = ok(planDay(request({ constraints: { allergens: ['peanut'] }, prefs: { cuisines: ['malay'] } })));
    expect(plan.explanation.map((q) => q.question.en)).toEqual(['What is recommended?', 'Why does it suit you?', 'What is it based on?', 'What is uncertain?', 'What can you change?']);
    for (const q of plan.explanation) {
      expect(q.answer.en.length).toBeGreaterThan(20);
      expect(q.answer.zh).toMatch(/[一-鿿]/);
    }
    expect(plan.explanation[1]?.answer.en).toMatch(/none of your allergens \(peanut\)/);
    expect(plan.explanation[2]?.answer.en).toMatch(/Cultural or astrological content played no part in the numbers/);
    expect(plan.explanation[3]?.answer.en).toMatch(/estimates/);
  });

  test('a plan lists the policy rules behind its checks', () => {
    const plan = ok(planDay(request()));
    expect(plan.rules.length).toBeGreaterThan(10);
    expect(plan.rules).toContain('sg.hpb.sodium_mg');
  });

  test('going over a guideline limit is said out loud, not hidden', () => {
    const req = request();
    const plan = ok(planDay(req));
    const sodium = req.targets.limits.find((l) => l.quantity === 'sodium_mg')!;
    const flagged = plan.notices.some((n) => n.code === 'limit_sodium_mg');
    expect(flagged).toBe(plan.day.totals.values.sodium_mg > sodium.max);
  });
});

describe('hard constraints', () => {
  const cases: [string, Partial<DietConstraints>][] = [
    ['a peanut and shellfish allergy', { allergens: ['peanut', 'crustacean', 'mollusc'] }],
    ['a milk and egg allergy', { allergens: ['milk', 'egg'] }],
    ['a wheat allergy', { allergens: ['wheat', 'gluten'] }],
    ['a vegan diet', { pattern: 'vegan' }],
    ['a vegetarian diet with no alcohol', { pattern: 'vegetarian', avoidAlcohol: true }],
    ['keeping halal', { halal: true }],
    ['no pork and no beef', { avoidPork: true, avoidBeef: true }],
  ];

  test.each(cases)('%s: no ingredient of any planned meal breaks it', (_name, constraints) => {
    const req = request({ constraints });
    for (const seed of [1, 2, 3]) {
      const result = planDay({ ...req, seed });
      if (result.status === 'infeasible') {
        expect(result.reasons.length).toBeGreaterThan(0);
        continue;
      }
      for (const food of foodsOf(result)) expect(checkFood(food, req.constraints), `${food.id}`).toEqual([]);
    }
  });

  test('a food the person excluded never appears, and a disliked one is only a preference', () => {
    const plan = ok(planDay(request({ constraints: { excludedFoods: ['rice-white-cooked', 'egg-boiled'] } })));
    const ids = foodsOf(plan).map((f) => f.id);
    expect(ids).not.toContain('rice-white-cooked');
    expect(ids).not.toContain('egg-boiled');
  });

  test('the budget level is a ceiling on the cost of the day', () => {
    for (const budgetTier of [1, 2, 3] as const) {
      const result = planDay(request({ prefs: { budgetTier } }));
      if (result.status === 'ok') expect(result.day.costTier).toBeLessThanOrEqual(BUDGET_CEILING[budgetTier] + 1e-9);
      else expect(result.reasons.length).toBeGreaterThan(0);
    }
  });

  test('eating-out and food-wellness dishes appear only when asked for', () => {
    for (const seed of [1, 2, 3, 4]) {
      const home = planDay(request({ prefs: { eatingOut: false, foodWellness: false }, seed }));
      if (home.status === 'ok') for (const m of home.day.meals) expect(['home', 'snack'], m.recipe.id).toContain(m.recipe.kind);
    }
  });

  test('when the requirements leave no dish for a meal, the engine says which requirement removed them', () => {
    const everyBreakfastFood = [...new Set(RECIPES.filter((r) => r.meals.includes('breakfast')).flatMap((r) => r.ingredients.map((i) => i.food)))];
    const result = planDay(request({ constraints: { allergens: ['peanut'], excludedFoods: everyBreakfastFood } }));
    expect(result.status).toBe('infeasible');
    if (result.status !== 'infeasible') return;
    const breakfast = result.reasons.find((r) => r.code === 'no_candidates_breakfast');
    expect(breakfast?.severity).toBe('block');
    expect(breakfast?.en).toMatch(/No breakfast in the database satisfies all your requirements/);
    expect(breakfast?.en).toMatch(/excluded \(\d+\)/);
    expect(breakfast?.zh).toMatch(/早餐/);
    const codes = result.relaxations.map((r) => r.code);
    expect(codes).toContain('review_exclusions');
    expect(codes).toContain('keep_safety');
    expect(result).not.toHaveProperty('day');
  });

  test('when the energy range cannot be reached, the engine offers choices and relaxes nothing itself', () => {
    const result = planDay(request({ input: { body: { sex: 'male', ageYears: 25, heightCm: 195, weightKg: 110, activity: 'very_active' }, goal: 'gain_muscle' }, prefs: { snacks: 0, eatingOut: false } }));
    expect(result.status).toBe('infeasible');
    if (result.status !== 'infeasible') return;
    expect(result.reasons.map((r) => r.code)).toEqual(['energy_unreachable_low']);
    expect(result.reasons[0]?.en).toMatch(/reach at most about [\d,]+ kcal, below your range of \d+–\d+/);
    expect(result.relaxations.map((r) => r.code)).toEqual(['add_snack', 'allow_eating_out', 'keep_safety']);
    expect(result.relaxations.at(-1)?.en).toBe('Allergen and diet requirements are never relaxed automatically.');
    for (const r of result.relaxations) expect(r.zh).toMatch(/[\u4e00-\u9fff]/);
  });

  test('a long list of allergies narrows the choice but is still honoured in full', () => {
    const constraints = { allergens: [...ALLERGENS], pattern: 'vegan' as const };
    const result = planDay(request({ constraints, prefs: { eatingOut: false } }));
    if (result.status === 'ok') for (const food of foodsOf(result)) expect(food.allergens.concat(food.mayContain ?? []), food.id).toEqual([]);
    else expect(result.reasons.length).toBeGreaterThan(0);
  });
});

describe('screening modes', () => {
  test('with calorie numbers switched off, the plan is built without an energy target and never mentions one', () => {
    const req = request({ input: { eatingDisorderHistory: true } });
    expect(req.targets.energy).toBeNull();
    const plan = ok(planDay(req));
    for (const m of plan.day.meals) expect(m.scale).toBe(1);
    expect(plan.explanation[1]?.answer.en).not.toMatch(/Energy is inside your range/);
    // not in any answer, in either language
    for (const qa of plan.explanation) {
      expect(qa.answer.en, qa.question.en).not.toMatch(/kcal|calorie|energy range/i);
      expect(qa.answer.zh, qa.question.zh).not.toMatch(/千卡|能量区间/);
    }
    expect(plan.explanation[0]?.answer.en).toMatch(/g protein/);
  });

  test('in pregnancy the plan carries no energy number either', () => {
    const plan = ok(planDay(request({ input: { lifeStage: 'pregnant' }, constraints: { avoidAlcohol: true } })));
    for (const qa of plan.explanation) expect(qa.answer.en).not.toMatch(/kcal/);
    expect(plan.explanation[1]?.answer.en).toMatch(/no alcohol/);
    expect(foodsOf(plan).some((f) => f.alcohol)).toBe(false);
  });
});

describe('the words of a plan', () => {
  test('requirements are named in words, in both languages', () => {
    const plan = ok(planDay(request({ constraints: { allergens: ['peanut', 'tree_nut'], pattern: 'vegetarian' } })));
    const why = plan.explanation[1]!.answer;
    expect(why.en).toMatch(/none of your allergens \(peanut, tree nuts?\); vegetarian throughout/);
    expect(why.zh).toMatch(/不含你的过敏原\(花生、[^)]*\);全天符合蛋奶素/);
    expect(why.zh).not.toMatch(/peanut|tree_nut|vegetarian/);
  });

  test('a guideline level that is exceeded is reported with the quantity in words and its unit once', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const plan = planDay(request({ seed }));
      if (plan.status !== 'ok') continue;
      const notice = plan.notices.find((n) => n.code === 'limit_sodium_mg');
      if (!notice) continue;
      expect(notice.en).toMatch(/^Estimated sodium for this day is about \d+ mg, above the guideline level of \d+ mg\.$/);
      expect(notice.zh).toMatch(/^这一天估算的钠约为 \d+ mg,高于指南水平 \d+ mg。$/);
      return;
    }
    throw new Error('no plan in 40 seeds went over the sodium level: pick a different way to exercise the notice');
  });

  test('missing source values are named by nutrient, never by internal id', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const plan = planDay(request({ seed }));
      if (plan.status !== 'ok') continue;
      for (const lang of ['en', 'zh'] as const) expect(plan.explanation[3]!.answer[lang]).not.toMatch(/[a-z]+_(?:ug|mg|g|kcal)\b/);
    }
  });
});

describe('changing a plan by hand', () => {
  test('alternatives keep the whole day inside every hard constraint', () => {
    const req = request({ constraints: { allergens: ['peanut'] } });
    const plan = ok(planDay(req));
    const options = alternativesFor(req, plan.day, 1);
    expect(options.length).toBeGreaterThan(0);
    for (let i = 1; i < options.length; i++) expect(options[i - 1]!.score).toBeGreaterThanOrEqual(options[i]!.score);
    for (const option of options) {
      expect(plan.day.meals.some((m) => m.recipe.id === option.recipe.id)).toBe(false);
      const changed = replaceMeal(plan.day, 1, option.recipe, option.scale);
      expect(reviewDay(req, changed).feasible, option.recipe.id).toBe(true);
    }
    expect(alternativesFor(req, plan.day, 99)).toEqual([]);
  });

  test('a hand-made change that breaks a requirement is reported, never silently accepted', () => {
    const req = request({ constraints: { halal: true } });
    const plan = ok(planDay(req));
    const changed = replaceMeal(plan.day, 1, getRecipe('char-kway-teow')!, 1);
    const review = reviewDay(req, changed);
    expect(review.feasible).toBe(false);
    expect(review.violations.some((v) => v.code === 'constraint:char-kway-teow:lard:pork')).toBe(true);
    for (const v of review.violations) {
      expect(v.severity).toBe('block');
      expect(v.en.length).toBeGreaterThan(15);
    }
  });

  test('a day pushed outside the energy range is reported in plain words', () => {
    const req = request();
    const plan = ok(planDay(req));
    const big = { ...plan.day, meals: plan.day.meals.map((m) => ({ ...m, scale: 1.5 })) };
    const review = reviewDay(req, restoreDay(storeDay(big))!);
    expect(review.feasible).toBe(false);
    const energy = review.violations.find((v) => v.code === 'energy_high');
    expect(energy?.en).toMatch(/above your range of \d+–\d+/);
    expect(energy?.zh).toMatch(/高于你的区间/);
  });

  test('a stored day comes back identical, and a day with a dish that no longer exists is dropped', () => {
    const plan = ok(planDay(request()));
    const stored = storeDay(plan.day);
    const restored = restoreDay(stored);
    expect(restored?.totals.values.energy_kcal).toBeCloseTo(plan.day.totals.values.energy_kcal, 6);
    expect(storeDay(restored!)).toEqual(stored);
    expect(restoreDay([{ slot: 'lunch', recipe: 'no-such-dish', scale: 1 }])).toBeNull();
    expect(restoreDay([])).toBeNull();
    expect(restoreDay([{ slot: 'lunch', recipe: 'laksa', scale: Number.NaN }])?.meals[0]?.scale).toBe(1);
  });
});

describe('planning a week', () => {
  test('seven days, each inside the range, with variety across the week', () => {
    const req = request();
    const week = planWeek(req);
    expect(week).toHaveLength(7);
    const days = week.map(ok);
    for (const d of days) {
      expect(d.day.totals.values.energy_kcal).toBeGreaterThanOrEqual(req.targets.energy!.low);
      expect(d.day.totals.values.energy_kcal).toBeLessThanOrEqual(req.targets.energy!.high);
    }
    const dinners = days.map((d) => d.day.meals.find((m) => m.slot === 'dinner')!.recipe.id);
    expect(new Set(dinners).size).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < days.length; i++) {
      const yesterday = new Set(days[i - 1]!.day.meals.filter((m) => m.slot !== 'snack').map((m) => m.recipe.id));
      const repeats = days[i]!.day.meals.filter((m) => m.slot !== 'snack' && yesterday.has(m.recipe.id)).length;
      expect(repeats, `day ${i + 1} repeats yesterday`).toBeLessThanOrEqual(1);
    }
  });
});
