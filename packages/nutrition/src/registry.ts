/**
 * Global Nutrition Policy Registry: every number the engine uses as a reference is a versioned rule object that
 * names its jurisdiction, guideline edition, population, source page and review status.
 *
 * Activation gate: a rule takes part in calculations only when it has a value, a source URL and a review status
 * of `source_verified` (the value was read on the cited official page) or `clinically_reviewed` (a qualified
 * reviewer signed it off), and its effective date has passed. Everything else is kept in the registry so the gap
 * is visible, but it is inactive. Nothing in this file has been clinically reviewed yet; a deployment that wants
 * to require that passes `requireClinicalReview`.
 */
import type { NutrientId, ReferenceType } from './ontology.js';

export type Jurisdiction = 'US' | 'SG' | 'CN' | 'WHO';
export type Sex = 'female' | 'male';
export type LifeStage = 'adult' | 'pregnant' | 'lactating';

export type ReviewStatus =
  | 'clinically_reviewed' // signed off by a qualified reviewer
  | 'source_verified' // read on the cited official page on `retrieved`
  | 'transcribed' // written down from a secondary source or prior knowledge; not yet read at source
  | 'pending' // no value yet
  | 'retired';

/** Quantities guidelines speak about that are not single nutrients. */
export type DerivedQuantity =
  | 'protein_g_per_kg'
  | 'protein_pct_energy'
  | 'carbohydrate_pct_energy'
  | 'fat_pct_energy'
  | 'sat_fat_pct_energy'
  | 'trans_fat_pct_energy'
  | 'added_sugars_pct_energy'
  | 'free_sugars_pct_energy'
  | 'added_sugars_g_per_meal'
  | 'fibre_g_per_1000kcal'
  | 'salt_g'
  | 'veg_fruit_g'
  | 'cooking_oil_g'
  | 'added_sugars_g'
  | 'epa_dha_g'
  | 'energy_floor_kcal'
  | 'energy_deficit_kcal';

export type QuantityId = NutrientId | DerivedQuantity;

export interface PolicyRule {
  policy_id: string;
  jurisdiction: Jurisdiction;
  guideline_version: string;
  population: {
    minimum_age: number;
    /** inclusive; null: no upper bound */
    maximum_age: number | null;
    sex?: Sex;
    life_stage: LifeStage;
    applicability_criteria?: string;
  };
  nutrient_id: QuantityId;
  reference_type: ReferenceType;
  /** the value, or the lower end of a range; null: not yet established here */
  value: number | null;
  /** upper end of a range (AMDR and similar) */
  value_max?: number | null;
  unit: string;
  source_url: string | null;
  /** words of the source the value was read from, as extracted on `retrieved` (punctuation may differ from the page) */
  source_quote?: string;
  clinical_review_status: ReviewStatus;
  effective_date: string;
  /** date the source page was read */
  retrieved?: string;
  /** what the value applies to, when not total intake from food (e.g. supplements only) */
  applies_to?: 'total_intake' | 'supplements_and_fortified' | 'preformed_only' | 'synthetic_forms';
  note?: string;
}

export interface ActivationOptions {
  /** ISO date; defaults to today */
  today?: string;
  /** only `clinically_reviewed` rules are active */
  requireClinicalReview?: boolean;
}

export function isActive(rule: PolicyRule, options: ActivationOptions = {}): boolean {
  if (rule.value === null || rule.value === undefined) return false;
  if (!Number.isFinite(rule.value)) return false;
  if (!rule.source_url) return false;
  const status = rule.clinical_review_status;
  if (options.requireClinicalReview ? status !== 'clinically_reviewed' : status !== 'clinically_reviewed' && status !== 'source_verified') return false;
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  return rule.effective_date <= today;
}

/** Why a rule is not used, in words for the interface. */
export function inactiveReason(rule: PolicyRule, options: ActivationOptions = {}): string | null {
  if (isActive(rule, options)) return null;
  if (rule.value === null || rule.value === undefined) return 'no value has been entered for this rule yet';
  if (!rule.source_url) return 'the rule has no source reference';
  if (rule.clinical_review_status === 'retired') return 'the rule has been retired';
  if (rule.clinical_review_status === 'pending' || rule.clinical_review_status === 'transcribed') return 'the value has not been verified against its source yet';
  if (options.requireClinicalReview) return 'the rule has not been clinically reviewed yet';
  return 'the rule is not in effect yet';
}

export interface Person {
  ageYears: number;
  sex: Sex;
  lifeStage: LifeStage;
}

export function appliesTo(rule: PolicyRule, person: Person): boolean {
  const p = rule.population;
  if (person.ageYears < p.minimum_age) return false;
  if (p.maximum_age !== null && person.ageYears > p.maximum_age) return false;
  if (p.sex && p.sex !== person.sex) return false;
  return p.life_stage === person.lifeStage;
}

export interface ResolvedReference {
  quantity: QuantityId;
  reference_type: ReferenceType;
  value: number;
  value_max: number | null;
  unit: string;
  rule: PolicyRule;
  /** set when the person's own jurisdiction has no active rule and another one's is shown instead */
  fallbackFrom: Jurisdiction | null;
}

export class PolicyRegistry {
  readonly rules: readonly PolicyRule[];

  constructor(rules: readonly PolicyRule[]) {
    const seen = new Set<string>();
    for (const rule of rules) {
      if (seen.has(rule.policy_id)) throw new Error(`duplicate policy_id: ${rule.policy_id}`);
      seen.add(rule.policy_id);
    }
    this.rules = rules;
  }

  byId(id: string): PolicyRule | undefined {
    return this.rules.find((r) => r.policy_id === id);
  }

  active(options: ActivationOptions = {}): PolicyRule[] {
    return this.rules.filter((r) => isActive(r, options));
  }

  /**
   * The rule for one quantity and reference concept. `jurisdictions` is the order to look in: the first is the
   * person's own; a rule found further down is returned marked as a fallback, never silently.
   */
  resolve(quantity: QuantityId, type: ReferenceType, person: Person, jurisdictions: readonly Jurisdiction[], options: ActivationOptions = {}): ResolvedReference | null {
    const own = jurisdictions[0];
    for (const jurisdiction of jurisdictions) {
      const rule = this.rules.find((r) => r.jurisdiction === jurisdiction && r.nutrient_id === quantity && r.reference_type === type && appliesTo(r, person) && isActive(r, options));
      if (rule && rule.value !== null) {
        return { quantity, reference_type: type, value: rule.value, value_max: rule.value_max ?? null, unit: rule.unit, rule, fallbackFrom: jurisdiction === own ? null : jurisdiction };
      }
    }
    return null;
  }

  /** First of several reference concepts that resolves (e.g. RDA, else RNI, else AI). */
  resolveFirst(quantity: QuantityId, types: readonly ReferenceType[], person: Person, jurisdictions: readonly Jurisdiction[], options: ActivationOptions = {}): ResolvedReference | null {
    // the person's own jurisdiction wins over a preferred reference type found elsewhere
    for (const jurisdiction of jurisdictions) {
      for (const type of types) {
        const hit = this.resolve(quantity, type, person, [jurisdiction], options);
        if (hit) return { ...hit, fallbackFrom: jurisdiction === jurisdictions[0] ? null : jurisdiction };
      }
    }
    return null;
  }

  /** Rules a jurisdiction lists for this person that are NOT active, with the reason: the visible gap. */
  gaps(person: Person, jurisdiction: Jurisdiction, options: ActivationOptions = {}): { rule: PolicyRule; reason: string }[] {
    return this.rules
      .filter((r) => r.jurisdiction === jurisdiction && appliesTo(r, person) && !isActive(r, options))
      .map((rule) => ({ rule, reason: inactiveReason(rule, options) ?? '' }));
  }
}
