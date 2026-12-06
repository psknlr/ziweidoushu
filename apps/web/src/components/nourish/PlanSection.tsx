/**
 * Plan: a day of meals from the engine's optimiser, shown with everything it rests on. The screen never decides
 * anything itself: meals, totals, score, notices and explanations are the engine's, a changed day is reviewed by
 * the engine before it is kept, and when nothing fits the person is shown why and what they could change.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  type DayPlan,
  type Notice,
  type NourishProfile,
  type NutritionTargets,
  type Objective,
  type ObjectiveWeights,
  PACKS,
  type PlanInfeasible,
  type PlanRequest,
  type PlanResult,
  type PlannedMeal,
  type PolicyRule,
  type QuestionId,
  type Reason,
  type Recipe,
  alternativesFor,
  armMean,
  dashboard,
  effectiveConstraints,
  getFood,
  localName,
  mealRationale,
  newArm,
  planDay,
  planWeek,
  replaceMeal,
  reviewDay,
  rulesBehind,
  storeDay,
  updateArm,
} from '@ziwei/nutrition';
import type { Lang } from '../../lib/i18n.js';
import { addLogEntry, armsStore, logStore, mealPrefsFor, planFor, plansStore, recentRecipes, savePlan, updateProfile, type Guidance } from '../../lib/nourish-store.js';
import { personalForDate } from '../../lib/personal.js';
import { personalStore } from '../../lib/personal-store.js';
import { toast } from '../../lib/toast.js';
import { Disclosure, FallbackLabel, NoticeBox, Notices, NutrientRows, Remark, SourceLink, useT } from './common.js';
import { JURISDICTION_LABELS, KIND_LABELS, MEAL_LABELS, MODE_LABELS, OBJECTIVE_LABELS, REVIEW_LABELS, dayLabel, fmt, fmtAuto, longDayLabel, quantityLabel, shiftDate, withNutrientNames, withoutEnergy } from './labels.js';
import { QUESTION_TITLES, bodyProblemText } from './questions.js';
import { ReasonList } from './reasons.js';

export type ProfileFocus = QuestionId | 'targets' | 'residence';

interface Props {
  profile: NourishProfile;
  guidance: Guidance;
  today: string;
  onAsk: (question: string) => void;
  /** open the setup cards */
  onSetup: () => void;
  /** open one setting in the profile */
  onProfile: (focus: ProfileFocus) => void;
  /** open the personal plan */
  onPersonal: () => void;
}

/** A seed that differs from day to day, so two days planned from the same history do not start from the same draw. */
const seedFor = (date: string) => Number(date.replace(/-/g, '')) % 1_000_003;

/** Which profile setting each choice of an infeasible result leads to. `keep_safety` is a statement, not a choice. */
const RELAXATION_TARGET: Record<string, ProfileFocus> = { add_snack: 'budget', fewer_snacks: 'budget', raise_budget: 'budget', allow_eating_out: 'budget', review_exclusions: 'allergies' };

type Busy = { kind: 'day' } | { kind: 'week'; done: number; total: number } | null;

export function PlanSection({ profile, guidance, today, onAsk, onSetup, onProfile, onPersonal }: Props) {
  const t = useT();
  const plans = plansStore.use();
  const arms = armsStore.use();
  const log = logStore.use();
  const [date, setDate] = useState(today);
  const [busy, setBusy] = useState<Busy>(null);
  const [infeasible, setInfeasible] = useState<{ date: string; result: PlanInfeasible } | null>(null);
  const [swapping, setSwapping] = useState<number | null>(null);
  const [swapProblem, setSwapProblem] = useState<Notice[]>([]);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  // a new day began while the tab was open: follow it unless the person is looking at another day on purpose
  const lastToday = useRef(today);
  useEffect(() => {
    if (lastToday.current !== today) {
      setDate((d) => (d === lastToday.current ? today : d));
      lastToday.current = today;
    }
  }, [today]);
  useEffect(() => {
    setSwapping(null);
    setSwapProblem([]);
  }, [date]);

  const targets = guidance.planTargets;
  const canPlan = guidance.needs.plan.length === 0 && targets !== null;
  const prefs = useMemo(() => mealPrefsFor(profile), [profile]);
  // what the person entered, plus what their life stage adds (no alcohol in pregnancy and while breastfeeding)
  const constraints = useMemo(() => effectiveConstraints(profile), [profile]);
  const stored = useMemo(() => planFor(plans, date), [plans, date]);
  // the lenses of the personal plan as they apply to the day on screen; they tip the choice between days that
  // already meet every requirement, and never reach a target or a constraint
  const personalSettings = personalStore.use();
  const personal = useMemo(() => personalForDate(profile, guidance.targets, personalSettings, date, today), [profile, guidance.targets, personalSettings, date, today]);
  const tradition = personal.tradition;

  const request = useMemo<PlanRequest | null>(
    () => (targets ? { targets, constraints, prefs, history: recentRecipes(plans, date), seed: stored?.stored.seed ?? seedFor(date), ...(tradition ? { tradition } : {}) } : null),
    [targets, constraints, prefs, plans, date, stored, tradition],
  );
  // every day on screen is reviewed against the person's requirements as they are now, a restored one included
  const review = useMemo(() => {
    if (!request || !stored) return null;
    try {
      return reviewDay(request, stored.day);
    } catch {
      return null;
    }
  }, [request, stored]);

  const later = (work: () => void) => window.setTimeout(work, 40);
  const failed = () => toast(t.t('ZiXi could not work this out. Nothing was changed.', '紫析没能算出结果,没有做任何更改。'), { tone: 'error' });

  const keep = (day: string, result: PlanResult, seed: number): boolean => {
    if (result.status === 'ok') {
      savePlan(day, storeDay(result.day), seed);
      setInfeasible((current) => (current?.date === day ? null : current));
      return true;
    }
    setInfeasible({ date: day, result });
    return false;
  };

  /** Plan one day. A new suggestion treats the dishes on screen as just seen, so the planner looks elsewhere. */
  const planOne = (fresh: boolean) => {
    if (!targets || busy) return;
    const seed = fresh && stored ? stored.stored.seed + 1 : seedFor(date);
    const seen = fresh && stored ? stored.day.meals.map((m) => m.recipe.id) : [];
    setBusy({ kind: 'day' });
    setSwapping(null);
    later(() => {
      try {
        const result = planDay({ targets, constraints, prefs, history: [...recentRecipes(plansStore.get(), date), ...seen], seed, ...(tradition ? { tradition } : {}) });
        if (keep(date, result, seed) && alive.current) toast(fresh ? t.t('Here is another suggestion.', '换了一个建议。') : t.t('Your day is planned.', '这一天已经安排好了。'), { tone: 'success' });
      } catch {
        failed();
      }
      if (alive.current) setBusy(null);
    });
  };

  /**
   * Plan seven days from today with the engine's `planWeek`, one day per call so the screen stays responsive
   * (a day takes about a second of computing). Each day is saved before the next is planned, so it counts as
   * recent history for the days after it, exactly as inside `planWeek`.
   */
  const planSeven = () => {
    if (!targets || busy) return;
    const dates = Array.from({ length: 7 }, (_, i) => shiftDate(today, i));
    setBusy({ kind: 'week', done: 0, total: dates.length });
    setInfeasible(null);
    const step = (i: number) => {
      const day = dates[i];
      if (!alive.current || !day) return;
      try {
        const seed = seedFor(day);
        const lenses = personalForDate(profile, guidance.targets, personalStore.get(), day, today).tradition;
        const [result] = planWeek({ targets, constraints, prefs, history: recentRecipes(plansStore.get(), day), seed, ...(lenses ? { tradition: lenses } : {}) }, 1);
        if (!result || !keep(day, result, seed)) {
          setDate(day);
          setBusy(null);
          return;
        }
      } catch {
        failed();
        setBusy(null);
        return;
      }
      if (i + 1 < dates.length) {
        setBusy({ kind: 'week', done: i + 1, total: dates.length });
        later(() => step(i + 1));
      } else {
        setBusy(null);
        toast(t.t('Seven days are planned. Open any day to change it.', '七天都安排好了。点开任意一天都可以调整。'), { tone: 'success' });
      }
    };
    later(() => step(0));
  };

  const alternatives = useMemo(() => {
    if (swapping === null || !request || !stored) return [];
    try {
      const found = alternativesFor(request, stored.day, swapping, 6);
      // dishes the person turned down before go last; all of them already passed every check
      const declined = (id: string) => {
        const arm = arms.find((a) => a.id === id);
        return arm ? armMean(arm) < 0.5 : false;
      };
      return [...found].sort((a, b) => Number(declined(a.recipe.id)) - Number(declined(b.recipe.id)));
    } catch {
      return [];
    }
  }, [swapping, request, stored, arms]);

  const applySwap = (index: number, recipe: Recipe, scale: number) => {
    if (!request || !stored) return;
    try {
      const next = replaceMeal(stored.day, index, recipe, scale);
      const check = reviewDay(request, next);
      if (!check.feasible) {
        // never keep a day the engine says breaks a requirement
        setSwapProblem(check.violations);
        return;
      }
      savePlan(date, storeDay(next), stored.stored.seed);
      setSwapProblem([]);
      setSwapping(null);
      toast(t.t('Meal swapped. The day still fits your requirements.', '已更换这一餐,这一天仍符合你的要求。'), { tone: 'success' });
    } catch {
      failed();
    }
  };

  const react = (recipe: Recipe, liked: boolean) => {
    const wasLiked = profile.likedRecipes.includes(recipe.id);
    if (liked && wasLiked) {
      updateProfile({ likedRecipes: profile.likedRecipes.filter((id) => id !== recipe.id) });
      return;
    }
    armsStore.set((list) => {
      const arm = list.find((a) => a.id === recipe.id) ?? newArm(recipe.id);
      return [...list.filter((a) => a.id !== recipe.id), updateArm(arm, liked)];
    });
    updateProfile({ likedRecipes: liked ? [...profile.likedRecipes, recipe.id] : profile.likedRecipes.filter((id) => id !== recipe.id) });
  };

  const logMeal = (meal: PlannedMeal) => {
    addLogEntry({ date, meal: meal.slot, kind: 'recipe', ref: meal.recipe.id, scale: meal.scale });
    toast(t.t(`Added to your log for ${dayLabel(date, t.lang)}.`, `已加入 ${dayLabel(date, t.lang)} 的记录。`), { tone: 'success' });
  };

  const ask = () => {
    if (!stored) return;
    const dishes = stored.day.meals.map((m) => localName(m.recipe.names, t.lang)).join(t.lang === 'zh' ? '、' : ', ');
    onAsk(
      t.t(
        `About my Nourish plan for ${longDayLabel(date, 'en')} (${dishes}): why do these meals suit me, and what is the easiest change that would make the day better?`,
        `关于我 ${longDayLabel(date, 'zh')} 的"滋养"计划(${dishes}):为什么这几餐适合我?最容易做到、又能让这一天更好的调整是什么?`,
      ),
    );
  };

  // ---------------------------------------------------------------------------------------------------- render

  if (!canPlan) {
    return (
      <section className="panel" aria-labelledby="nz-plan-title">
        <h2 id="nz-plan-title">{t.t('Meal plan', '餐食计划')}</h2>
        <p className="settings-text">
          {t.t(
            'Before ZiXi suggests any meal it needs to know what you must avoid and whether anything about your health changes what safe advice looks like. Nothing is planned until then.',
            '在推荐任何餐食之前,紫析需要先知道你必须避开什么,以及是否有健康情况会改变"安全建议"的样子。在此之前不会生成计划。',
          )}
        </p>
        <ul className="nz-missing">
          {guidance.needs.plan.map((q) => (
            <li key={q}>{t.tx(QUESTION_TITLES[q])}</li>
          ))}
        </ul>
        <button type="button" className="btn primary" onClick={onSetup}>
          {t.t('Answer now', '现在回答')}
        </button>
      </section>
    );
  }

  const showEnergy = targets.eligibility.showEnergyNumbers;
  const isToday = date === today;
  const week = Array.from({ length: 7 }, (_, i) => shiftDate(today, i));
  const blocked = infeasible && infeasible.date === date ? infeasible.result : null;

  return (
    <>
      <section className="panel" aria-labelledby="nz-plan-title">
        <div className="nz-head">
          <h2 id="nz-plan-title">{isToday ? t.t('Today', '今天') : dayLabel(date, t.lang)}</h2>
          <span className={`nz-tag mode ${guidance.numberFree ? 'number-free' : targets.mode}`}>{guidance.numberFree && targets.mode === 'standard' ? t.t('Eat well, no numbers', '吃得好,不看数字') : t.tx(MODE_LABELS[targets.mode])}</span>
        </div>

        <ModeNote guidance={guidance} targets={targets} onProfile={onProfile} onSetup={onSetup} />

        <div className="btn-row">
          <button type="button" className="btn primary" disabled={busy !== null} onClick={() => planOne(Boolean(stored))}>
            {busy?.kind === 'day' ? t.t('Planning…', '正在安排…') : stored ? t.t('New suggestion', '换一个建议') : isToday ? t.t('Plan today', '安排今天') : t.t('Plan this day', '安排这一天')}
          </button>
          <button type="button" className="btn" disabled={busy !== null} onClick={planSeven}>
            {busy?.kind === 'week' ? t.t(`Planning day ${busy.done + 1} of ${busy.total}…`, `正在安排第 ${busy.done + 1}/${busy.total} 天…`) : t.t('Plan my week', '安排一周')}
          </button>
          {stored && (
            <button type="button" className="btn ghost" onClick={ask}>
              {t.t('Ask ZiXi about this', '就此问问紫析')}
            </button>
          )}
        </div>
        <p className="field-note nz-busy" role="status" aria-live="polite">
          {busy ? t.t('Working it out on your device. This takes a few seconds.', '正在本机计算,需要几秒钟。') : ''}
        </p>

        <p className="field-note">
          {tradition
            ? t.t('Your personal lenses are helping to choose among days that already meet every requirement. ', '在已满足全部要求的方案之间,你的个人视角正在参与取舍。')
            : t.t('Constitution, season, weather and chart symbolism can help choose among days that already meet every requirement. ', '体质、时令、天气与命盘象征,可以在已满足全部要求的方案之间参与取舍。')}
          <button type="button" className="nz-linkbtn" onClick={onPersonal}>
            {tradition ? t.t('See or change them', '查看或调整') : t.t('Set up the personal plan', '设置个人方案')}
          </button>
        </p>

        {blocked && <Infeasible result={blocked} onProfile={onProfile} />}

        {!stored && !blocked && (
          <p className="nz-empty">
            {t.t('No plan for this day yet. A plan is a suggestion: you can swap any meal, and nothing is counted against you.', '这一天还没有计划。计划只是建议:每一餐都可以更换,不会有任何"扣分"。')}
          </p>
        )}
      </section>

      {stored && (
        <div className="nz-plan-grid">
          <section className="panel" aria-labelledby="nz-meals-title">
            <h2 id="nz-meals-title">{t.t('Meals', '餐食')}</h2>
            {review && review.violations.length > 0 && (
              <Remark tone="violation">
                <p>
                  <b>{t.t('This day no longer fits your requirements.', '这一天已不符合你的要求。')}</b> {t.t('Ask for a new suggestion, or swap the meals named here.', '可以换一个建议,或者更换下面提到的餐食。')}
                </p>
                <ul>
                  {review.violations.map((v) => (
                    <li key={v.code}>{t.tx(v)}</li>
                  ))}
                </ul>
              </Remark>
            )}
            <ol className="nz-meals">
              {stored.day.meals.map((meal, index) => (
                <MealCard
                  key={`${index}-${meal.recipe.id}`}
                  meal={meal}
                  showEnergy={showEnergy}
                  liked={profile.likedRecipes.includes(meal.recipe.id)}
                  logged={log.some((e) => e.date === date && e.kind === 'recipe' && e.ref === meal.recipe.id && e.meal === meal.slot)}
                  swapOpen={swapping === index}
                  onSwap={() => {
                    setSwapProblem([]);
                    setSwapping((current) => (current === index ? null : index));
                  }}
                  onLike={() => react(meal.recipe, true)}
                  onDecline={() => {
                    react(meal.recipe, false);
                    setSwapProblem([]);
                    setSwapping(index);
                  }}
                  onLog={() => logMeal(meal)}
                  fit={mealRationale(meal.recipe, personal.plan)}
                >
                  {swapping === index && (
                    <div className="nz-swap" role="region" aria-label={t.t('Other dishes for this meal', '这一餐的其他选择')}>
                      {swapProblem.length > 0 && (
                        <Remark tone="violation">
                          <p>{t.t('That swap was not applied: it would break a requirement.', '这次更换没有生效:它会违反某项要求。')}</p>
                          <ul>
                            {swapProblem.map((v) => (
                              <li key={v.code}>{t.tx(v)}</li>
                            ))}
                          </ul>
                        </Remark>
                      )}
                      {alternatives.length === 0 ? (
                        <p className="field-note">{t.t('No other dish keeps the whole day inside your requirements. A new suggestion for the day may find a different combination.', '没有其他菜能让整天仍符合你的要求。给这一天换一个建议,也许能找到不同的组合。')}</p>
                      ) : (
                        <ul className="nz-alts">
                          {alternatives.map((alt) => (
                            <li key={alt.recipe.id}>
                              <div>
                                <b>{localName(alt.recipe.names, t.lang)}</b>
                                <small>
                                  {alt.scale !== 1 ? `${t.t('portion', '份量')} ×${alt.scale} · ` : ''}
                                  {t.tx(KIND_LABELS[alt.recipe.kind])}
                                </small>
                              </div>
                              <button type="button" className="chip-btn accent" onClick={() => applySwap(index, alt.recipe, alt.scale)}>
                                {t.t('Use this', '换成这个')}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </MealCard>
              ))}
            </ol>
            <p className="field-note">{t.t('Dishes are standard-recipe estimates. A real plate can differ by a fifth or more, especially in oil, sauces and salt.', '菜品按标准做法估算。实际的一盘可能相差两成以上,油、酱料和盐尤其如此。')}</p>
          </section>

          <div className="nz-col">
            <section className="panel" aria-labelledby="nz-totals-title">
              <h2 id="nz-totals-title">{t.t('The day, estimated', '全天估算')}</h2>
              <DayTotals day={stored.day} targets={targets} numberFree={guidance.numberFree} />
              {review && <PlanNotices notices={review.notices} day={stored.day} targets={targets} lang={t.lang} />}
            </section>

            {review && (
              <section className="panel" aria-labelledby="nz-why-title">
                <h2 id="nz-why-title">{t.t('Behind this plan', '计划的依据')}</h2>
                <Disclosure summary={t.t('Why this plan', '为什么是这个计划')}>
                  <dl className="nz-qa">
                    {review.explanation.map((qa) => (
                      <div key={qa.question.en}>
                        <dt>{t.tx(qa.question)}</dt>
                        <dd>{withNutrientNames(showEnergy ? t.tx(qa.answer) : withoutEnergy(t.tx(qa.answer)), t.lang)}</dd>
                      </div>
                    ))}
                  </dl>
                </Disclosure>
                <Disclosure summary={t.t(`How it was scored: ${fmt(review.score.total, t.lang)} of 100`, `评分方式:${fmt(review.score.total, t.lang)} / 100`)}>
                  <Score parts={review.score.parts} repetition={review.score.repetition} total={review.score.total} weights={review.score.weights} />
                </Disclosure>
                <Disclosure summary={t.t('Sources', '来源')}>
                  <Sources targets={targets} profile={profile} numberFree={guidance.numberFree} />
                </Disclosure>
              </section>
            )}
          </div>
        </div>
      )}

      <section className="panel" aria-labelledby="nz-week-title">
        <h2 id="nz-week-title">{t.t('The week ahead', '未来一周')}</h2>
        <ul className="nz-week">
          {week.map((day) => {
            const planned = planFor(plans, day);
            const stopped = infeasible?.date === day;
            return (
              <li key={day}>
                <button type="button" className={day === date ? 'nz-day on' : 'nz-day'} aria-current={day === date ? 'date' : undefined} onClick={() => setDate(day)}>
                  <span className="nz-day-date">{day === today ? t.t('Today', '今天') : dayLabel(day, t.lang)}</span>
                  <span className="nz-day-dishes">
                    {planned
                      ? planned.day.meals.map((m) => localName(m.recipe.names, t.lang)).join(t.lang === 'zh' ? '、' : ' · ')
                      : stopped
                        ? t.t('Nothing fits: open to see why', '没有合适的方案:点开查看原因')
                        : t.t('Not planned', '尚未安排')}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

// ------------------------------------------------------------------------------------------------------- pieces

/** What mode the person is in and why, in the engine's words; and what is missing for personal targets. */
function ModeNote({ guidance, targets, onProfile, onSetup }: { guidance: Guidance; targets: NutritionTargets; onProfile: (focus: ProfileFocus) => void; onSetup: () => void }) {
  const t = useT();
  const missing = guidance.needs.targets.filter((q) => q === 'body' || q === 'activity');
  return (
    <>
      <Notices items={targets.notices} />
      {guidance.numberFree && guidance.bodyProblems.length > 0 && (
        <Remark tone="caution">
          <p>
            {t.t('ZiXi cannot estimate personal numbers from the body data as entered. ', '按目前填写的身体数据,紫析无法估算个人化数字。')}
            {guidance.bodyProblems.map((p) => bodyProblemText(p, t)).join(' ')}
          </p>
          <button type="button" className="chip-btn accent" onClick={() => onProfile('body')}>
            {t.t('Check body data', '检查身体数据')}
          </button>
        </Remark>
      )}
      {guidance.numberFree && guidance.bodyProblems.length === 0 && missing.length > 0 && (
        <Remark>
          <p>
            {t.t(
              `Plans here follow your requirements and general healthy-eating patterns, with no personal numbers. For an energy range and nutrient references ZiXi still needs: ${missing.map((q) => QUESTION_TITLES[q].en.toLowerCase()).join(' and ')}.`,
              `这里的计划依据你的饮食要求和一般的健康饮食模式,不含个人化数字。要得到能量区间与营养素参考量,紫析还需要:${missing.map((q) => QUESTION_TITLES[q].zh).join('、')}。`,
            )}
          </p>
          <button type="button" className="chip-btn accent" onClick={() => (missing[0] ? onProfile(missing[0]) : onSetup())}>
            {t.t('Add it', '去填写')}
          </button>
        </Remark>
      )}
    </>
  );
}

function Infeasible({ result, onProfile }: { result: PlanInfeasible; onProfile: (focus: ProfileFocus) => void }) {
  const t = useT();
  const choices = result.relaxations.filter((r) => RELAXATION_TARGET[r.code]);
  const statements = result.relaxations.filter((r) => !RELAXATION_TARGET[r.code]);
  return (
    <div className="nz-infeasible" role="region" aria-label={t.t('Why no plan fits', '为什么没有合适的方案')}>
      <h3>{t.t('No plan satisfies every requirement', '没有方案能满足全部要求')}</h3>
      {result.reasons.map((r) => (
        <NoticeBox key={r.code} notice={{ ...r, severity: 'caution' }} />
      ))}
      {choices.length > 0 && (
        <>
          <p className="settings-text">{t.t('ZiXi has changed nothing. These are choices only you can make; each one opens the setting it concerns.', '紫析没有改动任何设置。下面是只有你才能做的选择;每一项会打开对应的设置。')}</p>
          <div className="nz-chips">
            {choices.map((r) => (
              <button key={r.code} type="button" className="chip-btn accent" onClick={() => onProfile(RELAXATION_TARGET[r.code] ?? 'budget')}>
                {t.tx(r)}
              </button>
            ))}
          </div>
        </>
      )}
      {statements.map((r) => (
        <p key={r.code} className="field-note">
          {t.tx(r)}
        </p>
      ))}
    </div>
  );
}

function MealCard({ meal, showEnergy, liked, logged, swapOpen, onSwap, onLike, onDecline, onLog, fit, children }: { meal: PlannedMeal; showEnergy: boolean; liked: boolean; logged: boolean; swapOpen: boolean; onSwap: () => void; onLike: () => void; onDecline: () => void; onLog: () => void; fit: readonly Reason[]; children?: ReactNode }) {
  const t = useT();
  const v = meal.nutrients.values;
  const name = localName(meal.recipe.names, t.lang);
  return (
    <li className="nz-meal">
      <div className="nz-meal-head">
        <span className="nz-slot">{t.tx(MEAL_LABELS[meal.slot])}</span>
        <span className={`nz-tag kind ${meal.recipe.kind}`}>{t.tx(KIND_LABELS[meal.recipe.kind])}</span>
      </div>
      <h3>{name}</h3>
      <p className="nz-meal-facts">
        <span>{meal.scale === 1 ? t.t('1 portion', '1 份') : t.t(`${meal.scale} × portion`, `${meal.scale} 份`)}</span>
        {showEnergy && <span>{t.t(`about ${fmt(v.energy_kcal, t.lang)} kcal`, `约 ${fmt(v.energy_kcal, t.lang)} 千卡`)}</span>}
        <span>{t.t(`protein ${fmt(v.protein_g, t.lang)} g`, `蛋白质 ${fmt(v.protein_g, t.lang)} g`)}</span>
        <span>{t.t(`sodium ${fmt(v.sodium_mg, t.lang)} mg`, `钠 ${fmt(v.sodium_mg, t.lang)} mg`)}</span>
      </p>
      <Disclosure summary={t.t(`Ingredients (${meal.amounts.length})`, `食材(${meal.amounts.length} 种)`)}>
        <ul className="nz-ingredients">
          {meal.amounts.map((a) => {
            const food = getFood(a.food);
            return (
              <li key={a.food}>
                <span>{food ? localName(food.names, t.lang) : a.food}</span>
                <span>{fmtAuto(a.grams, t.lang)} g</span>
              </li>
            );
          })}
        </ul>
        {meal.recipe.note && <p className="field-note">{t.tx(meal.recipe.note)}</p>}
      </Disclosure>
      {fit.length > 0 && (
        <Disclosure summary={t.t(`How it fits your lenses (${fit.length})`, `与个人视角的相合之处(${fit.length})`)}>
          <ReasonList reasons={fit} />
          <p className="field-note">{t.t('These are leanings from tradition and symbolism. The dish is in the plan because the whole day meets your nutrition requirements.', '这些是传统与象征层面的偏向。这道菜之所以在计划里,是因为整天的搭配满足你的营养要求。')}</p>
        </Disclosure>
      )}
      <div className="nz-meal-actions">
        <button type="button" className={swapOpen ? 'chip-btn active' : 'chip-btn'} aria-expanded={swapOpen} onClick={onSwap} aria-label={t.t(`Swap ${name}`, `更换${name}`)}>
          {t.t('Swap', '更换')}
        </button>
        <button type="button" className={liked ? 'chip-btn active' : 'chip-btn'} aria-pressed={liked} onClick={onLike} aria-label={t.t(`Like ${name}`, `喜欢${name}`)}>
          {t.t('Like', '喜欢')}
        </button>
        <button type="button" className="chip-btn" onClick={onDecline} aria-label={t.t(`${name} is not for me`, `${name}不适合我`)}>
          {t.t('Not for me', '不适合我')}
        </button>
        <button type="button" className={logged ? 'chip-btn active' : 'chip-btn accent'} onClick={onLog} disabled={logged} aria-label={logged ? t.t(`${name} is in your log`, `${name}已在记录中`) : t.t(`Log ${name}`, `记录${name}`)}>
          {logged ? t.t('Logged', '已记录') : t.t('Log this meal', '记录这一餐')}
        </button>
      </div>
      {children}
    </li>
  );
}

function DayTotals({ day, targets, numberFree }: { day: DayPlan; targets: NutritionTargets; numberFree: boolean }) {
  const t = useT();
  // the engine leaves the energy row out where calorie numbers are switched off
  const rows = dashboard(day.totals, targets, 'essential');
  return (
    <>
      <NutrientRows rows={rows} label={t.t('Planned day against your targets', '计划的一天与目标对照')} />
      {numberFree && <p className="field-note">{t.t('No personal references are set, so these are shown on their own.', '尚未设定个人参考量,因此只显示估算值本身。')}</p>}
    </>
  );
}

/**
 * The engine's notices for a day. Where it reports a guideline level exceeded it words the notice with an
 * internal quantity name, so those are worded here from the engine's own figures for the same row.
 */
function PlanNotices({ notices, day, targets, lang }: { notices: readonly Notice[]; day: DayPlan; targets: NutritionTargets; lang: Lang }) {
  const t = useT();
  const rows = dashboard(day.totals, targets, 'professional');
  const shown = notices.map((n): Notice => {
    if (!n.code.startsWith('limit_')) return n;
    const row = rows.find((r) => `limit_${r.id}` === n.code);
    if (!row || row.high === null) return n;
    const name = row.label;
    const figures = { intake: fmt(row.intake, lang), high: fmt(row.high, lang) };
    return {
      ...n,
      en: `Estimated ${name.en.replace(/ \(estimate\)$/, '').toLowerCase()} for this day is about ${figures.intake} ${row.unit}, above the guideline level of ${figures.high} ${row.unit}.`,
      zh: `这一天估算的${name.zh.replace(/(估算)$/, '')}约为 ${figures.intake} ${row.unit},高于指南水平 ${figures.high} ${row.unit}。`,
    };
  });
  if (!shown.length) return null;
  return (
    <div className="nz-block">
      <h3>{t.t('Worth knowing', '值得留意')}</h3>
      <Notices items={shown} />
    </div>
  );
}

function Score({ parts, repetition, total, weights }: { parts: Record<Objective, number>; repetition: number; total: number; weights: ObjectiveWeights }) {
  const t = useT();
  const objectives = Object.keys(parts) as Objective[];
  return (
    <>
      <p className="field-note">{t.t('The score says how well this plan fits, with fixed, published weights. It is not a mark for you. Allergen, diet, energy and budget requirements are outside the score: they are never traded.', '这个分数表示方案的契合程度,权重固定且公开;它不是给你本人打分。过敏原、饮食要求、能量与预算不计入评分:它们不会被拿来交换。')}</p>
      <ul className="nz-score">
        {objectives.map((key) => (
          <li key={key}>
            <div className="nz-row-head">
              <span className="nz-row-label">{t.tx(OBJECTIVE_LABELS[key])}</span>
              <span className="nz-row-value">
                <b>{fmt(weights[key] * parts[key], t.lang, 1)}</b> / {weights[key]}
              </span>
            </div>
            <div className="nz-bar" aria-hidden="true">
              <span className="nz-bar-fill" style={{ width: `${Math.max(0, Math.min(1, parts[key])) * 100}%` }} />
            </div>
            <p className="nz-row-coverage">{t.tx(OBJECTIVE_LABELS[key].hint)}</p>
          </li>
        ))}
        <li>
          <div className="nz-row-head">
            <span className="nz-row-label">{t.t('Repeating recent meals', '与近期餐食重复')}</span>
            <span className="nz-row-value">
              <b>{repetition > 0 ? `−${fmt(weights.repetition * repetition, t.lang, 1)}` : '0'}</b> / −{weights.repetition}
            </span>
          </div>
        </li>
        <li className="nz-score-total">
          <div className="nz-row-head">
            <span className="nz-row-label">{t.t('Total', '合计')}</span>
            <span className="nz-row-value">
              <b>{fmt(total, t.lang, 1)}</b> / 100
            </span>
          </div>
        </li>
      </ul>
    </>
  );
}

/** Which jurisdiction a rule was borrowed from, read off the engine's own fallback marks. */
export function fallbackOf(rule: PolicyRule, targets: NutritionTargets): string | null {
  const resolved = [...targets.references, ...targets.upperLimits].find((r) => r.rule.policy_id === rule.policy_id);
  if (resolved) return resolved.fallbackFrom;
  const bases = [targets.energy?.basis, targets.protein?.basis, targets.carbohydrate?.basis, targets.fat?.basis, targets.fibre?.basis, ...targets.limits.map((l) => l.basis)];
  return bases.some((b) => b && b.fallbackFrom === rule.jurisdiction && b.rules.includes(rule.policy_id)) ? rule.jurisdiction : null;
}

/** The rules behind a set of targets, grouped by the guideline edition and page they were read from. */
export function Sources({ targets, profile, numberFree }: { targets: NutritionTargets; profile: NourishProfile; numberFree: boolean }) {
  const t = useT();
  const groups = useMemo(() => {
    const map = new Map<string, { rule: PolicyRule; quantities: string[]; fallback: string | null }>();
    for (const rule of rulesBehind(targets)) {
      const key = `${rule.jurisdiction}|${rule.guideline_version}|${rule.source_url ?? ''}`;
      const entry = map.get(key) ?? { rule, quantities: [], fallback: null };
      const name = quantityLabel(rule.nutrient_id);
      const label = t.lang === 'zh' ? name.zh : name.en;
      if (!entry.quantities.includes(label)) entry.quantities.push(label);
      entry.fallback = entry.fallback ?? fallbackOf(rule, targets);
      map.set(key, entry);
    }
    return [...map.values()];
  }, [targets, t.lang]);
  const data = PACKS[profile.residence].dataSources.filter((s) => s.status === 'in_use');
  return (
    <div className="nz-sources">
      {groups.length === 0 && (
        <p className="field-note">
          {numberFree ? t.t('No guideline figure is in use: this plan has no personal targets.', '没有使用任何指南数值:这个计划不含个人化目标。') : t.t('In this mode no personal guideline figure is in use.', '在这一模式下没有使用个人化的指南数值。')}
        </p>
      )}
      <ul>
        {groups.map(({ rule, quantities, fallback }) => (
          <li key={`${rule.jurisdiction}|${rule.guideline_version}|${rule.source_url ?? ''}`}>
            <p className="nz-source-title">
              <span className="nz-tag">{t.tx(JURISDICTION_LABELS[rule.jurisdiction])}</span> {rule.guideline_version}
            </p>
            <p className="nz-source-meta">
              {quantities.join(t.lang === 'zh' ? '、' : ', ')}
              {' · '}
              {t.tx(REVIEW_LABELS[rule.clinical_review_status])}
              {rule.retrieved ? t.t(` · retrieved ${rule.retrieved}`, ` · 取用于 ${rule.retrieved}`) : ''}
            </p>
            <p className="nz-source-meta">
              {rule.source_url && <SourceLink href={rule.source_url}>{t.t('Open the source', '打开来源')}</SourceLink>} <FallbackLabel from={fallback} />
            </p>
          </li>
        ))}
        {data.map((s) => (
          <li key={s.name}>
            <p className="nz-source-title">
              <span className="nz-tag">{t.t('Food data', '食物数据')}</span> {s.name}
            </p>
            <p className="nz-source-meta">
              {s.licence} · {s.note}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
