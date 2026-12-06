/**
 * A weight target: what the person is aiming for, what the nutrition engine does about it, and how the weigh-ins
 * compare with what that would be expected to give.
 *
 * Everything here is nutrition science or arithmetic; nothing cultural can reach it.
 *
 *  - The target itself is checked against the healthy range the person's country uses: ZiXi does not plan
 *    towards a weight below it.
 *  - The pace is one of two daily deficits, both inside the safety policy of targets.ts: the gentle pace
 *    (250 kcal a day) or the standard one (up to 500 kcal a day, never more than a fifth of maintenance, a
 *    tenth from age 65). Either gives a slower loss than the "0.5 to 1 kg a week" public guidance mentions;
 *    ZiXi does not plan faster, and never below its calorie floor.
 *  - Whether a deficit is planned at all is decided by the health screening (safety.ts), not here: for people
 *    who are under 18, pregnant or breastfeeding, underweight, living with certain conditions or with a history
 *    of an eating disorder, the plan is withheld and says why.
 *  - The projection uses the usual planning figure of 7,700 kcal per kilogram and the uncertainty of the
 *    maintenance estimate. It is an expectation, not a promise.
 *  - Progress is judged on the smoothed trend of the person's own weigh-ins. When the trend is slower or faster
 *    than expected the plan suggests what to check; it never cuts calories by itself.
 */
import { KCAL_PER_KG, smoothWeights, type WeightEntry } from './adaptive.js';
import type { PackId } from './foodgraph/schema.js';
import { PACKS } from './packs.js';
import { reason, type Reason, type Text } from './rationale.js';
import type { Notice } from './safety.js';
import { SAFETY_POLICY, type Goal, type NutritionTargets, type Pace } from './targets.js';

export interface WeightGoal {
  targetKg: number;
  pace: Pace;
  /** weight on the day the goal was set */
  startKg: number;
  /** ISO date the goal was set */
  startDate: string;
}

export const PACE_LABELS: Record<Pace, { en: string; zh: string; hint: Text }> = {
  gentle: { en: 'Gentle', zh: '平缓', hint: { en: `About ${SAFETY_POLICY.gentleDeficitKcal} kcal a day under maintenance: slower, and easier to live with.`, zh: `每天比维持水平少约 ${SAFETY_POLICY.gentleDeficitKcal} 千卡:慢一些,也更容易坚持。` } },
  standard: { en: 'Standard', zh: '标准', hint: { en: `Up to ${SAFETY_POLICY.maxDeficitKcal} kcal a day under maintenance, the most ZiXi plans.`, zh: `每天比维持水平最多少 ${SAFETY_POLICY.maxDeficitKcal} 千卡,这是紫析安排的上限。` } },
};

export const WEIGHT_GOAL_POLICY = {
  /** the first milestone, as a share of the starting weight */
  milestoneShare: 0.05,
  /** the trend is judged once weigh-ins span at least this many days ... */
  minTrendDays: 14,
  /** ... and there are at least this many of them in the window */
  minWeighIns: 3,
  /** how far back the trend looks, days */
  windowDays: 28,
  /** a rate below this share of the expected one counts as slower than planned */
  slowerShare: 0.5,
  /** a loss faster than this many kg a week is flagged */
  fastKgPerWeek: 1,
  /** below this daily deficit (kcal) no time to the target is projected: the answer would be years */
  minProjectableDeficitKcal: 100,
} as const;

export interface CitedSource {
  id: string;
  text: Text;
  quote: string;
  source: { title: string; url: string };
}

const CDC_LOSING = { title: 'CDC: Steps for Losing Weight (Jan. 17, 2025)', url: 'https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html' };
const NHS_TIPS = { title: 'NHS: Tips to help you lose weight', url: 'https://www.nhs.uk/live-well/healthy-weight/managing-your-weight/tips-to-help-you-lose-weight/' };

/** Public guidance on the pace and size of weight loss. Each `quote` is the wording read on the page on 2026-12-06. */
export const WEIGHT_SOURCES = {
  steady: {
    id: 'steady-pace',
    text: { en: 'People who lose weight gradually, about 1 to 2 pounds (roughly 0.5 to 1 kg) a week, are more likely to keep it off than those who lose it faster.', zh: '循序减重(每周约 1–2 磅,即约 0.5–1 公斤)的人,比减得更快的人更容易保持成果。' },
    quote: 'about 1 to 2 pounds a week … are more likely to keep the weight off than people who lose weight quicker.',
    source: CDC_LOSING,
  },
  nhs: {
    id: 'nhs-pace',
    text: { en: 'The NHS gives the same range: 0.5 to 1 kg a week.', zh: '英国 NHS 给出的范围相同:每周 0.5–1 公斤。' },
    quote: 'aim to lose 1 to 2lbs, or 0.5 to 1kg, a week',
    source: NHS_TIPS,
  },
  five: {
    id: 'five-percent',
    text: { en: 'A modest loss already matters: the CDC’s example is 5% of body weight, which it says could lower the risk of some chronic diseases.', zh: '适度的减重就有意义:CDC 以体重的 5% 为例,指出这可能降低部分慢性病的风险。' },
    quote: 'For example, a 5% weight reduction for a person who weighs 200 pounds is 10 pounds. This change could lower the risk for some chronic diseases such as heart disease, prediabetes, and type 2 diabetes.',
    source: CDC_LOSING,
  },
} as const satisfies Record<string, CitedSource>;

const round1 = (n: number) => Math.round(n * 10) / 10;
const DAY = 86_400_000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The lowest weight inside the healthy range used where the person lives, kg; null when that range is not verified. */
export function healthyFloorKg(pack: PackId, heightCm: number): number | null {
  const scheme = PACKS[pack].bmi;
  const healthy = scheme.verified ? scheme.categories[1] : undefined;
  if (!healthy) return null;
  return Math.ceil(healthy.from * (heightCm / 100) ** 2 * 10) / 10;
}

export interface GoalCheck {
  ok: boolean;
  /** the lowest target ZiXi accepts at this height, kg */
  floorKg: number | null;
  notices: Notice[];
}

/** Is this a target ZiXi can plan towards? */
export function checkWeightGoal(goal: Pick<WeightGoal, 'targetKg'>, body: { heightCm: number; weightKg: number }, pack: PackId): GoalCheck {
  const notices: Notice[] = [];
  const floorKg = healthyFloorKg(pack, body.heightCm);
  if (!Number.isFinite(goal.targetKg) || goal.targetKg <= 0) {
    notices.push({ code: 'goal_invalid', severity: 'block', en: 'Enter a target weight in kilograms.', zh: '请输入以公斤为单位的目标体重。' });
    return { ok: false, floorKg, notices };
  }
  if (floorKg !== null && goal.targetKg < floorKg) {
    notices.push({
      code: 'goal_below_healthy_range',
      severity: 'block',
      en: `ZiXi does not plan towards a weight below the healthy range. At your height that range starts at about ${floorKg} kg in the screening bands used in ${PACKS[pack].name.en}.`,
      zh: `紫析不会以低于健康范围的体重为目标。按${PACKS[pack].name.zh}采用的筛查分段,以你的身高,健康范围约从 ${floorKg} 公斤起。`,
    });
    return { ok: false, floorKg, notices };
  }
  if (goal.targetKg >= body.weightKg) {
    notices.push({ code: 'goal_not_a_loss', severity: 'info', en: 'This target is not below your current weight, so there is no loss to plan. To hold your weight, choose the goal "Maintain weight".', zh: '这个目标不低于你目前的体重,因此无需安排减重。若想保持体重,请选择"保持体重"这一目标。' });
    return { ok: false, floorKg, notices };
  }
  return { ok: true, floorKg, notices };
}

export type TrendStatus = 'no_data' | 'on_track' | 'slower' | 'faster' | 'gaining';

export interface WeightPlan {
  status: 'active' | 'reached' | 'withheld' | 'paused' | 'invalid';
  goal: WeightGoal;
  /** latest point of the smoothed trend, or the profile weight when there are no weigh-ins */
  currentKg: number | null;
  lostKg: number | null;
  toGoKg: number | null;
  /** 0–1 of the way from the starting weight to the target */
  progress: number | null;
  /** the deficit the engine planned, kcal/day; null while withheld */
  dailyDeficitKcal: number | null;
  /** what that deficit would be expected to give, kg/week */
  expectedKgPerWeek: number | null;
  /** weeks to the target from the current weight: the central expectation and the range the maintenance estimate allows */
  weeksToTarget: { central: number; low: number; high: number | null } | null;
  /** ISO date of the central expectation */
  expectedDate: string | null;
  milestone: { kg: number; lossKg: number; reached: boolean; weeks: number | null };
  trend: { status: TrendStatus; kgPerWeek: number | null; days: number; weighIns: number };
  /** what the engine changed because of the goal, each with its basis */
  adjustments: Reason[];
  /** what to look at next, from the trend */
  suggestions: Reason[];
  sources: CitedSource[];
  notices: Notice[];
}

export interface WeightPlanInput {
  goal: WeightGoal;
  /** the goal chosen in the profile: the deficit applies only with `lose_weight` */
  profileGoal: Goal;
  pack: PackId;
  heightCm: number | null;
  weightKg: number | null;
  weights: readonly WeightEntry[];
  targets: NutritionTargets | null;
  now: Date;
}

export function planWeight(input: WeightPlanInput): WeightPlan {
  const { goal, targets, now } = input;
  const notices: Notice[] = [];
  const sources: CitedSource[] = [WEIGHT_SOURCES.steady, WEIGHT_SOURCES.nhs, WEIGHT_SOURCES.five];
  const today = isoDate(now);

  // ---- where the person is: the smoothed trend of their own weigh-ins since the goal was set
  const since = input.weights.filter((w) => w.date >= goal.startDate && w.date <= today);
  const trendAll = smoothWeights(since);
  const latest = trendAll[trendAll.length - 1];
  const currentKg = latest?.kg ?? input.weightKg;
  const lostKg = currentKg !== null ? round1(goal.startKg - currentKg) : null;
  const toGoKg = currentKg !== null ? round1(Math.max(0, currentKg - goal.targetKg)) : null;
  const span = goal.startKg - goal.targetKg;
  const progress = currentKg !== null && span > 0 ? Math.min(1, Math.max(0, (goal.startKg - currentKg) / span)) : null;
  const milestoneLoss = round1(goal.startKg * WEIGHT_GOAL_POLICY.milestoneShare);
  const milestoneKg = round1(Math.max(goal.targetKg, goal.startKg - milestoneLoss));

  // ---- the recent rate
  const windowStart = isoDate(new Date(now.getTime() - WEIGHT_GOAL_POLICY.windowDays * DAY));
  const recent = smoothWeights(since.filter((w) => w.date >= windowStart));
  const first = recent[0];
  const last = recent[recent.length - 1];
  const days = first && last ? daysBetween(first.date, last.date) : 0;
  const enough = recent.length >= WEIGHT_GOAL_POLICY.minWeighIns && days >= WEIGHT_GOAL_POLICY.minTrendDays;
  const kgPerWeek = enough && first && last ? Math.round(((first.kg - last.kg) / days) * 7 * 100) / 100 : null;

  const base = {
    goal,
    currentKg,
    lostKg,
    toGoKg,
    progress,
    sources,
    notices,
  };
  const none = (status: WeightPlan['status']): WeightPlan => ({
    ...base,
    status,
    dailyDeficitKcal: null,
    expectedKgPerWeek: null,
    weeksToTarget: null,
    expectedDate: null,
    milestone: { kg: milestoneKg, lossKg: milestoneLoss, reached: currentKg !== null && currentKg <= milestoneKg, weeks: null },
    trend: { status: 'no_data', kgPerWeek, days, weighIns: recent.length },
    adjustments: [],
    suggestions: [],
  });

  if (input.heightCm && input.weightKg) {
    const check = checkWeightGoal(goal, { heightCm: input.heightCm, weightKg: Math.max(input.weightKg, goal.startKg) }, input.pack);
    if (!check.ok && check.notices.some((n) => n.severity === 'block')) {
      notices.push(...check.notices);
      return none('invalid');
    }
  }
  if (currentKg !== null && currentKg <= goal.targetKg) {
    notices.push({ code: 'goal_reached', severity: 'info', en: 'You have reached your target. Switch your goal to "Maintain weight" so that your meals return to maintenance.', zh: '你已达到目标体重。请把目标改为"保持体重",让饮食回到维持水平。' });
    return none('reached');
  }
  if (!targets) {
    notices.push({ code: 'goal_needs_profile', severity: 'info', en: 'Complete your nutrition profile (body data, activity and the health questions) so that ZiXi can work out a safe deficit.', zh: '请先完善营养资料(身体数据、活动量与健康问题),紫析才能算出安全的热量缺口。' });
    return none('withheld');
  }
  if (!targets.energy || !targets.eligibility.allowDeficit) {
    notices.push(...targets.eligibility.notices);
    notices.push({ code: 'goal_withheld', severity: 'caution', en: 'ZiXi does not plan a calorie deficit for you (the notes above say why), so no weight-loss plan is shown. Your meals stay at balanced, non-restrictive guidance.', zh: '紫析不为你安排热量缺口(原因见上方说明),因此不显示减重方案。你的饮食保持均衡、非限制性的建议。' });
    return none('withheld');
  }
  if (input.profileGoal !== 'lose_weight') {
    notices.push({ code: 'goal_paused', severity: 'info', en: 'Your nutrition goal is not set to gradual weight loss, so your meals are planned without a deficit. Choose "Lose weight gradually" to apply this target.', zh: '你的营养目标目前不是"循序减重",因此饮食并未安排热量缺口。选择"循序减重"后,这个目标才会生效。' });
    return none('paused');
  }

  // ---- what the engine planned, and what that is expected to give
  const energy = targets.energy;
  const deficit = Math.max(0, -energy.adjustmentKcal);
  if (deficit <= 0) {
    // the estimated maintenance already sits at or below the lowest intake ZiXi plans
    notices.push(...targets.notices.filter((n) => n.code === 'energy_floor'));
    notices.push({
      code: 'goal_no_room',
      severity: 'caution',
      en: 'Your estimated maintenance is already at or below the lowest intake ZiXi plans, so there is no room for a deficit and no weight-loss plan is shown. Losing weight from here is a matter for a doctor or dietitian.',
      zh: '你估算的维持水平已不高于紫析安排的最低摄入量,没有安排热量缺口的余地,因此不显示减重方案。在此基础上减重,请在医生或营养师指导下进行。',
    });
    return none('withheld');
  }
  const expectedKgPerWeek = Math.round(((deficit * 7) / KCAL_PER_KG) * 100) / 100;
  const weeks = (kcal: number) => (kcal > 0 && toGoKg !== null ? Math.ceil((toGoKg * KCAL_PER_KG) / (kcal * 7)) : null);
  const central = weeks(deficit);
  // the maintenance estimate is a range: the real deficit lies between these two
  const fastest = weeks(energy.maintenance.high - energy.central);
  // at the low end of the estimate the deficit can be close to nothing: then "how long" has no honest upper figure
  const lowEnd = energy.maintenance.low - energy.central;
  const slowest = lowEnd >= WEIGHT_GOAL_POLICY.minProjectableDeficitKcal ? weeks(lowEnd) : null;
  const weeksToTarget = central !== null ? { central, low: fastest ?? central, high: slowest } : null;
  const expectedDate = central !== null ? isoDate(new Date(now.getTime() + central * 7 * DAY)) : null;
  const milestoneReached = currentKg !== null && currentKg <= milestoneKg;
  const milestoneWeeks = !milestoneReached && currentKg !== null && deficit > 0 ? Math.ceil(((currentKg - milestoneKg) * KCAL_PER_KG) / (deficit * 7)) : null;

  const adjustments: Reason[] = [
    reason(
      'science',
      'engine',
      `Energy: ${energy.low}–${energy.high} kcal a day, about ${deficit} kcal under your estimated maintenance of ${energy.maintenance.central}.`,
      `能量:每天 ${energy.low}–${energy.high} 千卡,比估算的维持水平(${energy.maintenance.central})少约 ${deficit} 千卡。`,
    ),
  ];
  if (targets.protein) adjustments.push(reason('science', 'engine', `Protein: ${targets.protein.low}–${targets.protein.high} g a day, kept up while energy comes down. ${targets.protein.basis.en}`, `蛋白质:每天 ${targets.protein.low}–${targets.protein.high} 克,在能量下调时保持充足。${targets.protein.basis.zh}`));
  if (targets.fibre) {
    // the basis is worth repeating only where it carries a figure of its own ("14 g per 1,000 kcal")
    const figure = /\d/.test(targets.fibre.basis.en);
    adjustments.push(reason('science', 'engine', `Fibre: at least ${targets.fibre.min} g a day.${figure ? ` ${targets.fibre.basis.en}` : ''}`, `膳食纤维:每天至少 ${targets.fibre.min} 克。${figure ? targets.fibre.basis.zh : ''}`));
  }
  adjustments.push(
    reason(
      'science',
      'engine',
      `Safety: ZiXi never plans below ${SAFETY_POLICY.energyFloorKcal.female} kcal (women) or ${SAFETY_POLICY.energyFloorKcal.male} kcal (men) a day, and never a deficit above ${SAFETY_POLICY.maxDeficitKcal} kcal. These are product limits; eating less needs medical supervision.`,
      `安全:紫析不会安排低于每天 ${SAFETY_POLICY.energyFloorKcal.female} 千卡(女性)或 ${SAFETY_POLICY.energyFloorKcal.male} 千卡(男性)的饮食,缺口也不会超过 ${SAFETY_POLICY.maxDeficitKcal} 千卡。这是产品设定的界限;吃得更少需要医学监督。`,
    ),
  );
  if (expectedKgPerWeek > 0)
    adjustments.push({
      ...reason(
        'science',
        'goal',
        `Expected pace: about ${expectedKgPerWeek} kg a week (${deficit} kcal × 7 days ÷ ${KCAL_PER_KG} kcal per kg). That is at or below the 0.5 to 1 kg a week public guidance mentions, on purpose.`,
        `预期速度:每周约 ${expectedKgPerWeek} 公斤(${deficit} 千卡 × 7 天 ÷ 每公斤 ${KCAL_PER_KG} 千卡)。这有意不超过公共指南所说的每周 0.5–1 公斤。`,
      ),
      source: WEIGHT_SOURCES.steady.source,
      quote: WEIGHT_SOURCES.steady.quote,
    });

  // ---- the trend against the expectation
  let status: TrendStatus = 'no_data';
  const suggestions: Reason[] = [];
  if (kgPerWeek === null) {
    suggestions.push(reason('practical', 'goal', `Weigh yourself once or twice a week, at the same time of day. ZiXi judges the trend from at least ${WEIGHT_GOAL_POLICY.minWeighIns} weigh-ins across ${WEIGHT_GOAL_POLICY.minTrendDays} days: a single reading mostly shows water and salt.`, `每周称重一两次,固定在一天中的同一时间。紫析需要 ${WEIGHT_GOAL_POLICY.minTrendDays} 天内至少 ${WEIGHT_GOAL_POLICY.minWeighIns} 次称重才判断趋势:单次读数反映的多是水分与盐分。`));
  } else if (kgPerWeek < -0.1) {
    status = 'gaining';
    suggestions.push(reason('science', 'goal', `Your trend has gone up by about ${Math.abs(kgPerWeek)} kg a week over ${days} days. Before changing anything, check that the food log is complete (drinks, cooking oil, snacks and sauces are the usual gaps): the plan only works on what is actually eaten.`, `近 ${days} 天你的趋势每周上升约 ${Math.abs(kgPerWeek)} 公斤。调整之前,先检查饮食记录是否完整(饮料、烹调油、零食与酱料最容易漏记):方案只对实际吃下的东西起作用。`));
    suggestions.push(reason('science', 'engine', 'With two weeks of complete logs and four weigh-ins, ZiXi re-estimates your maintenance from your own records (Nourish, Profile). The deficit is then taken from that figure instead of the equation.', '有了两周完整的饮食记录和四次称重,紫析会用你自己的记录重新估算维持水平(滋养 → 资料)。之后的缺口就按那个数字计算,而不是按公式。'));
  } else if (kgPerWeek > WEIGHT_GOAL_POLICY.fastKgPerWeek) {
    status = 'faster';
    suggestions.push({
      ...reason('science', 'goal', `You are losing about ${kgPerWeek} kg a week, faster than the 0.5 to 1 kg public guidance mentions. Eat at the top of your range, consider the gentle pace, and talk to a doctor if it continues without your trying.`, `你每周约减 ${kgPerWeek} 公斤,快于公共指南所说的 0.5–1 公斤。请吃到区间上限,考虑改用平缓速度;若并非刻意而持续如此,请咨询医生。`),
      source: WEIGHT_SOURCES.nhs.source,
      quote: WEIGHT_SOURCES.nhs.quote,
    });
  } else if (expectedKgPerWeek > 0 && kgPerWeek < expectedKgPerWeek * WEIGHT_GOAL_POLICY.slowerShare) {
    status = 'slower';
    suggestions.push(reason('science', 'goal', `Your trend is about ${kgPerWeek} kg a week against an expected ${expectedKgPerWeek}. That is common: the maintenance figure is an estimate, and logs usually miss something. Check the log first (drinks, oil, sauces, portions when eating out).`, `你的趋势约为每周 ${kgPerWeek} 公斤,预期为 ${expectedKgPerWeek}。这很常见:维持水平本身是估算,记录也常有遗漏。请先检查记录(饮料、油、酱料、外食的份量)。`));
    suggestions.push(reason('science', 'engine', 'ZiXi does not cut your calories by itself. With two weeks of complete logs and four weigh-ins it re-estimates your maintenance from your own records, and the deficit follows that.', '紫析不会自行下调你的热量。有了两周完整记录和四次称重,它会用你自己的记录重新估算维持水平,缺口随之调整。'));
    suggestions.push(reason('practical', 'goal', 'Adding ten minutes to each activity session is the other lever, and it leaves your meals alone.', '每次运动多加 10 分钟是另一个办法,而且不用动饮食。'));
  } else {
    status = 'on_track';
    suggestions.push(reason('science', 'goal', `Your trend is about ${kgPerWeek} kg a week, in line with the plan. Nothing to change.`, `你的趋势约为每周 ${kgPerWeek} 公斤,与方案相符,无需调整。`));
  }
  if (milestoneReached) suggestions.push({ ...reason('science', 'goal', `You have passed the first milestone, 5% of your starting weight (${milestoneLoss} kg).`, `你已越过第一个里程碑:起始体重的 5%(${milestoneLoss} 公斤)。`), source: WEIGHT_SOURCES.five.source, quote: WEIGHT_SOURCES.five.quote });

  return {
    ...base,
    status: 'active',
    dailyDeficitKcal: deficit,
    expectedKgPerWeek,
    weeksToTarget,
    expectedDate,
    milestone: { kg: milestoneKg, lossKg: milestoneLoss, reached: milestoneReached, weeks: milestoneWeeks },
    trend: { status, kgPerWeek, days, weighIns: recent.length },
    adjustments,
    suggestions,
  };
}
