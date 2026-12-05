import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  ALLERGENS,
  FOODS,
  NUTRIENT_IDS,
  RECIPES,
  costTier,
  food as foodSchema,
  foodCuration,
  getFood,
  getRecipe,
  recipe as recipeSchema,
  recipeAmounts,
  recipeNutrients,
  requireFood,
  searchFoods,
  searchRecipes,
  similarity,
  substitutes,
  sumNutrients,
} from '../src/index.js';

const curation = JSON.parse(readFileSync(new URL('../data/food-curation.json', import.meta.url), 'utf8')) as { foods?: unknown[] } | unknown[];
const curated = (Array.isArray(curation) ? curation : curation.foods ?? []) as { id: string; fdcId: number }[];

describe('food data', () => {
  test('every food matches the schema, with a unique id', () => {
    expect(FOODS.length).toBeGreaterThanOrEqual(200);
    for (const f of FOODS) {
      const parsed = foodSchema.safeParse(f);
      expect(parsed.success, `${f.id}: ${parsed.success ? '' : parsed.error.message}`).toBe(true);
    }
    expect(new Set(FOODS.map((f) => f.id)).size).toBe(FOODS.length);
  });

  test('the generated file is the curation file plus composition: same foods, same USDA records', () => {
    expect(curated.length).toBe(FOODS.length);
    for (const c of curated) {
      expect(foodCuration.safeParse(c).success, c.id).toBe(true);
      expect(getFood(c.id)?.provenance.fdcId, c.id).toBe(c.fdcId);
    }
  });

  test('composition comes only from USDA SR Legacy, a public-domain source', () => {
    for (const f of FOODS) {
      expect(f.provenance.source).toBe('USDA FoodData Central, SR Legacy');
      expect(f.provenance.licence).toBe('CC0 1.0');
      expect(f.provenance.fdcId).toBe(f.fdcId);
      expect(f.provenance.description.length, f.id).toBeGreaterThan(3);
    }
  });

  test('a value the source does not have is null, never a made-up zero', () => {
    const nulls = FOODS.reduce((n, f) => n + NUTRIENT_IDS.filter((id) => f.per100g[id] === null).length, 0);
    expect(nulls).toBeGreaterThan(100);
    for (const f of FOODS) {
      expect(f.per100g.energy_kcal, f.id).not.toBeNull();
      for (const id of NUTRIENT_IDS) {
        const v = f.per100g[id];
        if (v !== null) expect(v, `${f.id} ${id}`).toBeGreaterThanOrEqual(0);
      }
    }
  });

  test('energy roughly agrees with the macronutrients (Atwater), which catches a wrong record or unit', () => {
    for (const f of FOODS) {
      const p = f.per100g;
      if (p.protein_g === null || p.fat_g === null || p.carbohydrate_g === null || p.energy_kcal === null) continue;
      if (f.alcohol) continue;
      const atwater = 4 * p.protein_g + 9 * p.fat_g + 4 * p.carbohydrate_g;
      // carbohydrate is "by difference" and includes fibre, which supplies little energy: allow for it
      const slack = Math.max(25, p.energy_kcal * 0.25) + 4 * (p.fibre_g ?? 0);
      expect(Math.abs(atwater - p.energy_kcal), `${f.id}: ${atwater.toFixed(0)} vs ${p.energy_kcal}`).toBeLessThanOrEqual(slack);
    }
  });

  test('allergen data is internally consistent', () => {
    for (const f of FOODS) {
      if (f.allergens.includes('wheat')) expect(f.allergens, `${f.id}: wheat implies gluten`).toContain('gluten');
      for (const a of f.mayContain ?? []) {
        expect(ALLERGENS, f.id).toContain(a);
        expect(f.allergens, `${f.id}: ${a} is listed both as contained and as possible`).not.toContain(a);
      }
      if (f.mayContain?.includes('wheat') && !f.allergens.includes('gluten')) expect(f.mayContain, `${f.id}: possible wheat implies possible gluten`).toContain('gluten');
      if (f.animalSources.includes('dairy')) expect(f.allergens, f.id).toContain('milk');
      if (f.animalSources.includes('egg')) expect(f.allergens, f.id).toContain('egg');
      if (f.animalSources.includes('fish')) expect(f.allergens, f.id).toContain('fish');
      if (f.pork || f.beef) expect(f.animalSources, f.id).toContain('meat');
    }
  });

  test('foods that vary by brand say so: the label has to be checked', () => {
    const variable = FOODS.filter((f) => f.mayContain?.length);
    expect(variable.length).toBeGreaterThanOrEqual(15);
    expect(getFood('fish-ball-surimi')?.mayContain).toEqual(expect.arrayContaining(['wheat', 'gluten', 'egg']));
    expect(getFood('bread-white')?.mayContain).toEqual(expect.arrayContaining(['soy', 'milk']));
  });

  test('every food has names in English and Chinese and at least one everyday portion', () => {
    for (const f of FOODS) {
      expect(f.names.en.length, f.id).toBeGreaterThan(1);
      expect(f.names.zh, f.id).toMatch(/[一-鿿]/);
      expect(f.portions.length, f.id).toBeGreaterThan(0);
      if (f.tags?.includes('proxy')) expect(f.note, `${f.id}: a stand-in record must say what it stands in for`).toBeTruthy();
    }
  });
});

describe('recipes', () => {
  test('every recipe matches the schema and uses only foods that exist', () => {
    expect(RECIPES.length).toBeGreaterThanOrEqual(90);
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
    for (const r of RECIPES) {
      const parsed = recipeSchema.safeParse(r);
      expect(parsed.success, `${r.id}: ${parsed.success ? '' : parsed.error.message}`).toBe(true);
      for (const i of r.ingredients) expect(getFood(i.food), `${r.id} → ${i.food}`).toBeDefined();
      for (const m of r.modifications ?? []) {
        for (const id of [...Object.keys(m.scale ?? {}), ...(m.remove ?? []), ...Object.keys(m.swap ?? {})]) expect(r.ingredients.some((i) => i.food === id), `${r.id}/${m.id} changes ${id}, which is not in the recipe`).toBe(true);
        for (const id of [...Object.values(m.swap ?? {}), ...(m.add ?? []).map((a) => a.food)]) expect(getFood(id), `${r.id}/${m.id} → ${id}`).toBeDefined();
        expect(() => recipeAmounts(r, [m.id])).not.toThrow();
      }
    }
  });

  test('each market has dishes for every meal, and Singapore has its hawker dishes and drinks', () => {
    for (const pack of ['SG', 'US', 'CN'] as const) {
      for (const meal of ['breakfast', 'lunch', 'dinner', 'snack'] as const) {
        expect(RECIPES.filter((r) => r.packs.includes(pack) && r.meals.includes(meal)).length, `${pack} ${meal}`).toBeGreaterThanOrEqual(5);
      }
    }
    expect(RECIPES.filter((r) => r.kind === 'hawker').length).toBeGreaterThanOrEqual(20);
    expect(RECIPES.filter((r) => r.kind === 'drink').length).toBeGreaterThanOrEqual(8);
    for (const id of ['hainanese-chicken-rice', 'laksa', 'char-kway-teow', 'nasi-lemak', 'kopi', 'kopi-o', 'teh-c']) expect(getRecipe(id), id).toBeDefined();
  });

  test('a serving is a plausible amount of food', () => {
    for (const r of RECIPES) {
      const kcal = recipeNutrients(r).values.energy_kcal;
      if (r.kind === 'drink') expect(kcal, r.id).toBeLessThan(400);
      else if (r.kind === 'snack' || r.meals.every((m) => m === 'snack')) expect(kcal, r.id).toBeLessThan(600);
      else {
        expect(kcal, r.id).toBeGreaterThan(30);
        expect(kcal, r.id).toBeLessThan(1300);
      }
    }
  });

  test('asking for less of something changes the numbers the way it should', () => {
    const rice = getRecipe('hainanese-chicken-rice')!;
    const lessRice = rice.modifications?.find((m) => m.id === 'less-rice');
    expect(lessRice).toBeDefined();
    expect(recipeNutrients(rice, ['less-rice']).values.energy_kcal).toBeLessThan(recipeNutrients(rice).values.energy_kcal);
    expect(recipeNutrients(rice, [], 1.5).values.energy_kcal).toBeCloseTo(recipeNutrients(rice).values.energy_kcal * 1.5, 6);
    expect(() => recipeAmounts(rice, ['no-such-change'])).toThrow(/no modification/);
  });
});

describe('totals', () => {
  test('nutrients add up by weight', () => {
    const rice = requireFood('rice-white-cooked');
    const t = sumNutrients([{ food: rice.id, grams: 200 }]);
    expect(t.values.energy_kcal).toBeCloseTo((rice.per100g.energy_kcal as number) * 2, 6);
    expect(t.grams).toBe(200);
    expect(t.coverage.energy_kcal).toBe(1);
  });

  test('an unknown value lowers coverage instead of counting as zero', () => {
    const missing = FOODS.find((f) => f.per100g.vitamin_d_ug === null && (f.per100g.energy_kcal ?? 0) > 50);
    const known = FOODS.find((f) => f.per100g.vitamin_d_ug !== null && (f.per100g.energy_kcal ?? 0) > 50);
    expect(missing && known).toBeTruthy();
    const t = sumNutrients([{ food: missing!.id, grams: 100 }, { food: known!.id, grams: 100 }]);
    expect(t.coverage.vitamin_d_ug).toBeGreaterThan(0);
    expect(t.coverage.vitamin_d_ug).toBeLessThan(1);
    expect(sumNutrients([{ food: missing!.id, grams: 100 }]).coverage.vitamin_d_ug).toBe(0);
  });

  test('only ingredients that are free sugars count towards added sugars', () => {
    expect(sumNutrients([{ food: 'banana-raw', grams: 120 }]).addedSugarsG).toBe(0);
    expect(sumNutrients([{ food: 'sugar-white', grams: 10 }]).addedSugarsG).toBeCloseTo(10, 0);
  });

  test('an unknown food id is an error, not a silent zero', () => {
    expect(() => requireFood('no-such-food')).toThrow();
    expect(() => sumNutrients([{ food: 'no-such-food', grams: 100 }])).toThrow();
  });

  test('cost tier is a weighted average between 1 and 3', () => {
    const tier = costTier(recipeAmounts(getRecipe('hainanese-chicken-rice')!));
    expect(tier).toBeGreaterThanOrEqual(1);
    expect(tier).toBeLessThanOrEqual(3);
  });
});

describe('search and substitutes', () => {
  test('foods and dishes are found in English and Chinese', () => {
    expect(searchFoods('tofu').map((f) => f.id)).toContain('tofu-firm');
    expect(searchFoods('豆腐').length).toBeGreaterThan(0);
    expect(searchRecipes('laksa')[0]?.id).toBe('laksa');
    expect(searchRecipes('鸡饭').map((r) => r.id)).toContain('hainanese-chicken-rice');
    expect(searchFoods('zzzzqqq')).toEqual([]);
  });

  test('substitutes are similar foods the person can eat, nearest first', () => {
    const subs = substitutes('rice-white-cooked', () => true);
    expect(subs.length).toBeGreaterThan(0);
    expect(subs.every((s) => s.food.id !== 'rice-white-cooked')).toBe(true);
    for (let i = 1; i < subs.filter((s) => !s.crossGroup).length; i++) expect(subs[i - 1]!.similarity).toBeGreaterThanOrEqual(subs[i]!.similarity);
    const a = requireFood('rice-white-cooked');
    expect(similarity(a, a)).toBeCloseTo(1, 6);
  });

  test('when nothing in the same group is allowed, a related group is offered and marked as such', () => {
    const noMilk = substitutes('milk-whole', (f) => !f.allergens.includes('milk') && !(f.mayContain ?? []).includes('milk'));
    expect(noMilk.length).toBeGreaterThan(0);
    for (const s of noMilk) {
      expect(s.food.allergens).not.toContain('milk');
      expect(s.crossGroup).toBe(true);
    }
    expect(substitutes('milk-whole', () => false)).toEqual([]);
  });
});
