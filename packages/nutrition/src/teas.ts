/**
 * Everyday teas and kitchen brews (茶饮): drinks made at home from ordinary foods and from items that China's
 * food-and-medicine catalogue allows to be sold as food.
 *
 * What is here, and what is deliberately not:
 *  - Every ingredient is either an ordinary food or an entry of the 2002 catalogue (the list cited in
 *    wellness.ts, read on 2026-12-05). Rose buds, aged tangerine peel under the name 陈皮, astragalus, ginseng
 *    and ophiopogon are NOT on that list, so no drink here uses them.
 *  - Items of the list with a marked action of their own (cassia seed, honeysuckle, licorice, senna-like
 *    laxatives) are left out although they are listed.
 *  - There are NO prescription decoctions or formulas (汤剂、方剂). Those are medicines, chosen for one person
 *    by a registered practitioner after an examination; an app cannot do that.
 *  - A drink is described the way tradition describes it and labelled as tradition. None of them treats
 *    anything, and none of them makes a person lose weight.
 *
 * Who is offered what: the brews marked `herbal` follow the same screening as the medicinal-style recipes
 * (never under 18, in pregnancy or while breastfeeding, on an anticoagulant, or with a condition that needs a
 * care team). Allergens and the person's own exclusions are checked like any other food.
 */
import { getFood, getRecipe } from './foodgraph/index.js';
import type { AllergenId } from './foodgraph/schema.js';
import type { ConstitutionId } from './constitution.js';
import type { Quality } from './food-tradition.js';
import { reason, type Reason, type Text } from './rationale.js';
import { foodAllowed, type DietConstraints } from './safety.js';
import type { Season } from './solar-terms.js';
import type { WeatherReading } from './weather.js';
import type { Nature, WellnessEligibility } from './wellness.js';

export interface TeaIngredient {
  zh: string;
  en: string;
  /** a household amount for one or two cups */
  amount: Text;
  /** an entry of the 2002 food-and-medicine list, or an ordinary food */
  status: 'catalogue_2002' | 'ordinary_food';
  /** the FoodGraph entry, where there is one (used for the allergen and exclusion checks) */
  foodId?: string;
}

export type WeatherSign = 'hot' | 'cold' | 'humid' | 'dry' | 'wet';

export interface Tea {
  id: string;
  name: Text;
  ingredients: readonly TeaIngredient[];
  /** the dish in the FoodGraph, when the drink is one of its recipes */
  recipeId?: string;
  how: Text;
  nature: Nature;
  qualities: readonly Quality[];
  /** how the tradition describes it */
  tradition: Text;
  suits: { constitutions: readonly ConstitutionId[]; seasons: readonly Season[]; weather: readonly WeatherSign[] };
  /** tendencies the tradition steers away from this drink */
  lessFor: readonly ConstitutionId[];
  cautions: readonly Text[];
  allergens: readonly AllergenId[];
  caffeine: boolean;
  /** the usual recipe carries sugar */
  sweetened: boolean;
  /** built around catalogue herbs: offered only when the medicinal-recipe screening allows it */
  herbal: boolean;
}

const listed = (zh: string, en: string, amountEn: string, amountZh: string, foodId?: string): TeaIngredient => ({ zh, en, amount: { en: amountEn, zh: amountZh }, status: 'catalogue_2002', ...(foodId ? { foodId } : {}) });
const food = (zh: string, en: string, amountEn: string, amountZh: string, foodId?: string): TeaIngredient => ({ zh, en, amount: { en: amountEn, zh: amountZh }, status: 'ordinary_food', ...(foodId ? { foodId } : {}) });

const DAISY: Text = {
  en: 'Chrysanthemum belongs to the daisy family: people who react to ragweed or similar pollens can react to it too.',
  zh: '菊花属菊科:对豚草等花粉过敏的人也可能对它有反应。',
};
const SOUR: Text = {
  en: 'It is sour: not on an empty stomach, and not if acidic drinks give you heartburn.',
  zh: '味酸:不宜空腹饮用,喝酸性饮品会反酸烧心的人也不宜。',
};

export const TEAS: readonly Tea[] = [
  {
    id: 'barley-tea',
    name: { en: 'Roasted barley tea', zh: '大麦茶' },
    ingredients: [food('炒大麦', 'roasted barley', 'a tablespoon (about 10 g) to 500 ml', '一汤匙(约 10 克)配 500 毫升水')],
    how: { en: 'Simmer for five minutes or steep in freshly boiled water for ten. Drink warm or cool, without sugar.', zh: '小火煮 5 分钟,或用沸水焖泡 10 分钟。温饮或放凉皆可,不加糖。' },
    nature: 'neutral',
    qualities: ['light'],
    tradition: { en: 'An everyday, caffeine-free table drink across East Asia, often poured after a rich meal.', zh: '东亚家常的无咖啡因茶饮,常在油腻的一餐之后喝。' },
    suits: { constitutions: [], seasons: [], weather: [] },
    lessFor: [],
    cautions: [],
    allergens: ['gluten'],
    caffeine: false,
    sweetened: false,
    herbal: false,
  },
  {
    id: 'green-tea',
    name: { en: 'Green tea', zh: '绿茶' },
    ingredients: [food('绿茶', 'green tea leaves', 'a teaspoon (2–3 g) a cup', '每杯一茶匙(2–3 克)', 'tea-green-brewed')],
    how: { en: 'Steep in water just off the boil for two to three minutes. No sugar.', zh: '用稍凉的开水冲泡 2–3 分钟,不加糖。' },
    nature: 'cool',
    qualities: ['light'],
    tradition: { en: 'Tradition calls green tea cooling, and a companion to summer and to rich food.', zh: '传统认为绿茶性凉,宜夏季,也宜搭配油腻的饮食。' },
    suits: { constitutions: ['damp_heat', 'phlegm_damp'], seasons: ['summer'], weather: ['hot'] },
    lessFor: ['yang_deficient'],
    cautions: [{ en: 'It contains caffeine: keep it to the first half of the day if it disturbs your sleep, and do not rely on it for fluid in hot weather.', zh: '含咖啡因:若影响睡眠,宜在上半天饮用;炎热天气补水不要只靠它。' }],
    allergens: [],
    caffeine: true,
    sweetened: false,
    herbal: false,
  },
  {
    id: 'chrysanthemum-goji',
    name: { en: 'Chrysanthemum and goji tea', zh: '菊花枸杞茶' },
    ingredients: [listed('菊花', 'chrysanthemum flowers', '4–5 flowers (about 3 g)', '4–5 朵(约 3 克)'), listed('枸杞子', 'goji berries', 'a teaspoon (about 5 g)', '一茶匙(约 5 克)', 'goji-berries-dried')],
    how: { en: 'Steep in freshly boiled water for five minutes; refill once.', zh: '沸水冲泡 5 分钟,可续水一次。' },
    nature: 'cool',
    qualities: ['moistening'],
    tradition: { en: 'Tradition describes chrysanthemum as cooling and goji as gently moistening: a familiar pair for dry or hot days.', zh: '传统认为菊花清凉、枸杞平和滋润,是干燥或炎热日子里常见的搭配。' },
    suits: { constitutions: ['yin_deficient', 'damp_heat'], seasons: ['summer', 'autumn'], weather: ['hot', 'dry'] },
    lessFor: ['yang_deficient'],
    cautions: [DAISY],
    allergens: [],
    caffeine: false,
    sweetened: false,
    herbal: true,
  },
  {
    id: 'mint-chrysanthemum',
    name: { en: 'Mint and chrysanthemum tea', zh: '薄荷菊花茶' },
    ingredients: [listed('薄荷', 'mint leaves', 'a few leaves (about 2 g)', '几片(约 2 克)'), listed('菊花', 'chrysanthemum flowers', '4–5 flowers (about 3 g)', '4–5 朵(约 3 克)')],
    how: { en: 'Steep in freshly boiled water for three to five minutes. Good cooled.', zh: '沸水冲泡 3–5 分钟,放凉后饮用也好。' },
    nature: 'cool',
    qualities: ['light', 'moving'],
    tradition: { en: 'Both are described as cool and light; mint is also said to ease a sense of tightness.', zh: '两者皆属清凉轻扬之品;传统还认为薄荷能舒解郁闷。' },
    suits: { constitutions: ['damp_heat', 'qi_stagnation'], seasons: ['summer'], weather: ['hot', 'humid'] },
    lessFor: ['yang_deficient', 'qi_deficient'],
    cautions: [DAISY, { en: 'Mint can make heartburn worse.', zh: '薄荷可能加重反酸烧心。' }],
    allergens: [],
    caffeine: false,
    sweetened: false,
    herbal: true,
  },
  {
    id: 'tangerine-peel',
    name: { en: 'Tangerine peel tea', zh: '橘皮茶' },
    ingredients: [listed('橘皮', 'dried tangerine peel', 'a piece the size of two fingers (about 3 g)', '两指宽的一片(约 3 克)')],
    how: { en: 'Rinse, then steep in freshly boiled water for ten minutes.', zh: '冲洗后用沸水焖泡 10 分钟。' },
    nature: 'warm',
    qualities: ['moving', 'draining'],
    tradition: { en: 'Tradition describes tangerine peel as warm and aromatic, said to keep qi moving and to cut through heaviness after rich food.', zh: '传统认为橘皮辛温芳香,能理气,也能化解厚味之后的滞腻。' },
    suits: { constitutions: ['phlegm_damp', 'qi_stagnation'], seasons: [], weather: ['humid', 'wet', 'cold'] },
    lessFor: ['yin_deficient'],
    cautions: [],
    allergens: [],
    caffeine: false,
    sweetened: false,
    herbal: true,
  },
  {
    id: 'hawthorn-tangerine',
    name: { en: 'Hawthorn and tangerine peel tea', zh: '山楂橘皮茶' },
    ingredients: [listed('山楂', 'dried hawthorn slices', '4–5 slices (about 5 g)', '4–5 片(约 5 克)'), listed('橘皮', 'dried tangerine peel', 'a small piece (about 3 g)', '一小片(约 3 克)')],
    how: { en: 'Steep in freshly boiled water for ten minutes. Drink after a meal, without sugar.', zh: '沸水焖泡 10 分钟,饭后饮用,不加糖。' },
    nature: 'warm',
    qualities: ['moving'],
    tradition: { en: 'Hawthorn is the classic after-dinner fruit of Chinese tradition, said to help with rich, meaty meals and to keep things moving.', zh: '山楂是传统上的"消食果",常用于肉食厚味之后,也被认为能行气活血。' },
    suits: { constitutions: ['blood_stasis', 'phlegm_damp', 'qi_stagnation'], seasons: ['autumn'], weather: [] },
    lessFor: ['qi_deficient'],
    cautions: [SOUR, { en: 'If you take medicine for your heart or blood pressure, ask your pharmacist before having hawthorn regularly.', zh: '如果在服用心脏或降压药物,经常饮用山楂前请先咨询药师。' }],
    allergens: [],
    caffeine: false,
    sweetened: false,
    herbal: true,
  },
  {
    id: 'coix-adzuki',
    name: { en: 'Coix seed and adzuki bean water', zh: '薏米赤小豆水' },
    ingredients: [listed('薏苡仁', 'coix seed (Job’s tears)', 'two tablespoons (about 30 g)', '两汤匙(约 30 克)'), listed('赤小豆', 'adzuki beans', 'two tablespoons (about 30 g)', '两汤匙(约 30 克)', 'adzuki-beans-cooked')],
    how: { en: 'Soak for a few hours, then simmer in a litre of water for 40 minutes. Drink the water unsweetened; the grains can be eaten and count as a starchy food.', zh: '浸泡数小时后,加 1 升水小火煮 40 分钟。汤水不加糖饮用;豆和薏米可以吃,算作主食。' },
    nature: 'cool',
    qualities: ['draining', 'light'],
    tradition: { en: 'The best-known pairing for damp, sticky weather: tradition describes both as helping the body shed dampness.', zh: '潮湿闷黏天气里最为人熟知的搭配:传统认为两者皆能利湿。' },
    suits: { constitutions: ['phlegm_damp', 'damp_heat'], seasons: ['summer'], weather: ['humid', 'wet'] },
    lessFor: ['yang_deficient', 'yin_deficient'],
    cautions: [{ en: 'Tradition avoids coix seed in pregnancy; ZiXi does not offer this drink then.', zh: '传统上孕期忌用薏苡仁;孕期紫析不会推荐这款饮品。' }],
    allergens: [],
    caffeine: false,
    sweetened: false,
    herbal: true,
  },
  {
    id: 'lily-pear',
    name: { en: 'Lily bulb and pear water', zh: '百合雪梨水' },
    ingredients: [listed('百合', 'dried lily bulb', 'a small handful (about 10 g)', '一小把(约 10 克)'), food('梨', 'one pear, cut up with the skin on', 'one pear', '一个', 'asian-pear-raw')],
    how: { en: 'Simmer together in 600 ml of water for 20 minutes. The pear is sweet enough: leave the rock sugar out.', zh: '加 600 毫升水同煮 20 分钟。梨本身够甜,不必加冰糖。' },
    nature: 'cool',
    qualities: ['moistening'],
    tradition: { en: 'Autumn’s classic: tradition describes pear and lily bulb as moistening when the air turns dry.', zh: '秋季的经典:传统认为梨与百合皆能润燥。' },
    suits: { constitutions: ['yin_deficient'], seasons: ['autumn'], weather: ['dry'] },
    lessFor: ['yang_deficient', 'phlegm_damp'],
    cautions: [],
    allergens: [],
    caffeine: false,
    sweetened: false,
    herbal: true,
  },
  {
    id: 'perilla-ginger',
    name: { en: 'Perilla and ginger tea', zh: '紫苏生姜茶' },
    ingredients: [listed('紫苏', 'perilla leaves', 'a few leaves (about 3 g dried)', '几片(干品约 3 克)'), listed('生姜', 'fresh ginger', 'three thin slices', '薄片 3 片', 'ginger-raw')],
    how: { en: 'Pour freshly boiled water over both and cover for five minutes. Drink hot.', zh: '沸水冲入,加盖焖 5 分钟,趁热喝。' },
    nature: 'warm',
    qualities: ['moving', 'pungent'],
    tradition: { en: 'A warming kitchen brew for cold, wet days; tradition also serves perilla with crab and other cold-natured seafood.', zh: '阴冷潮湿天气里的温热茶饮;传统上也用紫苏搭配螃蟹等寒性海鲜。' },
    suits: { constitutions: ['yang_deficient'], seasons: ['winter'], weather: ['cold', 'wet'] },
    lessFor: ['yin_deficient', 'damp_heat'],
    cautions: [],
    allergens: [],
    caffeine: false,
    sweetened: false,
    herbal: true,
  },
  {
    id: 'ginger-jujube',
    name: { en: 'Ginger and red date tea', zh: '姜枣茶' },
    ingredients: [listed('生姜', 'fresh ginger', 'three to four slices (about 8 g)', '3–4 片(约 8 克)', 'ginger-raw'), listed('大枣', 'red dates (jujube)', 'three, slit open (about 15 g)', '3 枚,掰开(约 15 克)', 'jujube-dried')],
    recipeId: 'ginger-jujube-tea',
    how: { en: 'Simmer for ten minutes. The dates sweeten it: the brown sugar of the usual recipe can be left out.', zh: '小火煮 10 分钟。红枣已有甜味,常见做法里的红糖可以不放。' },
    nature: 'warm',
    qualities: ['strengthening'],
    tradition: { en: 'The household warm-up: tradition describes ginger as warming and red dates as strengthening.', zh: '家常的暖身茶:传统认为生姜温中、大枣益气。' },
    suits: { constitutions: ['yang_deficient', 'qi_deficient'], seasons: ['winter'], weather: ['cold', 'wet'] },
    lessFor: ['yin_deficient', 'damp_heat'],
    cautions: [],
    allergens: [],
    caffeine: false,
    sweetened: true,
    herbal: true,
  },
  {
    id: 'citron-tangerine',
    name: { en: 'Fingered citron and tangerine peel tea', zh: '佛手橘皮茶' },
    ingredients: [listed('佛手', 'dried fingered citron (Buddha’s hand)', 'two or three slices (about 3 g)', '2–3 片(约 3 克)'), listed('橘皮', 'dried tangerine peel', 'a small piece (about 2 g)', '一小片(约 2 克)')],
    how: { en: 'Steep in freshly boiled water for ten minutes.', zh: '沸水焖泡 10 分钟。' },
    nature: 'warm',
    qualities: ['moving'],
    tradition: { en: 'Two fragrant citrus peels: tradition reaches for them when the mood is low and the chest feels tight.', zh: '两味芳香的柑橘类果皮:传统上用于情绪不舒、胸闷不畅之时。' },
    suits: { constitutions: ['qi_stagnation'], seasons: ['spring'], weather: [] },
    lessFor: ['yin_deficient'],
    cautions: [],
    allergens: [],
    caffeine: false,
    sweetened: false,
    herbal: true,
  },
  {
    id: 'smoked-plum',
    name: { en: 'Smoked plum drink (suanmeitang)', zh: '酸梅汤' },
    ingredients: [listed('乌梅', 'smoked plums', 'four or five (about 15 g)', '4–5 枚(约 15 克)'), listed('山楂', 'dried hawthorn slices', 'a small handful (about 10 g)', '一小把(约 10 克)'), listed('橘皮', 'dried tangerine peel', 'a small piece (about 3 g)', '一小片(约 3 克)')],
    how: { en: 'Simmer in a litre of water for 30 minutes, strain and chill. Shop versions are heavily sweetened: at home, use a little sugar or none.', zh: '加 1 升水小火煮 30 分钟,滤渣后放凉。市售的往往很甜,自己做时少放糖或不放糖。' },
    nature: 'neutral',
    qualities: ['moistening'],
    tradition: { en: 'The traditional summer cooler of northern China, described as thirst-quenching.', zh: '北方传统的消暑饮品,传统认为能生津止渴。' },
    suits: { constitutions: ['yin_deficient'], seasons: ['summer'], weather: ['hot'] },
    lessFor: [],
    cautions: [SOUR],
    allergens: [],
    caffeine: false,
    sweetened: true,
    herbal: true,
  },
  {
    id: 'red-date-goji',
    name: { en: 'Red date and goji tea', zh: '红枣枸杞茶' },
    ingredients: [listed('大枣', 'red dates (jujube)', 'three, slit open (about 15 g)', '3 枚,掰开(约 15 克)', 'jujube-dried'), listed('枸杞子', 'goji berries', 'a heaped teaspoon (about 8 g)', '一满茶匙(约 8 克)', 'goji-berries-dried')],
    recipeId: 'red-date-goji-tea',
    how: { en: 'Steep in freshly boiled water for ten minutes, or simmer for five.', zh: '沸水焖泡 10 分钟,或小火煮 5 分钟。' },
    nature: 'warm',
    qualities: ['strengthening', 'moistening'],
    tradition: { en: 'A gentle everyday brew: tradition describes red dates as strengthening and goji as nourishing.', zh: '平和的日常茶饮:传统认为大枣益气、枸杞滋养。' },
    suits: { constitutions: ['qi_deficient'], seasons: ['winter', 'spring'], weather: ['cold'] },
    lessFor: ['damp_heat', 'phlegm_damp'],
    cautions: [],
    allergens: [],
    caffeine: false,
    sweetened: false,
    herbal: true,
  },
  {
    id: 'longan-red-date',
    name: { en: 'Longan and red date tea', zh: '桂圆红枣茶' },
    ingredients: [listed('龙眼肉(桂圆)', 'dried longan', 'five or six (about 10 g)', '5–6 粒(约 10 克)', 'longan-dried'), listed('大枣', 'red dates (jujube)', 'two or three (about 12 g)', '2–3 枚(约 12 克)', 'jujube-dried')],
    recipeId: 'longan-red-date-tea',
    how: { en: 'Simmer for ten minutes. It is naturally sweet: no sugar.', zh: '小火煮 10 分钟。本身已甜,不必加糖。' },
    nature: 'warm',
    qualities: ['strengthening'],
    tradition: { en: 'The warmest of the household brews: tradition keeps longan for cold weather and for people who feel the cold.', zh: '家常茶饮里最偏温的一款:传统上桂圆宜于寒冷时节与怕冷的人。' },
    suits: { constitutions: ['yang_deficient', 'qi_deficient'], seasons: ['winter'], weather: ['cold'] },
    lessFor: ['yin_deficient', 'damp_heat', 'phlegm_damp'],
    cautions: [],
    allergens: [],
    caffeine: false,
    sweetened: false,
    herbal: true,
  },
  {
    id: 'mung-bean-soup',
    name: { en: 'Mung bean soup', zh: '绿豆汤' },
    ingredients: [food('绿豆', 'mung beans', 'three tablespoons (about 40 g dry)', '三汤匙(干豆约 40 克)', 'mung-beans-cooked')],
    recipeId: 'mung-bean-soup',
    how: { en: 'Simmer in a litre of water until the beans just split, about 20 minutes. The usual recipe adds sugar: it is as refreshing without.', zh: '加 1 升水煮到豆子刚开花,约 20 分钟。常见做法会加糖,不加同样清爽。' },
    nature: 'cool',
    qualities: ['draining', 'light'],
    tradition: { en: 'China’s best-known summer cooler, traditionally served in the hottest weeks.', zh: '最广为人知的消暑汤饮,传统上在最热的几周里喝。' },
    suits: { constitutions: ['damp_heat'], seasons: ['summer'], weather: ['hot', 'humid'] },
    lessFor: ['yang_deficient', 'qi_deficient'],
    cautions: [],
    allergens: [],
    caffeine: false,
    sweetened: true,
    herbal: false,
  },
];

export const getTea = (id: string): Tea | undefined => TEAS.find((t) => t.id === id);

/** Said wherever teas are shown. */
export const TEA_NOTES = {
  amount: { en: 'A cup or two a day is the ordinary household amount. More is not better, and none of these replaces water.', zh: '每天一两杯是家常的量。并非越多越好,它们也都不能代替白水。' },
  newToYou: { en: 'New to an ingredient? Try a small amount first, and stop if it does not agree with you.', zh: '第一次尝试某种食材时,先少量试试,不适就停。' },
  noDecoctions: {
    en: 'ZiXi does not suggest prescription decoctions or herbal formulas. Those are medicines: a registered TCM practitioner chooses them for one person after an examination. What you see here are everyday drinks made from ordinary foods and from items China’s food-and-medicine list allows as food.',
    zh: '紫析不提供处方汤剂或中药方剂。那是药物,需由注册中医师在诊察后为个人拟定。这里列出的只是家常茶饮,原料是普通食物以及"既是食品又是药品"名单内可作食品的品种。',
  },
  noSlimming: {
    en: 'No tea makes a person lose weight. An unsweetened drink helps only where it takes the place of a sweetened one.',
    zh: '没有哪种茶能让人减重。无糖茶饮的帮助,仅在于它替代了含糖饮料。',
  },
} as const;

export interface TeaContext {
  constitution: { primary: ConstitutionId; secondary: readonly ConstitutionId[] } | null;
  /** the season whose tradition applies where the person lives; null in the tropics */
  season: Season | null;
  reading: WeatherReading | null;
  eligibility: WellnessEligibility;
  constraints: DietConstraints;
  /** the person is working towards a weight target */
  weightGoal: boolean;
}

export interface TeaSuggestion {
  tea: Tea;
  score: number;
  reasons: Reason[];
  cautions: Text[];
}

const SEASON_NAMES: Record<Season, Text> = { spring: { en: 'spring', zh: '春季' }, summer: { en: 'summer', zh: '夏季' }, autumn: { en: 'autumn', zh: '秋季' }, winter: { en: 'winter', zh: '冬季' } };
const SIGN_NAMES: Record<WeatherSign, Text> = { hot: { en: 'hot', zh: '炎热' }, cold: { en: 'cold', zh: '寒冷' }, humid: { en: 'humid', zh: '潮湿' }, dry: { en: 'dry', zh: '干燥' }, wet: { en: 'wet', zh: '有雨' } };

export const weatherSigns = (r: WeatherReading): WeatherSign[] => [r.thermal === 'hot' ? 'hot' : null, r.thermal === 'cold' || r.thermal === 'cool' ? 'cold' : null, r.humid ? 'humid' : null, r.dry ? 'dry' : null, r.wet ? 'wet' : null].filter((s): s is WeatherSign => s !== null);

/** Whether this person may be offered this drink at all: screening, allergens and their own exclusions. */
export function teaAllowed(tea: Tea, ctx: Pick<TeaContext, 'eligibility' | 'constraints'>): boolean {
  if (!ctx.eligibility.tradition) return false;
  if (!ctx.eligibility.medicinalRecipes && (tea.herbal || (tea.recipeId !== undefined && getRecipe(tea.recipeId)?.kind === 'medicinal'))) return false;
  if (tea.allergens.some((a) => ctx.constraints.allergens.includes(a))) return false;
  for (const ingredient of tea.ingredients) {
    if (!ingredient.foodId) continue;
    const entry = getFood(ingredient.foodId);
    if (entry && !foodAllowed(entry, ctx.constraints)) return false;
  }
  return true;
}

/**
 * The drinks that suit this person today, best first, each with its reasons. A drink the tradition steers the
 * person's constitution away from is left out; so is a warming brew on a hot day and a cold-natured one on a
 * cold day. With nothing switched on the list is the plain everyday drinks.
 */
export function suggestTeas(ctx: TeaContext, limit = 4): TeaSuggestion[] {
  const signs = ctx.reading ? weatherSigns(ctx.reading) : [];
  const out: TeaSuggestion[] = [];
  for (const tea of TEAS) {
    if (!teaAllowed(tea, ctx)) continue;
    const reasons: Reason[] = [reason('tradition', 'engine', tea.tradition.en, tea.tradition.zh)];
    let score = 0;
    const c = ctx.constitution;
    if (c) {
      if (tea.lessFor.includes(c.primary)) continue;
      if (tea.suits.constitutions.includes(c.primary)) {
        score += 3;
        reasons.push(reason('tradition', 'constitution', 'Suits the constitution you chose.', '与你选择的体质相合。'));
      }
      const second = c.secondary.find((id) => tea.suits.constitutions.includes(id));
      if (second) score += 1.5;
      if (c.secondary.some((id) => tea.lessFor.includes(id))) score -= 1.5;
    }
    if (ctx.reading) {
      if (ctx.reading.thermal === 'hot' && (tea.nature === 'warm' || tea.nature === 'hot')) continue;
      if (ctx.reading.thermal === 'cold' && (tea.nature === 'cool' || tea.nature === 'cold')) continue;
      const matched = signs.filter((s) => tea.suits.weather.includes(s));
      if (matched.length) {
        score += 2;
        reasons.push(reason('tradition', 'weather', `Tradition reaches for it in ${matched.map((s) => SIGN_NAMES[s].en).join(', ')} weather, as today.`, `传统上宜于${matched.map((s) => SIGN_NAMES[s].zh).join('、')}的天气,正如今天。`));
      }
    }
    if (ctx.season && tea.suits.seasons.includes(ctx.season)) {
      score += 2;
      reasons.push(reason('tradition', 'season', `A ${SEASON_NAMES[ctx.season].en} drink by tradition.`, `传统上的${SEASON_NAMES[ctx.season].zh}饮品。`));
    }
    if (!tea.sweetened && !tea.caffeine) score += 0.25;
    if (ctx.weightGoal) {
      reasons.push(
        tea.sweetened
          ? reason('science', 'goal', 'The usual recipe carries sugar, which counts towards your added-sugar limit: make it without.', '常见做法含糖,会计入你的添加糖限量:请不加糖。')
          : reason('science', 'goal', 'Unsweetened, so it adds almost no energy. It does not cause weight loss; it helps only where it replaces a sweetened drink.', '不加糖,几乎不含能量。它不会让人减重,只在替代含糖饮料时才有帮助。'),
      );
    }
    const cautions = [...tea.cautions];
    if (tea.recipeId && !getRecipe(tea.recipeId)) continue;
    out.push({ tea, score, reasons, cautions });
  }
  return out.sort((a, b) => b.score - a.score || a.tea.id.localeCompare(b.tea.id)).slice(0, limit);
}
