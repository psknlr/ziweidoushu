import { describe, expect, test } from 'vitest';
import {
  CATALOGUE_HISTORY,
  EVIDENCE_LABELS,
  FOOD_MEDICINE_CATALOGUE,
  NOT_IN_CATALOGUE,
  RECIPES,
  SOLAR_TERMS,
  TRADITIONAL,
  WELLNESS_CAUTIONS,
  WELLNESS_DISCLAIMER,
  cautionsForFoods,
  computeTargets,
  currentSolarTerm,
  foodWellness,
  getFood,
  seasonalFoods,
  seasonalFrame,
  wellnessEligibility,
} from '../src/index.js';

describe('the 24 solar terms', () => {
  test('there are 24, six to a season, each named in both languages', () => {
    expect(SOLAR_TERMS).toHaveLength(24);
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) expect(SOLAR_TERMS.filter((t) => t.season === season)).toHaveLength(6);
    expect(new Set(SOLAR_TERMS.map((t) => t.zh)).size).toBe(24);
    for (const t of SOLAR_TERMS) {
      expect(t.zh).toMatch(/^[一-鿿]{2}$/);
      expect(t.en.length).toBeGreaterThan(3);
    }
  });

  test('the term in effect on a date, with when it began and what comes next', () => {
    const now = currentSolarTerm(new Date(2026, 11, 5));
    expect(now.term.zh).toBe('小雪');
    expect(now.since).toBe('2026-11-22');
    expect(now.next.term.zh).toBe('大雪');
    expect(now.next.date).toBe('2026-12-07');
  });

  test('on the day a term begins, that term is current and the next one is the following term', () => {
    const start = currentSolarTerm(new Date(2026, 11, 7));
    expect(start.term.zh).toBe('大雪');
    expect(start.since).toBe('2026-12-07');
    expect(start.next.term.zh).toBe('冬至');
  });

  test('the solstices and equinoxes fall where they should', () => {
    expect(currentSolarTerm(new Date(2026, 5, 22)).term.zh).toBe('夏至');
    expect(currentSolarTerm(new Date(2026, 11, 23)).term.zh).toBe('冬至');
    expect(currentSolarTerm(new Date(2026, 2, 21)).term.zh).toBe('春分');
    expect(currentSolarTerm(new Date(2026, 8, 24)).term.zh).toBe('秋分');
  });

  test('every day of a year maps to a term, and the terms come round in order', () => {
    const seen: string[] = [];
    for (let d = 0; d < 366; d++) {
      const name = currentSolarTerm(new Date(2027, 0, 1 + d)).term.zh;
      if (seen[seen.length - 1] !== name) seen.push(name);
    }
    expect(new Set(seen).size).toBe(24);
    expect(seen.length).toBeLessThanOrEqual(25);
  });
});

describe('adapting the calendar to where the person lives', () => {
  const date = new Date(2026, 11, 5);

  test('temperate north: the term describes the local season', () => {
    const frame = seasonalFrame(date, { hemisphere: 'north', climate: 'temperate' });
    expect(frame).toMatchObject({ relevance: 'seasonal', localSeason: 'winter' });
    expect(frame.note.en).toMatch(/does not change your nutrition targets/);
  });

  test('the tropics: the term is a cultural calendar marker only, with no local season claimed', () => {
    const frame = seasonalFrame(date, { hemisphere: 'north', climate: 'tropical' });
    expect(frame).toMatchObject({ relevance: 'calendar_only', localSeason: null });
    expect(frame.note.en).toMatch(/tropical climate/);
    expect(frame.note.zh).toMatch(/热带/);
  });

  test('southern hemisphere: the seasons are reversed', () => {
    const frame = seasonalFrame(date, { hemisphere: 'south', climate: 'temperate' });
    expect(frame).toMatchObject({ relevance: 'mirrored', localSeason: 'summer' });
    expect(frame.term.zh).toBe('小雪');
    expect(frame.note.en).toMatch(/reversed in the southern hemisphere/);
  });

  test('the calendar never reaches the nutrition targets', () => {
    const input = { pack: 'CN', body: { sex: 'male', ageYears: 40, heightCm: 175, weightKg: 72, activity: 'active' }, lifeStage: 'adult', goal: 'maintain' } as const;
    const winter = computeTargets(input, { today: '2026-12-05' });
    const summer = computeTargets(input, { today: '2027-06-22' });
    expect(summer.energy).toEqual(winter.energy);
    expect(summer.protein).toEqual(winter.protein);
    expect(summer.limits).toEqual(winter.limits);
  });
});

describe('food wellness: a separate, labelled layer', () => {
  test('every traditional description is labelled as tradition, and refers to a food that exists', () => {
    expect(TRADITIONAL.length).toBeGreaterThan(20);
    for (const t of TRADITIONAL) {
      expect(t.evidence).toBe('traditional_use');
      expect(getFood(t.foodId), t.foodId).toBeDefined();
    }
    expect(EVIDENCE_LABELS.traditional_use.explain.en).toMatch(/has not been tested as a health claim/);
    expect(EVIDENCE_LABELS.regulatory_catalogue.explain.en).toMatch(/legal status, not proof of an effect/);
  });

  test('catalogue entries cite the official notice that lists them', () => {
    expect(FOOD_MEDICINE_CATALOGUE.length).toBeGreaterThan(0);
    for (const entry of FOOD_MEDICINE_CATALOGUE) {
      expect(entry.evidence).toBe('regulatory_catalogue');
      expect(entry.listing.url).toMatch(/^https:\/\/zwfw\.nhc\.gov\.cn\//);
      expect(entry.listing.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(getFood(entry.foodId), entry.foodId).toBeDefined();
    }
    for (const step of CATALOGUE_HISTORY) expect(step.url).toMatch(/^https:\/\//);
  });

  test('ginseng is not presented as a food-and-medicine substance', () => {
    expect(NOT_IN_CATALOGUE.map((x) => x.en)).toContain('ginseng');
    expect(FOOD_MEDICINE_CATALOGUE.some((e) => e.zh.includes('人参'))).toBe(false);
  });

  test('a food gets its tradition, its catalogue status and the cautions that apply to the person', () => {
    const goji = foodWellness('goji-berries-dried', { conditions: [], medications: ['anticoagulant'], lifeStage: 'adult' });
    expect(goji.catalogue?.zh).toBe('枸杞子');
    expect(goji.cautions.length).toBeGreaterThan(0);
    for (const c of goji.cautions) expect(c.evidence).toBe('precaution');
    expect(foodWellness('rice-white-cooked').catalogue).toBeNull();
    expect(foodWellness('no-such-food')).toMatchObject({ traditional: null, catalogue: null, cautions: [] });
  });

  test('cautions refer to foods that exist and are written in both languages', () => {
    expect(WELLNESS_CAUTIONS.length).toBeGreaterThan(3);
    for (const c of WELLNESS_CAUTIONS) {
      expect(c.evidence).toBe('precaution');
      for (const id of c.foods) expect(getFood(id), `${c.id} → ${id}`).toBeDefined();
      expect(c.en.length).toBeGreaterThan(30);
      expect(c.zh).toMatch(/[一-鿿]/);
    }
    const none = cautionsForFoods(['rice-white-cooked'], { conditions: [], medications: [], lifeStage: 'adult' });
    expect(none).toEqual([]);
    const gout = cautionsForFoods(['pork-liver-cooked', 'chicken-liver-cooked'], { conditions: ['gout'], medications: [], lifeStage: 'adult' });
    expect(new Set(gout.map((c) => c.id)).size).toBe(gout.length);
    expect(gout.length).toBeGreaterThan(0);
  });

  test('medicinal-style recipes are held back in pregnancy, on anticoagulants and with conditions that need a care team', () => {
    const adult = { ageYears: 35, lifeStage: 'adult', conditions: [], medications: [] } as const;
    expect(wellnessEligibility(adult)).toMatchObject({ tradition: true, medicinalRecipes: true, notices: [] });
    expect(wellnessEligibility({ ...adult, lifeStage: 'pregnant' })).toMatchObject({ tradition: true, medicinalRecipes: false });
    expect(wellnessEligibility({ ...adult, lifeStage: 'lactating' }).medicinalRecipes).toBe(false);
    expect(wellnessEligibility({ ...adult, medications: ['anticoagulant'] }).notices.map((n) => n.code)).toEqual(['wellness_anticoagulant']);
    expect(wellnessEligibility({ ...adult, conditions: ['kidney_disease'] }).medicinalRecipes).toBe(false);
    expect(wellnessEligibility({ ...adult, ageYears: 15 })).toMatchObject({ tradition: false, medicinalRecipes: false });
    expect(wellnessEligibility({ ...adult, ageYears: null }).tradition).toBe(true);
  });

  test('seasonal foods are foods in the database, and the standing disclaimer says what the layer is not', () => {
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      const foods = seasonalFoods(season);
      expect(foods.length, season).toBeGreaterThan(2);
      for (const id of foods) expect(getFood(id), id).toBeDefined();
    }
    expect(WELLNESS_DISCLAIMER.en).toMatch(/not medical advice/);
    expect(WELLNESS_DISCLAIMER.en).toMatch(/does not diagnose, treat or prevent/);
    expect(WELLNESS_DISCLAIMER.zh).toMatch(/不是医疗建议/);
  });

  test('medicinal-style dishes are everyday foods only: no prescription herb appears as an ingredient', () => {
    const medicinal = RECIPES.filter((r) => r.kind === 'medicinal');
    expect(medicinal.length).toBeGreaterThanOrEqual(8);
    for (const r of medicinal) for (const i of r.ingredients) expect(getFood(i.food), `${r.id} → ${i.food}`).toBeDefined();
    const names = RECIPES.flatMap((r) => [r.names.en, r.names.zh ?? '']).join(' ');
    for (const herb of ['人参', '当归', '黄芪', '附子', 'ginseng', 'angelica', 'astragalus']) expect(names.toLowerCase().includes(herb), herb).toBe(false);
  });
});
