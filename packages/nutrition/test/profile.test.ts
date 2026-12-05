import { describe, expect, test } from 'vitest';
import {
  ADAPTIVE_POLICY,
  KCAL_PER_KG,
  adaptEnergy,
  armMean,
  bayesUpdate,
  buildBriefing,
  buildNourishPrompt,
  buildNutritionContext,
  checkRecipe,
  completeness,
  computeTargets,
  dashboard,
  effectiveConstraints,
  emptyProfile,
  entryAmounts,
  getRecipe,
  logTotals,
  newArm,
  nextQuestions,
  nourishRules,
  planDay,
  rng,
  screeningNotes,
  smoothWeights,
  thompsonOrder,
  toMealPrefs,
  toTargetInput,
  updateArm,
  type IntakeDay,
  type LogEntry,
  type NourishProfile,
  type WeightEntry,
} from '../src/index.js';

const NOW = new Date(2026, 11, 5, 9, 0);
const TODAY = { today: '2026-12-05' };
const filled = (patch: Partial<NourishProfile> = {}): NourishProfile => ({
  ...emptyProfile('SG', NOW),
  sex: 'female',
  birthYear: 1996,
  heightCm: 165,
  weightKg: 60,
  activity: 'low_active',
  screeningAnswered: true,
  goal: 'maintain',
  ...patch,
});
const targetsOf = (p: NourishProfile) => {
  const input = toTargetInput(p, NOW);
  return input ? computeTargets(input, TODAY) : null;
};

describe('the nutrition profile', () => {
  test('a new profile starts from the country of residence and assumes nothing else', () => {
    const p = emptyProfile('SG', NOW);
    expect(p).toMatchObject({ residence: 'SG', hemisphere: 'north', climate: 'tropical', eatingOut: true, foodWellness: false, culturalIdentity: '', ancestry: { asian: false, screeningConsent: false } });
    expect(p.constraints.allergens).toEqual([]);
    expect(emptyProfile('CN', NOW)).toMatchObject({ climate: 'temperate', eatingOut: false });
  });

  test('allergies and health screening are asked before anything that produces a number', () => {
    const p = emptyProfile('US', NOW);
    expect(nextQuestions(p)).toEqual(['allergies', 'screening', 'body', 'activity', 'goal', 'cuisines', 'budget']);
    expect(completeness(p)).toBe(0);
    expect(nextQuestions(filled(), ['allergies', 'goal', 'cuisines', 'budget'])).toEqual([]);
    expect(completeness(filled(), ['allergies', 'goal', 'cuisines', 'budget'])).toBe(1);
  });

  test('an optional question the person passed by is not asked again', () => {
    const skipped = { ...emptyProfile('SG', NOW), screeningAnswered: true };
    expect(nextQuestions(skipped, ['allergies'])).toEqual(['body', 'activity', 'goal', 'cuisines', 'budget']);
    expect(nextQuestions(skipped, ['allergies', 'body', 'activity'])).toEqual(['goal', 'cuisines', 'budget']);
    // the two safety questions cannot be passed by
    expect(nextQuestions(emptyProfile('SG', NOW), ['body', 'activity', 'goal', 'cuisines', 'budget'])).toEqual(['allergies', 'screening']);
  });

  test('no targets until both the body details and the screening questions are answered', () => {
    expect(toTargetInput(emptyProfile('SG', NOW), NOW)).toBeNull();
    expect(toTargetInput(filled({ screeningAnswered: false }), NOW)).toBeNull();
    expect(toTargetInput(filled({ weightKg: null }), NOW)).toBeNull();
    expect(toTargetInput(filled(), NOW)).toMatchObject({ pack: 'SG', lifeStage: 'adult', goal: 'maintain', body: { ageYears: 30, sex: 'female' } });
  });

  test('cultural identity and ancestry are separate from physiology: neither changes a single target', () => {
    const plain = targetsOf(filled());
    const withIdentity = targetsOf(filled({ culturalIdentity: 'Peranakan, third generation', ancestry: { asian: true, screeningConsent: true }, cuisines: ['peranakan', 'malay'], foodWellness: true }));
    expect(withIdentity).toEqual(plain);
    expect(Object.keys(toTargetInput(filled(), NOW)!).sort()).toEqual(['body', 'conditions', 'eatingDisorderHistory', 'goal', 'lifeStage', 'medications', 'pack']);
  });

  test('meal preferences carry cuisines and budget; food-wellness dishes are off outside ordinary adulthood', () => {
    expect(toMealPrefs(filled({ cuisines: ['malay'], budgetTier: 1, foodWellness: true }))).toMatchObject({ pack: 'SG', cuisines: ['malay'], budgetTier: 1, foodWellness: true });
    expect(toMealPrefs(filled({ foodWellness: true, lifeStage: 'pregnant' })).foodWellness).toBe(false);
  });

  test('medicinal-style dishes follow the wellness screening: not on an anticoagulant, with a care-team condition, or under 18', () => {
    expect(toMealPrefs(filled({ foodWellness: true }), NOW).foodWellness).toBe(true);
    expect(toMealPrefs(filled({ foodWellness: true, medications: ['anticoagulant'] }), NOW).foodWellness).toBe(false);
    expect(toMealPrefs(filled({ foodWellness: true, conditions: ['kidney_disease'] }), NOW).foodWellness).toBe(false);
    expect(toMealPrefs(filled({ foodWellness: true, lifeStage: 'lactating' }), NOW).foodWellness).toBe(false);
    expect(toMealPrefs(filled({ foodWellness: true, birthYear: 2010 }), NOW).foodWellness).toBe(false);
    expect(toMealPrefs(filled({ foodWellness: false }), NOW).foodWellness).toBe(false);
  });

  test('pregnancy and breastfeeding add "no alcohol" to the requirements; nothing else changes them', () => {
    const adult = filled();
    expect(effectiveConstraints(adult)).toBe(adult.constraints);
    for (const lifeStage of ['pregnant', 'lactating'] as const) {
      const p = filled({ lifeStage });
      expect(effectiveConstraints(p)).toEqual({ ...p.constraints, avoidAlcohol: true });
      expect(p.constraints.avoidAlcohol).toBe(false);
    }
    const withWine = getRecipe('chicken-mushroom-stir-fry-rice')!;
    expect(checkRecipe(withWine, effectiveConstraints(adult)).ok).toBe(true);
    const check = checkRecipe(withWine, effectiveConstraints(filled({ lifeStage: 'pregnant' })));
    expect(check.ok).toBe(false);
    expect(check.violations.map((v) => v.code)).toContain('alcohol');
    // the same dish without the cooking wine passes
    expect(checkRecipe(withWine, effectiveConstraints(filled({ lifeStage: 'pregnant' })), ['no-wine']).ok).toBe(true);
  });
});

describe('screening notes', () => {
  test('body-mass-index categories follow the country of residence, and are called screening, not diagnosis', () => {
    const sg = screeningNotes(filled({ weightKg: 65 }), NOW);
    const us = screeningNotes(filled({ weightKg: 65, residence: 'US' }), NOW);
    expect(sg).toHaveLength(1);
    expect(sg[0]?.en).toMatch(/Body mass index 23\.9/);
    expect(sg[0]?.en).toMatch(/screening measure, not a diagnosis/);
    expect(sg[0]?.en).not.toBe(us[0]?.en);
    expect(sg[0]?.severity).toBe('info');
  });

  test('the one ancestry-based note needs the US pack, self-reported ancestry and explicit consent', () => {
    const base = { weightKg: 65, residence: 'US' } as const;
    const codes = (p: NourishProfile) => screeningNotes(p, NOW).map((n) => n.code);
    expect(codes(filled({ ...base, ancestry: { asian: true, screeningConsent: true } }))).toEqual(['bmi_category', 'ada_screening_bmi']);
    expect(codes(filled({ ...base, ancestry: { asian: true, screeningConsent: false } }))).toEqual(['bmi_category']);
    expect(codes(filled({ ...base, ancestry: { asian: false, screeningConsent: true } }))).toEqual(['bmi_category']);
    expect(codes(filled({ weightKg: 65, residence: 'SG', ancestry: { asian: true, screeningConsent: true } }))).toEqual(['bmi_category']);
  });

  test('no body-size notes in pregnancy or with a history of disordered eating', () => {
    expect(screeningNotes(filled({ lifeStage: 'pregnant' }), NOW)).toEqual([]);
    expect(screeningNotes(filled({ eatingDisorderHistory: true }), NOW)).toEqual([]);
    expect(screeningNotes(emptyProfile('SG', NOW), NOW)).toEqual([]);
  });
});

describe('food log and dashboard', () => {
  const entries: LogEntry[] = [
    { id: '1', date: '2026-12-05', meal: 'breakfast', kind: 'recipe', ref: 'kaya-toast-set' },
    { id: '2', date: '2026-12-05', meal: 'lunch', kind: 'recipe', ref: 'laksa', modifications: ['less-gravy'], scale: 1 },
    { id: '3', date: '2026-12-05', meal: 'snack', kind: 'food', ref: 'banana-raw', grams: 120 },
  ];

  test('a logged dish is counted as it was ordered', () => {
    const plain = logTotals([{ ...entries[1]!, modifications: [] }]);
    const lessGravy = logTotals([entries[1]!]);
    expect(lessGravy.values.sodium_mg).toBeLessThan(plain.values.sodium_mg);
    expect(entryAmounts(entries[2]!)).toEqual([{ food: 'banana-raw', grams: 120 }]);
    expect(entryAmounts({ id: 'x', date: '2026-12-05', meal: 'lunch', kind: 'recipe', ref: 'gone' })).toEqual([]);
  });

  test('the essential view is short and the professional view shows every nutrient', () => {
    const targets = targetsOf(filled());
    const essential = dashboard(logTotals(entries), targets, 'essential');
    const professional = dashboard(logTotals(entries), targets, 'professional');
    expect(essential.length).toBeLessThan(professional.length);
    expect(essential.map((r) => r.id)).toEqual(expect.arrayContaining(['energy_kcal', 'protein_g', 'fibre_g', 'sodium_mg', 'sat_fat_g', 'added_sugars_g']));
    expect(professional.length).toBeGreaterThan(35);
    expect(professional.map((r) => r.id)).toEqual(expect.arrayContaining(['carbohydrate_g', 'fat_g', 'vitamin_b12_ug', 'selenium_ug']));
  });

  test('each row says which rule its reference comes from, and marks a borrowed one', () => {
    const rows = dashboard(logTotals(entries), targetsOf(filled()), 'professional');
    const sodium = rows.find((r) => r.id === 'sodium_mg')!;
    expect(sodium).toMatchObject({ kind: 'limit', high: 2000, rules: ['sg.hpb.sodium_mg'], fallbackFrom: null });
    const protein = rows.find((r) => r.id === 'protein_g')!;
    expect(protein.fallbackFrom).toBe('US');
    expect(protein.rules.length).toBeGreaterThan(0);
  });

  test('an unknown value is shown as unknown, never as a shortfall; an exceeded limit still shows', () => {
    const targets = targetsOf(filled());
    const day = logTotals(entries);
    const patched = { ...day, coverage: { ...day.coverage, vitamin_d_ug: 0.2, sodium_mg: 0.2 }, values: { ...day.values, vitamin_d_ug: 0, sodium_mg: 5000 } };
    const rows = dashboard(patched, targets, 'professional');
    expect(rows.find((r) => r.id === 'vitamin_d_ug')?.status).toBe('unknown');
    expect(rows.find((r) => r.id === 'sodium_mg')?.status).toBe('above');
  });

  test('with calorie numbers switched off, the dashboard has no energy row', () => {
    const rows = dashboard(logTotals(entries), targetsOf(filled({ eatingDisorderHistory: true })), 'essential');
    expect(rows.some((r) => r.id === 'energy_kcal')).toBe(false);
    expect(rows.some((r) => r.id === 'fibre_g')).toBe(true);
  });

  test('without a profile the totals are still shown, with no reference to compare against', () => {
    const rows = dashboard(logTotals(entries), null, 'essential');
    expect(rows.find((r) => r.id === 'energy_kcal')).toMatchObject({ low: null, high: null, status: 'no_reference' });
  });
});

describe('learning from the person\'s own records', () => {
  const dates = (n: number, start = new Date(2026, 10, 1)) => Array.from({ length: n }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i).toLocaleDateString('en-CA'));

  test('the weight trend smooths out day-to-day noise', () => {
    const noisy: WeightEntry[] = dates(10).map((date, i) => ({ date, kg: 70 + (i % 2 ? 0.8 : -0.8) }));
    const trend = smoothWeights(noisy);
    expect(trend).toHaveLength(10);
    const spread = (xs: WeightEntry[]) => Math.max(...xs.map((x) => x.kg)) - Math.min(...xs.map((x) => x.kg));
    expect(spread(trend)).toBeLessThan(spread(noisy));
    expect(smoothWeights([{ date: '2026-11-01', kg: Number.NaN }, { date: '2026-11-02', kg: -3 }])).toEqual([]);
  });

  test('two beliefs combine towards the more certain one', () => {
    const b = bayesUpdate({ mean: 2200, sd: 240 }, { mean: 2000, sd: 120 });
    expect(b.mean).toBeGreaterThan(2000);
    expect(b.mean).toBeLessThan(2100);
    expect(b.sd).toBeLessThan(120);
  });

  test('the energy estimate is not touched without two weeks of mostly complete records', () => {
    const prior = { mean: 2180, sd: 241 };
    const short: IntakeDay[] = dates(7).map((date) => ({ date, kcal: 2000, complete: true }));
    const few = adaptEnergy(prior, short, []);
    expect(few).toMatchObject({ status: 'not_enough_data', belief: prior, observed: null });
    expect(few.reason.en).toMatch(/at least 14 days/);

    const patchy: IntakeDay[] = dates(14).map((date, i) => ({ date, kcal: 2000, complete: i % 2 === 0 }));
    expect(adaptEnergy(prior, patchy, []).status).toBe('not_enough_data');

    const complete: IntakeDay[] = dates(14).map((date) => ({ date, kcal: 2000, complete: true }));
    expect(adaptEnergy(prior, complete, [{ date: dates(14)[0]!, kg: 60 }]).reason.en).toMatch(/weigh-ins/);
    expect(ADAPTIVE_POLICY).toEqual({ minDays: 14, minCompleteShare: 0.8, minWeighIns: 4 });
  });

  test('steady weight on a steady intake pulls the estimate towards that intake', () => {
    const prior = { mean: 2180, sd: 241 };
    const days = dates(21);
    const intake: IntakeDay[] = days.map((date) => ({ date, kcal: 1950, complete: true }));
    const weights: WeightEntry[] = days.filter((_, i) => i % 3 === 0).map((date) => ({ date, kg: 60 }));
    const result = adaptEnergy(prior, intake, weights);
    expect(result.status).toBe('updated');
    expect(result.observed?.mean).toBe(1950);
    expect(result.belief.mean).toBeGreaterThan(1950);
    expect(result.belief.mean).toBeLessThan(2180);
    expect(result.belief.sd).toBeLessThan(prior.sd);
    expect(result.daysUsed).toBe(21);
  });

  test('losing weight on the same intake means expenditure is higher than intake', () => {
    const days = dates(21);
    const intake: IntakeDay[] = days.map((date) => ({ date, kcal: 1950, complete: true }));
    const weights: WeightEntry[] = days.map((date, i) => ({ date, kg: 60 - i * 0.05 }));
    const result = adaptEnergy({ mean: 2180, sd: 241 }, intake, weights);
    expect(result.observed!.mean).toBeGreaterThan(1950);
    expect(result.observed!.mean - 1950).toBeLessThan((0.05 * KCAL_PER_KG) + 1);
  });

  test('preference learning reorders options and can never add one', () => {
    let liked = newArm('laksa');
    let disliked = newArm('lentil-soup');
    for (let i = 0; i < 12; i++) {
      liked = updateArm(liked, true);
      disliked = updateArm(disliked, false);
    }
    expect(armMean(liked)).toBeGreaterThan(0.9);
    expect(armMean(disliked)).toBeLessThan(0.1);
    const arms = [disliked, liked, newArm('dhal-rice')];
    let likedFirst = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const order = thompsonOrder(arms, rng(seed));
      expect(order.map((a) => a.id).sort()).toEqual(['dhal-rice', 'laksa', 'lentil-soup']);
      if (order[0]?.id === 'laksa') likedFirst += 1;
    }
    expect(likedFirst).toBeGreaterThan(25);
    expect(thompsonOrder([], rng(1))).toEqual([]);
  });
});

describe('the daily briefing', () => {
  const kinds = (cards: ReturnType<typeof buildBriefing>) => cards.map((c) => c.kind);

  test('without a profile: a greeting, a cited guideline message and a reflection', () => {
    const cards = buildBriefing({ now: NOW, profile: null, targets: null, plan: null, yesterday: null });
    expect(kinds(cards)).toEqual(['greeting', 'tip', 'reflection']);
    expect(cards[0]?.title.en).toBe('Good morning');
    expect(cards[1]?.source?.url).toMatch(/^https:\/\//);
  });

  test('with a profile and a plan: the meals of the day, and the guideline message of the country of residence', () => {
    const p = filled();
    const targets = targetsOf(p)!;
    const plan = planDay({ targets, constraints: p.constraints, prefs: toMealPrefs(p), seed: 3 });
    if (plan.status !== 'ok') throw new Error('expected a plan');
    const cards = buildBriefing({ now: NOW, profile: p, targets, plan: plan.day, yesterday: null });
    expect(kinds(cards)).toEqual(['greeting', 'meals', 'tip', 'reflection']);
    expect(cards[1]?.body.en).toMatch(/About \d+ kcal\./);
    expect(cards[2]?.source?.label).toBe('Health Promotion Board, HealthHub');
  });

  test('calorie numbers stay out of the briefing when they are switched off', () => {
    const p = filled({ eatingDisorderHistory: true });
    const targets = targetsOf(p)!;
    const plan = planDay({ targets, constraints: p.constraints, prefs: toMealPrefs(p), seed: 3 });
    if (plan.status !== 'ok') throw new Error('expected a plan');
    const cards = buildBriefing({ now: NOW, profile: p, targets, plan: plan.day, yesterday: null });
    for (const c of cards) expect(`${c.body.en} ${c.body.zh}`).not.toMatch(/kcal|千卡|calorie/i);
  });

  test("yesterday's own record takes the place of the general message", () => {
    const p = filled();
    const targets = targetsOf(p)!;
    const yesterday = logTotals([{ id: '1', date: '2026-12-04', meal: 'lunch', kind: 'recipe', ref: 'hainanese-chicken-rice' }]);
    const cards = buildBriefing({ now: NOW, profile: p, targets, plan: null, yesterday });
    const focus = cards.find((c) => c.kind === 'focus');
    expect(focus).toBeDefined();
    expect(focus?.body.en).toMatch(/Yesterday's log came to about/);
  });

  test('the cultural card appears only when switched on, is flagged as cultural, and adapts to the tropics', () => {
    const off = buildBriefing({ now: NOW, profile: filled(), targets: null, plan: null, yesterday: null });
    expect(off.some((c) => c.kind === 'cultural')).toBe(false);
    const on = buildBriefing({ now: NOW, profile: filled({ foodWellness: true }), targets: null, plan: null, yesterday: null });
    const cultural = on.find((c) => c.kind === 'cultural');
    expect(cultural?.cultural).toBe(true);
    expect(cultural?.title.en).toBe('Minor Snow · 小雪');
    expect(cultural?.body.en).toMatch(/tropical climate/);
    for (const c of on) if (c.kind !== 'cultural') expect(c.cultural).toBeUndefined();
  });

  test('nothing in the briefing scolds, counts streaks or invents urgency', () => {
    for (let d = 0; d < 30; d++) {
      const now = new Date(2026, 11, 1 + d, 8);
      for (const profile of [null, filled(), filled({ residence: 'US' }), filled({ residence: 'CN', foodWellness: true })]) {
        for (const c of buildBriefing({ now, profile, targets: profile ? targetsOf(profile) : null, plan: null, yesterday: null })) {
          expect(`${c.title.en} ${c.body.en}`).not.toMatch(/streak|you failed|don't break|hurry|last chance|guilt|cheat/i);
          expect(`${c.title.zh} ${c.body.zh}`).not.toMatch(/连续打卡|断签|失败了|最后机会/);
        }
      }
    }
  });
});

describe('what a nutrition conversation is told', () => {
  const p = filled({ culturalIdentity: 'Teochew', ancestry: { asian: true, screeningConsent: true }, constraints: { ...emptyProfile('SG').constraints, allergens: ['peanut'], halal: true } });

  test('the rules keep interpretation and health apart, in both languages', () => {
    expect(nourishRules('en')).toMatch(/must never determine calories, nutrient requirements, medical judgements or therapeutic diets/);
    expect(nourishRules('zh')).toMatch(/绝不能决定热量、营养素需要量、医学判断或食疗方案/);
    expect(nourishRules('en')).toMatch(/Never recommend a food that contains the person's allergens/);
    expect(nourishRules('en')).toMatch(/no streaks/);
  });

  test('the results block carries the engine numbers and the hard requirements, and nothing about identity', () => {
    const text = buildNutritionContext({ lang: 'en', profile: p, targets: targetsOf(p), plan: null, loggedToday: null });
    expect(text).toMatch(/deterministic calculation, not model output/);
    expect(text).toMatch(/allergens: peanut/);
    expect(text).toMatch(/halal \(no pork or alcohol; meat needs a certified source, which the app cannot confirm\)/);
    expect(text).toMatch(/Energy target range: 2070–2290 kcal\/day/);
    expect(text).toMatch(/Limit sodium_mg: ≤ 2000 mg\/day/);
    expect(text).not.toMatch(/Teochew|ancestry|asian|1996/i);
  });

  test('requirements are told in words, and pregnancy adds "no alcohol"', () => {
    const zh = buildNutritionContext({ lang: 'zh', profile: p, targets: targetsOf(p), plan: null, loggedToday: null });
    expect(zh).toMatch(/过敏原:花生/);
    const expecting = filled({ lifeStage: 'pregnant' });
    const text = buildNutritionContext({ lang: 'en', profile: expecting, targets: targetsOf(expecting), plan: null, loggedToday: null });
    expect(text).toMatch(/Hard requirements: no allergens reported; no alcohol/);
    expect(buildNutritionContext({ lang: 'en', profile: filled(), targets: targetsOf(filled()), plan: null, loggedToday: null })).not.toMatch(/no alcohol/);
  });

  test('withheld numbers are withheld from the model too', () => {
    const quiet = filled({ eatingDisorderHistory: true });
    const text = buildNutritionContext({ lang: 'en', profile: quiet, targets: targetsOf(quiet), plan: null, loggedToday: logTotals([{ id: '1', date: '2026-12-05', meal: 'lunch', kind: 'recipe', ref: 'laksa' }]) });
    expect(text).toMatch(/Non-restrictive mode: do not mention calorie numbers/);
    expect(text).not.toMatch(/\d+ kcal/);

    const incomplete = buildNutritionContext({ lang: 'zh', profile: emptyProfile('CN', NOW), targets: null, plan: null, loggedToday: null });
    expect(incomplete).toMatch(/不要给出个人化的数值目标/);

    const care = filled({ conditions: ['kidney_disease'] });
    expect(buildNutritionContext({ lang: 'en', profile: care, targets: targetsOf(care), plan: null, loggedToday: null })).toMatch(/give no personal targets and recommend a professional/);
  });

  test('the full prompt is the rules followed by the results', () => {
    const prompt = buildNourishPrompt({ lang: 'en', profile: p, targets: targetsOf(p), plan: null, loggedToday: null });
    expect(prompt.startsWith(nourishRules('en'))).toBe(true);
    expect(prompt).toMatch(/## Nutrition engine results/);
  });
});
