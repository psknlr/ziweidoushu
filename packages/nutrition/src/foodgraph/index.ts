/**
 * ZiXi Global FoodGraph: lookup, multilingual search, nutrient arithmetic and substitution over the seed
 * database (USDA FoodData Central SR Legacy composition + hand-reviewed allergen, diet and naming metadata).
 */
import { NUTRIENT_IDS, type NutrientId } from '../ontology.js';
import foodsJson from '../data/foods.generated.json';
import recipesJson from '../data/recipes.json';
import type { Food, FoodGroup, Lang, LocalText, Recipe } from './schema.js';

export * from './schema.js';

export const FOODS: readonly Food[] = foodsJson as unknown as Food[];
export const RECIPES: readonly Recipe[] = recipesJson as unknown as Recipe[];

const FOOD_INDEX = new Map(FOODS.map((f) => [f.id, f]));
const RECIPE_INDEX = new Map(RECIPES.map((r) => [r.id, r]));

export const getFood = (id: string): Food | undefined => FOOD_INDEX.get(id);
export const getRecipe = (id: string): Recipe | undefined => RECIPE_INDEX.get(id);

export function requireFood(id: string): Food {
  const food = FOOD_INDEX.get(id);
  if (!food) throw new Error(`unknown food: ${id}`);
  return food;
}

/** A name in the asked language, falling back to English (which every entry has). */
export const localName = (text: LocalText, lang: Lang | string): string => (text as Record<string, string | undefined>)[lang] ?? text.en;

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .trim();

function searchTerms(names: LocalText, aliases?: Partial<Record<Lang, string[]>>): string[] {
  const out: string[] = [];
  for (const value of Object.values(names)) if (value) out.push(fold(value));
  for (const list of Object.values(aliases ?? {})) for (const value of list ?? []) out.push(fold(value));
  return out;
}

function rank(terms: string[], query: string): number {
  let best = 0;
  for (const term of terms) {
    if (term === query) best = Math.max(best, 100);
    else if (term.startsWith(query)) best = Math.max(best, 80 - Math.min(20, term.length - query.length));
    else if (term.includes(query)) best = Math.max(best, 50 - Math.min(20, term.length - query.length));
  }
  return best;
}

/** Search foods by any of their names or aliases in any language; best matches first. */
export function searchFoods(query: string, limit = 20): Food[] {
  const q = fold(query);
  if (!q) return [];
  return FOODS.map((food) => ({ food, score: rank(searchTerms(food.names, food.aliases), q) }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score || a.food.id.localeCompare(b.food.id))
    .slice(0, limit)
    .map((hit) => hit.food);
}

export function searchRecipes(query: string, limit = 20): Recipe[] {
  const q = fold(query);
  if (!q) return [];
  return RECIPES.map((recipe) => ({ recipe, score: rank(searchTerms(recipe.names), q) }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score || a.recipe.id.localeCompare(b.recipe.id))
    .slice(0, limit)
    .map((hit) => hit.recipe);
}

export interface Amount {
  food: string;
  grams: number;
}

export interface NutrientTotals {
  /** sum over the items whose value is known */
  values: Record<NutrientId, number>;
  /**
   * 0..1 per nutrient: the share of the items (weighted by energy, or by weight when there is no energy) whose
   * value the source knows. Below 1, the total is a lower bound: unknown is not zero.
   */
  coverage: Record<NutrientId, number>;
  grams: number;
  /** sugars supplied by ingredients that count as added or free sugars (table sugar, honey, syrups, sweetened milk, soft drinks) */
  addedSugarsG: number;
  gramsByGroup: Partial<Record<FoodGroup, number>>;
  wholegrainG: number;
  vegetablesG: number;
  fruitG: number;
}

const zeroValues = () => Object.fromEntries(NUTRIENT_IDS.map((n) => [n, 0])) as Record<NutrientId, number>;

export function sumNutrients(items: readonly Amount[]): NutrientTotals {
  const values = zeroValues();
  const known = zeroValues();
  let weightTotal = 0;
  let grams = 0;
  let addedSugarsG = 0;
  let wholegrainG = 0;
  const gramsByGroup: Partial<Record<FoodGroup, number>> = {};

  const energyTotal = items.reduce((sum, item) => sum + ((getFood(item.food)?.per100g.energy_kcal ?? 0) * item.grams) / 100, 0);

  for (const item of items) {
    const food = requireFood(item.food);
    const factor = item.grams / 100;
    // weight of this item in the coverage figure
    const weight = energyTotal > 0 ? (food.per100g.energy_kcal ?? 0) * factor : item.grams;
    weightTotal += weight;
    grams += item.grams;
    gramsByGroup[food.group] = (gramsByGroup[food.group] ?? 0) + item.grams;
    if (food.tags?.includes('wholegrain')) wholegrainG += item.grams;
    if (food.tags?.includes('free_sugar')) addedSugarsG += (food.per100g.sugars_g ?? 0) * factor;
    for (const n of NUTRIENT_IDS) {
      const v = food.per100g[n];
      if (v === null || v === undefined) continue;
      values[n] += v * factor;
      known[n] += weight;
    }
  }

  const coverage = zeroValues();
  for (const n of NUTRIENT_IDS) coverage[n] = weightTotal > 0 ? Math.min(1, known[n] / weightTotal) : items.length ? 0 : 1;

  return {
    values,
    coverage,
    grams,
    addedSugarsG,
    gramsByGroup,
    wholegrainG,
    vegetablesG: gramsByGroup.vegetables ?? 0,
    fruitG: gramsByGroup.fruit ?? 0,
  };
}

/** One serving of a recipe as ingredient amounts, after the asked modifications and a portion scale. */
export function recipeAmounts(recipe: Recipe, modifications: readonly string[] = [], scale = 1): Amount[] {
  let items: Amount[] = recipe.ingredients.map((i) => ({ food: i.food, grams: i.grams }));
  for (const modId of modifications) {
    const mod = recipe.modifications?.find((m) => m.id === modId);
    if (!mod) throw new Error(`recipe ${recipe.id} has no modification ${modId}`);
    if (mod.remove) items = items.filter((i) => !mod.remove?.includes(i.food));
    if (mod.swap) items = items.map((i) => ({ food: mod.swap?.[i.food] ?? i.food, grams: i.grams }));
    if (mod.scale) items = items.map((i) => ({ food: i.food, grams: i.grams * (mod.scale?.[i.food] ?? 1) }));
    if (mod.add) items = [...items, ...mod.add.map((i) => ({ food: i.food, grams: i.grams }))];
  }
  return items.filter((i) => i.grams > 0).map((i) => ({ food: i.food, grams: i.grams * scale }));
}

export const recipeNutrients = (recipe: Recipe, modifications: readonly string[] = [], scale = 1): NutrientTotals => sumNutrients(recipeAmounts(recipe, modifications, scale));

/** Average cost tier of a set of amounts, weighted by weight (1 low .. 3 high). A heuristic, not a price. */
export function costTier(items: readonly Amount[]): number {
  let grams = 0;
  let weighted = 0;
  for (const item of items) {
    const food = requireFood(item.food);
    // water-like items would otherwise dominate by weight
    if (food.group === 'beverages' || food.group === 'herbs_spices') continue;
    grams += item.grams;
    weighted += item.grams * food.costTier;
  }
  return grams > 0 ? weighted / grams : 1;
}

const PROFILE: readonly NutrientId[] = ['energy_kcal', 'protein_g', 'fat_g', 'carbohydrate_g', 'fibre_g'];

/** How alike two foods are in their main composition: cosine similarity over energy and macronutrients per 100 g. */
export function similarity(a: Food, b: Food): number {
  // scale each dimension so energy does not swamp the rest
  const scale: Record<string, number> = { energy_kcal: 100, protein_g: 10, fat_g: 10, carbohydrate_g: 20, fibre_g: 3 };
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const n of PROFILE) {
    const x = (a.per100g[n] ?? 0) / (scale[n] ?? 1);
    const y = (b.per100g[n] ?? 0) / (scale[n] ?? 1);
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** Groups whose foods commonly stand in for one another in a meal when nothing of the food's own group will do. */
const RELATED_GROUPS: Partial<Record<FoodGroup, readonly FoodGroup[]>> = {
  dairy: ['soy_products'],
  meat: ['poultry', 'fish_seafood', 'soy_products', 'legumes'],
  poultry: ['meat', 'fish_seafood', 'soy_products', 'legumes'],
  fish_seafood: ['poultry', 'soy_products', 'legumes'],
  eggs: ['soy_products', 'legumes'],
  soy_products: ['legumes'],
  legumes: ['soy_products'],
  nuts_seeds: ['legumes'],
  grains_refined: ['grains_whole', 'starchy_veg'],
  grains_whole: ['grains_refined', 'starchy_veg'],
  starchy_veg: ['grains_whole', 'grains_refined'],
};

export interface Substitute {
  food: Food;
  similarity: number;
  /** from a related food group (soy milk for milk, tofu for chicken) because the food's own group had too few that pass */
  crossGroup?: true;
}

/**
 * Foods that can stand in for one: the same food group first, most alike first; when that leaves fewer than
 * `limit`, foods of related groups follow, marked `crossGroup`. `allowed` is the caller's safety filter
 * (allergens, diet): a food it rejects is never offered.
 */
export function substitutes(foodId: string, allowed: (food: Food) => boolean, limit = 5): Substitute[] {
  const origin = requireFood(foodId);
  const rank = (foods: readonly Food[]): Substitute[] =>
    foods.map((food) => ({ food, similarity: similarity(origin, food) })).sort((a, b) => b.similarity - a.similarity || a.food.id.localeCompare(b.food.id));
  const own = rank(FOODS.filter((f) => f.id !== origin.id && f.group === origin.group && f.prep === origin.prep && allowed(f))).slice(0, limit);
  if (own.length >= limit) return own;
  const related = RELATED_GROUPS[origin.group] ?? [];
  const wider = rank(FOODS.filter((f) => related.includes(f.group) && (f.prep === origin.prep || (f.prep !== 'raw' && f.prep !== 'dried')) && allowed(f)))
    .slice(0, limit - own.length)
    .map((x): Substitute => ({ ...x, crossGroup: true }));
  return [...own, ...wider];
}
