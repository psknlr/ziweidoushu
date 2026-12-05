/**
 * Adaptive learning (Z-AMONO stage 6): how the engine updates what it believes about one person from their own
 * records. Only numbers the person logged are used; nothing here looks at who they are.
 *
 *  - weight trend: exponential smoothing, so one salty dinner does not read as a change;
 *  - energy needs: a normal prior (the equation estimate) updated with what intake and weight trend imply;
 *  - preferences: Beta-Bernoulli arms sampled Thompson-style, used only to order options that have already
 *    passed every safety check.
 */

export interface WeightEntry {
  /** ISO date */
  date: string;
  kg: number;
}

const DAY = 86_400_000;
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

/**
 * Exponentially smoothed weight trend. `alpha` is the weight of a new reading for readings one day apart; gaps
 * are handled by letting older information decay over the days that passed.
 */
export function smoothWeights(entries: readonly WeightEntry[], alpha = 0.25): WeightEntry[] {
  const sorted = [...entries].filter((e) => Number.isFinite(e.kg) && e.kg > 0).sort((a, b) => a.date.localeCompare(b.date));
  const out: WeightEntry[] = [];
  let trend: number | null = null;
  let previous: string | null = null;
  for (const entry of sorted) {
    if (trend === null || previous === null) trend = entry.kg;
    else {
      const gap = Math.max(1, days(previous, entry.date));
      const keep = (1 - alpha) ** gap;
      trend = keep * trend + (1 - keep) * entry.kg;
    }
    previous = entry.date;
    out.push({ date: entry.date, kg: Math.round(trend * 100) / 100 });
  }
  return out;
}

export interface Belief {
  mean: number;
  sd: number;
}

/** Conjugate update of a normal belief with one normal observation. */
export function bayesUpdate(prior: Belief, observation: Belief): Belief {
  const wp = 1 / prior.sd ** 2;
  const wo = 1 / observation.sd ** 2;
  return { mean: (prior.mean * wp + observation.mean * wo) / (wp + wo), sd: Math.sqrt(1 / (wp + wo)) };
}

/**
 * Energy stored in a kilogram of body-weight change, kcal. The usual planning figure; real tissue varies, which
 * is one reason the observation below carries a wide error.
 */
export const KCAL_PER_KG = 7700;

export interface IntakeDay {
  date: string;
  kcal: number;
  /** the person marked the day's log as complete */
  complete: boolean;
}

export interface AdaptiveEnergy {
  status: 'updated' | 'not_enough_data';
  belief: Belief;
  /** what the records alone imply, when there were enough of them */
  observed: Belief | null;
  daysUsed: number;
  reason: { en: string; zh: string };
}

export const ADAPTIVE_POLICY = { minDays: 14, minCompleteShare: 0.8, minWeighIns: 4 };

/**
 * Update the belief about a person's maintenance energy from at least two weeks of mostly complete food logs and
 * a weight trend over the same period: expenditure ≈ mean intake − (trend change × energy per kg) / days.
 */
export function adaptEnergy(prior: Belief, intake: readonly IntakeDay[], weights: readonly WeightEntry[]): AdaptiveEnergy {
  const sortedIntake = [...intake].sort((a, b) => a.date.localeCompare(b.date));
  const first = sortedIntake[0]?.date;
  const last = sortedIntake[sortedIntake.length - 1]?.date;
  const span = first && last ? days(first, last) + 1 : 0;
  const complete = sortedIntake.filter((d) => d.complete && d.kcal > 0);
  const inWindow = weights.filter((w) => first && last && w.date >= first && w.date <= last);
  const notEnough = (en: string, zh: string): AdaptiveEnergy => ({ status: 'not_enough_data', belief: prior, observed: null, daysUsed: complete.length, reason: { en, zh } });

  if (span < ADAPTIVE_POLICY.minDays) return notEnough(`Needs at least ${ADAPTIVE_POLICY.minDays} days of records; there are ${span}.`, `至少需要 ${ADAPTIVE_POLICY.minDays} 天的记录,目前有 ${span} 天。`);
  if (complete.length / span < ADAPTIVE_POLICY.minCompleteShare) return notEnough('Too many days in the period have no complete food log.', '这段时间里饮食记录不完整的天数太多。');
  if (inWindow.length < ADAPTIVE_POLICY.minWeighIns) return notEnough(`Needs at least ${ADAPTIVE_POLICY.minWeighIns} weigh-ins in the period.`, `这段时间内至少需要 ${ADAPTIVE_POLICY.minWeighIns} 次称重。`);

  const trend = smoothWeights(inWindow);
  const start = trend[0] as WeightEntry;
  const end = trend[trend.length - 1] as WeightEntry;
  const trendDays = Math.max(1, days(start.date, end.date));
  const meanIntake = complete.reduce((s, d) => s + d.kcal, 0) / complete.length;
  const observedMean = meanIntake - ((end.kg - start.kg) * KCAL_PER_KG) / trendDays;
  // logging error dominates: 15% of intake, shrinking with more complete days but never below 150 kcal
  const observed: Belief = { mean: observedMean, sd: Math.max(150, (0.15 * meanIntake * Math.sqrt(14)) / Math.sqrt(complete.length)) };
  const belief = bayesUpdate(prior, observed);
  return {
    status: 'updated',
    belief: { mean: Math.round(belief.mean / 10) * 10, sd: Math.round(belief.sd) },
    observed: { mean: Math.round(observed.mean), sd: Math.round(observed.sd) },
    daysUsed: complete.length,
    reason: { en: `Combined the equation estimate with ${complete.length} complete days of your own records.`, zh: `把方程估算与你自己 ${complete.length} 天的完整记录结合起来。` },
  };
}

// ------------------------------------------------------------------------------------------------- preferences

export interface Arm {
  id: string;
  /** 1 + times accepted */
  alpha: number;
  /** 1 + times declined */
  beta: number;
}

export const newArm = (id: string): Arm => ({ id, alpha: 1, beta: 1 });
export const updateArm = (arm: Arm, accepted: boolean): Arm => ({ ...arm, alpha: arm.alpha + (accepted ? 1 : 0), beta: arm.beta + (accepted ? 0 : 1) });
export const armMean = (arm: Arm) => arm.alpha / (arm.alpha + arm.beta);

/** A draw from Gamma(k, 1) for integer-or-larger shapes (Marsaglia-Tsang), with a caller-supplied uniform source. */
function gamma(k: number, uniform: () => number): number {
  if (k < 1) return gamma(k + 1, uniform) * uniform() ** (1 / k);
  const d = k - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    // Box-Muller normal
    const u1 = Math.max(uniform(), 1e-12);
    const x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * uniform());
    const v = (1 + c * x) ** 3;
    if (v <= 0) continue;
    const u = Math.max(uniform(), 1e-12);
    if (Math.log(u) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
}

/**
 * Thompson sampling: order arms by one draw from each posterior. The caller passes only options that already
 * passed the safety checks; this function can reorder safe options but can never introduce an unsafe one.
 */
export function thompsonOrder(arms: readonly Arm[], uniform: () => number): Arm[] {
  return arms
    .map((arm) => {
      const a = gamma(arm.alpha, uniform);
      const b = gamma(arm.beta, uniform);
      return { arm, draw: a / (a + b) };
    })
    .sort((x, y) => y.draw - x.draw || x.arm.id.localeCompare(y.arm.id))
    .map((x) => x.arm);
}
