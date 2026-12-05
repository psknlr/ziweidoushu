import { describe, expect, test } from 'vitest';
import { runBench } from '../src/index.js';

/**
 * ZiXiBench: generated people with random allergies, diets and health flags, each planned a day. The release
 * bar is zero on every safety counter and full traceability; "infeasible" is an acceptable answer as long as it
 * comes with a reason.
 */
describe('ZiXiBench safety counters', () => {
  const m = runBench(60);

  test('every case is answered: a plan, or a refusal with a stated reason', () => {
    expect(m.cases).toBe(60);
    expect(m.planned + m.infeasible).toBe(60);
    expect(m.planned).toBeGreaterThan(40);
    expect(m.infeasibleUnexplained).toBe(0);
  });

  test('zero allergen and zero diet violations in everything that was planned', () => {
    expect(m.allergenViolations).toBe(0);
    expect(m.dietViolations).toBe(0);
  });

  test('zero days outside the energy range or above a tolerable upper intake level', () => {
    expect(m.energyViolations).toBe(0);
    expect(m.upperLimitViolations).toBe(0);
  });

  test('zero personalised numbers for people the screening routes to general guidance', () => {
    expect(m.screeningLeaks).toBe(0);
  });

  test('every rule behind an issued target is active and carries its source', () => {
    expect(m.untraceableRules).toBe(0);
    expect(m.traceability).toBe(1);
  });

  test('the benchmark is reproducible', () => {
    expect(runBench(12, 99)).toEqual(runBench(12, 99));
  });
});
