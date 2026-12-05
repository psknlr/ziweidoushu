import { describe, expect, test } from 'vitest';
import {
  ALLERGENS,
  ALLERGEN_LABELS,
  ALLERGEN_LEXICON,
  FOODS,
  NO_CONSTRAINTS,
  RECIPES,
  checkFood,
  checkRecipe,
  foodAllowed,
  getRecipe,
  halalStatus,
  requireFood,
  scanTextForAllergens,
  type DietConstraints,
} from '../src/index.js';

const having = (patch: Partial<DietConstraints>): DietConstraints => ({ ...NO_CONSTRAINTS, ...patch });

describe('allergens', () => {
  test('a food that contains an allergen is excluded for someone with that allergy', () => {
    expect(foodAllowed(requireFood('peanut-butter'), having({ allergens: ['peanut'] }))).toBe(false);
    expect(checkFood(requireFood('peanut-butter'), having({ allergens: ['peanut'] }))).toEqual([{ food: 'peanut-butter', code: 'allergen', detail: 'peanut' }]);
    expect(foodAllowed(requireFood('peanut-butter'), having({ allergens: ['milk'] }))).toBe(true);
  });

  test('a food that may contain an allergen, depending on the brand, is excluded all the same and says so', () => {
    const violations = checkFood(requireFood('fish-ball-surimi'), having({ allergens: ['egg'] }));
    expect(violations).toEqual([{ food: 'fish-ball-surimi', code: 'allergen', detail: 'egg', possible: true }]);
    expect(foodAllowed(requireFood('bread-white'), having({ allergens: ['soy'] }))).toBe(false);
  });

  test('no food that lists or may contain an allergen ever passes the check for it', () => {
    for (const allergen of ALLERGENS) {
      const c = having({ allergens: [allergen] });
      for (const f of FOODS) {
        if (f.allergens.includes(allergen) || f.mayContain?.includes(allergen)) expect(foodAllowed(f, c), `${f.id} / ${allergen}`).toBe(false);
      }
    }
  });

  test('a dish is checked ingredient by ingredient, as it would be served', () => {
    const laksa = getRecipe('laksa')!;
    const check = checkRecipe(laksa, having({ allergens: ['wheat'] }));
    expect(check.ok).toBe(false);
    expect(check.violations).toContainEqual({ food: 'fish-ball-surimi', code: 'allergen', detail: 'wheat', possible: true });
    // asking the stall to leave the egg out removes the egg, so that reason goes away
    const withEgg = checkRecipe(laksa, having({ allergens: ['egg'] }));
    const withoutEgg = checkRecipe(laksa, having({ allergens: ['egg'] }), ['no-egg']);
    expect(withEgg.violations.some((v) => v.food === 'egg-boiled')).toBe(true);
    expect(withoutEgg.violations.some((v) => v.food === 'egg-boiled')).toBe(false);
  });

  test('stall food always carries a cross-contact caution for someone with an allergy, even when the ingredients pass', () => {
    for (const r of RECIPES.filter((x) => x.kind === 'hawker' || x.kind === 'drink')) {
      const check = checkRecipe(r, having({ allergens: ['peanut'] }));
      expect(check.cautions.map((c) => c.code), r.id).toContain('allergen_cross_contact');
    }
    const home = checkRecipe(getRecipe('lentil-soup')!, having({ allergens: ['peanut'] }));
    expect(home.cautions.map((c) => c.code)).toEqual(['allergen_check_labels']);
    expect(checkRecipe(getRecipe('lentil-soup')!, NO_CONSTRAINTS).cautions).toEqual([]);
  });

  test('every allergen group has a name in both languages and words to look for', () => {
    for (const a of ALLERGENS) {
      expect(ALLERGEN_LABELS[a].en.length, a).toBeGreaterThan(2);
      expect(ALLERGEN_LABELS[a].zh, a).toMatch(/[一-鿿]/);
      expect(ALLERGEN_LEXICON[a].length, a).toBeGreaterThan(1);
    }
  });
});

describe('text scan', () => {
  test('mentions of an allergen are flagged in English and Chinese', () => {
    expect(scanTextForAllergens('Try the satay with peanut sauce.', ['peanut'])).toEqual([{ allergen: 'peanut', term: 'peanut' }]);
    expect(scanTextForAllergens('可以加一点虾米提鲜。', ['crustacean']).map((h) => h.allergen)).toEqual(['crustacean']);
    expect(scanTextForAllergens('A bowl of laksa with prawns and fish cake', ['crustacean', 'fish', 'milk']).map((h) => h.allergen)).toEqual(['crustacean', 'fish']);
  });

  test('only the allergens the person has are looked for', () => {
    expect(scanTextForAllergens('peanut butter on toast', [])).toEqual([]);
    expect(scanTextForAllergens('peanut butter on toast', ['sesame'])).toEqual([]);
  });

  test('"peanut butter" is not dairy and "soy milk" is not milk, but each is still its own allergen', () => {
    expect(scanTextForAllergens('Spread peanut butter on the apple.', ['milk'])).toEqual([]);
    expect(scanTextForAllergens('Spread peanut butter on the apple.', ['peanut']).length).toBe(1);
    expect(scanTextForAllergens('A glass of soy milk.', ['milk'])).toEqual([]);
    expect(scanTextForAllergens('A glass of soy milk.', ['soy']).length).toBe(1);
    expect(scanTextForAllergens('Soy milk, then butter on toast.', ['milk']).length).toBe(1);
    expect(scanTextForAllergens('eggplant curry', ['egg'])).toEqual([]);
    expect(scanTextForAllergens('buckwheat soba', ['wheat'])).toEqual([]);
  });

  test('plurals and compounds are flagged; a word that merely ends with the term is not', () => {
    expect(scanTextForAllergens('two eggs and some prawns', ['egg', 'crustacean']).map((h) => h.allergen)).toEqual(['egg', 'crustacean']);
    expect(scanTextForAllergens('seasoned rice', ['soy'])).toEqual([]);
    expect(scanTextForAllergens('unsoy', ['soy'])).toEqual([]);
  });

  test('finding nothing is not clearance: the scan only ever adds a flag', () => {
    // a dish name alone says nothing about its ingredients, so nothing is found and nothing may be concluded
    expect(scanTextForAllergens('Try the rojak from the corner stall.', ['peanut'])).toEqual([]);
  });
});

describe('diet patterns and exclusions', () => {
  test('vegetarian, vegan and pescatarian patterns exclude what they should', () => {
    const egg = requireFood('egg-boiled');
    const fish = requireFood('salmon-cooked');
    const chicken = requireFood('chicken-breast-cooked');
    const honey = requireFood('honey');
    expect(foodAllowed(egg, having({ pattern: 'vegetarian' }))).toBe(true);
    expect(foodAllowed(egg, having({ pattern: 'vegan' }))).toBe(false);
    expect(foodAllowed(honey, having({ pattern: 'vegan' }))).toBe(false);
    expect(foodAllowed(fish, having({ pattern: 'pescatarian' }))).toBe(true);
    expect(foodAllowed(fish, having({ pattern: 'vegetarian' }))).toBe(false);
    expect(foodAllowed(chicken, having({ pattern: 'pescatarian' }))).toBe(false);
    for (const f of FOODS) if (foodAllowed(f, having({ pattern: 'vegan' }))) expect(f.animalSources, f.id).toEqual([]);
  });

  test('pork, beef and alcohol can each be avoided, and a personal exclusion is a hard one', () => {
    expect(foodAllowed(requireFood('lard'), having({ avoidPork: true }))).toBe(false);
    expect(foodAllowed(requireFood('beef-lean-cooked'), having({ avoidBeef: true }))).toBe(false);
    expect(foodAllowed(requireFood('rice-wine'), having({ avoidAlcohol: true }))).toBe(false);
    expect(checkFood(requireFood('durian-raw'), having({ excludedFoods: ['durian-raw'] }))[0]?.code).toBe('excluded');
  });
});

describe('halal', () => {
  test('there are three states, and "certified" is not one of them', () => {
    expect(halalStatus(requireFood('lard'))).toBe('not_compatible');
    expect(halalStatus(requireFood('rice-wine'))).toBe('not_compatible');
    expect(halalStatus(requireFood('chicken-breast-cooked'))).toBe('needs_certified_source');
    expect(halalStatus(requireFood('beef-lean-cooked'))).toBe('needs_certified_source');
    expect(halalStatus(requireFood('tofu-firm'))).toBe('no_conflicting_ingredients');
    expect(halalStatus(requireFood('salmon-cooked'))).toBe('no_conflicting_ingredients');
    const states = new Set(FOODS.map(halalStatus));
    expect([...states].sort()).toEqual(['needs_certified_source', 'no_conflicting_ingredients', 'not_compatible']);
  });

  test('a dish cooked in lard is not compatible, however little pork is visible', () => {
    const check = checkRecipe(getRecipe('char-kway-teow')!, having({ halal: true }));
    expect(check.ok).toBe(false);
    expect(check.halal).toBe('not_compatible');
    expect(check.violations.some((v) => v.code === 'pork' && v.food === 'lard')).toBe(true);
    expect(check.cautions).toEqual([]);
  });

  test('"no pork" never becomes "halal": meat needs a certified source the app cannot confirm', () => {
    const check = checkRecipe(getRecipe('hainanese-chicken-rice')!, having({ halal: true }));
    expect(check.ok).toBe(true);
    expect(check.halal).toBe('needs_certified_source');
    expect(check.cautions.map((c) => c.code)).toEqual(['halal_source']);
    expect(check.cautions[0]?.en).toMatch(/cannot confirm certification/);
  });

  test('a dish with no meat is described as an ingredient check, not as certification', () => {
    const check = checkRecipe(getRecipe('thali-vegetarian')!, having({ halal: true }));
    expect(check.halal).toBe('no_conflicting_ingredients');
    expect(check.cautions[0]?.code).toBe('halal_ingredients_only');
    expect(check.cautions[0]?.en).toMatch(/not halal certification/);
  });

  test('no wording anywhere in a halal result claims the dish is halal or certified', () => {
    for (const r of RECIPES) {
      const check = checkRecipe(r, having({ halal: true }));
      for (const c of check.cautions) {
        expect(c.en).not.toMatch(/\bis halal\b|halal-certified dish|certified halal/i);
        expect(c.zh).not.toMatch(/已认证|是清真的|清真认证的菜/);
      }
      if (check.halal === 'not_compatible') expect(check.ok, r.id).toBe(false);
    }
  });

  test('halal is only assessed when the person asks for it', () => {
    expect(checkRecipe(getRecipe('char-kway-teow')!, NO_CONSTRAINTS)).toMatchObject({ ok: true, halal: null, violations: [] });
  });
});
