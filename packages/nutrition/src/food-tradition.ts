/**
 * How Chinese food tradition talks about everyday foods, beyond their "nature" (wellness.ts): a few qualities
 * the tradition gives them, and the colour group each belongs to in the five-colour scheme (五色) that pairs
 * foods with the five elements.
 *
 * These are cultural descriptions. Texts differ, none of it has been evaluated as a health claim, and nothing
 * here takes part in a nutrition calculation. The personal plan uses them only to tip the choice between foods
 * that already fit the person's targets and requirements, and shows every such tip with its label.
 */
import { getFood } from './foodgraph/index.js';
import { TRADITIONAL, type Nature } from './wellness.js';

/** A quality the tradition gives a food. */
export type Quality =
  /** 滋润: moistening */
  | 'moistening'
  /** 利湿健脾: said to drain dampness */
  | 'draining'
  /** 益气: said to strengthen qi */
  | 'strengthening'
  /** 行气活血: said to keep qi and blood moving */
  | 'moving'
  /** 清淡: light, plain */
  | 'light'
  /** 肥甘厚味: rich, fatty or very sweet */
  | 'rich'
  /** 辛辣温燥: pungent and drying */
  | 'pungent';

export const QUALITY_LABELS: Record<Quality, { en: string; zh: string }> = {
  moistening: { en: 'moistening', zh: '滋润' },
  draining: { en: 'dampness-draining', zh: '利湿' },
  strengthening: { en: 'strengthening', zh: '益气' },
  moving: { en: 'moving', zh: '行气活血' },
  light: { en: 'light', zh: '清淡' },
  rich: { en: 'rich', zh: '肥甘厚味' },
  pungent: { en: 'pungent', zh: '辛辣' },
};

export type Element5 = 'wood' | 'fire' | 'earth' | 'metal' | 'water';

/** The five-colour scheme: each element with its colour, as the tradition pairs them. */
export const ELEMENT_COLOURS: Record<Element5, { en: string; zh: string; colour: { en: string; zh: string } }> = {
  wood: { en: 'Wood', zh: '木', colour: { en: 'green', zh: '青(绿)' } },
  fire: { en: 'Fire', zh: '火', colour: { en: 'red', zh: '赤(红)' } },
  earth: { en: 'Earth', zh: '土', colour: { en: 'yellow', zh: '黄' } },
  metal: { en: 'Metal', zh: '金', colour: { en: 'white', zh: '白' } },
  water: { en: 'Water', zh: '水', colour: { en: 'black or dark', zh: '黑(深色)' } },
};

const QUALITIES: Record<Quality, readonly string[]> = {
  moistening: ['pear-raw', 'asian-pear-raw', 'honey', 'sesame-seeds', 'tofu-soft', 'tofu-firm', 'soy-milk-unsweetened', 'lotus-root-cooked', 'spinach-cooked', 'duck-roast-with-skin', 'milk-low-fat', 'milk-whole', 'egg-boiled', 'walnuts', 'banana-raw', 'goji-berries-dried', 'pork-lean-cooked', 'wood-ear-fungus-dried'],
  draining: ['adzuki-beans-cooked', 'barley-pearled-cooked', 'winter-melon-cooked', 'daikon-cooked', 'seaweed-kelp-raw', 'corn-sweet-cooked', 'mung-beans-cooked', 'chinese-yam-cooked', 'celery-raw', 'cucumber-raw', 'bean-sprouts-raw', 'black-beans-cooked'],
  strengthening: ['chinese-yam-cooked', 'jujube-dried', 'millet-cooked', 'rice-white-cooked', 'rice-glutinous-cooked', 'chicken-breast-cooked', 'chicken-skinless-poached', 'chicken-thigh-skinless-cooked', 'shiitake-cooked', 'potato-boiled', 'sweet-potato-cooked', 'pumpkin-cooked', 'beef-lean-cooked', 'lotus-seeds-dried', 'egg-boiled'],
  moving: ['daikon-cooked', 'onion-raw', 'garlic-raw', 'scallion-raw', 'mandarin-raw', 'orange-raw', 'vinegar-white', 'wood-ear-fungus-dried', 'eggplant-cooked', 'black-beans-cooked', 'turmeric-ground', 'cilantro-raw', 'basil-fresh', 'ginger-raw'],
  light: ['bok-choy-cooked', 'napa-cabbage-cooked', 'spinach-cooked', 'lettuce-romaine-raw', 'bean-sprouts-raw', 'cucumber-raw', 'winter-melon-cooked', 'daikon-cooked', 'tofu-soft', 'celery-raw', 'cabbage-cooked', 'tomato-raw', 'cod-cooked', 'sea-bass-cooked', 'millet-cooked', 'broccoli-cooked'],
  rich: ['pork-belly-raw', 'bacon-cooked', 'lard', 'butter-salted', 'ghee', 'cheese-cheddar', 'condensed-milk-sweetened', 'sugar-white', 'tofu-fried', 'mayonnaise', 'coconut-milk', 'duck-roast-with-skin', 'chicken-thigh-with-skin-cooked', 'chocolate-dark', 'jam', 'cola', 'pork-ribs-cooked', 'palm-oil', 'coconut-oil'],
  pungent: ['chili-red-raw', 'chili-powder', 'chili-sauce', 'black-pepper', 'curry-powder', 'cinnamon-ground', 'garlic-raw', 'rice-wine'],
};

const COLOURS: Record<Element5, readonly string[]> = {
  wood: ['bok-choy-cooked', 'kangkong-cooked', 'spinach-cooked', 'spinach-raw', 'broccoli-cooked', 'chinese-broccoli-cooked', 'kale-cooked', 'lettuce-romaine-raw', 'celery-raw', 'cucumber-raw', 'green-beans-cooked', 'long-beans-cooked', 'okra-cooked', 'green-peas-cooked', 'edamame-cooked', 'kiwi-raw', 'mung-beans-cooked', 'scallion-raw', 'cilantro-raw', 'basil-fresh', 'bitter-melon-cooked', 'avocado-raw'],
  fire: ['tomato-raw', 'bell-pepper-red-raw', 'chili-red-raw', 'watermelon-raw', 'strawberries-raw', 'jujube-dried', 'goji-berries-dried', 'adzuki-beans-cooked', 'kidney-beans-cooked', 'carrot-raw', 'beef-lean-cooked', 'salmon-cooked'],
  earth: ['millet-cooked', 'corn-sweet-cooked', 'pumpkin-cooked', 'sweet-potato-cooked', 'chickpeas-cooked', 'banana-raw', 'mango-raw', 'orange-raw', 'mandarin-raw', 'pineapple-raw', 'papaya-raw', 'potato-boiled', 'oatmeal-cooked', 'egg-boiled', 'tempeh', 'ginger-raw'],
  metal: ['rice-white-cooked', 'daikon-cooked', 'cauliflower-cooked', 'lotus-root-cooked', 'pear-raw', 'asian-pear-raw', 'tofu-firm', 'tofu-soft', 'soy-milk-unsweetened', 'garlic-raw', 'onion-raw', 'chinese-yam-cooked', 'lotus-seeds-dried', 'napa-cabbage-cooked', 'bean-sprouts-raw', 'mushroom-white-cooked', 'jicama-cooked', 'winter-melon-cooked', 'almonds', 'milk-low-fat', 'cod-cooked'],
  water: ['black-beans-cooked', 'sesame-seeds', 'wood-ear-fungus-dried', 'shiitake-cooked', 'seaweed-kelp-raw', 'seaweed-laver-raw', 'blueberries-raw', 'eggplant-cooked', 'raisins', 'grapes-raw', 'walnuts', 'black-gram-raw'],
};

export interface FoodTraits {
  foodId: string;
  nature: Nature | null;
  qualities: Quality[];
  colour: Element5 | null;
}

const NATURE_OF = new Map(TRADITIONAL.map((t) => [t.foodId, t.nature]));
const QUALITIES_OF = new Map<string, Quality[]>();
for (const [quality, ids] of Object.entries(QUALITIES) as [Quality, readonly string[]][]) for (const id of ids) QUALITIES_OF.set(id, [...(QUALITIES_OF.get(id) ?? []), quality]);
const COLOUR_OF = new Map<string, Element5>();
for (const [element, ids] of Object.entries(COLOURS) as [Element5, readonly string[]][]) for (const id of ids) COLOUR_OF.set(id, element);

/** What the tradition says about one food; nulls and an empty list where it says nothing ZiXi records. */
export const foodTraits = (foodId: string): FoodTraits => ({ foodId, nature: NATURE_OF.get(foodId) ?? null, qualities: QUALITIES_OF.get(foodId) ?? [], colour: COLOUR_OF.get(foodId) ?? null });

/** Every food id that carries at least one traditional description and exists in the FoodGraph. */
export const TRADITION_FOODS: readonly string[] = [...new Set([...NATURE_OF.keys(), ...QUALITIES_OF.keys(), ...COLOUR_OF.keys()])].filter((id) => getFood(id) !== undefined).sort();

/** For the tests: the ids named in the tables above, whether or not they exist. */
export const TRADITION_TABLE_IDS: readonly string[] = [...new Set([...Object.values(QUALITIES).flat(), ...Object.values(COLOURS).flat()])];
