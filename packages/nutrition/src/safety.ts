/**
 * Safety layer. Everything here is deterministic: no model decides whether a food is compatible with an
 * allergy or whether a person may be given an energy deficit.
 *
 *  - eligibility screening: who gets personalised energy targets at all, and who gets general guidance and a
 *    pointer to a professional instead;
 *  - constraint checks: allergens, diet pattern, religious and personal exclusions, per ingredient;
 *  - text scan: a last check on free text (a model's answer) for the person's allergens.
 *
 * A failed constraint is never relaxed by the engine. If nothing fits, the caller is told why.
 */
import type { AllergenId, AnimalSource, Food, Recipe } from './foodgraph/schema.js';
import { recipeAmounts, requireFood } from './foodgraph/index.js';
import type { LifeStage } from './registry.js';

export type ConditionId = 'diabetes' | 'kidney_disease' | 'cardiovascular' | 'hypertension' | 'liver_disease' | 'cancer_treatment' | 'gout' | 'digestive_disease' | 'other_medical';

export type MedicationClass = 'anticoagulant' | 'antihypertensive' | 'diabetes_medication' | 'statin' | 'diuretic' | 'other';

export interface SafetyProfile {
  ageYears: number;
  lifeStage: LifeStage;
  conditions: readonly ConditionId[];
  medications: readonly MedicationClass[];
  eatingDisorderHistory: boolean;
  /** body mass index, when height and weight are known */
  bmi?: number;
}

export type GuidanceMode =
  /** personalised energy range and targets */
  | 'standard'
  /** food-quality guidance without calorie numbers, deficits or weight goals */
  | 'non_restrictive'
  /** general healthy-eating information only; personal targets are withheld and a professional is recommended */
  | 'general_guidance';

export interface Notice {
  code: string;
  severity: 'info' | 'caution' | 'block';
  en: string;
  zh: string;
}

export interface Eligibility {
  mode: GuidanceMode;
  allowDeficit: boolean;
  allowSurplus: boolean;
  showEnergyNumbers: boolean;
  /** largest deficit allowed as a share of maintenance energy */
  maxDeficitShare: number;
  notices: Notice[];
}

/** Conditions for which diet is a matter for the person's own care team. Wellness and movement go by the same list. */
export const CONDITIONS_NEEDING_CARE_TEAM: readonly ConditionId[] = ['diabetes', 'kidney_disease', 'cardiovascular', 'liver_disease', 'cancer_treatment', 'digestive_disease', 'other_medical'];

export function screenEligibility(p: SafetyProfile): Eligibility {
  const notices: Notice[] = [];
  let mode: GuidanceMode = 'standard';
  let allowDeficit = true;
  let allowSurplus = true;
  let maxDeficitShare = 0.2;

  const restrict = (to: GuidanceMode) => {
    // general guidance is the most conservative mode and is never upgraded by a later rule
    if (mode === 'general_guidance') return;
    if (to === 'general_guidance' || mode === 'standard') mode = to;
  };

  if (p.ageYears < 18) {
    restrict('general_guidance');
    notices.push({
      code: 'minor',
      severity: 'block',
      en: 'ZiXi does not set energy targets or weight goals for people under 18. Growing bodies need individual advice: please talk to a parent or guardian and a doctor or dietitian.',
      zh: '紫析不为 18 岁以下的用户设定能量目标或体重目标。成长期需要个体化建议,请与家长以及医生或营养师沟通。',
    });
  }
  if (p.ageYears >= 18 && (p.ageYears < 19 || p.ageYears > 100)) {
    // the adult energy equations start at 19 and stop at 100: outside them there is no number to give
    restrict('general_guidance');
    notices.push({
      code: 'age_outside_equations',
      severity: 'caution',
      en: 'The energy equations ZiXi uses cover ages 19 to 100. For your age it shows general healthy-eating information without personal energy numbers.',
      zh: '紫析采用的能量方程适用于 19 至 100 岁。在你的年龄,紫析只提供一般性的健康饮食信息,不显示个人化的能量数字。',
    });
  }
  if (p.lifeStage !== 'adult') {
    restrict('general_guidance');
    notices.push({
      code: 'pregnancy_lactation',
      severity: 'block',
      en: 'Energy and nutrient needs change in pregnancy and while breastfeeding. ZiXi shows general healthy-eating information only and does not plan weight loss; please follow your doctor or midwife. Dishes made with alcohol are left out.',
      zh: '孕期与哺乳期的能量和营养需要会变化。紫析此时只提供一般性的健康饮食信息,不做减重计划;请以产检医生或助产士的建议为准。含酒精的菜品不会出现在建议里。',
    });
  }
  if (p.eatingDisorderHistory) {
    restrict('non_restrictive');
    notices.push({
      code: 'non_restrictive',
      severity: 'caution',
      en: 'Calorie numbers, deficits and weight goals are switched off. ZiXi will focus on regular, varied, satisfying meals. If eating or body image is causing you distress, please reach out to a doctor or an eating-disorder support service.',
      zh: '已关闭热量数字、热量缺口与体重目标。紫析会把重点放在规律、多样、吃得满足的三餐上。如果进食或体像让你感到困扰,请联系医生或进食障碍支持机构。',
    });
  }
  const careTeam = p.conditions.filter((c) => CONDITIONS_NEEDING_CARE_TEAM.includes(c));
  if (careTeam.length || p.medications.includes('diabetes_medication')) {
    restrict('general_guidance');
    notices.push({
      code: 'medical_condition',
      severity: 'block',
      en: 'You told us about a medical condition or medicine that changes what a safe diet looks like. ZiXi offers general wellness information for suitable adults and cannot replace your care team: personal targets are withheld. Please take any plan to your doctor or dietitian first.',
      zh: '你提到了会影响饮食安全的疾病或用药。紫析面向适合的成年人提供一般性的健康信息,不能替代你的医疗团队,因此不显示个人化目标。任何饮食计划请先与医生或营养师确认。',
    });
  }
  if (p.conditions.includes('hypertension') || p.medications.includes('antihypertensive')) {
    notices.push({
      code: 'hypertension',
      severity: 'caution',
      en: 'With high blood pressure, sodium matters more than usual. Keep taking your medicine as prescribed and ask your doctor before making large changes to your diet.',
      zh: '有高血压时更要留意钠的摄入。请按医嘱服药,饮食做较大调整前先咨询医生。',
    });
  }
  if (p.conditions.includes('gout')) {
    notices.push({
      code: 'gout',
      severity: 'caution',
      en: 'Gout is affected by diet in ways this app does not model. Please follow your doctor\'s advice on purine-rich foods and alcohol.',
      zh: '痛风与饮食的关系本应用未作建模。高嘌呤食物与饮酒请遵医嘱。',
    });
  }
  if (p.medications.includes('anticoagulant')) {
    notices.push({
      code: 'anticoagulant',
      severity: 'caution',
      en: 'With warfarin-type anticoagulants, keep your intake of vitamin K–rich leafy greens steady from week to week, and ask your pharmacist before adding herbal products.',
      zh: '服用华法林类抗凝药时,富含维生素 K 的绿叶菜每周摄入量应保持稳定;添加任何草本产品前请先咨询药师。',
    });
  }
  if (p.bmi !== undefined && p.bmi < 18.5) {
    allowDeficit = false;
    notices.push({
      code: 'underweight',
      severity: 'caution',
      en: 'Your body mass index is below 18.5, so ZiXi will not plan an energy deficit. If you have lost weight without trying, please see a doctor.',
      zh: '你的体质指数低于 18.5,紫析不会安排热量缺口。如果体重在没有刻意控制的情况下下降,请就医。',
    });
  }
  if (p.ageYears >= 65) {
    maxDeficitShare = 0.1;
    notices.push({
      code: 'older_adult',
      severity: 'info',
      en: 'From 65, keeping muscle matters more than fast weight change, so any deficit is kept small and protein is kept up.',
      zh: '65 岁以后,保持肌肉比快速改变体重更重要,因此热量缺口会控制得较小,并保证蛋白质。',
    });
  }

  if (mode !== 'standard') {
    allowDeficit = false;
    allowSurplus = false;
  }
  return { mode, allowDeficit, allowSurplus, showEnergyNumbers: mode === 'standard', maxDeficitShare, notices };
}

// ---------------------------------------------------------------------------------------------------- constraints

export type DietPattern = 'omnivore' | 'pescatarian' | 'vegetarian' | 'vegan';

export interface DietConstraints {
  allergens: readonly AllergenId[];
  pattern: DietPattern;
  avoidPork: boolean;
  avoidBeef: boolean;
  avoidAlcohol: boolean;
  /** the person keeps halal: pork and alcohol are excluded, and meat needs a certified source the app cannot confirm */
  halal: boolean;
  /** food ids the person will not eat, for any reason; a hard exclusion */
  excludedFoods: readonly string[];
}

export const NO_CONSTRAINTS: DietConstraints = { allergens: [], pattern: 'omnivore', avoidPork: false, avoidBeef: false, avoidAlcohol: false, halal: false, excludedFoods: [] };

const ALLOWED_ANIMAL: Record<DietPattern, readonly AnimalSource[] | null> = {
  omnivore: null,
  pescatarian: ['fish', 'shellfish', 'egg', 'dairy', 'honey'],
  vegetarian: ['egg', 'dairy', 'honey'],
  vegan: [],
};

export interface Violation {
  food: string;
  code: 'allergen' | 'diet_pattern' | 'pork' | 'beef' | 'alcohol' | 'excluded';
  detail: string;
  /** an allergen that varies by brand or stall (the food's `mayContain`): excluded all the same, and said to be checkable on the label */
  possible?: true;
}

/**
 * Halal status as far as ingredient data can tell. `certified` is deliberately absent: certification belongs to
 * a product or a stall and is issued by the certifying body (MUIS in Singapore); an ingredient list cannot show it.
 */
export type HalalStatus = 'not_compatible' | 'needs_certified_source' | 'no_conflicting_ingredients';

export function halalStatus(food: Food): HalalStatus {
  if (food.pork || food.alcohol) return 'not_compatible';
  if (food.animalSources.some((s) => s === 'meat' || s === 'poultry' || s === 'gelatin')) return 'needs_certified_source';
  return 'no_conflicting_ingredients';
}

export function checkFood(food: Food, c: DietConstraints): Violation[] {
  const out: Violation[] = [];
  for (const allergen of food.allergens) if (c.allergens.includes(allergen)) out.push({ food: food.id, code: 'allergen', detail: allergen });
  for (const allergen of food.mayContain ?? []) {
    if (c.allergens.includes(allergen) && !food.allergens.includes(allergen)) out.push({ food: food.id, code: 'allergen', detail: allergen, possible: true });
  }
  const allowed = ALLOWED_ANIMAL[c.pattern];
  if (allowed) for (const source of food.animalSources) if (!allowed.includes(source)) out.push({ food: food.id, code: 'diet_pattern', detail: source });
  if ((c.avoidPork || c.halal) && food.pork) out.push({ food: food.id, code: 'pork', detail: 'pork' });
  if (c.avoidBeef && food.beef) out.push({ food: food.id, code: 'beef', detail: 'beef' });
  if ((c.avoidAlcohol || c.halal) && food.alcohol) out.push({ food: food.id, code: 'alcohol', detail: 'alcohol' });
  if (c.excludedFoods.includes(food.id)) out.push({ food: food.id, code: 'excluded', detail: 'excluded by the person' });
  return out;
}

export const foodAllowed = (food: Food, c: DietConstraints): boolean => checkFood(food, c).length === 0;

export interface RecipeCheck {
  ok: boolean;
  violations: Violation[];
  halal: HalalStatus | null;
  cautions: Notice[];
}

/** Check a recipe as it would be served: after the asked modifications, every ingredient must pass. */
export function checkRecipe(recipe: Recipe, c: DietConstraints, modifications: readonly string[] = []): RecipeCheck {
  const foods = recipeAmounts(recipe, modifications).map((a) => requireFood(a.food));
  const violations = foods.flatMap((f) => checkFood(f, c));
  const cautions: Notice[] = [];
  let halal: HalalStatus | null = null;
  if (c.halal) {
    const statuses = foods.map(halalStatus);
    halal = statuses.includes('not_compatible') ? 'not_compatible' : statuses.includes('needs_certified_source') ? 'needs_certified_source' : 'no_conflicting_ingredients';
    if (halal !== 'not_compatible') cautions.push(
      halal === 'needs_certified_source'
        ? {
            code: 'halal_source',
            severity: 'caution',
            en: 'This recipe has no pork or alcohol, but its meat must come from a halal-certified source. ZiXi cannot confirm certification: look for the certifying body\'s mark at the stall or on the pack.',
            zh: '此菜不含猪肉或酒精,但其中的肉类须来自清真认证的来源。紫析无法确认认证情况:请在摊位或包装上查看认证机构的标志。',
          }
        : {
            code: 'halal_ingredients_only',
            severity: 'info',
            en: 'No pork, alcohol or meat among the listed ingredients. This is an ingredient check, not halal certification.',
            zh: '所列食材中没有猪肉、酒精或肉类。这只是食材层面的核对,不等于清真认证。',
          },
    );
  }
  if (c.allergens.length && recipe.kind !== 'hawker' && recipe.kind !== 'drink') {
    cautions.push({
      code: 'allergen_check_labels',
      severity: 'info',
      en: 'Allergen information here describes typical ingredients. Packaged foods differ by brand: check the label of what you actually buy.',
      zh: '这里的过敏原信息描述的是常见配料。包装食品因品牌而异:请核对你实际购买的产品标签。',
    });
  }
  if (c.allergens.length && (recipe.kind === 'hawker' || recipe.kind === 'drink')) {
    cautions.push({
      code: 'allergen_cross_contact',
      severity: 'caution',
      en: 'Stall recipes vary and shared woks, oil and utensils are common. This estimate cannot confirm a dish is free of an allergen: tell the stall about your allergy.',
      zh: '各摊位做法不同,共用锅具、油和餐具很常见。这份估算无法保证菜品不含过敏原:请向摊主说明你的过敏情况。',
    });
  }
  return { ok: violations.length === 0, violations, halal, cautions };
}

/** Names of the allergen groups for the interface. */
export const ALLERGEN_LABELS: Record<AllergenId, { en: string; zh: string }> = {
  gluten: { en: 'Gluten', zh: '麸质' },
  wheat: { en: 'Wheat', zh: '小麦' },
  crustacean: { en: 'Crustaceans (prawn, crab)', zh: '甲壳类(虾、蟹)' },
  mollusc: { en: 'Molluscs (clam, squid)', zh: '软体类(贝、鱿鱼)' },
  fish: { en: 'Fish', zh: '鱼' },
  egg: { en: 'Egg', zh: '蛋' },
  milk: { en: 'Milk', zh: '奶' },
  peanut: { en: 'Peanut', zh: '花生' },
  tree_nut: { en: 'Tree nuts', zh: '坚果' },
  soy: { en: 'Soy', zh: '大豆' },
  sesame: { en: 'Sesame', zh: '芝麻' },
  celery: { en: 'Celery', zh: '芹菜' },
  mustard: { en: 'Mustard', zh: '芥末' },
  sulphite: { en: 'Sulphites', zh: '亚硫酸盐' },
  lupin: { en: 'Lupin', zh: '羽扇豆' },
};

// ------------------------------------------------------------------------------------------------- text scan

/** Words that name an allergen source, lower-case; used to flag free text, never to clear it. */
export const ALLERGEN_LEXICON: Record<AllergenId, readonly string[]> = {
  gluten: ['gluten', 'wheat', 'barley', 'rye', 'seitan', '麸质', '面筋', '小麦', '大麦', '黑麦', '面粉', '面条', '馒头', '面包'],
  wheat: ['wheat', 'flour', 'bread', 'noodle', 'pasta', 'roti', 'prata', 'chapati', 'naan', '小麦', '面粉', '面条', '面包', '馒头', '饺子'],
  crustacean: ['shrimp', 'prawn', 'crab', 'lobster', 'crayfish', 'belacan', 'hae bee', 'udang', 'ketam', '虾', '蟹', '龙虾', '虾酱', '虾米'],
  mollusc: ['squid', 'sotong', 'octopus', 'clam', 'mussel', 'oyster', 'scallop', 'cockle', 'abalone', 'snail', '鱿鱼', '章鱼', '蛤', '蚬', '贻贝', '蚝', '牡蛎', '扇贝', '鲍鱼', '螺', '蚝油'],
  fish: ['fish', 'salmon', 'tuna', 'cod', 'mackerel', 'sardine', 'anchovy', 'anchovies', 'ikan', 'bonito', 'surimi', '鱼', '鱼露', '鱼丸', '江鱼仔'],
  egg: ['egg', 'mayonnaise', 'meringue', 'telur', '蛋', '蛋黄酱'],
  milk: ['milk', 'cheese', 'butter', 'yogurt', 'yoghurt', 'cream', 'ghee', 'whey', 'casein', 'paneer', 'susu', '奶', '乳', '芝士', '奶酪', '黄油', '酸奶', '炼乳', '淡奶'],
  peanut: ['peanut', 'groundnut', 'satay sauce', 'kacang', '花生', '沙爹'],
  tree_nut: ['almond', 'walnut', 'cashew', 'pistachio', 'hazelnut', 'pecan', 'macadamia', 'brazil nut', 'pine nut', '杏仁', '核桃', '腰果', '开心果', '榛子', '碧根果', '夏威夷果', '松子'],
  soy: ['soy', 'soya', 'tofu', 'tempeh', 'edamame', 'miso', 'tauhu', 'taukwa', 'tempe', '大豆', '黄豆', '豆腐', '豆浆', '酱油', '豆豉', '味噌', '毛豆', '腐竹', '豆干'],
  sesame: ['sesame', 'tahini', 'bijan', '芝麻', '麻油', '香油', '麻酱'],
  celery: ['celery', 'celeriac', '芹菜'],
  mustard: ['mustard', '芥末', '芥菜籽'],
  sulphite: ['sulphite', 'sulfite', 'sulphur dioxide', 'sulfur dioxide', '亚硫酸', '二氧化硫'],
  lupin: ['lupin', 'lupine', '羽扇豆'],
};

/**
 * Phrases that contain one of the words above without being that allergen ("peanut butter" is not dairy,
 * "soy milk" is not milk). They are blanked before the scan of that allergen only, so the phrase's own
 * allergen (peanut, soy) is still found. Kept short on purpose: when in doubt, the scan should flag.
 */
const NOT_THIS_ALLERGEN: Partial<Record<AllergenId, readonly string[]>> = {
  milk: ['peanut butter', 'almond butter', 'cashew butter', 'nut butter', 'cocoa butter', 'coconut milk', 'coconut cream', 'soy milk', 'soya milk', 'almond milk', 'oat milk', 'rice milk', 'cream of tartar', '花生酱', '椰奶', '椰浆', '豆奶', '豆乳', '腐乳', '豆腐乳'],
  egg: ['eggplant', '蛋白质'],
  wheat: ['buckwheat', 'rice noodle', 'glass noodle', 'rice flour', 'corn flour', 'cornflour', 'tapioca flour', '米粉', '粉丝'],
  gluten: ['buckwheat', 'gluten-free', 'gluten free', '无麸质'],
};

export interface TextAllergenHit {
  allergen: AllergenId;
  term: string;
}

/**
 * Find mentions of a person's allergens in free text (for example a model's answer). A hit means "check this";
 * the absence of a hit proves nothing, and the interface must not present it as clearance.
 */
export function scanTextForAllergens(text: string, allergens: readonly AllergenId[]): TextAllergenHit[] {
  const lower = text.toLowerCase();
  const hits: TextAllergenHit[] = [];
  for (const allergen of allergens) {
    let haystack = lower;
    for (const phrase of NOT_THIS_ALLERGEN[allergen] ?? []) haystack = haystack.split(phrase).join(' ');
    for (const term of ALLERGEN_LEXICON[allergen]) {
      const found = /^[\x00-\x7f]+$/.test(term) ? new RegExp(`(^|[^a-z])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(haystack) : haystack.includes(term);
      if (found) {
        hits.push({ allergen, term });
        break;
      }
    }
  }
  return hits;
}
