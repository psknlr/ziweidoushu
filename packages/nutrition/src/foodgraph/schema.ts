/**
 * ZiXi Global FoodGraph: the shape of a food and of a recipe, as zod schemas (the data files are validated
 * against these in the test suite) and as the TypeScript types derived from them.
 */
import { z } from 'zod';
import { NUTRIENT_IDS } from '../ontology.js';

/** Languages a name may be given in. English is always present; the others only where the name is established. */
export const LANGS = ['en', 'zh', 'ms', 'ta', 'es'] as const;
export type Lang = (typeof LANGS)[number];

export const localText = z
  .object({ en: z.string().min(1), zh: z.string().min(1).optional(), ms: z.string().min(1).optional(), ta: z.string().min(1).optional(), es: z.string().min(1).optional() })
  .strict();
export type LocalText = z.infer<typeof localText>;

/**
 * Allergens that must be declared in at least one of the launch markets (Singapore Food Regulations, US FALCPA
 * and FASTER Act, China GB 7718) or in the EU list. `gluten` covers wheat, rye, barley, oats and their hybrids;
 * `wheat` is listed as well because some markets name wheat itself.
 */
export const ALLERGENS = [
  'gluten',
  'wheat',
  'crustacean',
  'mollusc',
  'fish',
  'egg',
  'milk',
  'peanut',
  'tree_nut',
  'soy',
  'sesame',
  'celery',
  'mustard',
  'sulphite',
  'lupin',
] as const;
export type AllergenId = (typeof ALLERGENS)[number];

export const FOOD_GROUPS = [
  'grains_whole',
  'grains_refined',
  'starchy_veg',
  'vegetables',
  'fruit',
  'legumes',
  'soy_products',
  'nuts_seeds',
  'meat',
  'poultry',
  'fish_seafood',
  'eggs',
  'dairy',
  'fats_oils',
  'sweets',
  'beverages',
  'condiments',
  'herbs_spices',
] as const;
export type FoodGroup = (typeof FOOD_GROUPS)[number];

/** What of an animal a food contains: the basis of the vegetarian, vegan and pescatarian checks. */
export const ANIMAL_SOURCES = ['meat', 'poultry', 'fish', 'shellfish', 'egg', 'dairy', 'honey', 'gelatin'] as const;
export type AnimalSource = (typeof ANIMAL_SOURCES)[number];

export const PREP_STATES = ['raw', 'cooked', 'dried', 'processed', 'fermented', 'beverage'] as const;

export const FOOD_TAGS = [
  'free_sugar', // its sugars count as added or free sugars (table sugar, honey, syrups, sweetened condensed milk, soft drinks)
  'wholegrain',
  'leafy_green',
  'oily_fish',
  'processed_meat',
  'deep_fried',
  'fermented',
  'high_sodium_condiment',
  'caffeinated',
  'proxy', // the USDA entry is the closest available stand-in for this food, not the food itself (explain in `note`)
] as const;
export type FoodTag = (typeof FOOD_TAGS)[number];

const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'kebab-case id');

/** One hand-reviewed entry of the curation file: which USDA record the food is, and what the source cannot say. */
export const foodCuration = z
  .object({
    id,
    /** USDA FoodData Central id of the SR Legacy record the composition is read from */
    fdcId: z.number().int().positive(),
    names: localText,
    aliases: z.record(z.enum(LANGS), z.array(z.string().min(1))).optional(),
    group: z.enum(FOOD_GROUPS),
    prep: z.enum(PREP_STATES),
    /** allergens the food itself contains; an empty list is a reviewed statement that it contains none of the listed ones */
    allergens: z.array(z.enum(ALLERGENS)),
    /**
     * allergens that common commercial versions of the food contain although this record does not state them
     * (bread with soy or milk, fish balls with wheat starch and egg white). The data cannot tell which brand or
     * stall a person will meet, so safety treats these exactly like `allergens`: the food is excluded for anyone
     * with that allergy, and the reason given says it varies and can be checked on the label.
     */
    mayContain: z.array(z.enum(ALLERGENS)).optional(),
    animalSources: z.array(z.enum(ANIMAL_SOURCES)),
    pork: z.boolean(),
    beef: z.boolean(),
    alcohol: z.boolean(),
    /** everyday portions; grams of the food as described (cooked foods: cooked weight) */
    portions: z.array(z.object({ label: localText, grams: z.number().positive() }).strict()).min(1),
    /** coarse relative cost per 100 kcal-ish serving: 1 low, 2 medium, 3 high. A heuristic, not a price. */
    costTier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    tags: z.array(z.enum(FOOD_TAGS)).optional(),
    note: z.string().optional(),
  })
  .strict();
export type FoodCuration = z.infer<typeof foodCuration>;

const nutrientValues = z.object(
  Object.fromEntries(NUTRIENT_IDS.map((n) => [n, z.number().nonnegative().nullable()])) as Record<(typeof NUTRIENT_IDS)[number], z.ZodNullable<z.ZodNumber>>,
);

export const food = foodCuration
  .extend({
    /** per 100 g of the food as described; null: the source has no value (unknown, not zero) */
    per100g: nutrientValues,
    provenance: z
      .object({
        source: z.literal('USDA FoodData Central, SR Legacy'),
        release: z.string(),
        fdcId: z.number().int().positive(),
        description: z.string(),
        licence: z.literal('CC0 1.0'),
      })
      .strict(),
  })
  .strict();
export type Food = z.infer<typeof food>;

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export type Meal = (typeof MEALS)[number];

export const CUISINES = [
  'chinese',
  'cantonese',
  'sichuan',
  'jiangnan',
  'northern_chinese',
  'peranakan',
  'malay',
  'indian',
  'south_indian',
  'singapore_hawker',
  'western',
  'american',
  'mexican',
  'mediterranean',
  'japanese',
  'korean',
  'thai',
  'vietnamese',
  'middle_eastern',
] as const;
export type CuisineId = (typeof CUISINES)[number];

export const PACK_IDS = ['SG', 'US', 'CN'] as const;
export type PackId = (typeof PACK_IDS)[number];

const ingredient = z.object({ food: id, grams: z.number().positive() }).strict();

/** A change a person can ask for at the stall or make at home ("less rice", "no skin", "kosong"). */
export const recipeModification = z
  .object({
    id,
    label: localText,
    /** multiply these ingredients' grams */
    scale: z.record(id, z.number().min(0).max(3)).optional(),
    remove: z.array(id).optional(),
    add: z.array(ingredient).optional(),
    /** replace one ingredient by another, gram for gram */
    swap: z.record(id, id).optional(),
  })
  .strict();
export type RecipeModification = z.infer<typeof recipeModification>;

/**
 * One serving of a dish as a list of FoodGraph ingredients. Every recipe is a standard-recipe ESTIMATE written for
 * this project: the nutrient totals are computed from the ingredients, they are not laboratory or official values.
 */
export const recipe = z
  .object({
    id,
    names: localText,
    kind: z.enum(['home', 'hawker', 'medicinal', 'drink', 'snack']),
    meals: z.array(z.enum(MEALS)).min(1),
    cuisines: z.array(z.enum(CUISINES)).min(1),
    /** markets where the dish is an everyday option; a hint for ordering suggestions, never a restriction */
    packs: z.array(z.enum(PACK_IDS)).min(1),
    ingredients: z.array(ingredient).min(1),
    modifications: z.array(recipeModification).optional(),
    note: localText.optional(),
  })
  .strict();
export type Recipe = z.infer<typeof recipe>;
