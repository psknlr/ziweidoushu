/**
 * Personal targets (Z-AMONO stage 2): an energy range adjusted for the person's goal inside the safety policy,
 * macronutrient ranges, limits and the micronutrient references that apply to them.
 *
 * What may influence a target: sex, age, height, weight, activity, life stage, goal, health screening, and the
 * guideline jurisdiction of the country the person LIVES in. What may not: cultural identity, cuisine
 * preference, ancestry, birth chart, or anything from the cultural-interpretation side of the product.
 */
import { bmi, estimateEnergy, type BodyProfile, type EnergyEstimate } from './energy.js';
import type { NutrientId } from './ontology.js';
import type { PackId } from './foodgraph/schema.js';
import { PACKS } from './packs.js';
import { REGISTRY } from './policies/index.js';
import type { ActivationOptions, Jurisdiction, LifeStage, Person, PolicyRule, ResolvedReference } from './registry.js';
import { screenEligibility, type ConditionId, type Eligibility, type GuidanceMode, type MedicationClass, type Notice } from './safety.js';

export type Goal = 'eat_well' | 'maintain' | 'lose_weight' | 'gain_muscle' | 'recomposition' | 'performance' | 'healthy_ageing';

export const GOAL_LABELS: Record<Goal, { en: string; zh: string }> = {
  eat_well: { en: 'Eat well, no numbers to chase', zh: '吃得好,不追数字' },
  maintain: { en: 'Maintain weight', zh: '保持体重' },
  lose_weight: { en: 'Lose weight gradually', zh: '循序减重' },
  gain_muscle: { en: 'Build muscle', zh: '增肌' },
  recomposition: { en: 'Body recomposition', zh: '体成分重塑' },
  performance: { en: 'Sports performance', zh: '运动表现' },
  healthy_ageing: { en: 'Healthy ageing', zh: '健康老龄' },
};

/** How fast a weight-loss goal is pursued: the size of the daily deficit, inside the safety policy. */
export type Pace = 'gentle' | 'standard';

export interface TargetInput {
  pack: PackId;
  body: BodyProfile;
  lifeStage: LifeStage;
  goal: Goal;
  /** only read with the goal `lose_weight`; `standard` when absent */
  pace?: Pace;
  conditions?: readonly ConditionId[];
  medications?: readonly MedicationClass[];
  eatingDisorderHistory?: boolean;
}

export interface Basis {
  en: string;
  zh: string;
  /** policy ids of the rules the figure rests on */
  rules: string[];
  /** set when the figure comes from another jurisdiction's rule because the person's own has none active */
  fallbackFrom: Jurisdiction | null;
}

export interface RangeTarget {
  low: number;
  high: number;
  unit: string;
  basis: Basis;
}

export interface LimitTarget {
  quantity: string;
  max: number;
  unit: string;
  basis: Basis;
}

export interface NutritionTargets {
  pack: PackId;
  mode: GuidanceMode;
  eligibility: Eligibility;
  /** null when energy numbers are withheld (non-restrictive or general-guidance mode) */
  energy: { maintenance: EnergyEstimate; low: number; high: number; central: number; adjustmentKcal: number; basis: Basis } | null;
  protein: RangeTarget | null;
  carbohydrate: RangeTarget | null;
  fat: RangeTarget | null;
  fibre: { min: number; unit: string; basis: Basis } | null;
  /** "stay under" figures; general-population advice, shown in every mode */
  limits: LimitTarget[];
  /** "aim for" micronutrient references for this person (RDA, RNI or AI) */
  references: ResolvedReference[];
  /** tolerable upper intake levels for this person */
  upperLimits: ResolvedReference[];
  /** rules the person's own jurisdiction lists but that are not active yet */
  gaps: { quantity: string; reference_type: string; reason: string }[];
  notices: Notice[];
}

/**
 * ZiXi safety policy for self-directed plans. These are product limits, chosen to be conservative; they are
 * not clinical prescriptions and a plan below them needs a clinician, which is outside what this app does.
 */
export const SAFETY_POLICY = {
  /** the engine never plans below this many kcal/day */
  energyFloorKcal: { female: 1200, male: 1500 } as const,
  /** largest deficit in kcal/day, whatever the share of maintenance */
  maxDeficitKcal: 500,
  /** the deficit of the gentle pace, kcal/day */
  gentleDeficitKcal: 250,
  surplusKcal: 250,
  /** half-width of the target range around its centre */
  targetBand: 0.05,
  /** body mass index above which per-kilogram protein targets use the weight at BMI 25 instead of actual weight */
  proteinReferenceBmi: 30,
};

const MICRONUTRIENTS: readonly NutrientId[] = [
  'calcium_mg',
  'iron_mg',
  'magnesium_mg',
  'phosphorus_mg',
  'potassium_mg',
  'zinc_mg',
  'copper_mg',
  'manganese_mg',
  'selenium_ug',
  'iodine_ug',
  'vitamin_a_ug',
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
  'linoleic_g',
  'linolenic_g',
];

const UL_QUANTITIES: readonly NutrientId[] = ['calcium_mg', 'iron_mg', 'zinc_mg', 'copper_mg', 'manganese_mg', 'selenium_ug', 'iodine_ug', 'phosphorus_mg', 'retinol_ug', 'vitamin_d_ug', 'vitamin_c_mg', 'vitamin_b6_mg', 'choline_mg', 'magnesium_mg', 'niacin_mg', 'folate_ug', 'vitamin_e_mg'];

const round = (n: number, step = 1) => Math.round(n / step) * step;

const basis = (en: string, zh: string, refs: (ResolvedReference | null | undefined)[]): Basis => {
  const used = refs.filter((r): r is ResolvedReference => Boolean(r));
  return { en, zh, rules: used.map((r) => r.rule.policy_id), fallbackFrom: used.find((r) => r.fallbackFrom)?.fallbackFrom ?? null };
};

const NEEDS_MORE_PROTEIN: readonly Goal[] = ['lose_weight', 'gain_muscle', 'recomposition', 'performance', 'healthy_ageing'];

export function computeTargets(input: TargetInput, options: ActivationOptions = {}): NutritionTargets {
  const pack = PACKS[input.pack];
  const order = pack.jurisdictions;
  const own = order[0] as Jurisdiction;
  const person: Person = { ageYears: input.body.ageYears, sex: input.body.sex, lifeStage: input.lifeStage };
  const bodyBmi = bmi(input.body.weightKg, input.body.heightCm);

  const eligibility = screenEligibility({
    ageYears: input.body.ageYears,
    lifeStage: input.lifeStage,
    conditions: input.conditions ?? [],
    medications: input.medications ?? [],
    eatingDisorderHistory: input.eatingDisorderHistory ?? false,
    bmi: bodyBmi,
  });
  const notices: Notice[] = [...eligibility.notices];
  const one = (q: Parameters<typeof REGISTRY.resolve>[0], types: Parameters<typeof REGISTRY.resolveFirst>[1]) => REGISTRY.resolveFirst(q, types, person, order, options);

  // ---- limits: general-population advice for the person's own life stage (a rule written for adults is not
  // applied to pregnancy or breastfeeding), shown in every mode
  const limits: LimitTarget[] = [];
  const sodium = one('sodium_mg', ['CDRR', 'PI', 'GUIDELINE_LIMIT']);
  if (sodium) limits.push({ quantity: 'sodium_mg', max: sodium.value, unit: 'mg/day', basis: basis('Sodium: reduce intake if above this level.', '钠:高于此水平时应减少摄入。', [sodium]) });

  const gaps = REGISTRY.gaps(person, own, options).map((g) => ({ quantity: g.rule.nutrient_id, reference_type: g.rule.reference_type, reason: g.reason }));

  if (eligibility.mode === 'general_guidance') {
    return { pack: input.pack, mode: eligibility.mode, eligibility, energy: null, protein: null, carbohydrate: null, fat: null, fibre: null, limits, references: [], upperLimits: [], gaps, notices };
  }

  const references = MICRONUTRIENTS.map((n) => one(n, ['RDA', 'RNI', 'AI'])).filter((r): r is ResolvedReference => r !== null);
  const upperLimits = UL_QUANTITIES.map((n) => one(n, ['UL'])).filter((r): r is ResolvedReference => r !== null);

  if (eligibility.mode === 'non_restrictive') {
    return { pack: input.pack, mode: eligibility.mode, eligibility, energy: null, protein: null, carbohydrate: null, fat: null, fibre: null, limits, references, upperLimits, gaps, notices };
  }

  // ---- energy
  const maintenance = estimateEnergy(input.body);
  let adjustment = 0;
  let energyEn = 'Maintenance: the estimated range for your size and activity.';
  let energyZh = '维持:按你的身高体重与活动量估算的区间。';
  if (input.goal === 'lose_weight') {
    if (eligibility.allowDeficit) {
      const cap = input.pace === 'gentle' ? SAFETY_POLICY.gentleDeficitKcal : SAFETY_POLICY.maxDeficitKcal;
      adjustment = -Math.min(cap, maintenance.central * eligibility.maxDeficitShare);
      energyEn = `A ${input.pace === 'gentle' ? 'gentle' : 'gradual'} deficit of about ${round(-adjustment, 10)} kcal a day below your estimated maintenance.`;
      energyZh = `在估算的维持水平之下,每天约 ${round(-adjustment, 10)} 千卡的${input.pace === 'gentle' ? '小幅' : '温和'}缺口。`;
    } else {
      energyEn = 'Kept at maintenance: an energy deficit is not planned for you (see the notes).';
      energyZh = '保持在维持水平:不为你安排热量缺口(见说明)。';
    }
  } else if (input.goal === 'gain_muscle' && eligibility.allowSurplus) {
    adjustment = SAFETY_POLICY.surplusKcal;
    energyEn = `A small surplus of about ${adjustment} kcal a day above maintenance to support training.`;
    energyZh = `在维持水平之上每天约 ${adjustment} 千卡的小幅盈余,以配合训练。`;
  }
  let central = maintenance.central + adjustment;
  const floor = SAFETY_POLICY.energyFloorKcal[input.body.sex];
  if (central < floor) {
    central = floor;
    adjustment = central - maintenance.central;
    if (input.goal === 'lose_weight' && eligibility.allowDeficit) {
      // the sentence written above named the deficit before the floor cut it short
      if (adjustment < 0) {
        energyEn = `A deficit of about ${round(-adjustment, 10)} kcal a day below your estimated maintenance, held at ZiXi's safety floor.`;
        energyZh = `在估算的维持水平之下,每天约 ${round(-adjustment, 10)} 千卡的缺口,以紫析的安全下限为界。`;
      } else {
        energyEn = "Set at ZiXi's safety floor: your estimated maintenance is at or below it, so no deficit is planned.";
        energyZh = '定在紫析的安全下限:你估算的维持水平已不高于这一下限,因此不安排热量缺口。';
      }
    }
    notices.push({
      code: 'energy_floor',
      severity: 'caution',
      en: `The target was raised to ZiXi's safety floor of ${floor} kcal a day. Eating less than this needs medical supervision.`,
      zh: `目标已上调到紫析的安全下限(每天 ${floor} 千卡)。低于此水平的饮食需要医学监督。`,
    });
  }
  const energy = {
    maintenance,
    central: round(central, 10),
    low: Math.max(floor, round(central * (1 - SAFETY_POLICY.targetBand), 10)),
    high: round(central * (1 + SAFETY_POLICY.targetBand), 10),
    adjustmentKcal: round(adjustment, 10),
    basis: { en: energyEn, zh: energyZh, rules: [], fallbackFrom: null } satisfies Basis,
  };

  // ---- protein
  const proteinAmdr = one('protein_pct_energy', ['AMDR']);
  const proteinMin = one('protein_g', ['RDA', 'RNI']);
  const perKgOwn = REGISTRY.resolve('protein_g_per_kg', 'GUIDELINE_TARGET', person, [own], options);
  const perKgAny = perKgOwn ?? (NEEDS_MORE_PROTEIN.includes(input.goal) ? REGISTRY.resolveFirst('protein_g_per_kg', ['GUIDELINE_TARGET'], person, order, options) : null);
  const referenceWeight = bodyBmi > SAFETY_POLICY.proteinReferenceBmi ? 25 * (input.body.heightCm / 100) ** 2 : input.body.weightKg;
  let protein: RangeTarget | null = null;
  if (perKgAny) {
    const low = Math.max(proteinMin?.value ?? 0, perKgAny.value * referenceWeight);
    const high = Math.max(low, (perKgAny.value_max ?? perKgAny.value) * referenceWeight);
    protein = {
      low: round(low),
      high: round(high),
      unit: 'g/day',
      basis: basis(
        `${perKgAny.value}–${perKgAny.value_max ?? perKgAny.value} g per kg of body weight a day${referenceWeight !== input.body.weightKg ? ' (using the weight at BMI 25 as the reference)' : ''}.`,
        `每天每公斤体重 ${perKgAny.value}–${perKgAny.value_max ?? perKgAny.value} 克${referenceWeight !== input.body.weightKg ? '(以 BMI 25 对应的体重为参照)' : ''}。`,
        [perKgAny, proteinMin],
      ),
    };
  } else if (proteinMin) {
    protein = {
      low: round(proteinMin.value),
      high: round(Math.max(proteinMin.value, 1.2 * referenceWeight)),
      unit: 'g/day',
      basis: basis('At least the reference intake; up to about 1.2 g per kg of body weight sits comfortably inside the acceptable range.', '不低于参考摄入量;每公斤体重约 1.2 克以内都在可接受范围内。', [proteinMin]),
    };
  }
  if (protein && proteinAmdr?.value_max) {
    const cap = round((proteinAmdr.value_max / 100) * energy.central / 4);
    if (protein.high > cap) protein = { ...protein, high: Math.max(protein.low, cap) };
  }

  // ---- carbohydrate and fat from the acceptable distribution ranges
  const carbAmdr = one('carbohydrate_pct_energy', ['AMDR']);
  const fatAmdr = one('fat_pct_energy', ['AMDR']);
  const fromAmdr = (r: ResolvedReference | null, kcalPerGram: number, name: { en: string; zh: string }): RangeTarget | null =>
    r && r.value_max
      ? {
          low: round(((r.value / 100) * energy.low) / kcalPerGram),
          high: round(((r.value_max / 100) * energy.high) / kcalPerGram),
          unit: 'g/day',
          basis: basis(`${name.en}: ${r.value}–${r.value_max}% of energy.`, `${name.zh}:占能量的 ${r.value}–${r.value_max}%。`, [r]),
        }
      : null;
  const carbohydrate = fromAmdr(carbAmdr, 4, { en: 'Carbohydrate', zh: '碳水化合物' });
  const fat = fromAmdr(fatAmdr, 9, { en: 'Fat', zh: '脂肪' });

  // ---- fibre
  const fibrePer1000 = one('fibre_g_per_1000kcal', ['AI']);
  const fibreAbs = one('fibre_g', ['GUIDELINE_TARGET', 'AI']);
  const fibre = fibrePer1000 && !fibrePer1000.fallbackFrom
    ? { min: round((fibrePer1000.value * energy.central) / 1000), unit: 'g/day', basis: basis(`${fibrePer1000.value} g per 1,000 kcal.`, `每 1,000 千卡 ${fibrePer1000.value} 克。`, [fibrePer1000]) }
    : fibreAbs
      ? { min: fibreAbs.value, unit: 'g/day', basis: basis('At least this much dietary fibre a day.', '每天至少摄入这么多膳食纤维。', [fibreAbs]) }
      : fibrePer1000
        ? { min: round((fibrePer1000.value * energy.central) / 1000), unit: 'g/day', basis: basis(`${fibrePer1000.value} g per 1,000 kcal.`, `每 1,000 千卡 ${fibrePer1000.value} 克。`, [fibrePer1000]) }
        : null;

  // ---- limits that scale with energy
  const satFat = one('sat_fat_pct_energy', ['GUIDELINE_LIMIT']);
  if (satFat) limits.push({ quantity: 'sat_fat_g', max: round(((satFat.value / 100) * energy.central) / 9), unit: 'g/day', basis: basis(`Saturated fat: no more than ${satFat.value}% of energy.`, `饱和脂肪:不超过能量的 ${satFat.value}%。`, [satFat]) });
  const sugarsPct = one('free_sugars_pct_energy', ['GUIDELINE_LIMIT']) ?? one('added_sugars_pct_energy', ['GUIDELINE_LIMIT']);
  const sugarsAbs = one('added_sugars_g', ['GUIDELINE_LIMIT']);
  const sugarsMeal = REGISTRY.resolve('added_sugars_g_per_meal', 'GUIDELINE_LIMIT', person, [own], options);
  if (sugarsMeal) limits.push({ quantity: 'added_sugars_g_per_meal', max: sugarsMeal.value, unit: 'g/meal', basis: basis('Added sugars: no more than this in one meal; none is recommended.', '添加糖:每餐不超过此量;指南不推荐任何添加糖。', [sugarsMeal]) });
  if (sugarsAbs && !sugarsAbs.fallbackFrom) limits.push({ quantity: 'added_sugars_g', max: sugarsAbs.value, unit: 'g/day', basis: basis('Added sugars: no more than this a day.', '添加糖:每天不超过此量。', [sugarsAbs]) });
  else if (sugarsPct) limits.push({ quantity: 'added_sugars_g', max: round(((sugarsPct.value / 100) * energy.central) / 4), unit: 'g/day', basis: basis(`Free or added sugars: less than ${sugarsPct.value}% of energy.`, `游离糖或添加糖:低于能量的 ${sugarsPct.value}%。`, [sugarsPct]) });

  return { pack: input.pack, mode: eligibility.mode, eligibility, energy, protein, carbohydrate, fat, fibre, limits, references, upperLimits, gaps, notices };
}

/** Every policy rule a set of targets rests on: the traceability list shown with them. */
export function rulesBehind(targets: NutritionTargets): PolicyRule[] {
  const ids = new Set<string>();
  for (const b of [targets.energy?.basis, targets.protein?.basis, targets.carbohydrate?.basis, targets.fat?.basis, targets.fibre?.basis, ...targets.limits.map((l) => l.basis)]) for (const id of b?.rules ?? []) ids.add(id);
  for (const r of [...targets.references, ...targets.upperLimits]) ids.add(r.rule.policy_id);
  return [...ids].map((id) => REGISTRY.byId(id)).filter((r): r is PolicyRule => Boolean(r));
}
