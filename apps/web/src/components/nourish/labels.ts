/**
 * Words the Nourish screens need that the nutrition engine has no label table for (cuisines, diet patterns,
 * conditions, medicines and so on), plus number, unit and date formatting. Nothing here is a figure or a rule:
 * every number shown in Nourish comes from the engine.
 */
import {
  NUTRIENTS,
  isNutrientId,
  type ConditionId,
  type CuisineId,
  type DataSource,
  type DietPattern,
  type GuidanceMode,
  type HalalStatus,
  type Jurisdiction,
  type LifeStage,
  type Meal,
  type MedicationClass,
  type Objective,
  type Recipe,
  type ReviewStatus,
  type Season,
  type Sex,
  type Violation,
} from '@ziwei/nutrition';
import type { Lang, Text } from '../../lib/i18n.js';
import type { NourishSection } from '../../lib/nav.js';

export const SECTION_LABELS: Record<NourishSection, Text & { full: Text }> = {
  plan: { en: 'Plan', zh: '计划', full: { en: 'Meal plan', zh: '餐食计划' } },
  personal: { en: 'Personal', zh: '个人', full: { en: 'Personal plan: constitution, season, weather, teas, movement and weight target', zh: '个人方案:体质、时令、天气、茶饮、运动与体重目标' } },
  log: { en: 'Log', zh: '记录', full: { en: 'Log and analyse my food', zh: '记录并分析我的饮食' } },
  hawker: { en: 'Hawker', zh: '小贩', full: { en: 'Hawker dishes and drinks', zh: '小贩中心菜品与饮品' } },
  wellness: { en: 'Wellness', zh: '食养', full: { en: 'Food wellness', zh: '食养' } },
  profile: { en: 'Profile', zh: '档案', full: { en: 'Profile, targets and sources', zh: '档案、目标与来源' } },
};

export const MEAL_LABELS: Record<Meal, Text> = {
  breakfast: { en: 'Breakfast', zh: '早餐' },
  lunch: { en: 'Lunch', zh: '午餐' },
  dinner: { en: 'Dinner', zh: '晚餐' },
  snack: { en: 'Snack', zh: '加餐' },
};

export const CUISINE_LABELS: Record<CuisineId, Text> = {
  chinese: { en: 'Chinese', zh: '中餐' },
  cantonese: { en: 'Cantonese', zh: '粤菜' },
  sichuan: { en: 'Sichuan', zh: '川菜' },
  jiangnan: { en: 'Jiangnan', zh: '江南菜' },
  northern_chinese: { en: 'Northern Chinese', zh: '北方菜' },
  peranakan: { en: 'Peranakan', zh: '娘惹菜' },
  malay: { en: 'Malay', zh: '马来菜' },
  indian: { en: 'Indian', zh: '印度菜' },
  south_indian: { en: 'South Indian', zh: '南印度菜' },
  singapore_hawker: { en: 'Singapore hawker', zh: '新加坡小贩美食' },
  western: { en: 'Western', zh: '西餐' },
  american: { en: 'American', zh: '美式' },
  mexican: { en: 'Mexican', zh: '墨西哥菜' },
  mediterranean: { en: 'Mediterranean', zh: '地中海菜' },
  japanese: { en: 'Japanese', zh: '日本料理' },
  korean: { en: 'Korean', zh: '韩国料理' },
  thai: { en: 'Thai', zh: '泰国菜' },
  vietnamese: { en: 'Vietnamese', zh: '越南菜' },
  middle_eastern: { en: 'Middle Eastern', zh: '中东菜' },
};

export const DIET_LABELS: Record<DietPattern, Text & { hint: Text }> = {
  omnivore: { en: 'No pattern', zh: '不限', hint: { en: 'I eat meat, fish, eggs and dairy', zh: '肉、鱼、蛋、奶都吃' } },
  pescatarian: { en: 'Pescatarian', zh: '鱼素', hint: { en: 'Fish and seafood, no meat or poultry', zh: '吃鱼和海鲜,不吃畜禽肉' } },
  vegetarian: { en: 'Vegetarian', zh: '蛋奶素', hint: { en: 'Eggs and dairy, no meat or fish', zh: '吃蛋奶,不吃肉和鱼' } },
  vegan: { en: 'Vegan', zh: '纯素', hint: { en: 'No animal products', zh: '不吃任何动物性食品' } },
};

export const CONDITION_LABELS: Record<ConditionId, Text> = {
  diabetes: { en: 'Diabetes', zh: '糖尿病' },
  kidney_disease: { en: 'Kidney disease', zh: '肾脏疾病' },
  cardiovascular: { en: 'Heart or blood-vessel disease', zh: '心脑血管疾病' },
  hypertension: { en: 'High blood pressure', zh: '高血压' },
  liver_disease: { en: 'Liver disease', zh: '肝脏疾病' },
  cancer_treatment: { en: 'Cancer treatment', zh: '正在接受癌症治疗' },
  gout: { en: 'Gout', zh: '痛风' },
  digestive_disease: { en: 'Digestive disease', zh: '消化系统疾病' },
  other_medical: { en: 'Another condition that affects my diet', zh: '其他影响饮食的疾病' },
};

export const MEDICATION_LABELS: Record<MedicationClass, Text> = {
  anticoagulant: { en: 'Blood thinner (warfarin type)', zh: '抗凝药(华法林类)' },
  antihypertensive: { en: 'Blood-pressure medicine', zh: '降压药' },
  diabetes_medication: { en: 'Diabetes medicine or insulin', zh: '降糖药或胰岛素' },
  statin: { en: 'Statin', zh: '他汀类药物' },
  diuretic: { en: 'Diuretic (water tablet)', zh: '利尿剂' },
  other: { en: 'Another regular medicine', zh: '其他长期用药' },
};

export const LIFE_STAGE_LABELS: Record<LifeStage, Text> = {
  adult: { en: 'Neither', zh: '都不是' },
  pregnant: { en: 'Pregnant', zh: '怀孕中' },
  lactating: { en: 'Breastfeeding', zh: '哺乳期' },
};

export const SEX_LABELS: Record<Sex, Text> = {
  female: { en: 'Female', zh: '女' },
  male: { en: 'Male', zh: '男' },
};

export const OBJECTIVE_LABELS: Record<Objective, Text & { hint: Text }> = {
  nutrition: { en: 'Nutrition', zh: '营养', hint: { en: 'Reaching the references, staying under the limits', zh: '达到参考量,不超过限量' } },
  evidence: { en: 'Guideline agreement', zh: '符合指南', hint: { en: 'Vegetables and fruit, wholegrains, plant or fish protein; little processed meat and deep-frying', zh: '蔬果、全谷物、植物或鱼类蛋白;少加工肉与油炸' } },
  preference: { en: 'Your preferences', zh: '个人偏好', hint: { en: 'Dishes you liked; foods you would rather skip', zh: '你喜欢的菜;你不太想吃的食物' } },
  cultural: { en: 'Cuisine fit', zh: '菜系契合', hint: { en: 'The cuisines you chose, and dishes that are everyday options where you live', zh: '你挑选的菜系,以及居住地的日常菜品' } },
  affordability: { en: 'Affordability', zh: '经济实惠', hint: { en: 'A coarse cost level of the ingredients, not a price', zh: '食材的粗略成本档位,并非价格' } },
  diversity: { en: 'Variety', zh: '多样性', hint: { en: 'Food groups covered and dishes not repeated', zh: '覆盖的食物类别,且菜品不重复' } },
  seasonality: { en: 'Your lenses', zh: '个人视角', hint: { en: 'How well the dishes match the lenses of your personal plan (constitution, season, weather, chart symbolism). Neutral when no lens is in play', zh: '菜品与个人方案各视角(体质、时令、天气、命盘象征)的相合程度;没有视角参与时取中性值' } },
};

export const MODE_LABELS: Record<GuidanceMode, Text & { hint: Text }> = {
  standard: { en: 'Personal targets', zh: '个人化目标', hint: { en: 'An energy range and nutrient references estimated for you.', zh: '为你估算的能量区间与营养素参考量。' } },
  non_restrictive: { en: 'Food-quality guidance', zh: '饮食质量指导', hint: { en: 'Regular, varied, satisfying meals. No calorie numbers, deficits or weight goals.', zh: '规律、多样、吃得满足的三餐。不显示热量数字、热量缺口或体重目标。' } },
  general_guidance: { en: 'General guidance', zh: '一般性指导', hint: { en: 'General healthy-eating information only. Personal targets are withheld; please follow your care team.', zh: '只提供一般性的健康饮食信息,不显示个人化目标;请以医疗团队的建议为准。' } },
};

export const KIND_LABELS: Record<Recipe['kind'], Text> = {
  home: { en: 'Home cooking', zh: '家常' },
  hawker: { en: 'Hawker', zh: '小贩' },
  medicinal: { en: 'Food tradition', zh: '传统食养' },
  drink: { en: 'Drink', zh: '饮品' },
  snack: { en: 'Snack', zh: '小食' },
};

export const HALAL_LABELS: Record<HalalStatus, Text> = {
  not_compatible: { en: 'Halal: not compatible', zh: '清真:不相容' },
  needs_certified_source: { en: 'Halal: meat needs a certified source', zh: '清真:肉类须来自认证来源' },
  no_conflicting_ingredients: { en: 'Halal: no conflicting ingredients listed', zh: '清真:所列食材无冲突' },
};

export const SEASON_LABELS: Record<Season, Text> = {
  spring: { en: 'spring', zh: '春' },
  summer: { en: 'summer', zh: '夏' },
  autumn: { en: 'autumn', zh: '秋' },
  winter: { en: 'winter', zh: '冬' },
};

export const JURISDICTION_LABELS: Record<Jurisdiction, Text> = {
  SG: { en: 'Singapore', zh: '新加坡' },
  US: { en: 'US', zh: '美国' },
  CN: { en: 'China', zh: '中国' },
  WHO: { en: 'WHO', zh: '世卫组织' },
};

export const DATA_STATUS_LABELS: Record<DataSource['status'], Text> = {
  in_use: { en: 'in use', zh: '使用中' },
  licence_unconfirmed: { en: 'not used: licence unconfirmed', zh: '未使用:许可未确认' },
  planned: { en: 'planned, not in use yet', zh: '计划中,尚未使用' },
  reference_only: { en: 'reference only', zh: '仅作参考' },
};

export const REVIEW_LABELS: Record<ReviewStatus, Text> = {
  clinically_reviewed: { en: 'clinically reviewed', zh: '已经临床审核' },
  source_verified: { en: 'read at the cited source; not yet clinically reviewed', zh: '已对照所引来源核对;尚未经临床审核' },
  transcribed: { en: 'not yet verified at source', zh: '尚未对照来源核实' },
  pending: { en: 'no value yet', zh: '尚无数值' },
  retired: { en: 'retired', zh: '已停用' },
};

/** Quantities guidelines speak about that are not single nutrients. */
const DERIVED_LABELS: Record<string, Text> = {
  protein_g_per_kg: { en: 'Protein per kg of body weight', zh: '每公斤体重蛋白质' },
  protein_pct_energy: { en: 'Protein, share of energy', zh: '蛋白质供能比' },
  carbohydrate_pct_energy: { en: 'Carbohydrate, share of energy', zh: '碳水化合物供能比' },
  fat_pct_energy: { en: 'Fat, share of energy', zh: '脂肪供能比' },
  sat_fat_pct_energy: { en: 'Saturated fat, share of energy', zh: '饱和脂肪供能比' },
  trans_fat_pct_energy: { en: 'Trans fat, share of energy', zh: '反式脂肪供能比' },
  added_sugars_pct_energy: { en: 'Added sugars, share of energy', zh: '添加糖供能比' },
  free_sugars_pct_energy: { en: 'Free sugars, share of energy', zh: '游离糖供能比' },
  added_sugars_g_per_meal: { en: 'Added sugars per meal', zh: '每餐添加糖' },
  fibre_g_per_1000kcal: { en: 'Fibre per 1,000 kcal', zh: '每 1,000 千卡膳食纤维' },
  salt_g: { en: 'Salt', zh: '盐' },
  veg_fruit_g: { en: 'Vegetables and fruit', zh: '蔬菜与水果' },
  cooking_oil_g: { en: 'Cooking oil', zh: '烹调油' },
  added_sugars_g: { en: 'Added sugars', zh: '添加糖' },
  epa_dha_g: { en: 'EPA + DHA', zh: 'EPA + DHA' },
  energy_floor_kcal: { en: 'Energy floor', zh: '能量下限' },
  energy_deficit_kcal: { en: 'Energy deficit', zh: '能量缺口' },
};

export const quantityLabel = (id: string): Text => (isNutrientId(id) ? NUTRIENTS[id].names : (DERIVED_LABELS[id] ?? { en: id.replace(/_/g, ' '), zh: id }));

/** The engine words the reason a guideline rule is not in use in English only; these are the same reasons in Chinese. */
const GAP_REASONS_ZH: Record<string, string> = {
  'no value has been entered for this rule yet': '该规则尚未录入数值',
  'the rule has no source reference': '该规则没有来源引用',
  'the rule has been retired': '该规则已停用',
  'the value has not been verified against its source yet': '该数值尚未对照来源核实',
  'the rule has not been clinically reviewed yet': '该规则尚未经临床审核',
  'the rule is not in effect yet': '该规则尚未生效',
};
export const gapReason = (reason: string, lang: Lang): string => (lang === 'zh' ? (GAP_REASONS_ZH[reason] ?? reason) : reason);

/** Why one ingredient breaks the person's requirements, for a compatibility line. */
export function violationText(v: Violation, foodName: string, allergenName: (id: string) => string, lang: Lang): string {
  const zh = lang === 'zh';
  switch (v.code) {
    case 'allergen':
      return zh ? `含${foodName}(过敏原:${allergenName(v.detail)})` : `contains ${foodName} (allergen: ${allergenName(v.detail)})`;
    case 'diet_pattern':
      return zh ? `含${foodName}(不符合你的饮食模式)` : `contains ${foodName} (outside your diet pattern)`;
    case 'pork':
      return zh ? `含${foodName}(猪肉)` : `contains ${foodName} (pork)`;
    case 'beef':
      return zh ? `含${foodName}(牛肉)` : `contains ${foodName} (beef)`;
    case 'alcohol':
      return zh ? `含${foodName}(酒精)` : `contains ${foodName} (alcohol)`;
    case 'excluded':
      return zh ? `含${foodName}(你已排除)` : `contains ${foodName} (you excluded it)`;
  }
}

const locale = (lang: Lang) => (lang === 'zh' ? 'zh-CN' : 'en-GB');

/** A number for display. Figures in Nourish are estimates, so they are rounded, never shown to false precision. */
export const fmt = (n: number, lang: Lang, digits = 0): string => n.toLocaleString(locale(lang), { maximumFractionDigits: digits, minimumFractionDigits: 0 });

/** One decimal below ten, none above: enough for grams of fibre and milligrams of sodium alike. */
export const fmtAuto = (n: number, lang: Lang): string => fmt(n, lang, Math.abs(n) < 10 ? 1 : 0);

export function unitText(unit: string, lang: Lang): string {
  const u = unit.replace(/^ug\b/, 'µg');
  if (lang !== 'zh') return u;
  return u.replace('kcal', '千卡').replace('/day', '/天').replace('/meal', '/餐').replace('% of energy', '% 能量').replace('body weight', '体重');
}

const atNoon = (date: string) => new Date(`${date}T12:00:00`);

export const dayLabel = (date: string, lang: Lang): string => atNoon(date).toLocaleDateString(locale(lang), { weekday: 'short', day: 'numeric', month: 'short' });
export const longDayLabel = (date: string, lang: Lang): string => atNoon(date).toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long' });

export function shiftDate(date: string, days: number): string {
  const d = atNoon(date);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The meal a time of day most likely belongs to: only a starting value for a form the person can change. */
export function mealAt(now: Date): Meal {
  const h = now.getHours() + now.getMinutes() / 60;
  if (h < 10.5) return 'breakfast';
  if (h < 15) return 'lunch';
  if (h < 17.5) return 'snack';
  if (h < 21.5) return 'dinner';
  return 'snack';
}

/** Engine sentences sometimes name a nutrient by its id ("iodine_ug"); show the nutrient's name instead. */
export function withNutrientNames(text: string, lang: Lang): string {
  return text.replace(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/g, (id) => (isNutrientId(id) ? (lang === 'zh' ? NUTRIENTS[id].names.zh : NUTRIENTS[id].names.en.toLowerCase()) : id));
}

/**
 * The engine's "why this plan" text states the day's energy for every person. Where calorie figures are switched
 * off it is shown without them: the energy clause is cut, and any sentence that still carries a calorie figure
 * or speaks of an energy range is dropped.
 */
export function withoutEnergy(text: string): string {
  const cut = text.replace(/\d[\d,.]*\s*kcal,\s*/g, '').replace(/约\s*\d[\d,.]*\s*千卡[、,]\s*/g, '');
  const kept = sentences(cut).filter((sentence) => !/\d[\d,.]*\s*(kcal|千卡|calories|大卡)|energy range|能量区间/i.test(sentence));
  return kept.join(cut.includes('。') ? '' : ' ');
}

/** Split on sentence ends: a Chinese full stop, or a full stop followed by a space or the end (so "×1.25" stays whole). */
function sentences(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '。' || (ch === '.' && (i + 1 === text.length || text[i + 1] === ' '))) {
      out.push(text.slice(start, i + 1).trim());
      start = i + 1;
    }
  }
  const rest = text.slice(start).trim();
  if (rest) out.push(rest);
  return out.filter(Boolean);
}
