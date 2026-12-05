import { describe, expect, test } from 'vitest';
import {
  ACTIVITY_FACTORS,
  NASEM_EER_SE,
  REGISTRY,
  SAFETY_POLICY,
  computeTargets,
  estimateEnergy,
  mifflinStJeorRmr,
  nasemEer2023,
  rulesBehind,
  screenEligibility,
  validateBody,
  type BodyProfile,
  type TargetInput,
} from '../src/index.js';

const TODAY = { today: '2026-12-05' };
const body: BodyProfile = { sex: 'female', ageYears: 30, heightCm: 165, weightKg: 60, activity: 'low_active' };
const input = (patch: Partial<TargetInput> = {}): TargetInput => ({ pack: 'SG', body, lifeStage: 'adult', goal: 'maintain', ...patch });
const targets = (patch: Partial<TargetInput> = {}) => computeTargets(input(patch), TODAY);

describe('energy', () => {
  test('the NASEM 2023 equation, worked by hand for a low-active woman', () => {
    // 575.77 − 7.01 × age + 6.60 × height + 12.14 × weight
    expect(nasemEer2023(body)).toBeCloseTo(575.77 - 7.01 * 30 + 6.6 * 165 + 12.14 * 60, 6);
    expect(nasemEer2023(body)).toBeCloseTo(2182.87, 2);
  });

  test('Mifflin–St Jeor resting rate', () => {
    // 10 × weight + 6.25 × height − 5 × age − 161
    expect(mifflinStJeorRmr(body)).toBeCloseTo(1320.25, 6);
    expect(mifflinStJeorRmr({ ...body, sex: 'male' })).toBeCloseTo(1486.25, 6);
  });

  test('energy is a range, never a single number, and names every method with its source', () => {
    const e = estimateEnergy(body);
    expect(e).toMatchObject({ central: 2180, low: 1940, high: 2420 });
    expect(e.high - e.low).toBeGreaterThanOrEqual(2 * NASEM_EER_SE.female - 10);
    expect(e.methods.map((m) => m.id)).toEqual(['nasem_eer_2023', 'mifflin_st_jeor', 'henry_oxford']);
    for (const m of e.methods) expect(m.source_url).toMatch(/^https:\/\//);
  });

  test('a measured resting rate outranks the equations and narrows the range', () => {
    const e = estimateEnergy({ ...body, measuredRmrKcal: 1400 });
    expect(e.methods[0]?.id).toBe('measured_rmr');
    expect(e.central).toBe(Math.round((1400 * ACTIVITY_FACTORS.low_active) / 10) * 10);
    expect(e.high - e.low).toBeLessThan(2 * NASEM_EER_SE.female);
  });

  test('values outside what the adult equations cover are refused, not extrapolated', () => {
    expect(validateBody(body)).toEqual([]);
    expect(validateBody({ ...body, ageYears: 16 })).toHaveLength(1);
    expect(() => estimateEnergy({ ...body, ageYears: 16 })).toThrow(RangeError);
    expect(() => estimateEnergy({ ...body, weightKg: 20 })).toThrow(RangeError);
    expect(() => estimateEnergy({ ...body, heightCm: 300 })).toThrow(RangeError);
  });
});

describe('targets by country of residence', () => {
  test('Singapore: local rules where they exist, and a labelled fallback where they do not', () => {
    const t = targets();
    expect(t.mode).toBe('standard');
    expect(t.energy).toMatchObject({ low: 2070, high: 2290, adjustmentKcal: 0 });
    expect(t.protein).toMatchObject({ low: 46, high: 72 });
    expect(t.protein?.basis.fallbackFrom).toBe('US');
    expect(t.protein?.basis.rules).toContain('us.dri.protein_g.rda.female.19-30');
    expect(t.fibre?.min).toBe(20);
    expect(t.fibre?.basis.rules).toEqual(['sg.hpb.fibre_g.female']);
    expect(t.fibre?.basis.fallbackFrom).toBeNull();
    const sodium = t.limits.find((l) => l.quantity === 'sodium_mg');
    expect(sodium).toMatchObject({ max: 2000 });
    expect(sodium?.basis.rules).toEqual(['sg.hpb.sodium_mg']);
  });

  test('what Singapore has not published as a verified value is listed as a gap, not filled in silently', () => {
    const gaps = targets().gaps.map((g) => `${g.quantity} ${g.reference_type}`).sort();
    expect(gaps).toEqual(['fat_pct_energy AMDR', 'protein_g RDA', 'zinc_mg RDA']);
    for (const g of targets().gaps) expect(g.reason).toBeTruthy();
  });

  test('the same person gets the figures of the country they live in', () => {
    const us = targets({ pack: 'US' });
    const cn = targets({ pack: 'CN' });
    expect(us.fibre?.min).toBe(31);
    expect(us.limits.find((l) => l.quantity === 'sodium_mg')?.max).toBe(2300);
    expect(us.limits.find((l) => l.quantity === 'sodium_mg')?.basis.rules).toEqual(['us.dri.sodium_mg.cdrr.all.19-up']);
    expect(cn.protein?.low).toBe(55);
    expect(cn.protein?.basis.rules).toContain('cn.dri.protein_g.rni.female.18-64');
    expect(cn.protein?.basis.fallbackFrom).toBeNull();
    expect(cn.fibre?.min).toBe(25);
    expect(cn.limits.find((l) => l.quantity === 'added_sugars_g')?.max).toBe(50);
    expect(cn.gaps).toEqual([]);
  });

  test('every figure names the rules it rests on, and each of those rules is active', () => {
    for (const pack of ['SG', 'US', 'CN'] as const) {
      const t = targets({ pack });
      const used = rulesBehind(t);
      expect(used.length).toBeGreaterThan(20);
      const active = new Set(REGISTRY.active(TODAY).map((r) => r.policy_id));
      for (const r of used) expect(active.has(r.policy_id), r.policy_id).toBe(true);
      for (const part of [t.protein, t.carbohydrate, t.fat]) if (part) expect(part.basis.en.length).toBeGreaterThan(10);
      for (const l of t.limits) expect(l.basis.rules.length, `${pack} ${l.quantity}`).toBeGreaterThan(0);
    }
  });

  test('targets take no input about ancestry, ethnicity, cuisine or culture, so none of them can move a number', () => {
    const allowed = ['pack', 'body', 'lifeStage', 'goal', 'conditions', 'medications', 'eatingDisorderHistory'];
    const a = targets();
    const withExtras = computeTargets({ ...input(), ethnicity: 'Chinese', cuisines: ['malay'], constitution: 'yin-deficient', zodiac: 'dragon' } as TargetInput, TODAY);
    expect(withExtras).toEqual(a);
    expect(Object.keys(input()).every((k) => allowed.includes(k))).toBe(true);
  });
});

describe('goals', () => {
  test('weight loss is a capped deficit applied to the range, with protein kept up', () => {
    const maintain = targets({ pack: 'US' });
    const lose = targets({ pack: 'US', goal: 'lose_weight' });
    expect(lose.energy).toMatchObject({ low: 1660, high: 1830, adjustmentKcal: -440 });
    expect(Math.abs(lose.energy!.adjustmentKcal)).toBeLessThanOrEqual(SAFETY_POLICY.maxDeficitKcal);
    expect(lose.protein!.low).toBeGreaterThan(maintain.protein!.low * 0.99);
    expect(lose.protein).toMatchObject({ low: 72, high: 96 });
  });

  test('the plan never goes below the energy floor, however small the person', () => {
    for (const sex of ['female', 'male'] as const) {
      const small = targets({ pack: 'US', goal: 'lose_weight', body: { sex, ageYears: 60, heightCm: 150, weightKg: 45, activity: 'inactive' } });
      expect(small.energy!.central).toBeGreaterThanOrEqual(SAFETY_POLICY.energyFloorKcal[sex]);
      expect(small.energy!.adjustmentKcal).toBeLessThanOrEqual(0);
    }
  });

  test('no deficit below a body mass index of 18.5, and a smaller one from 65', () => {
    const thin = targets({ goal: 'lose_weight', body: { ...body, weightKg: 48 } });
    expect(thin.energy!.adjustmentKcal).toBe(0);
    expect(thin.notices.map((n) => n.code)).toContain('underweight');

    const older = targets({ pack: 'US', goal: 'lose_weight', body: { ...body, ageYears: 70 } });
    expect(older.eligibility.maxDeficitShare).toBe(0.1);
    expect(Math.abs(older.energy!.adjustmentKcal)).toBeLessThanOrEqual(older.energy!.maintenance.central * 0.1 + 5);
  });

  test('building muscle adds a modest surplus', () => {
    const gain = targets({ pack: 'US', goal: 'gain_muscle' });
    expect(gain.energy!.adjustmentKcal).toBe(SAFETY_POLICY.surplusKcal);
  });
});

describe('screening', () => {
  const base = { ageYears: 30, lifeStage: 'adult', conditions: [], medications: [], eatingDisorderHistory: false } as const;

  test('an age the adult energy equations do not cover gets general guidance, not an error', () => {
    for (const ageYears of [18, 101]) {
      const screened = screenEligibility({ ...base, ageYears });
      expect(screened.mode, String(ageYears)).toBe('general_guidance');
      expect(screened.showEnergyNumbers).toBe(false);
      expect(screened.notices.map((n) => n.code)).toContain('age_outside_equations');
      const t = computeTargets({ pack: 'US', body: { sex: 'female', ageYears, heightCm: 165, weightKg: 60, activity: 'low_active' }, lifeStage: 'adult', goal: 'lose_weight' }, { today: '2026-12-05' });
      expect(t.energy).toBeNull();
      expect(t.mode).toBe('general_guidance');
    }
    for (const ageYears of [19, 64, 100]) expect(screenEligibility({ ...base, ageYears }).notices.map((n) => n.code)).not.toContain('age_outside_equations');
    expect(screenEligibility({ ...base, ageYears: 17 }).notices.map((n) => n.code)).toEqual(['minor']);
  });

  test('pregnancy and breastfeeding: general guidance only, no energy number, no weight loss', () => {
    for (const lifeStage of ['pregnant', 'lactating'] as const) {
      const t = targets({ lifeStage, goal: 'lose_weight' });
      expect(t.mode).toBe('general_guidance');
      expect(t.energy).toBeNull();
      expect(t.protein).toBeNull();
      expect(t.notices.map((n) => n.code)).toContain('pregnancy_lactation');
      // no rule for this life stage has been transcribed, so no adult figure is borrowed for it
      expect(t.limits).toEqual([]);
      expect(t.references).toEqual([]);
      expect(t.upperLimits).toEqual([]);
    }
  });

  test('a condition that needs a care team withholds personal targets', () => {
    for (const condition of ['kidney_disease', 'diabetes', 'cancer_treatment'] as const) {
      const t = targets({ conditions: [condition] });
      expect(t.mode, condition).toBe('general_guidance');
      expect(t.energy).toBeNull();
      expect(t.protein).toBeNull();
      expect(t.notices.find((n) => n.code === 'medical_condition')?.severity).toBe('block');
    }
    expect(targets({ medications: ['diabetes_medication'] }).mode).toBe('general_guidance');
  });

  test('a history of disordered eating switches calorie numbers and deficits off', () => {
    const t = targets({ eatingDisorderHistory: true, goal: 'lose_weight' });
    expect(t.mode).toBe('non_restrictive');
    expect(t.energy).toBeNull();
    expect(t.eligibility).toMatchObject({ allowDeficit: false, allowSurplus: false, showEnergyNumbers: false });
    expect(t.notices.map((n) => n.code)).toContain('non_restrictive');
  });

  test('under 18: no energy targets or weight goals', () => {
    const e = screenEligibility({ ...base, ageYears: 16 });
    expect(e.mode).toBe('general_guidance');
    expect(e.notices.map((n) => n.code)).toEqual(['minor']);
  });

  test('the most conservative mode wins when several things apply', () => {
    const e = screenEligibility({ ...base, eatingDisorderHistory: true, conditions: ['diabetes'] });
    expect(e.mode).toBe('general_guidance');
    const reversed = screenEligibility({ ...base, lifeStage: 'pregnant', eatingDisorderHistory: true });
    expect(reversed.mode).toBe('general_guidance');
  });

  test('blood pressure, gout and anticoagulants add cautions without withholding targets', () => {
    const e = screenEligibility({ ...base, conditions: ['hypertension', 'gout'], medications: ['anticoagulant'] });
    expect(e.mode).toBe('standard');
    expect(e.notices.map((n) => n.code)).toEqual(['hypertension', 'gout', 'anticoagulant']);
    for (const n of e.notices) expect(n.severity).toBe('caution');
  });

  test('every notice is written in both languages', () => {
    const e = screenEligibility({ ageYears: 70, lifeStage: 'pregnant', conditions: ['diabetes', 'hypertension', 'gout'], medications: ['anticoagulant'], eatingDisorderHistory: true, bmi: 17 });
    expect(e.notices.length).toBeGreaterThanOrEqual(7);
    for (const n of e.notices) {
      expect(n.en.length).toBeGreaterThan(20);
      expect(n.zh).toMatch(/[一-鿿]/);
    }
  });
});
