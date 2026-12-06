/**
 * ZiXi food wellness: the second, clearly separated layer next to nutrition science.
 *
 *   Layer 1, nutrition science : nutrients, targets and limits from the policy registry. This is the only layer
 *                                that takes part in any calculation, plan or safety decision.
 *   Layer 2, food tradition    : how Chinese food culture describes a food (warming, cooling ...), whether
 *                                China's food-and-medicine catalogue lists it, and the customs of the solar
 *                                terms. Shown for cultural interest when the person switches it on.
 *
 * Every statement carries an evidence class so the interface can say what kind of claim it is. Traditional
 * descriptions vary between texts and have not been evaluated as health claims; nothing in layer 2 changes a
 * target, a score or a constraint, and it is never used to answer a medical question.
 *
 * Not included on purpose: the published body-constitution questionnaires (they are copyrighted and need a
 * licence; constitution.ts carries an informal self-check in ZiXi's own words instead, labelled as such),
 * prescription decoctions and herbal formulas, and anything that names a disease.
 */
import { getFood } from './foodgraph/index.js';
import type { LifeStage } from './registry.js';
import { CONDITIONS_NEEDING_CARE_TEAM, type ConditionId, type MedicationClass, type Notice } from './safety.js';
import type { Season } from './solar-terms.js';

export type EvidenceClass =
  /** a national dietary guideline or reference intake: layer 1 */
  | 'official_guideline'
  /** listed in an official catalogue; says what the food may legally be sold as, not what it does */
  | 'regulatory_catalogue'
  /** a traditional description; not evaluated as a health claim */
  | 'traditional_use'
  /** a safety precaution from general food-safety and pharmacy practice; ask a professional about your case */
  | 'precaution';

export const EVIDENCE_LABELS: Record<EvidenceClass, { en: string; zh: string; explain: { en: string; zh: string } }> = {
  official_guideline: { en: 'Official guideline', zh: '官方指南', explain: { en: 'From a national dietary guideline or reference intake; cited.', zh: '出自国家膳食指南或营养素参考摄入量,附出处。' } },
  regulatory_catalogue: { en: 'Regulatory catalogue', zh: '法规目录', explain: { en: 'Listed in an official catalogue. This is a legal status, not proof of an effect.', zh: '列入官方目录。这是法规身份,并不证明功效。' } },
  traditional_use: { en: 'Tradition', zh: '传统说法', explain: { en: 'How food tradition describes it. Texts differ, and it has not been tested as a health claim.', zh: '传统饮食文化中的说法。各家记载不尽相同,也未作为健康声称得到验证。' } },
  precaution: { en: 'Precaution', zh: '注意事项', explain: { en: 'A general precaution. Ask your doctor or pharmacist how it applies to you.', zh: '一般性的注意事项。是否适用于你,请咨询医生或药师。' } },
};

export type Nature = 'cold' | 'cool' | 'neutral' | 'warm' | 'hot';

export const NATURE_LABELS: Record<Nature, { en: string; zh: string }> = {
  cold: { en: 'cold', zh: '寒' },
  cool: { en: 'cooling', zh: '凉' },
  neutral: { en: 'neutral', zh: '平' },
  warm: { en: 'warming', zh: '温' },
  hot: { en: 'hot', zh: '热' },
};

export interface TraditionalProfile {
  foodId: string;
  nature: Nature;
  evidence: 'traditional_use';
}

/** Traditional "nature" of everyday foods as commonly given in Chinese dietary tradition. Texts vary. */
const NATURES: Record<string, Nature> = {
  'ginger-raw': 'warm',
  'garlic-raw': 'warm',
  'scallion-raw': 'warm',
  'chili-red-raw': 'hot',
  'black-pepper': 'hot',
  'cinnamon-ground': 'hot',
  'turmeric-ground': 'warm',
  'jujube-dried': 'warm',
  'longan-dried': 'warm',
  'longan-raw': 'warm',
  'lychee-raw': 'warm',
  'walnuts': 'warm',
  'lamb-lean-cooked': 'warm',
  'rice-glutinous-cooked': 'warm',
  'goji-berries-dried': 'neutral',
  'chinese-yam-cooked': 'neutral',
  'lotus-seeds-dried': 'neutral',
  'adzuki-beans-cooked': 'neutral',
  'honey': 'neutral',
  'sesame-seeds': 'neutral',
  'wood-ear-fungus-dried': 'neutral',
  'shiitake-cooked': 'neutral',
  'rice-white-cooked': 'neutral',
  'mung-beans-cooked': 'cool',
  'pear-raw': 'cool',
  'asian-pear-raw': 'cool',
  'winter-melon-cooked': 'cool',
  'daikon-cooked': 'cool',
  'cucumber-raw': 'cool',
  'spinach-cooked': 'cool',
  'tofu-firm': 'cool',
  'tofu-soft': 'cool',
  'millet-cooked': 'cool',
  'duck-roast-with-skin': 'cool',
  'tea-green-brewed': 'cool',
  'bitter-melon-cooked': 'cold',
  'watermelon-raw': 'cold',
  'banana-raw': 'cold',
  'seaweed-kelp-raw': 'cold',
  'crab-cooked': 'cold',
  // added with the personal plan (the same tradition, more of the everyday foods)
  'chicken-breast-cooked': 'warm',
  'chicken-thigh-skinless-cooked': 'warm',
  'chicken-thigh-with-skin-cooked': 'warm',
  'chicken-with-skin-poached': 'warm',
  'chicken-skinless-poached': 'warm',
  'shrimp-cooked': 'warm',
  'mussels-cooked': 'warm',
  'onion-raw': 'warm',
  'cilantro-raw': 'warm',
  'basil-fresh': 'warm',
  'pumpkin-cooked': 'warm',
  'mandarin-raw': 'warm',
  'sugar-brown': 'warm',
  'cumin-seed': 'warm',
  'chili-powder': 'hot',
  'pork-lean-cooked': 'neutral',
  'beef-lean-cooked': 'neutral',
  'egg-boiled': 'neutral',
  'milk-whole': 'neutral',
  'milk-low-fat': 'neutral',
  'carrot-raw': 'neutral',
  'potato-boiled': 'neutral',
  'sweet-potato-cooked': 'neutral',
  'corn-sweet-cooked': 'neutral',
  'taro-cooked': 'neutral',
  'cabbage-cooked': 'neutral',
  'lotus-root-cooked': 'neutral',
  'black-beans-cooked': 'neutral',
  'edamame-cooked': 'neutral',
  'soy-milk-unsweetened': 'neutral',
  'peanuts-roasted': 'neutral',
  'apple-raw': 'neutral',
  'grapes-raw': 'neutral',
  'pineapple-raw': 'neutral',
  'papaya-raw': 'neutral',
  'sea-bass-cooked': 'neutral',
  'eggplant-cooked': 'cool',
  'tomato-raw': 'cool',
  'celery-raw': 'cool',
  'lettuce-romaine-raw': 'cool',
  'bok-choy-cooked': 'cool',
  'napa-cabbage-cooked': 'cool',
  'bean-sprouts-raw': 'cool',
  'mushroom-white-cooked': 'cool',
  'barley-pearled-cooked': 'cool',
  'orange-raw': 'cool',
  'mango-raw': 'cool',
  'strawberries-raw': 'cool',
  'kiwi-raw': 'cold',
  'kangkong-cooked': 'cold',
  'seaweed-laver-raw': 'cold',
  'clams-cooked': 'cold',
};

export const TRADITIONAL: readonly TraditionalProfile[] = Object.entries(NATURES).map(([foodId, nature]) => ({ foodId, nature, evidence: 'traditional_use' as const }));

export interface CatalogueEntry {
  foodId: string;
  /** the name the catalogue uses */
  zh: string;
  /** which notice lists it */
  listing: { title: string; url: string; date: string };
  /** a condition the notice attaches to the listing */
  restriction: { en: string; zh: string } | null;
  note: { en: string; zh: string } | null;
  evidence: 'regulatory_catalogue';
}

const LIST_2002 = { title: '卫生部关于进一步规范保健食品原料管理的通知(卫法监发[2002]51号)附件1:既是食品又是药品的物品名单', url: 'https://zwfw.nhc.gov.cn/kzx/zcfg/xspylsp_237/200202/t20020228_1316.html', date: '2002-02-28' };
const LIST_2019 = { title: '关于当归等6种新增按照传统既是食品又是中药材的物质公告(2019年第8号)', url: 'https://zwfw.nhc.gov.cn/kzx/tzgg/qt_235/202001/t20200106_1452.html', date: '2019-11-25' };

const listed = (foodId: string, zh: string, note: CatalogueEntry['note'] = null): CatalogueEntry => ({ foodId, zh, listing: LIST_2002, restriction: null, note, evidence: 'regulatory_catalogue' });

/**
 * Foods in the seed FoodGraph that China's catalogue of "substances that are both food and Chinese medicinal
 * material by tradition" lists. Each name was read in the cited notice on 2026-12-05. The catalogue is a legal
 * status for selling the item as ordinary food; it is not a statement that the food treats anything.
 */
export const FOOD_MEDICINE_CATALOGUE: readonly CatalogueEntry[] = [
  listed('chinese-yam-cooked', '山药'),
  listed('goji-berries-dried', '枸杞子'),
  listed('jujube-dried', '枣(大枣、酸枣、黑枣)'),
  listed('ginger-raw', '姜(生姜、干姜)'),
  listed('lotus-seeds-dried', '莲子'),
  listed('longan-dried', '龙眼肉(桂圆)'),
  listed('honey', '蜂蜜'),
  listed('adzuki-beans-cooked', '赤小豆', { en: 'The catalogue name covers the small red beans sold as chixiaodou; the FoodGraph entry is the adzuki bean.', zh: '目录名称指作为"赤小豆"出售的小红豆;食物库中的条目是红小豆(赤豆)。' }),
  listed('sesame-seeds', '黑芝麻', { en: 'The catalogue lists black sesame; the FoodGraph entry is sesame seed in general.', zh: '目录所列为黑芝麻;食物库中的条目为一般芝麻。' }),
  listed('seaweed-kelp-raw', '昆布'),
  listed('cinnamon-ground', '肉桂', { en: 'The catalogue lists cassia bark (rougui); ground cinnamon sold abroad can be a different species.', zh: '目录所列为肉桂;海外出售的肉桂粉可能是其他品种。' }),
  {
    foodId: 'turmeric-ground',
    zh: '姜黄',
    listing: LIST_2019,
    restriction: { en: 'Listed for use as a spice or seasoning only.', zh: '仅作为香辛料和调味品使用。' },
    note: null,
    evidence: 'regulatory_catalogue',
  },
];

/** Later additions to the catalogue, for the record (none of these is in the seed FoodGraph). */
export const CATALOGUE_HISTORY = [
  { date: '2002-02-28', en: 'Original list of items that are both food and medicine (87 entries by our count of the notice).', zh: '最初的"既是食品又是药品的物品名单"(按公告文本计 87 项)。', url: LIST_2002.url },
  { date: '2019-11-25', en: 'Six added, for spice and seasoning use only: danggui, shannai, saffron, caoguo, turmeric, long pepper.', zh: '新增 6 种,仅作为香辛料和调味品使用:当归、山柰、西红花、草果、姜黄、荜茇。', url: LIST_2019.url },
  { date: '2023-11-09', en: 'Nine added: dangshen, roucongrong (desert), tiepi shihu, American ginseng, huangqi, lingzhi, shanzhuyu, tianma, duzhong leaf.', zh: '新增 9 种:党参、肉苁蓉(荒漠)、铁皮石斛、西洋参、黄芪、灵芝、山茱萸、天麻、杜仲叶。', url: 'https://www.samr.gov.cn/xw/sj/art/2023/art_8d005589c2914083a4aa9442102babf8.html' },
  { date: '2024-08-12', en: 'Four added: dihuang, maidong, tiandong, huajuhong.', zh: '新增 4 种:地黄、麦冬、天冬、化橘红。', url: 'https://www.samr.gov.cn/xw/sj/art/2024/art_e7fe6775e09d45d78069961cc328d0a2.html' },
] as const;

/** Ginseng is often assumed to be on the list. It is not: the 2002 notice puts it among health-food ingredients only. */
export const NOT_IN_CATALOGUE = [{ zh: '人参', en: 'ginseng', note: { en: 'Not in the food-and-medicine catalogue; the 2002 notice lists it only among ingredients permitted in registered health foods.', zh: '不在"食药物质"目录内;2002 年通知仅将其列入可用于保健食品的物品名单。' } }] as const;

export interface WellnessCaution {
  id: string;
  foods: readonly string[];
  when: { medications?: readonly MedicationClass[]; conditions?: readonly ConditionId[]; lifeStages?: readonly LifeStage[]; always?: boolean };
  en: string;
  zh: string;
  evidence: 'precaution';
}

/** Precautions that apply to foods in the FoodGraph. They add information; they never replace professional advice. */
export const WELLNESS_CAUTIONS: readonly WellnessCaution[] = [
  {
    id: 'vitamin-k-anticoagulant',
    foods: ['spinach-cooked', 'spinach-raw', 'kale-cooked', 'broccoli-cooked', 'chinese-broccoli-cooked', 'bok-choy-cooked', 'kangkong-cooked', 'cabbage-cooked', 'lettuce-romaine-raw', 'seaweed-laver-raw'],
    when: { medications: ['anticoagulant'] },
    en: 'Leafy greens are rich in vitamin K, which affects warfarin-type anticoagulants. Keep your intake steady from week to week rather than cutting them out, and tell your anticoagulation clinic about any big change.',
    zh: '绿叶蔬菜富含维生素 K,会影响华法林类抗凝药。请保持每周摄入量大致稳定,而不是完全不吃;饮食有较大变化时请告知抗凝门诊。',
    evidence: 'precaution',
  },
  {
    id: 'goji-anticoagulant',
    foods: ['goji-berries-dried'],
    when: { medications: ['anticoagulant'] },
    en: 'Goji berries have been reported to interact with warfarin. If you take an anticoagulant, check with your pharmacist before having goji regularly.',
    zh: '曾有枸杞与华法林相互作用的报告。如果你在服用抗凝药,经常食用枸杞前请先咨询药师。',
    evidence: 'precaution',
  },
  {
    id: 'ginger-turmeric-anticoagulant',
    foods: ['ginger-raw', 'turmeric-ground', 'garlic-raw'],
    when: { medications: ['anticoagulant'] },
    en: 'Normal cooking amounts are fine for most people on anticoagulants; concentrated ginger, turmeric or garlic supplements are a different matter and need your pharmacist’s advice.',
    zh: '日常烹调用量对多数服用抗凝药的人没有问题;浓缩的姜、姜黄或大蒜补充剂则是另一回事,需要药师的意见。',
    evidence: 'precaution',
  },
  {
    id: 'bitter-melon-diabetes-medication',
    foods: ['bitter-melon-cooked'],
    when: { medications: ['diabetes_medication'], conditions: ['diabetes'] },
    en: 'Bitter melon as a vegetable is ordinary food. Concentrated bitter melon juice or extracts may add to the effect of glucose-lowering medicine: do not use them in place of, or on top of, your treatment without your care team.',
    zh: '苦瓜作为蔬菜是普通食物。浓缩的苦瓜汁或提取物可能叠加降糖药的作用:未经医疗团队同意,不要用它替代或叠加治疗。',
    evidence: 'precaution',
  },
  {
    id: 'kelp-iodine',
    foods: ['seaweed-kelp-raw'],
    when: { always: true },
    en: 'Kelp can contain very large amounts of iodine, which the FoodGraph source does not report. Have it occasionally and in small amounts; people with a thyroid condition, and during pregnancy, should ask their doctor.',
    zh: '海带(昆布)的碘含量可能非常高,而食物库的数据来源没有碘的数值。宜偶尔、少量食用;有甲状腺疾病或在孕期者请咨询医生。',
    evidence: 'precaution',
  },
  {
    id: 'ginkgo-amount',
    foods: ['ginkgo-nuts-canned'],
    when: { always: true },
    en: 'Ginkgo nuts must be cooked and eaten only a few at a time; raw or large amounts can cause poisoning, and children are most at risk.',
    zh: '白果必须煮熟,且每次只吃几粒;生食或大量食用可能中毒,儿童风险最高。',
    evidence: 'precaution',
  },
  {
    id: 'honey-infants',
    foods: ['honey'],
    when: { always: true },
    en: 'Honey must not be given to babies under one year old.',
    zh: '一岁以下婴儿不可食用蜂蜜。',
    evidence: 'precaution',
  },
  {
    id: 'purine-gout',
    foods: ['chicken-liver-cooked', 'pork-liver-cooked', 'anchovy-canned', 'sardines-canned-in-oil', 'mussels-cooked', 'clams-cooked', 'shiitake-cooked'],
    when: { conditions: ['gout'] },
    en: 'Organ meats and some seafood are high in purines. If you have gout, follow the advice your doctor gave you about them.',
    zh: '动物内脏和部分海产品嘌呤含量高。有痛风的人请遵循医生对这些食物的建议。',
    evidence: 'precaution',
  },
];

export interface WellnessPerson {
  ageYears: number | null;
  lifeStage: LifeStage;
  conditions: readonly ConditionId[];
  medications: readonly MedicationClass[];
}

export interface WellnessEligibility {
  /** traditional descriptions of everyday foods may be shown */
  tradition: boolean;
  /** recipes of the "medicinal" kind (soups and teas built around catalogue herbs) may be suggested */
  medicinalRecipes: boolean;
  notices: Notice[];
}

/**
 * Who sees what of layer 2. Everyday-food tradition is cultural information and is shown to any adult who
 * switched it on. Medicinal-style recipes are held back in pregnancy and breastfeeding, for anyone on an
 * anticoagulant, and for anyone with a condition that needs a care team: those people are pointed to their
 * clinician instead.
 */
export function wellnessEligibility(p: WellnessPerson): WellnessEligibility {
  const notices: Notice[] = [];
  if (p.ageYears !== null && p.ageYears < 18) {
    notices.push({ code: 'wellness_minor', severity: 'block', en: 'Food-wellness content is for adults.', zh: '食养内容仅面向成年人。' });
    return { tradition: false, medicinalRecipes: false, notices };
  }
  let medicinalRecipes = true;
  if (p.lifeStage !== 'adult') {
    medicinalRecipes = false;
    notices.push({
      code: 'wellness_pregnancy',
      severity: 'caution',
      en: 'During pregnancy and breastfeeding ZiXi does not suggest medicinal-style soups or teas. Several traditional ingredients are avoided at these times: ask your doctor or a registered TCM practitioner.',
      zh: '孕期与哺乳期,紫析不推荐药膳类汤饮。有些传统食材在这些阶段需要避免,请咨询医生或注册中医师。',
    });
  }
  if (p.medications.includes('anticoagulant')) {
    medicinalRecipes = false;
    notices.push({
      code: 'wellness_anticoagulant',
      severity: 'caution',
      en: 'Because you take an anticoagulant, ZiXi does not suggest medicinal-style soups or teas: several traditional ingredients can interact with it. Ask your pharmacist first.',
      zh: '由于你在服用抗凝药,紫析不推荐药膳类汤饮:有些传统食材可能与之相互作用。请先咨询药师。',
    });
  }
  if (p.conditions.some((c) => CONDITIONS_NEEDING_CARE_TEAM.includes(c)) || p.medications.includes('diabetes_medication')) {
    medicinalRecipes = false;
    notices.push({
      code: 'wellness_condition',
      severity: 'caution',
      en: 'With the health condition or medicine you told us about, medicinal-style soups and teas should be discussed with your care team first, so ZiXi does not suggest them.',
      zh: '基于你告知的健康状况或用药,药膳类汤饮应先与医疗团队讨论,因此紫析不作推荐。',
    });
  }
  if (p.ageYears === null && medicinalRecipes) {
    // these are suggested to adults only, and without a birth year ZiXi cannot tell
    medicinalRecipes = false;
    notices.push({
      code: 'wellness_age_unknown',
      severity: 'info',
      en: 'Medicinal-style soups and herbal teas are suggested to adults only. Add your birth year in your Nourish profile to see them.',
      zh: '药膳类汤饮与草本茶饮只向成年人推荐。在"滋养"资料中填写出生年份后即可看到。',
    });
  }
  return { tradition: true, medicinalRecipes, notices };
}

export interface FoodWellness {
  foodId: string;
  traditional: TraditionalProfile | null;
  catalogue: CatalogueEntry | null;
  cautions: WellnessCaution[];
}

const TRADITIONAL_INDEX = new Map(TRADITIONAL.map((t) => [t.foodId, t]));
const CATALOGUE_INDEX = new Map(FOOD_MEDICINE_CATALOGUE.map((c) => [c.foodId, c]));

function cautionApplies(c: WellnessCaution, person: Pick<WellnessPerson, 'conditions' | 'medications' | 'lifeStage'> | null): boolean {
  if (c.when.always) return true;
  if (!person) return false;
  return Boolean(c.when.medications?.some((m) => person.medications.includes(m)) || c.when.conditions?.some((x) => person.conditions.includes(x)) || c.when.lifeStages?.includes(person.lifeStage));
}

/** Layer-2 information about one food, with the cautions that apply to this person (all "always" cautions when no person is given). */
export function foodWellness(foodId: string, person: Pick<WellnessPerson, 'conditions' | 'medications' | 'lifeStage'> | null = null): FoodWellness {
  return {
    foodId,
    traditional: TRADITIONAL_INDEX.get(foodId) ?? null,
    catalogue: CATALOGUE_INDEX.get(foodId) ?? null,
    cautions: WELLNESS_CAUTIONS.filter((c) => c.foods.includes(foodId) && cautionApplies(c, person)),
  };
}

/** Cautions raised by a set of foods (a recipe or a day's plan) for this person, each once. */
export function cautionsForFoods(foodIds: readonly string[], person: Pick<WellnessPerson, 'conditions' | 'medications' | 'lifeStage'> | null): WellnessCaution[] {
  const ids = new Set(foodIds);
  return WELLNESS_CAUTIONS.filter((c) => c.foods.some((f) => ids.has(f)) && cautionApplies(c, person));
}

/** Everyday foods tradition associates with each season, as a starting point for browsing (cultural, not advice). */
const SEASONAL_FOODS: Record<Season, readonly string[]> = {
  spring: ['scallion-raw', 'spinach-cooked', 'bean-sprouts-raw', 'jujube-dried', 'chinese-yam-cooked'],
  summer: ['mung-beans-cooked', 'winter-melon-cooked', 'bitter-melon-cooked', 'cucumber-raw', 'watermelon-raw', 'tea-green-brewed'],
  autumn: ['pear-raw', 'asian-pear-raw', 'lotus-root-cooked', 'honey', 'sesame-seeds', 'wood-ear-fungus-dried'],
  winter: ['ginger-raw', 'lamb-lean-cooked', 'walnuts', 'longan-dried', 'jujube-dried', 'daikon-cooked'],
};

/** Foods of the season that exist in the FoodGraph. */
export const seasonalFoods = (season: Season): string[] => SEASONAL_FOODS[season].filter((id) => getFood(id) !== undefined);

/** The standing explanation shown wherever layer 2 appears. */
export const WELLNESS_DISCLAIMER = {
  en: 'Food wellness is cultural knowledge about food. It is separate from your nutrition targets, is not medical advice, and does not diagnose, treat or prevent any condition.',
  zh: '食养是关于食物的文化知识。它与你的营养目标分开呈现,不是医疗建议,也不用于诊断、治疗或预防任何疾病。',
} as const;
