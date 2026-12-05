import { describe, expect, test } from 'vitest';
import { PACKS, PACK_LIST, PolicyRegistry, REGISTRY, bmiCategory, inactiveReason, isActive, type PolicyRule } from '../src/index.js';

const TODAY = '2026-12-05';
const adult = { ageYears: 30, sex: 'female', lifeStage: 'adult' } as const;

const rule = (patch: Partial<PolicyRule> = {}): PolicyRule => ({
  policy_id: 'test.rule',
  jurisdiction: 'SG',
  guideline_version: 'Test guideline 2026',
  population: { minimum_age: 18, maximum_age: null, life_stage: 'adult' },
  nutrient_id: 'sodium_mg',
  reference_type: 'GUIDELINE_LIMIT',
  value: 2000,
  unit: 'mg/day',
  source_url: 'https://example.org/guideline',
  clinical_review_status: 'source_verified',
  effective_date: '2026-01-01',
  ...patch,
});

describe('activation gate', () => {
  test('a rule with a value, a source, a verified status and a past effective date is active', () => {
    expect(isActive(rule(), { today: TODAY })).toBe(true);
    expect(inactiveReason(rule(), { today: TODAY })).toBeNull();
  });

  test('a missing value, a missing source or an unverified status keeps a rule out of production', () => {
    expect(isActive(rule({ value: null }), { today: TODAY })).toBe(false);
    expect(isActive(rule({ value: Number.NaN }), { today: TODAY })).toBe(false);
    expect(isActive(rule({ source_url: null }), { today: TODAY })).toBe(false);
    expect(isActive(rule({ source_url: '' }), { today: TODAY })).toBe(false);
    expect(isActive(rule({ clinical_review_status: 'pending' }), { today: TODAY })).toBe(false);
    expect(isActive(rule({ clinical_review_status: 'transcribed' }), { today: TODAY })).toBe(false);
    expect(isActive(rule({ clinical_review_status: 'retired' }), { today: TODAY })).toBe(false);
    for (const broken of [rule({ value: null }), rule({ source_url: null }), rule({ clinical_review_status: 'pending' })]) {
      expect(inactiveReason(broken, { today: TODAY })).toBeTruthy();
    }
  });

  test('a rule is not used before its effective date', () => {
    expect(isActive(rule({ effective_date: '2027-01-01' }), { today: TODAY })).toBe(false);
    expect(isActive(rule({ effective_date: TODAY }), { today: TODAY })).toBe(true);
  });

  test('a deployment can require clinical review, which source verification alone does not satisfy', () => {
    expect(isActive(rule(), { today: TODAY, requireClinicalReview: true })).toBe(false);
    expect(isActive(rule({ clinical_review_status: 'clinically_reviewed' }), { today: TODAY, requireClinicalReview: true })).toBe(true);
  });

  test('duplicate policy ids are refused', () => {
    expect(() => new PolicyRegistry([rule(), rule()])).toThrow(/duplicate/);
  });
});

describe('resolution', () => {
  const registry = new PolicyRegistry([
    rule({ policy_id: 'sg.pending', value: null, clinical_review_status: 'pending', nutrient_id: 'protein_g', reference_type: 'RDA', unit: 'g/day' }),
    rule({ policy_id: 'us.protein', jurisdiction: 'US', nutrient_id: 'protein_g', reference_type: 'RDA', value: 46, unit: 'g/day' }),
    rule({ policy_id: 'sg.sodium' }),
  ]);

  test("the person's own jurisdiction answers first, unmarked", () => {
    const hit = registry.resolve('sodium_mg', 'GUIDELINE_LIMIT', adult, ['SG', 'US'], { today: TODAY });
    expect(hit?.rule.policy_id).toBe('sg.sodium');
    expect(hit?.fallbackFrom).toBeNull();
  });

  test('a value borrowed from another jurisdiction is labelled as a fallback, never passed off as local', () => {
    const hit = registry.resolve('protein_g', 'RDA', adult, ['SG', 'US'], { today: TODAY });
    expect(hit?.rule.policy_id).toBe('us.protein');
    expect(hit?.fallbackFrom).toBe('US');
  });

  test('an inactive local rule is reported as a gap with its reason', () => {
    const gaps = registry.gaps(adult, 'SG', { today: TODAY });
    expect(gaps.map((g) => g.rule.policy_id)).toEqual(['sg.pending']);
    expect(gaps[0]?.reason).toMatch(/no value/);
  });

  test('rules for another age, sex or life stage do not apply', () => {
    const narrow = new PolicyRegistry([rule({ population: { minimum_age: 51, maximum_age: 70, sex: 'male', life_stage: 'adult' } })]);
    expect(narrow.resolve('sodium_mg', 'GUIDELINE_LIMIT', adult, ['SG'], { today: TODAY })).toBeNull();
    expect(narrow.resolve('sodium_mg', 'GUIDELINE_LIMIT', { ageYears: 60, sex: 'male', lifeStage: 'adult' }, ['SG'], { today: TODAY })?.value).toBe(2000);
    expect(narrow.resolve('sodium_mg', 'GUIDELINE_LIMIT', { ageYears: 60, sex: 'male', lifeStage: 'pregnant' }, ['SG'], { today: TODAY })).toBeNull();
  });
});

describe('the shipped registry', () => {
  test('every active rule is traceable: a value, an https source, a version and an effective date', () => {
    const active = REGISTRY.active({ today: TODAY });
    expect(active.length).toBeGreaterThan(250);
    for (const r of active) {
      expect(r.source_url, r.policy_id).toMatch(/^https?:\/\//);
      expect(Number.isFinite(r.value), r.policy_id).toBe(true);
      expect(r.guideline_version, r.policy_id).toBeTruthy();
      expect(r.effective_date, r.policy_id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(['source_verified', 'clinically_reviewed'], r.policy_id).toContain(r.clinical_review_status);
      if (r.value_max !== undefined && r.value_max !== null) expect(r.value_max, r.policy_id).toBeGreaterThanOrEqual(r.value as number);
    }
  });

  test('nothing has been marked clinically reviewed: no clinician has reviewed these values yet', () => {
    expect(REGISTRY.rules.filter((r) => r.clinical_review_status === 'clinically_reviewed')).toEqual([]);
    expect(REGISTRY.active({ today: TODAY, requireClinicalReview: true })).toEqual([]);
  });

  test('values that could not be verified against their source are present but inactive', () => {
    const inactive = REGISTRY.rules.filter((r) => !isActive(r, { today: TODAY })).map((r) => r.policy_id).sort();
    expect(inactive).toEqual(['cn.dri.zinc_mg.rni.male.18-29', 'sg.hpb.fat_pct_energy', 'sg.rda.protein_g.pending', 'sg.rda.zinc_mg.pending', 'us.dga2020.added_sugars_pct_energy']);
  });

  test('every jurisdiction of the launch markets has rules, and ids are namespaced by jurisdiction', () => {
    for (const j of ['US', 'SG', 'CN', 'WHO'] as const) expect(REGISTRY.rules.some((r) => r.jurisdiction === j)).toBe(true);
    for (const r of REGISTRY.rules) expect(r.policy_id.startsWith(`${r.jurisdiction.toLowerCase()}.`), r.policy_id).toBe(true);
  });

  test('a verbatim quote is only carried by rules that say when the source was read', () => {
    for (const r of REGISTRY.rules) if (r.source_quote) expect(r.retrieved, r.policy_id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test('reference values read from the guidelines', () => {
    const value = (id: string) => REGISTRY.byId(id)?.value;
    expect(value('sg.hpb.sodium_mg')).toBe(2000);
    expect(value('us.dri.sodium_mg.cdrr.all.19-up')).toBe(2300);
    expect(value('cn.dri.sodium_mg.pi.all.18-64')).toBe(2000);
    expect(value('cn.dri.protein_g.rni.female.18-64')).toBe(55);
    expect(value('cn.cdg2022.added_sugars_g')).toBe(50);
    expect(value('sg.hpb.fibre_g.female')).toBe(20);
  });
});

describe('country packs', () => {
  test('body-mass-index screening points differ by country of residence and are sourced', () => {
    const bounds = (id: 'SG' | 'US' | 'CN') => PACKS[id].bmi.categories.map((c) => c.from);
    expect(bounds('SG')).toEqual([0, 18.5, 23, 27.5]);
    expect(bounds('US')).toEqual([0, 18.5, 25, 30]);
    expect(bounds('CN')).toEqual([0, 18.5, 24, 28]);
    for (const pack of PACK_LIST) {
      expect(pack.bmi.verified, pack.id).toBe(true);
      expect(pack.bmi.source?.url, pack.id).toMatch(/^https:\/\//);
    }
    expect(bmiCategory(PACKS.SG, 24)?.from).toBe(23);
    expect(bmiCategory(PACKS.US, 24)?.from).toBe(18.5);
    expect(PACKS.CN.waistCm).toMatchObject({ male: 90, female: 85, verified: true });
  });

  test("Singapore's plate is half fruit and vegetables, a quarter wholegrains, a quarter protein", () => {
    const plate = PACKS.SG.plate;
    expect(plate).toMatchObject({ vegFruit: 0.5, wholegrain: 0.25, protein: 0.25, verified: true });
  });

  test('a pack is chosen by residence only: nothing in it is keyed by ethnicity or ancestry', () => {
    const text = JSON.stringify(PACKS).toLowerCase();
    for (const word of ['ethnic', 'ancestry', 'race', 'chinese multiplier', 'malay multiplier', 'indian multiplier']) expect(text.includes(word), word).toBe(false);
  });

  test('languages that are not built are listed as planned, and food data that is not licensed is not in use', () => {
    const sg = PACKS.SG;
    expect(sg.languages.filter((l) => l.status === 'available').map((l) => l.code).sort()).toEqual(["en", "zh-Hans"]);
    expect(sg.languages.filter((l) => l.status === 'planned').map((l) => l.code).sort()).toEqual(['ms', 'ta']);
    for (const pack of PACK_LIST) {
      const inUse = pack.dataSources.filter((d) => d.status === 'in_use');
      expect(inUse.length, pack.id).toBeGreaterThan(0);
      for (const d of inUse) expect(d.licence, `${pack.id} ${d.name}`).toMatch(/CC0|public domain/i);
    }
  });
});
