/**
 * United States rules.
 *
 * Nutrient references are the NASEM Dietary Reference Intakes as tabulated by USDA/HHS in "Dietary Guidelines
 * for Americans, 2020-2025", Appendix 1, Table A1-2 (a US Government work), read from the published PDF on
 * 2026-12-05. Food-pattern advice is from "Dietary Guidelines for Americans, 2025-2030" (January 2026), read the
 * same day. Each edition is a separate guideline_version so a rule can be retired when an edition replaces it.
 */
import type { NutrientId } from '../ontology.js';
import type { PolicyRule, QuantityId, Sex } from '../registry.js';
import type { ReferenceType } from '../ontology.js';

const DGA_2020_URL = 'https://www.dietaryguidelines.gov/sites/default/files/2020-12/Dietary_Guidelines_for_Americans_2020-2025.pdf';
const DGA_2025_URL = 'https://www.realfood.gov/documents/DGA.pdf';
const DRI_VERSION = 'NASEM Dietary Reference Intakes, as tabulated in Dietary Guidelines for Americans 2020-2025, Appendix 1, Table A1-2';
const DGA_2025_VERSION = 'Dietary Guidelines for Americans, 2025-2030';
const RETRIEVED = '2026-12-05';

type Band = readonly [min: number, max: number | null];
const B19_30: Band = [19, 30];
const B31_50: Band = [31, 50];
const B51_PLUS: Band = [51, null];
const B51_70: Band = [51, 70];
const B71_PLUS: Band = [71, null];
const ADULT: Band = [19, null];

const dri = (quantity: QuantityId, type: ReferenceType, sex: Sex | null, band: Band, value: number, unit: string, note?: string): PolicyRule => ({
  policy_id: `us.dri.${quantity}.${type.toLowerCase()}.${sex ?? 'all'}.${band[0]}-${band[1] ?? 'up'}`,
  jurisdiction: 'US',
  guideline_version: DRI_VERSION,
  population: { minimum_age: band[0], maximum_age: band[1], ...(sex ? { sex } : {}), life_stage: 'adult' },
  nutrient_id: quantity,
  reference_type: type,
  value,
  unit,
  source_url: DGA_2020_URL,
  clinical_review_status: 'source_verified',
  effective_date: '2020-12-29',
  retrieved: RETRIEVED,
  ...(note ? { note } : {}),
});

const DRI_2019_APPENDIX_URL = 'https://nap.nationalacademies.org/read/25353/chapter/28';
const ul = (quantity: QuantityId, band: Band, value: number, unit: string, appliesTo: NonNullable<PolicyRule['applies_to']> = 'total_intake', note?: string): PolicyRule => ({
  policy_id: `us.dri.${quantity}.ul.all.${band[0]}-${band[1] ?? 'up'}`,
  jurisdiction: 'US',
  guideline_version: 'NASEM Dietary Reference Intakes: Tolerable Upper Intake Levels (summary tables, Appendix J of Dietary Reference Intakes for Sodium and Potassium, 2019)',
  population: { minimum_age: band[0], maximum_age: band[1], life_stage: 'adult' },
  nutrient_id: quantity,
  reference_type: 'UL',
  value,
  unit,
  source_url: DRI_2019_APPENDIX_URL,
  source_quote: 'Unless otherwise specified, the UL represents total intake from food, water, and supplements.',
  clinical_review_status: 'source_verified',
  effective_date: '2019-03-05',
  retrieved: RETRIEVED,
  applies_to: appliesTo,
  ...(note ? { note } : {}),
});

/** One row of the table: women 19-30, 31-50, 51+, then men 19-30, 31-50, 51+. */
const row = (quantity: NutrientId, type: ReferenceType, unit: string, f: readonly [number, number, number], m: readonly [number, number, number]): PolicyRule[] => [
  dri(quantity, type, 'female', B19_30, f[0], unit),
  dri(quantity, type, 'female', B31_50, f[1], unit),
  dri(quantity, type, 'female', B51_PLUS, f[2], unit),
  dri(quantity, type, 'male', B19_30, m[0], unit),
  dri(quantity, type, 'male', B31_50, m[1], unit),
  dri(quantity, type, 'male', B51_PLUS, m[2], unit),
];

const same = (n: number): readonly [number, number, number] => [n, n, n];

const dga2025 = (key: string, quantity: QuantityId, type: ReferenceType, value: number, valueMax: number | null, unit: string, minAge: number, quote: string, note?: string): PolicyRule => ({
  policy_id: `us.dga2025.${key}`,
  jurisdiction: 'US',
  guideline_version: DGA_2025_VERSION,
  population: { minimum_age: minAge, maximum_age: null, life_stage: 'adult' },
  nutrient_id: quantity,
  reference_type: type,
  value,
  ...(valueMax !== null ? { value_max: valueMax } : {}),
  unit,
  source_url: DGA_2025_URL,
  source_quote: quote,
  clinical_review_status: 'source_verified',
  // the document is dated "January 2026" without a day
  effective_date: '2026-01-01',
  retrieved: RETRIEVED,
  ...(note ? { note } : {}),
});

export const US_RULES: PolicyRule[] = [
  // ---- macronutrients
  ...row('protein_g', 'RDA', 'g/day', same(46), same(56)),
  dri('carbohydrate_g', 'RDA', null, ADULT, 130, 'g/day'),
  dri('fibre_g_per_1000kcal', 'AI', null, ADULT, 14, 'g/1,000 kcal'),
  { ...dri('protein_pct_energy', 'AMDR', null, ADULT, 10, '% of energy'), value_max: 35 },
  { ...dri('carbohydrate_pct_energy', 'AMDR', null, ADULT, 45, '% of energy'), value_max: 65 },
  { ...dri('fat_pct_energy', 'AMDR', null, ADULT, 20, '% of energy'), value_max: 35 },
  ...row('linoleic_g', 'AI', 'g/day', [12, 12, 11], [17, 17, 14]),
  ...row('linolenic_g', 'AI', 'g/day', same(1.1), same(1.6)),
  // ---- minerals
  dri('calcium_mg', 'RDA', 'female', B19_30, 1000, 'mg/day'),
  dri('calcium_mg', 'RDA', 'female', B31_50, 1000, 'mg/day'),
  dri('calcium_mg', 'RDA', 'female', B51_PLUS, 1200, 'mg/day'),
  dri('calcium_mg', 'RDA', 'male', B19_30, 1000, 'mg/day'),
  dri('calcium_mg', 'RDA', 'male', B31_50, 1000, 'mg/day'),
  dri('calcium_mg', 'RDA', 'male', B51_70, 1000, 'mg/day'),
  dri('calcium_mg', 'RDA', 'male', B71_PLUS, 1200, 'mg/day', 'Table footnote b: the calcium RDA for males aged 71 and over is 1,200 mg.'),
  ...row('iron_mg', 'RDA', 'mg/day', [18, 18, 8], same(8)),
  ...row('magnesium_mg', 'RDA', 'mg/day', [310, 320, 320], [400, 420, 420]),
  ...row('phosphorus_mg', 'RDA', 'mg/day', same(700), same(700)),
  ...row('potassium_mg', 'AI', 'mg/day', same(2600), same(3400)),
  ...row('zinc_mg', 'RDA', 'mg/day', same(8), same(11)),
  dri('sodium_mg', 'CDRR', null, ADULT, 2300, 'mg/day', 'Chronic Disease Risk Reduction level: reduce intake if above this amount.'),
  // ---- vitamins
  ...row('vitamin_a_ug', 'RDA', 'µg RAE/day', same(700), same(900)),
  ...row('vitamin_e_mg', 'RDA', 'mg alpha-tocopherol/day', same(15), same(15)),
  dri('vitamin_d_ug', 'RDA', null, [19, 70], 15, 'µg/day', 'The table gives 600 IU; 40 IU = 1 µg.'),
  dri('vitamin_d_ug', 'RDA', null, B71_PLUS, 20, 'µg/day', 'Table footnote c: 800 IU for ages 71 and over; 40 IU = 1 µg.'),
  ...row('vitamin_c_mg', 'RDA', 'mg/day', same(75), same(90)),
  ...row('thiamin_mg', 'RDA', 'mg/day', same(1.1), same(1.2)),
  ...row('riboflavin_mg', 'RDA', 'mg/day', same(1.1), same(1.3)),
  ...row('niacin_mg', 'RDA', 'mg/day', same(14), same(16)),
  ...row('vitamin_b6_mg', 'RDA', 'mg/day', [1.3, 1.3, 1.5], [1.3, 1.3, 1.7]),
  ...row('vitamin_b12_ug', 'RDA', 'µg/day', same(2.4), same(2.4)),
  ...row('choline_mg', 'AI', 'mg/day', same(425), same(550)),
  ...row('vitamin_k_ug', 'AI', 'µg/day', same(90), same(120)),
  ...row('folate_ug', 'RDA', 'µg DFE/day', same(400), same(400)),

  // ---- Tolerable Upper Intake Levels (NASEM). Read in the Food and Nutrition Board's UL summary tables and
  // cross-checked against Appendix J of "Dietary Reference Intakes for Sodium and Potassium" (2019) on 2026-12-05.
  ul('calcium_mg', [19, 50], 2500, 'mg/day'),
  ul('calcium_mg', [51, null], 2000, 'mg/day'),
  ul('iron_mg', ADULT, 45, 'mg/day'),
  ul('zinc_mg', ADULT, 40, 'mg/day'),
  ul('copper_mg', ADULT, 10, 'mg/day', 'total_intake', 'The table gives 10,000 µg/day.'),
  ul('manganese_mg', ADULT, 11, 'mg/day'),
  ul('selenium_ug', ADULT, 400, 'µg/day'),
  ul('iodine_ug', ADULT, 1100, 'µg/day'),
  ul('phosphorus_mg', [19, 70], 4000, 'mg/day', 'total_intake', 'The table gives 4 g/day.'),
  ul('phosphorus_mg', B71_PLUS, 3000, 'mg/day', 'total_intake', 'The table gives 3 g/day.'),
  ul('magnesium_mg', ADULT, 350, 'mg/day', 'supplements_and_fortified', 'The UL for magnesium represents intake from a pharmacological agent only and does not include intake from food and water.'),
  ul('retinol_ug', ADULT, 3000, 'µg/day', 'preformed_only', 'Vitamin A UL: as preformed vitamin A only.'),
  ul('vitamin_d_ug', ADULT, 100, 'µg/day'),
  ul('vitamin_e_mg', ADULT, 1000, 'mg/day', 'synthetic_forms', 'Applies to any form of supplemental alpha-tocopherol.'),
  ul('vitamin_c_mg', ADULT, 2000, 'mg/day'),
  ul('niacin_mg', ADULT, 35, 'mg/day', 'synthetic_forms', 'Applies to synthetic forms obtained from supplements, fortified foods, or a combination of the two.'),
  ul('vitamin_b6_mg', ADULT, 100, 'mg/day'),
  ul('folate_ug', ADULT, 1000, 'µg/day', 'synthetic_forms', 'Applies to synthetic forms (folic acid) from supplements and fortified foods, not to food folate.'),
  ul('choline_mg', ADULT, 3500, 'mg/day', 'total_intake', 'The table gives 3.5 g/day.'),

  // ---- protein per kilogram (the RDA is defined per kilogram of body weight)
  {
    ...dri('protein_g_per_kg', 'RDA', null, ADULT, 0.8, 'g/kg body weight/day'),
    source_url: DRI_2019_APPENDIX_URL,
    source_quote: 'for adults 0.8 g/kg body weight for the reference body weight',
    guideline_version: 'NASEM Dietary Reference Intakes summary tables (Appendix J, Dietary Reference Intakes for Sodium and Potassium, 2019)',
    effective_date: '2019-03-05',
  },

  // ---- the 2020-2025 edition's own limits; the added-sugars rule was replaced by the 2025-2030 edition
  {
    ...dri('added_sugars_pct_energy', 'GUIDELINE_LIMIT', null, ADULT, 10, '% of energy'),
    policy_id: 'us.dga2020.added_sugars_pct_energy',
    guideline_version: 'Dietary Guidelines for Americans, 2020-2025',
    clinical_review_status: 'retired',
    note: 'Superseded by the 2025-2030 edition, which gives a per-meal limit instead.',
  },

  // ---- Dietary Guidelines for Americans, 2025-2030
  dga2025('protein_g_per_kg', 'protein_g_per_kg', 'GUIDELINE_TARGET', 1.2, 1.6, 'g/kg body weight/day', 19, 'Protein serving goals: 1.2–1.6 grams of protein per kilogram of body weight per day, adjusting as needed based on your individual caloric requirements.'),
  dga2025('sat_fat_pct_energy', 'sat_fat_pct_energy', 'GUIDELINE_LIMIT', 10, null, '% of energy', 19, 'In general, saturated fat consumption should not exceed 10% of total daily calories.'),
  dga2025('sodium_mg', 'sodium_mg', 'GUIDELINE_LIMIT', 2300, null, 'mg/day', 14, 'The general population, ages 14 and above, should consume less than 2,300 mg per day of sodium.'),
  dga2025(
    'added_sugars_g_per_meal',
    'added_sugars_g_per_meal',
    'GUIDELINE_LIMIT',
    10,
    null,
    'g/meal',
    19,
    'While no amount of added sugars or non-nutritive sweeteners is recommended or considered part of a healthy or nutritious diet, one meal should contain no more than 10 grams of added sugars.',
  ),
];

/** Food-pattern messages of the current edition, quoted for the interface (not numeric rules). */
export const US_GUIDELINE_MESSAGES = [
  { id: 'us.dga2025.vegetables_fruit', en: 'Vegetables: 3 servings a day and fruit: 2 servings a day in a 2,000-calorie pattern; adjust to your own needs.', zh: '按每日 2,000 千卡的模式:蔬菜 3 份、水果 2 份,并按个人需要调整。', source_url: DGA_2025_URL },
  { id: 'us.dga2025.whole_grains', en: 'Prioritise fibre-rich whole grains: 2–4 servings a day, adjusted to your own needs.', zh: '优先选择富含膳食纤维的全谷物:每日 2–4 份,并按个人需要调整。', source_url: DGA_2025_URL },
  { id: 'us.dga2025.dairy', en: 'Dairy: 3 servings a day in a 2,000-calorie pattern, with no added sugars.', zh: '按每日 2,000 千卡的模式:乳制品 3 份,不加糖。', source_url: DGA_2025_URL },
  { id: 'us.dga2025.water', en: 'Choose water (still or sparkling) and unsweetened beverages.', zh: '首选白水(含气或不含气)与无糖饮品。', source_url: DGA_2025_URL },
  { id: 'us.dga2025.processed', en: 'Limit highly processed foods, added sugars and refined carbohydrates.', zh: '少吃高度加工食品、添加糖与精制碳水。', source_url: DGA_2025_URL },
] as const;
