/**
 * Singapore rules.
 *
 * Read on 2026-12-05 from HealthHub (the Ministry of Health and Health Promotion Board's public health portal)
 * and the Health Promotion Board's own site. Where a page carries a "last reviewed" date, that is the rule's
 * effective date; an undated page gets the date it was read.
 *
 * Not everything has a Singapore value. The Recommended Dietary Allowances page lists no protein or zinc row,
 * and HealthHub's pages disagree on total fat, so those rules are present but inactive: the engine then shows
 * another jurisdiction's figure, labelled as such.
 */
import type { ReferenceType } from '../ontology.js';
import type { PolicyRule, QuantityId, Sex } from '../registry.js';

const RETRIEVED = '2026-12-05';
const RDA_URL = 'https://www.healthhub.sg/live-healthy/recommended_dietary_allowances';
const RDA_VERSION = 'Recommended Dietary Allowances for Normal Healthy Persons in Singapore (Adults); HealthHub page last reviewed 15 November 2022';
const EAT_LESS_URL = 'https://www.healthhub.sg/programmes/nutrition-hub/eat-less';
const TRANS_FAT_URL = 'https://www.healthhub.sg/well-being-and-lifestyle/food-diet-and-nutrition/the-skinny-on-trans-fats';
const FIBRE_URL = 'https://www.healthhub.sg/live-healthy/more-fibre-for-a-fit-and-fabulous-you';

type Band = readonly [min: number, max: number | null];
/** the first table's age bands: 18 to under 30, 30 to under 60, 60 and over */
const A: readonly [Band, Band, Band] = [[18, 29], [30, 59], [60, null]];
/** the second table's age bands: 19 to 50, 51 to 65, over 65 */
const B: readonly [Band, Band, Band] = [[19, 50], [51, 65], [66, null]];

const rda = (quantity: QuantityId, sex: Sex | null, band: Band, value: number, unit: string, note?: string): PolicyRule => ({
  policy_id: `sg.rda.${quantity}.${sex ?? 'all'}.${band[0]}-${band[1] ?? 'up'}`,
  jurisdiction: 'SG',
  guideline_version: RDA_VERSION,
  population: { minimum_age: band[0], maximum_age: band[1], ...(sex ? { sex } : {}), life_stage: 'adult' },
  nutrient_id: quantity,
  reference_type: 'RDA',
  value,
  unit,
  source_url: RDA_URL,
  clinical_review_status: 'source_verified',
  effective_date: '2022-11-15',
  retrieved: RETRIEVED,
  ...(note ? { note } : {}),
});

type Triple = readonly [number, number, number];
const same = (n: number): Triple => [n, n, n];
const rows = (quantity: QuantityId, unit: string, bands: readonly [Band, Band, Band], male: Triple, female: Triple, note?: string): PolicyRule[] =>
  bands.flatMap((band, i) => [rda(quantity, 'male', band, male[i] as number, unit, note), rda(quantity, 'female', band, female[i] as number, unit, note)]);

const advice = (key: string, quantity: QuantityId, type: ReferenceType, value: number | null, unit: string, version: string, url: string, effective: string, quote: string | null, extra: Partial<PolicyRule> = {}): PolicyRule => ({
  policy_id: `sg.hpb.${key}`,
  jurisdiction: 'SG',
  guideline_version: version,
  population: { minimum_age: 18, maximum_age: null, life_stage: 'adult' },
  nutrient_id: quantity,
  reference_type: type,
  value,
  unit,
  source_url: url,
  ...(quote ? { source_quote: quote } : {}),
  clinical_review_status: value === null ? 'pending' : 'source_verified',
  effective_date: effective,
  retrieved: RETRIEVED,
  ...extra,
});

const missing = (quantity: QuantityId, why: string): PolicyRule => ({
  policy_id: `sg.rda.${quantity}.pending`,
  jurisdiction: 'SG',
  guideline_version: RDA_VERSION,
  population: { minimum_age: 18, maximum_age: null, life_stage: 'adult' },
  nutrient_id: quantity,
  reference_type: 'RDA',
  value: null,
  unit: quantity.endsWith('_g') ? 'g/day' : 'mg/day',
  source_url: RDA_URL,
  clinical_review_status: 'pending',
  effective_date: '2022-11-15',
  retrieved: RETRIEVED,
  note: why,
});

export const SG_RULES: PolicyRule[] = [
  // ---- Recommended Dietary Allowances, first table (18-<30, 30-<60, 60+)
  ...rows('iron_mg', 'mg/day', A, same(8), [18, 18, 8]),
  ...rows('vitamin_a_ug', 'µg retinol equivalents/day', A, same(750), same(750)),
  ...rows('vitamin_d_ug', 'µg/day', A, same(2.5), same(2.5), 'The page notes: "2.5mcg of Vitamin D is only applicable to Singapore, which is a tropical country". It assumes regular sun exposure; people who get little sun may need more and should ask a clinician.'),
  ...rows('thiamin_mg', 'mg/day', A, [1.18, 1.16, 0.98], [0.84, 0.86, 0.8]),
  ...rows('riboflavin_mg', 'mg/day', A, [1.77, 1.74, 1.47], [1.26, 1.29, 1.2]),
  ...rows('niacin_mg', 'mg niacin equivalents/day', A, [19.5, 19.1, 16.2], [13.9, 14.2, 13.2]),
  // ---- second table (19-50, 51-65, over 65)
  ...rows('vitamin_b12_ug', 'µg/day', B, same(2.4), same(2.4)),
  ...rows('vitamin_b6_mg', 'mg/day', B, [1.3, 1.7, 1.7], [1.3, 1.5, 1.5]),
  ...rows('vitamin_c_mg', 'mg/day', B, same(105), same(85)),
  ...rows('folate_ug', 'µg/day', B, same(400), same(400), 'The table lists this as folic acid.'),
  rda('calcium_mg', null, [19, 50], 800, 'mg/day'),
  rda('calcium_mg', null, [51, null], 1000, 'mg/day'),
  missing('protein_g', 'The HealthHub Recommended Dietary Allowances page has no protein row.'),
  missing('zinc_mg', 'The HealthHub Recommended Dietary Allowances page has no zinc row.'),

  // ---- Health Promotion Board advice for adults
  advice('sodium_mg', 'sodium_mg', 'GUIDELINE_LIMIT', 2000, 'mg/day', 'HealthHub Nutrition Hub: Reduce Your Salt And Sugar Intake', EAT_LESS_URL, RETRIEVED, '95% of residents exceed the recommended daily limit of 2,000mg'),
  advice(
    'salt_g',
    'salt_g',
    'GUIDELINE_LIMIT',
    5,
    'g/day',
    'Health Promotion Board: Less Salt More Taste',
    'https://www.hpb.gov.sg/newsroom/less-salt-more-taste-a-national-movement-to-reduce-sodium-in-dishes/',
    RETRIEVED,
    "World Health Organization's recommended daily limit of 2,000mg per day (5 grams or about a teaspoon of salt)",
    { note: 'The Health Promotion Board presents this as the World Health Organization limit.' },
  ),
  advice('added_sugars_pct_energy', 'added_sugars_pct_energy', 'GUIDELINE_LIMIT', 10, '% of energy', 'HealthHub Nutrition Hub: Reduce Your Salt And Sugar Intake', EAT_LESS_URL, RETRIEVED, 'no more than 10 percent of our daily energy intake. For most adults, that is about 10 teaspoons (50g)', {
    note: 'The page speaks of "sugar" intake; it adds that 5 teaspoons (25 g) is the ideal.',
  }),
  advice('sat_fat_pct_energy', 'sat_fat_pct_energy', 'GUIDELINE_LIMIT', 10, '% of energy', 'HealthHub: The Skinny on Trans Fats (reviewed 2021)', TRANS_FAT_URL, '2021-12-31', 'Saturated fat intake should contribute to less than 10% of your total energy intake.'),
  advice('trans_fat_g', 'trans_fat_g', 'GUIDELINE_LIMIT', 2, 'g/day', 'HealthHub: The Skinny on Trans Fats (reviewed 2021)', TRANS_FAT_URL, '2021-12-31', 'Trans fat intake should be less than 2g/day, as per the World Health Organisation (WHO) guideline.'),
  advice('fat_pct_energy', 'fat_pct_energy', 'AMDR', null, '% of energy', 'HealthHub (pages disagree)', 'https://www.healthhub.sg/well-being-and-lifestyle/food-diet-and-nutrition/getting-the-fats-right', RETRIEVED, null, {
    note: 'HealthHub gives 25-30% of energy on one page (reviewed 2025) and 30-35% on two others. Left without a value until the Health Promotion Board position is confirmed.',
  }),
  { ...advice('fibre_g.female', 'fibre_g', 'GUIDELINE_TARGET', 20, 'g/day', 'HealthHub: More Fibre for a Fit and Fabulous You', FIBRE_URL, RETRIEVED, 'the recommended fibre intake is 20g for women and 26g for men'), population: { minimum_age: 18, maximum_age: null, sex: 'female', life_stage: 'adult' } },
  { ...advice('fibre_g.male', 'fibre_g', 'GUIDELINE_TARGET', 26, 'g/day', 'HealthHub: More Fibre for a Fit and Fabulous You', FIBRE_URL, RETRIEVED, 'the recommended fibre intake is 20g for women and 26g for men'), population: { minimum_age: 18, maximum_age: null, sex: 'male', life_stage: 'adult' } },
];

/** Food-pattern messages for the interface (not numeric rules), each with the page it was read on. */
export const SG_GUIDELINE_MESSAGES = [
  { id: 'sg.plate', en: 'My Healthy Plate: fill half the plate with fruit and vegetables, a quarter with wholegrains and a quarter with protein foods.', zh: '我的健康餐盘:半盘蔬果,四分之一全谷物,四分之一蛋白质食物。', source_url: 'https://www.healthhub.sg/programmes/nutrition-hub/eat-more' },
  { id: 'sg.fruit_veg', en: 'At least 2 servings of fruit and 2 servings of vegetables every day.', zh: '每天至少 2 份水果、2 份蔬菜。', source_url: 'https://www.healthhub.sg/well-being-and-lifestyle/food-diet-and-nutrition/dietary_guidelines_adults' },
  { id: 'sg.wholegrains', en: 'At least two servings of rice and alternatives should come from wholegrain food.', zh: '主食中至少两份来自全谷物。', source_url: 'https://www.healthhub.sg/well-being-and-lifestyle/food-diet-and-nutrition/dietary_guidelines_adults' },
  { id: 'sg.water', en: 'Make water your drink of choice.', zh: '首选白水。', source_url: 'https://www.healthhub.sg/programmes/nutrition-hub/eat-more' },
  { id: 'sg.oils', en: 'Oils that are lower in saturated fat (canola, soy and olive oils) are better for your health.', zh: '选用饱和脂肪较低的油(芥花籽油、大豆油、橄榄油)。', source_url: 'https://www.healthhub.sg/programmes/nutrition-hub/eat-more' },
  { id: 'sg.activity', en: 'Adults should aim for at least 150 minutes of moderate-intensity aerobic activity per week.', zh: '成年人每周至少进行 150 分钟中等强度有氧活动。', source_url: 'https://www.healthhub.sg/programmes/nutrition-hub/eat-more' },
] as const;
