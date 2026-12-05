/**
 * ZiXi Hawker (Singapore): reading a drink order the way it is said at the stall, and working out which small
 * changes to a dish make the biggest difference. Everything is computed from the recipe estimates in the
 * FoodGraph; none of it is official composition data.
 */
import { RECIPES, getRecipe, recipeNutrients, type NutrientTotals } from './foodgraph/index.js';
import type { Recipe } from './foodgraph/schema.js';
import { nutriGrade, type NutriGradeResult } from './nutrigrade.js';

export interface DrinkOrder {
  base: 'kopi' | 'teh';
  milk: 'condensed' | 'evaporated' | 'none';
  sugar: 'normal' | 'less' | 'none' | 'more';
  strength: 'normal' | 'strong' | 'weak';
  iced: boolean;
  /** the recipe that stands for this order, and the modifications that apply to it */
  recipeId: string;
  modifications: string[];
  /** the order read back in plain words */
  meaning: { en: string; zh: string };
  /** words in the order this parser did not understand */
  unknown: string[];
}

const WORDS: Record<string, Partial<Pick<DrinkOrder, 'milk' | 'sugar' | 'strength' | 'iced'>>> = {
  o: { milk: 'none' },
  c: { milk: 'evaporated' },
  si: { milk: 'evaporated' },
  kosong: { sugar: 'none' },
  'siew dai': { sugar: 'less' },
  'siu dai': { sugar: 'less' },
  'ga dai': { sugar: 'more' },
  'gah dai': { sugar: 'more' },
  gao: { strength: 'strong' },
  kao: { strength: 'strong' },
  po: { strength: 'weak' },
  peng: { iced: true },
  bing: { iced: true },
  ice: { iced: true },
  iced: { iced: true },
};

/**
 * Parse an order such as "kopi o kosong", "teh c siew dai peng" or "kopi gao". Returns null when the text does
 * not start with a drink this parser knows.
 */
export function parseDrinkOrder(text: string): DrinkOrder | null {
  const clean = text.toLowerCase().replace(/[-,.]/g, ' ').replace(/\s+/g, ' ').trim();
  const baseMatch = /^(kopi|coffee|teh|tea)\b/.exec(clean);
  if (!baseMatch) return null;
  const base: DrinkOrder['base'] = baseMatch[1] === 'kopi' || baseMatch[1] === 'coffee' ? 'kopi' : 'teh';
  let rest = clean.slice(baseMatch[0].length).trim();

  const order: Pick<DrinkOrder, 'milk' | 'sugar' | 'strength' | 'iced'> = { milk: 'condensed', sugar: 'normal', strength: 'normal', iced: false };
  const unknown: string[] = [];
  const phrases = Object.keys(WORDS).sort((a, b) => b.length - a.length);
  while (rest) {
    const phrase = phrases.find((p) => rest === p || rest.startsWith(`${p} `));
    if (phrase) {
      Object.assign(order, WORDS[phrase]);
      rest = rest.slice(phrase.length).trim();
    } else {
      const [word = '', ...others] = rest.split(' ');
      unknown.push(word);
      rest = others.join(' ');
    }
  }

  const recipeId = `${base}${order.milk === 'none' ? '-o' : order.milk === 'evaporated' ? '-c' : ''}`;
  const recipe = getRecipe(recipeId);
  const modifications: string[] = [];
  const has = (id: string) => Boolean(recipe?.modifications?.some((m) => m.id === id));
  if (order.sugar === 'none' && has('kosong')) modifications.push('kosong');
  if (order.sugar === 'less' && has('siew-dai')) modifications.push('siew-dai');
  if (order.strength === 'strong' && has('gao')) modifications.push('gao');

  const baseEn = base === 'kopi' ? 'Coffee' : 'Tea';
  const baseZh = base === 'kopi' ? '咖啡' : '茶';
  const milkEn = { condensed: 'with sweetened condensed milk', evaporated: 'with evaporated milk', none: 'without milk' }[order.milk];
  const milkZh = { condensed: '加炼乳', evaporated: '加淡奶', none: '不加奶' }[order.milk];
  const sugarEn = { normal: order.milk === 'condensed' ? 'sweetened by the condensed milk' : 'with sugar', less: 'less sweet', none: 'no added sugar', more: 'extra sweet' }[order.sugar];
  const sugarZh = { normal: order.milk === 'condensed' ? '甜味来自炼乳' : '加糖', less: '少甜', none: '不加糖', more: '加甜' }[order.sugar];
  const extraEn = [order.strength === 'strong' ? 'strong' : order.strength === 'weak' ? 'weak' : null, order.iced ? 'iced' : null].filter(Boolean).join(', ');
  const extraZh = [order.strength === 'strong' ? '浓' : order.strength === 'weak' ? '淡' : null, order.iced ? '冰' : null].filter(Boolean).join('、');

  return {
    base,
    ...order,
    recipeId,
    modifications,
    unknown,
    meaning: { en: `${baseEn} ${milkEn}, ${sugarEn}${extraEn ? `, ${extraEn}` : ''}.`, zh: `${baseZh}${milkZh},${sugarZh}${extraZh ? `,${extraZh}` : ''}。` },
  };
}

export const hawkerDishes = (): Recipe[] => RECIPES.filter((r) => r.kind === 'hawker');
export const hawkerDrinks = (): Recipe[] => RECIPES.filter((r) => r.kind === 'drink');

export interface OrderingTip {
  modification: string;
  label: Recipe['names'];
  /** change against the dish as normally served; negative is a reduction */
  delta: { energy_kcal: number; sodium_mg: number; sat_fat_g: number; added_sugars_g: number; fibre_g: number };
}

const diff = (a: NutrientTotals, b: NutrientTotals) => ({
  energy_kcal: Math.round(b.values.energy_kcal - a.values.energy_kcal),
  sodium_mg: Math.round(b.values.sodium_mg - a.values.sodium_mg),
  sat_fat_g: Math.round((b.values.sat_fat_g - a.values.sat_fat_g) * 10) / 10,
  added_sugars_g: Math.round((b.addedSugarsG - a.addedSugarsG) * 10) / 10,
  fibre_g: Math.round((b.values.fibre_g - a.values.fibre_g) * 10) / 10,
});

/** What each available modification changes, biggest energy-plus-sodium saving first. */
export function orderingTips(recipe: Recipe): OrderingTip[] {
  const base = recipeNutrients(recipe);
  return (recipe.modifications ?? [])
    .map((mod) => ({ modification: mod.id, label: mod.label, delta: diff(base, recipeNutrients(recipe, [mod.id])) }))
    .sort((a, b) => a.delta.energy_kcal + a.delta.sodium_mg / 10 - (b.delta.energy_kcal + b.delta.sodium_mg / 10));
}

export interface DrinkGradeEstimate extends NutriGradeResult {
  /** per 100 ml, taking 1 g of drink as 1 ml */
  sugarGPer100ml: number;
  satFatGPer100ml: number;
  caveat: { en: string; zh: string };
}

/**
 * An estimated Nutri-Grade for a drink recipe as ordered. It is worked out from the recipe, not read off a
 * label: total sugars include the lactose of any milk (the legal figure leaves lactose out), and 1 g of drink is
 * taken as 1 ml, so a milky drink can come out a grade poorer here than its official mark.
 */
export function drinkGradeEstimate(recipe: Recipe, modifications: readonly string[] = []): DrinkGradeEstimate | null {
  const totals = recipeNutrients(recipe, modifications);
  if (totals.grams <= 0) return null;
  const per100 = (n: number) => Math.round((n / totals.grams) * 1000) / 10;
  const sugarGPer100ml = per100(totals.values.sugars_g);
  const satFatGPer100ml = per100(totals.values.sat_fat_g);
  return {
    ...nutriGrade({ sugarG: sugarGPer100ml, satFatG: satFatGPer100ml }),
    sugarGPer100ml,
    satFatGPer100ml,
    caveat: {
      en: 'Estimated from a standard recipe, not the official mark. Milk sugar is counted here but not in the legal figure, so milky drinks may grade one step better officially.',
      zh: '按标准配方估算,并非官方标识。这里计入了乳糖,而法规口径不计,因此含奶饮品的官方等级可能高一档。',
    },
  };
}
