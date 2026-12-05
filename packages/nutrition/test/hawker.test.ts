import { describe, expect, test } from 'vitest';
import {
  NUTRI_GRADE_MEANING,
  NUTRI_GRADE_SOURCE,
  NUTRI_GRADE_THRESHOLDS,
  drinkGradeEstimate,
  getRecipe,
  hawkerDishes,
  hawkerDrinks,
  nutriGrade,
  orderingTips,
  parseDrinkOrder,
  recipeNutrients,
} from '../src/index.js';

describe('kopi and teh orders', () => {
  test('"kopi o kosong" is black coffee with no sugar', () => {
    const order = parseDrinkOrder('kopi o kosong');
    expect(order).toMatchObject({ base: 'kopi', milk: 'none', sugar: 'none', strength: 'normal', iced: false, recipeId: 'kopi-o', modifications: ['kosong'], unknown: [] });
    expect(order?.meaning.en).toBe('Coffee without milk, no added sugar.');
    expect(order?.meaning.zh).toBe('咖啡不加奶,不加糖。');
  });

  test('"teh c siew dai peng" is iced tea with evaporated milk, less sweet', () => {
    const order = parseDrinkOrder('Teh C siew dai peng');
    expect(order).toMatchObject({ base: 'teh', milk: 'evaporated', sugar: 'less', iced: true, recipeId: 'teh-c', modifications: ['siew-dai'], unknown: [] });
  });

  test('plain kopi comes with sweetened condensed milk', () => {
    expect(parseDrinkOrder('kopi')).toMatchObject({ milk: 'condensed', sugar: 'normal', recipeId: 'kopi', modifications: [] });
    expect(parseDrinkOrder('kopi')?.meaning.en).toMatch(/condensed milk/);
  });

  test('strength, spelling variants and hyphens are understood', () => {
    expect(parseDrinkOrder('kopi gao')).toMatchObject({ strength: 'strong', modifications: ['gao'] });
    expect(parseDrinkOrder('kopi-o siu dai')).toMatchObject({ milk: 'none', sugar: 'less', recipeId: 'kopi-o', modifications: ['siew-dai'] });
    expect(parseDrinkOrder('teh o po')).toMatchObject({ strength: 'weak', recipeId: 'teh-o' });
    expect(parseDrinkOrder('coffee o kosong')).toMatchObject({ base: 'kopi', recipeId: 'kopi-o' });
  });

  test('words it does not know are reported, not guessed at', () => {
    expect(parseDrinkOrder('kopi o kosong wobble')?.unknown).toEqual(['wobble']);
    expect(parseDrinkOrder('milo dinosaur')).toBeNull();
    expect(parseDrinkOrder('')).toBeNull();
  });

  test('every order maps to a drink that exists, with modifications that drink offers', () => {
    for (const base of ['kopi', 'teh']) {
      for (const milk of ['', ' o', ' c']) {
        for (const sugar of ['', ' kosong', ' siew dai']) {
          for (const strength of ['', ' gao']) {
            const order = parseDrinkOrder(`${base}${milk}${sugar}${strength}`);
            const recipe = getRecipe(order!.recipeId);
            expect(recipe, order!.recipeId).toBeDefined();
            for (const m of order!.modifications) expect(recipe!.modifications?.some((x) => x.id === m), `${order!.recipeId}/${m}`).toBe(true);
            expect(() => recipeNutrients(recipe!, order!.modifications)).not.toThrow();
          }
        }
      }
    }
  });
});

describe('what a small change saves', () => {
  test('"kosong" removes the added sugar and "siew dai" removes part of it', () => {
    const kopiO = getRecipe('kopi-o')!;
    const normal = recipeNutrients(kopiO);
    const less = recipeNutrients(kopiO, ['siew-dai']);
    const none = recipeNutrients(kopiO, ['kosong']);
    expect(normal.addedSugarsG).toBeGreaterThan(5);
    expect(less.addedSugarsG).toBeLessThan(normal.addedSugarsG);
    expect(less.addedSugarsG).toBeGreaterThan(0);
    expect(none.addedSugarsG).toBe(0);
    expect(none.values.energy_kcal).toBeLessThan(15);
  });

  test('tips are ordered by what they save, and every hawker dish has at least one', () => {
    for (const dish of hawkerDishes()) {
      const tips = orderingTips(dish);
      expect(tips.length, dish.id).toBeGreaterThan(0);
      for (let i = 1; i < tips.length; i++) {
        const key = (t: (typeof tips)[number]) => t.delta.energy_kcal + t.delta.sodium_mg / 10;
        expect(key(tips[i - 1]!)).toBeLessThanOrEqual(key(tips[i]!));
      }
    }
    const rice = orderingTips(getRecipe('hainanese-chicken-rice')!).find((t) => t.modification === 'less-rice');
    expect(rice?.delta.energy_kcal).toBeLessThan(0);
    const gravy = orderingTips(getRecipe('laksa')!).find((t) => t.modification === 'less-gravy');
    expect(gravy?.delta.sodium_mg).toBeLessThan(0);
    expect(gravy?.delta.sat_fat_g).toBeLessThan(0);
  });

  test('there are hawker dishes and drinks to choose from', () => {
    expect(hawkerDishes().length).toBeGreaterThanOrEqual(20);
    expect(hawkerDrinks().map((d) => d.id)).toEqual(expect.arrayContaining(['kopi', 'kopi-o', 'kopi-c', 'teh', 'teh-o', 'teh-c']));
  });
});

describe('Nutri-Grade', () => {
  test('thresholds per 100 ml, with inclusive upper bounds', () => {
    expect(NUTRI_GRADE_THRESHOLDS).toEqual({ sugarG: [1, 5, 10], satFatG: [0.7, 1.2, 2.8] });
    expect(nutriGrade({ sugarG: 1, satFatG: 0.7 }).grade).toBe('A');
    expect(nutriGrade({ sugarG: 1.1, satFatG: 0 }).grade).toBe('B');
    expect(nutriGrade({ sugarG: 5, satFatG: 0 }).grade).toBe('B');
    expect(nutriGrade({ sugarG: 5.1, satFatG: 0 }).grade).toBe('C');
    expect(nutriGrade({ sugarG: 10, satFatG: 0 }).grade).toBe('C');
    expect(nutriGrade({ sugarG: 10.1, satFatG: 0 }).grade).toBe('D');
    expect(nutriGrade({ sugarG: 0, satFatG: 1.2 }).grade).toBe('B');
    expect(nutriGrade({ sugarG: 0, satFatG: 2.9 }).grade).toBe('D');
  });

  test('the poorer of sugar and saturated fat decides', () => {
    expect(nutriGrade({ sugarG: 0.5, satFatG: 2 })).toMatchObject({ grade: 'C', sugarGrade: 'A', satFatGrade: 'C', decidedBy: 'sat_fat' });
    expect(nutriGrade({ sugarG: 8, satFatG: 0.2 })).toMatchObject({ grade: 'C', decidedBy: 'sugar' });
    expect(nutriGrade({ sugarG: 3, satFatG: 1 })).toMatchObject({ grade: 'B', decidedBy: 'both' });
  });

  test('a sweetener turns an A into a B and changes nothing else', () => {
    expect(nutriGrade({ sugarG: 0, satFatG: 0 }, true)).toMatchObject({ grade: 'B', decidedBy: 'sweetener' });
    expect(nutriGrade({ sugarG: 8, satFatG: 0 }, true).grade).toBe('C');
  });

  test('a drink is graded as ordered, and the result is labelled an estimate', () => {
    const kopi = getRecipe('kopi')!;
    const kopiO = getRecipe('kopi-o')!;
    expect(drinkGradeEstimate(kopi)?.grade).toBe('C');
    expect(drinkGradeEstimate(kopi, ['siew-dai'])?.grade).toBe('B');
    expect(drinkGradeEstimate(kopiO, ['kosong'])?.grade).toBe('A');
    const estimate = drinkGradeEstimate(kopi)!;
    expect(estimate.caveat.en).toMatch(/Estimated from a standard recipe, not the official mark/);
    expect(estimate.sugarGPer100ml).toBeGreaterThan(5);
  });

  test('the source of the thresholds and the meaning of each grade are stated', () => {
    expect(NUTRI_GRADE_SOURCE.url).toMatch(/^https:\/\/sso\.agc\.gov\.sg\//);
    for (const g of ['A', 'B', 'C', 'D'] as const) expect(NUTRI_GRADE_MEANING[g].en.length).toBeGreaterThan(20);
    expect(NUTRI_GRADE_MEANING.D.en).toMatch(/advertising is prohibited/);
  });
});
