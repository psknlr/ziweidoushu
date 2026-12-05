/**
 * China (mainland) rules.
 *
 * Nutrient references: "Chinese Dietary Reference Intakes" (2023 edition), read on 2026-12-05 in the summary
 * tables the Chinese Nutrition Society publishes at https://www.cnsoc.org/drpostand/ (tables 9-14 and 20-21,
 * adults 18-74). Those tables are images, so the values were transcribed by eye; calcium, sodium and potassium
 * were cross-checked against a China CDC Weekly table. Where the printed tables disagree with each other the
 * rule is left inactive. Ages 75 and over were not transcribed.
 *
 * Food-pattern advice: "Dietary Guidelines for Chinese Residents (2022)" (中国居民膳食指南 2022), read the same
 * day on the Society's guideline site. A fifth revision is in preparation.
 *
 * The 2023 edition's day of issue is not stated in the tables; its rules carry the last day of the edition year.
 */
import type { ReferenceType } from '../ontology.js';
import type { PolicyRule, QuantityId, ReviewStatus, Sex } from '../registry.js';

const RETRIEVED = '2026-12-05';
const DRI_URL = 'https://www.cnsoc.org/drpostand/';
const DRI_VERSION = 'Chinese Dietary Reference Intakes (2023 edition), Chinese Nutrition Society summary tables 9-14 and 20-21';
const CDG_URL = 'http://dg.cnsoc.org/article/04/RMAbPdrjQ6CGWTwmo62hQg.html';
const CDG_VERSION = 'Dietary Guidelines for Chinese Residents (2022)';

type Band = readonly [min: number, max: number | null];
const B18_29: Band = [18, 29];
const B30_49: Band = [30, 49];
const B50_64: Band = [50, 64];
const B65_74: Band = [65, 74];
const B18_64: Band = [18, 64];
const B18_49: Band = [18, 49];
const B30_64: Band = [30, 64];
const B30_74: Band = [30, 74];
const B18_74: Band = [18, 74];

const dri = (quantity: QuantityId, type: ReferenceType, sex: Sex | null, band: Band, value: number, unit: string, extra: Partial<PolicyRule> = {}): PolicyRule => ({
  policy_id: `cn.dri.${quantity}.${type.toLowerCase()}.${sex ?? 'all'}.${band[0]}-${band[1] ?? 'up'}`,
  jurisdiction: 'CN',
  guideline_version: DRI_VERSION,
  population: { minimum_age: band[0], maximum_age: band[1], ...(sex ? { sex } : {}), life_stage: 'adult' },
  nutrient_id: quantity,
  reference_type: type,
  value,
  unit,
  source_url: DRI_URL,
  clinical_review_status: 'source_verified' satisfies ReviewStatus,
  effective_date: '2023-12-31',
  retrieved: RETRIEVED,
  ...extra,
});

const both = (quantity: QuantityId, type: ReferenceType, band: Band, male: number, female: number, unit: string, extra: Partial<PolicyRule> = {}): PolicyRule[] => [
  dri(quantity, type, 'male', band, male, unit, extra),
  dri(quantity, type, 'female', band, female, unit, extra),
];

const cdg = (key: string, quantity: QuantityId, type: ReferenceType, value: number, unit: string, quote: string | null, extra: Partial<PolicyRule> = {}): PolicyRule => ({
  policy_id: `cn.cdg2022.${key}`,
  jurisdiction: 'CN',
  guideline_version: CDG_VERSION,
  population: { minimum_age: 18, maximum_age: null, life_stage: 'adult' },
  nutrient_id: quantity,
  reference_type: type,
  value,
  unit,
  source_url: CDG_URL,
  ...(quote ? { source_quote: quote } : {}),
  clinical_review_status: 'source_verified',
  effective_date: '2022-04-26',
  retrieved: RETRIEVED,
  ...extra,
});

const U_AMDR = 'The reference intakes give this as the upper end of the acceptable range.';

export const CN_RULES: PolicyRule[] = [
  // ---- protein
  ...both('protein_g', 'RNI', B18_64, 65, 55, 'g/day'),
  ...both('protein_g', 'RNI', B65_74, 72, 62, 'g/day'),
  { ...dri('protein_pct_energy', 'AMDR', null, B18_64, 10, '% of energy'), value_max: 20 },
  { ...dri('protein_pct_energy', 'AMDR', null, B65_74, 15, '% of energy'), value_max: 20 },
  { ...dri('carbohydrate_pct_energy', 'AMDR', null, B18_74, 50, '% of energy'), value_max: 65 },
  { ...dri('fat_pct_energy', 'AMDR', null, B18_74, 20, '% of energy'), value_max: 30 },
  dri('sat_fat_pct_energy', 'GUIDELINE_LIMIT', null, B18_74, 10, '% of energy', { note: U_AMDR }),
  dri('added_sugars_pct_energy', 'GUIDELINE_LIMIT', null, B18_74, 10, '% of energy', { note: U_AMDR }),
  { ...dri('fibre_g', 'AI', null, B18_74, 25, 'g/day'), value_max: 30 },
  { ...dri('epa_dha_g', 'AMDR', null, B18_74, 0.25, 'g/day', { note: 'EPA and DHA together.' }), value_max: 2 },

  // ---- minerals
  dri('calcium_mg', 'EAR', null, B18_74, 650, 'mg/day'),
  dri('calcium_mg', 'RNI', null, B18_74, 800, 'mg/day'),
  dri('calcium_mg', 'UL', null, B18_74, 2000, 'mg/day', { applies_to: 'total_intake' }),
  dri('iron_mg', 'RNI', 'male', B18_74, 12, 'mg/day'),
  dri('iron_mg', 'RNI', 'female', B18_49, 18, 'mg/day'),
  dri('iron_mg', 'RNI', 'female', B50_64, 10, 'mg/day', { population: { minimum_age: 50, maximum_age: 64, sex: 'female', life_stage: 'adult', applicability_criteria: 'not menstruating' }, note: 'The table gives 10 mg for women who no longer menstruate and 18 mg for women who still do.' }),
  dri('iron_mg', 'RNI', 'female', B65_74, 10, 'mg/day'),
  dri('zinc_mg', 'RNI', 'male', B18_29, 12.5, 'mg/day', {
    clinical_review_status: 'transcribed',
    note: 'The table for men aged 18-29 prints 12.5 mg where every other adult table prints 12.0 mg. Inactive until the edition itself is checked.',
  }),
  dri('zinc_mg', 'RNI', 'male', B30_74, 12, 'mg/day'),
  dri('zinc_mg', 'RNI', 'female', B18_74, 8.5, 'mg/day'),
  dri('magnesium_mg', 'RNI', null, B18_29, 330, 'mg/day'),
  dri('magnesium_mg', 'RNI', null, B30_64, 320, 'mg/day'),
  dri('magnesium_mg', 'RNI', null, B65_74, 310, 'mg/day'),
  dri('selenium_ug', 'RNI', null, B18_74, 60, 'µg/day'),
  dri('iodine_ug', 'RNI', null, B18_74, 120, 'µg/day'),
  dri('potassium_mg', 'AI', null, B18_74, 2000, 'mg/day'),
  dri('potassium_mg', 'PI', null, B18_74, 3600, 'mg/day'),
  dri('sodium_mg', 'AI', null, B18_64, 1500, 'mg/day'),
  dri('sodium_mg', 'AI', null, B65_74, 1400, 'mg/day'),
  dri('sodium_mg', 'PI', null, B18_64, 2000, 'mg/day', { note: 'Proposed intake for preventing chronic disease: at or below this amount.' }),
  dri('sodium_mg', 'PI', null, B65_74, 1900, 'mg/day', { note: 'Proposed intake for preventing chronic disease: at or below this amount.' }),

  // ---- vitamins
  dri('vitamin_a_ug', 'RNI', 'male', B18_49, 770, 'µg RAE/day'),
  dri('vitamin_a_ug', 'RNI', 'male', B50_64, 750, 'µg RAE/day'),
  dri('vitamin_a_ug', 'RNI', 'male', B65_74, 730, 'µg RAE/day'),
  dri('vitamin_a_ug', 'RNI', 'female', B18_64, 660, 'µg RAE/day'),
  dri('vitamin_a_ug', 'RNI', 'female', B65_74, 640, 'µg RAE/day'),
  dri('vitamin_d_ug', 'RNI', null, B18_64, 10, 'µg/day'),
  dri('vitamin_d_ug', 'RNI', null, B65_74, 15, 'µg/day'),
  dri('vitamin_c_mg', 'RNI', null, B18_74, 100, 'mg/day'),
  dri('vitamin_c_mg', 'PI', null, B18_74, 200, 'mg/day'),
  dri('vitamin_c_mg', 'UL', null, B18_74, 2000, 'mg/day', { applies_to: 'total_intake' }),
  ...both('thiamin_mg', 'RNI', B18_74, 1.4, 1.2, 'mg/day'),
  ...both('riboflavin_mg', 'RNI', B18_74, 1.4, 1.2, 'mg/day'),
  dri('folate_ug', 'RNI', null, B18_74, 400, 'µg DFE/day'),

  // ---- Dietary Guidelines for Chinese Residents (2022)
  cdg('salt_g', 'salt_g', 'GUIDELINE_LIMIT', 5, 'g/day', null, { note: 'Less than 5 g of salt a day; read from the 2022 food guide pagoda image.', source_url: 'http://dg.cnsoc.org/upload/affix/20220426154943388.jpg' }),
  { ...cdg('cooking_oil_g', 'cooking_oil_g', 'GUIDELINE_TARGET', 25, 'g/day', null, { note: 'Cooking oil, 25-30 g a day; read from the 2022 food guide pagoda image.', source_url: 'http://dg.cnsoc.org/upload/affix/20220426154943388.jpg' }), value_max: 30 },
  cdg('added_sugars_g', 'added_sugars_g', 'GUIDELINE_LIMIT', 50, 'g/day', '每天不超过50g，最好控制在25g以下', { note: 'No more than 50 g of added sugar a day, ideally under 25 g.' }),
  cdg('trans_fat_g', 'trans_fat_g', 'GUIDELINE_LIMIT', 2, 'g/day', null, { note: 'No more than 2 g of trans fatty acids a day.' }),
  cdg('alcohol_g', 'alcohol_g', 'GUIDELINE_LIMIT', 15, 'g/day', '一天饮用的酒精量不超过15g', { note: 'Adults who drink: no more than 15 g of alcohol in a day.' }),
];

/** The 2022 food guide pagoda (中国居民平衡膳食宝塔), amounts per day for 1,600-2,400 kcal. */
export const CN_PAGODA = [
  { id: 'cereals', en: 'Cereals', zh: '谷类', low: 200, high: 300, unit: 'g', detail: { en: 'including 50-150 g of whole grains and mixed beans', zh: '其中全谷物和杂豆 50~150 克' } },
  { id: 'tubers', en: 'Tubers', zh: '薯类', low: 50, high: 100, unit: 'g', detail: null },
  { id: 'vegetables', en: 'Vegetables', zh: '蔬菜类', low: 300, high: 500, unit: 'g', detail: { en: 'at least half of them dark-coloured', zh: '深色蔬菜占一半以上' } },
  { id: 'fruit', en: 'Fruit', zh: '水果类', low: 200, high: 350, unit: 'g', detail: null },
  { id: 'animal', en: 'Animal foods', zh: '动物性食物', low: 120, high: 200, unit: 'g', detail: { en: 'one egg a day; fish at least twice a week', zh: '每天一个鸡蛋;每周至少 2 次水产品' } },
  { id: 'dairy', en: 'Milk and dairy', zh: '奶及奶制品', low: 300, high: 500, unit: 'g', detail: null },
  { id: 'soy_nuts', en: 'Soybeans and nuts', zh: '大豆及坚果类', low: 25, high: 35, unit: 'g', detail: null },
  { id: 'oil', en: 'Cooking oil', zh: '油', low: 25, high: 30, unit: 'g', detail: null },
  { id: 'salt', en: 'Salt', zh: '盐', low: 0, high: 5, unit: 'g', detail: { en: 'less than 5 g', zh: '少于 5 克' } },
  { id: 'water', en: 'Water', zh: '水', low: 1500, high: 1700, unit: 'ml', detail: null },
] as const;

export const CN_PAGODA_SOURCE = { title: '中国居民平衡膳食宝塔(2022)', url: 'http://dg.cnsoc.org/upload/affix/20220426154943388.jpg' } as const;

/** The eight guidelines of the 2022 edition, for the interface. */
export const CN_GUIDELINE_MESSAGES = [
  { id: 'cn.cdg2022.1', zh: '食物多样,合理搭配', en: 'Eat a variety of foods in sensible combinations.' },
  { id: 'cn.cdg2022.2', zh: '吃动平衡,健康体重', en: 'Balance eating and activity; keep a healthy weight.' },
  { id: 'cn.cdg2022.3', zh: '多吃蔬果、奶类、全谷、大豆', en: 'Eat plenty of vegetables, fruit, dairy, whole grains and soybeans.' },
  { id: 'cn.cdg2022.4', zh: '适量吃鱼、禽、蛋、瘦肉', en: 'Eat fish, poultry, eggs and lean meat in moderation.' },
  { id: 'cn.cdg2022.5', zh: '少盐少油,控糖限酒', en: 'Less salt and oil; limit sugar and alcohol.' },
  { id: 'cn.cdg2022.6', zh: '规律进餐,足量饮水', en: 'Eat regular meals and drink enough water.' },
  { id: 'cn.cdg2022.7', zh: '会烹会选,会看标签', en: 'Learn to cook, choose and read labels.' },
  { id: 'cn.cdg2022.8', zh: '公筷分餐,杜绝浪费', en: 'Use serving chopsticks, share dishes hygienically, waste nothing.' },
].map((m) => ({ ...m, source_url: 'http://dg.cnsoc.org/article/04/J4-AsD_DR3OLQMnHG0-jZA.html' }));
