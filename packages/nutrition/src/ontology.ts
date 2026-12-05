/**
 * Nutrient ontology: the one list of nutrients the engine knows, with units, dashboard grouping and the
 * USDA FoodData Central nutrient number each value is read from.
 *
 * A food's value for a nutrient is either a number or `null`. `null` means "the source has no value" and is
 * never treated as zero: totals carry a coverage figure so the interface can say how much of a day is unknown.
 */

export type Unit = 'kcal' | 'g' | 'mg' | 'ug';

export type NutrientCategory =
  | 'energy'
  | 'macronutrient'
  | 'fat_quality'
  | 'essential_fatty_acid'
  | 'mineral'
  | 'vitamin'
  | 'other';

export const NUTRIENT_IDS = [
  'energy_kcal',
  'protein_g',
  'fat_g',
  'carbohydrate_g',
  'fibre_g',
  'sugars_g',
  'sat_fat_g',
  'mufa_g',
  'pufa_g',
  'trans_fat_g',
  'cholesterol_mg',
  'linoleic_g',
  'linolenic_g',
  'epa_g',
  'dha_g',
  'sodium_mg',
  'potassium_mg',
  'calcium_mg',
  'iron_mg',
  'magnesium_mg',
  'phosphorus_mg',
  'zinc_mg',
  'copper_mg',
  'manganese_mg',
  'selenium_ug',
  'iodine_ug',
  'vitamin_a_ug',
  'retinol_ug',
  'vitamin_c_mg',
  'vitamin_d_ug',
  'vitamin_e_mg',
  'vitamin_k_ug',
  'thiamin_mg',
  'riboflavin_mg',
  'niacin_mg',
  'vitamin_b6_mg',
  'folate_ug',
  'vitamin_b12_ug',
  'choline_mg',
  'caffeine_mg',
  'alcohol_g',
  'water_g',
] as const;

export type NutrientId = (typeof NUTRIENT_IDS)[number];

export interface NutrientDef {
  id: NutrientId;
  unit: Unit;
  category: NutrientCategory;
  names: { en: string; zh: string };
  /** USDA FoodData Central nutrient number the value is read from; null: the source dataset has none */
  usda: string | null;
  /** shown in the Essential dashboard; the Professional dashboard shows every nutrient */
  essential: boolean;
  note?: { en: string; zh: string };
}

const def = (
  id: NutrientId,
  unit: Unit,
  category: NutrientCategory,
  en: string,
  zh: string,
  usda: string | null,
  essential = false,
  note?: { en: string; zh: string },
): NutrientDef => ({ id, unit, category, names: { en, zh }, usda, essential, ...(note ? { note } : {}) });

export const NUTRIENTS: Record<NutrientId, NutrientDef> = {
  energy_kcal: def('energy_kcal', 'kcal', 'energy', 'Energy', '能量', '208', true),
  protein_g: def('protein_g', 'g', 'macronutrient', 'Protein', '蛋白质', '203', true),
  fat_g: def('fat_g', 'g', 'macronutrient', 'Total fat', '脂肪', '204', true),
  carbohydrate_g: def('carbohydrate_g', 'g', 'macronutrient', 'Carbohydrate', '碳水化合物', '205', true),
  fibre_g: def('fibre_g', 'g', 'macronutrient', 'Dietary fibre', '膳食纤维', '291', true),
  sugars_g: def('sugars_g', 'g', 'macronutrient', 'Total sugars', '总糖', '269', false, {
    en: 'Total sugars, including those naturally present in fruit and milk. Added sugars are estimated separately from the ingredients that supply them.',
    zh: '总糖,包含水果与奶中天然存在的糖。添加糖按提供它的食材另行估算。',
  }),
  sat_fat_g: def('sat_fat_g', 'g', 'fat_quality', 'Saturated fat', '饱和脂肪', '606', true),
  mufa_g: def('mufa_g', 'g', 'fat_quality', 'Monounsaturated fat', '单不饱和脂肪', '645'),
  pufa_g: def('pufa_g', 'g', 'fat_quality', 'Polyunsaturated fat', '多不饱和脂肪', '646'),
  trans_fat_g: def('trans_fat_g', 'g', 'fat_quality', 'Trans fat', '反式脂肪', '605'),
  cholesterol_mg: def('cholesterol_mg', 'mg', 'fat_quality', 'Cholesterol', '胆固醇', '601'),
  linoleic_g: def('linoleic_g', 'g', 'essential_fatty_acid', 'Linoleic acid (18:2)', '亚油酸 (18:2)', '618'),
  linolenic_g: def('linolenic_g', 'g', 'essential_fatty_acid', 'Linolenic acid (18:3)', '亚麻酸 (18:3)', '619', false, {
    en: 'Undifferentiated 18:3 as reported by the source; in most foods this is mainly alpha-linolenic acid.',
    zh: '数据源报告的 18:3 总量,多数食物中主要是 α-亚麻酸。',
  }),
  epa_g: def('epa_g', 'g', 'essential_fatty_acid', 'EPA (20:5 n-3)', 'EPA (20:5 n-3)', '629'),
  dha_g: def('dha_g', 'g', 'essential_fatty_acid', 'DHA (22:6 n-3)', 'DHA (22:6 n-3)', '621'),
  sodium_mg: def('sodium_mg', 'mg', 'mineral', 'Sodium', '钠', '307', true),
  potassium_mg: def('potassium_mg', 'mg', 'mineral', 'Potassium', '钾', '306', true),
  calcium_mg: def('calcium_mg', 'mg', 'mineral', 'Calcium', '钙', '301', true),
  iron_mg: def('iron_mg', 'mg', 'mineral', 'Iron', '铁', '303', true),
  magnesium_mg: def('magnesium_mg', 'mg', 'mineral', 'Magnesium', '镁', '304'),
  phosphorus_mg: def('phosphorus_mg', 'mg', 'mineral', 'Phosphorus', '磷', '305'),
  zinc_mg: def('zinc_mg', 'mg', 'mineral', 'Zinc', '锌', '309'),
  copper_mg: def('copper_mg', 'mg', 'mineral', 'Copper', '铜', '312'),
  manganese_mg: def('manganese_mg', 'mg', 'mineral', 'Manganese', '锰', '315'),
  selenium_ug: def('selenium_ug', 'ug', 'mineral', 'Selenium', '硒', '317'),
  iodine_ug: def('iodine_ug', 'ug', 'mineral', 'Iodine', '碘', null, false, {
    en: 'The food composition source used here does not report iodine, so intake cannot be estimated.',
    zh: '所用食物成分数据源不含碘,无法估算摄入量。',
  }),
  vitamin_a_ug: def('vitamin_a_ug', 'ug', 'vitamin', 'Vitamin A (RAE)', '维生素 A (RAE)', '320', true),
  retinol_ug: def('retinol_ug', 'ug', 'vitamin', 'Retinol (preformed vitamin A)', '视黄醇(预形成维生素 A)', '319'),
  vitamin_c_mg: def('vitamin_c_mg', 'mg', 'vitamin', 'Vitamin C', '维生素 C', '401', true),
  vitamin_d_ug: def('vitamin_d_ug', 'ug', 'vitamin', 'Vitamin D', '维生素 D', '328', true),
  vitamin_e_mg: def('vitamin_e_mg', 'mg', 'vitamin', 'Vitamin E (alpha-tocopherol)', '维生素 E (α-生育酚)', '323'),
  vitamin_k_ug: def('vitamin_k_ug', 'ug', 'vitamin', 'Vitamin K', '维生素 K', '430'),
  thiamin_mg: def('thiamin_mg', 'mg', 'vitamin', 'Thiamin (B1)', '维生素 B1', '404'),
  riboflavin_mg: def('riboflavin_mg', 'mg', 'vitamin', 'Riboflavin (B2)', '维生素 B2', '405'),
  niacin_mg: def('niacin_mg', 'mg', 'vitamin', 'Niacin (B3)', '烟酸 (B3)', '406'),
  vitamin_b6_mg: def('vitamin_b6_mg', 'mg', 'vitamin', 'Vitamin B6', '维生素 B6', '415'),
  folate_ug: def('folate_ug', 'ug', 'vitamin', 'Folate (DFE)', '叶酸 (DFE)', '435', true),
  vitamin_b12_ug: def('vitamin_b12_ug', 'ug', 'vitamin', 'Vitamin B12', '维生素 B12', '418', true),
  choline_mg: def('choline_mg', 'mg', 'vitamin', 'Choline', '胆碱', '421'),
  caffeine_mg: def('caffeine_mg', 'mg', 'other', 'Caffeine', '咖啡因', '262'),
  alcohol_g: def('alcohol_g', 'g', 'other', 'Alcohol', '酒精', '221'),
  water_g: def('water_g', 'g', 'other', 'Water', '水分', '255'),
};

/** Reference concepts are kept apart: an RDA is not a limit, a UL is not a target. */
export type ReferenceType =
  | 'EAR' // Estimated Average Requirement
  | 'RDA' // Recommended Dietary Allowance
  | 'RNI' // Recommended Nutrient Intake (the Chinese DRIs' counterpart of the RDA)
  | 'AI' // Adequate Intake
  | 'UL' // Tolerable Upper Intake Level
  | 'AMDR' // Acceptable Macronutrient Distribution Range (% of energy)
  | 'EER' // Estimated Energy Requirement
  | 'CDRR' // Chronic Disease Risk Reduction intake
  | 'PI' // Proposed Intake for preventing non-communicable disease (Chinese DRIs, PI-NCD)
  | 'GUIDELINE_LIMIT' // "less than" advice of a dietary guideline
  | 'GUIDELINE_TARGET'; // "at least" or "aim for" advice of a dietary guideline

export const REFERENCE_LABELS: Record<ReferenceType, { en: string; zh: string }> = {
  EAR: { en: 'Estimated Average Requirement', zh: '平均需要量' },
  RDA: { en: 'Recommended Dietary Allowance', zh: '推荐膳食供给量' },
  RNI: { en: 'Recommended Nutrient Intake', zh: '推荐摄入量' },
  AI: { en: 'Adequate Intake', zh: '适宜摄入量' },
  UL: { en: 'Tolerable Upper Intake Level', zh: '可耐受最高摄入量' },
  AMDR: { en: 'Acceptable Macronutrient Distribution Range', zh: '宏量营养素可接受范围' },
  EER: { en: 'Estimated Energy Requirement', zh: '能量需要量' },
  CDRR: { en: 'Chronic Disease Risk Reduction intake', zh: '降低慢性病风险的摄入水平' },
  PI: { en: 'Proposed Intake for preventing chronic disease', zh: '预防非传染性慢性病的建议摄入量' },
  GUIDELINE_LIMIT: { en: 'Guideline limit', zh: '指南限量' },
  GUIDELINE_TARGET: { en: 'Guideline target', zh: '指南目标' },
};

export const isNutrientId = (value: string): value is NutrientId => (NUTRIENT_IDS as readonly string[]).includes(value);
