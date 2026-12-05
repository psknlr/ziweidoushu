/**
 * The setup questions, one editor each. The same editors are used in the first-run flow (one card at a time, in
 * the order the engine's `nextQuestions` gives) and in the profile, where everything can be changed later.
 * Every question says why it is asked; nothing is preselected from where a person lives or who they are.
 */
import { useState, type FormEvent, type ReactNode } from 'react';
import {
  ACTIVITY_LABELS,
  ALLERGENS,
  ALLERGEN_LABELS,
  CUISINES,
  GOAL_LABELS,
  NO_CONSTRAINTS,
  PACKS,
  getFood,
  localName,
  nextQuestions,
  searchFoods,
  validateBody,
  type Activity,
  type AllergenId,
  type ConditionId,
  type CuisineId,
  type DietConstraints,
  type DietPattern,
  type Goal,
  type GuidanceMode,
  type LifeStage,
  type MedicationClass,
  type NourishProfile,
  type QuestionId,
  type Sex,
} from '@ziwei/nutrition';
import { markAnswered, updateProfile } from '../../lib/nourish-store.js';
import { Check, Choice, MultiChips, Notices, Remark, useT, type Option, type T } from './common.js';
import { CONDITION_LABELS, CUISINE_LABELS, DIET_LABELS, LIFE_STAGE_LABELS, MEDICATION_LABELS, SEX_LABELS } from './labels.js';
import type { Guidance } from '../../lib/nourish-store.js';

export const QUESTION_TITLES: Record<QuestionId, { en: string; zh: string }> = {
  allergies: { en: 'Allergies and diet requirements', zh: '过敏与饮食要求' },
  screening: { en: 'Health screening', zh: '健康筛查' },
  body: { en: 'Body data', zh: '身体数据' },
  activity: { en: 'Activity', zh: '活动量' },
  goal: { en: 'Goal', zh: '目标' },
  cuisines: { en: 'Cuisines you enjoy', zh: '喜欢的菜系' },
  budget: { en: 'Meals, budget and eating out', zh: '餐次、预算与外食' },
};

/** The questions still to ask as cards, most important first. A skipped question is not asked again here; it stays editable in the profile. */
export function pendingQuestions(profile: NourishProfile, answered: readonly QuestionId[], mode: GuidanceMode | null): QuestionId[] {
  return nextQuestions(profile, answered).filter((q) => {
    if (q === 'screening') return true; // never skippable: "none" is an answer
    if (answered.includes(q)) return false;
    // activity only feeds the energy estimate, which needs the body data: no point asking once that was skipped
    if (q === 'activity' && answered.includes('body') && (!profile.sex || !profile.birthYear || !profile.heightCm || !profile.weightKg)) return false;
    // a goal adjusts an energy range; where the screening withholds energy numbers there is nothing for it to adjust
    if (q === 'goal' && mode !== null && mode !== 'standard') return false;
    return true;
  });
}

export interface EditorProps {
  profile: NourishProfile;
  /** called after the answer was stored */
  onDone: () => void;
  /** first-run card: offers "skip for now" where the question is optional */
  setup?: boolean;
  onCancel?: () => void;
  guidance: Guidance;
}

function Shell({ id, why, children, onSubmit, submitLabel, setup, onSkip, onCancel, error }: { id: QuestionId; why: string; children: ReactNode; onSubmit: () => void; submitLabel: string; setup?: boolean | undefined; onSkip?: (() => void) | undefined; onCancel?: (() => void) | undefined; error?: string | null | undefined }) {
  const { t } = useT();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };
  return (
    <form className="nz-question" onSubmit={submit} noValidate data-question={id}>
      <p className="nz-why">
        <b>{t('Why we ask: ', '为什么问:')}</b>
        {why}
      </p>
      {children}
      {error && (
        <p className="field-note warn" role="alert">
          {error}
        </p>
      )}
      <div className="btn-row nz-question-actions">
        <button type="submit" className="btn primary">
          {submitLabel}
        </button>
        {setup && onSkip && (
          <button type="button" className="btn" onClick={onSkip}>
            {t('Skip for now', '暂时跳过')}
          </button>
        )}
        {!setup && onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            {t('Cancel', '取消')}
          </button>
        )}
      </div>
    </form>
  );
}

const saveLabel = (t: T, setup: boolean | undefined, none = false) =>
  setup ? (none ? t.t('None of these: continue', '以上都没有,继续') : t.t('Save and continue', '保存并继续')) : none ? t.t('Save: none of these', '保存:以上都没有') : t.t('Save', '保存');

// ---------------------------------------------------------------------------------------------------- allergies

function AllergiesEditor({ profile, onDone, setup, onCancel }: EditorProps) {
  const t = useT();
  const [draft, setDraft] = useState<DietConstraints>(profile.constraints);
  const [query, setQuery] = useState('');
  const patch = (p: Partial<DietConstraints>) => setDraft((d) => ({ ...d, ...p }));
  const none = draft.allergens.length === 0 && draft.pattern === NO_CONSTRAINTS.pattern && !draft.halal && !draft.avoidPork && !draft.avoidBeef && !draft.avoidAlcohol && draft.excludedFoods.length === 0;
  const hits = query.trim() ? searchFoods(query, 6).filter((f) => !draft.excludedFoods.includes(f.id)) : [];

  const save = () => {
    updateProfile({ constraints: draft });
    markAnswered('allergies');
    onDone();
  };

  return (
    <Shell
      id="allergies"
      why={t.t(
        'Every dish ZiXi suggests is checked, ingredient by ingredient, against what you enter here. These are hard requirements: they are never relaxed, and if nothing fits ZiXi tells you instead of bending them.',
        '紫析推荐的每道菜,都会逐项食材对照这里的内容核对。这些是硬性要求:不会被放宽;若没有合适的选项,紫析会直接告诉你,而不是通融。',
      )}
      onSubmit={save}
      submitLabel={saveLabel(t, setup, none)}
      setup={setup}
      onCancel={onCancel}
    >
      <fieldset className="nz-field">
        <legend>{t.t('Allergens to avoid', '需要避开的过敏原')}</legend>
        <MultiChips<AllergenId> label={t.t('Allergens to avoid', '需要避开的过敏原')} options={ALLERGENS.map((a) => ({ value: a, label: t.tx(ALLERGEN_LABELS[a]) }))} value={draft.allergens} onChange={(allergens) => patch({ allergens })} />
      </fieldset>
      <fieldset className="nz-field">
        <legend>{t.t('Diet pattern', '饮食模式')}</legend>
        <Choice<DietPattern>
          label={t.t('Diet pattern', '饮食模式')}
          options={(Object.keys(DIET_LABELS) as DietPattern[]).map((p) => ({ value: p, label: t.tx(DIET_LABELS[p]), hint: t.tx(DIET_LABELS[p].hint) }))}
          value={draft.pattern}
          onChange={(pattern) => patch({ pattern })}
        />
      </fieldset>
      <fieldset className="nz-field">
        <legend>{t.t('Religious and personal requirements', '宗教与个人要求')}</legend>
        <Check checked={draft.halal} onChange={(halal) => patch({ halal })} hint={t.t('No pork or alcohol. Meat needs a certified source, which ZiXi cannot confirm: it checks ingredients only.', '不含猪肉与酒精。肉类须来自认证来源,这一点紫析无法确认:它只核对食材。')}>
          {t.t('I keep halal', '我遵循清真饮食')}
        </Check>
        <Check checked={draft.avoidPork || draft.halal} disabled={draft.halal} onChange={(avoidPork) => patch({ avoidPork })}>
          {t.t('No pork', '不吃猪肉')}
        </Check>
        <Check checked={draft.avoidBeef} onChange={(avoidBeef) => patch({ avoidBeef })}>
          {t.t('No beef', '不吃牛肉')}
        </Check>
        <Check checked={draft.avoidAlcohol || draft.halal} disabled={draft.halal} onChange={(avoidAlcohol) => patch({ avoidAlcohol })}>
          {t.t('No alcohol', '不含酒精')}
        </Check>
      </fieldset>
      <fieldset className="nz-field">
        <legend>{t.t('Foods I never eat', '我从不吃的食物')}</legend>
        {draft.excludedFoods.length > 0 && (
          <div className="nz-chips">
            {draft.excludedFoods.map((id) => {
              const food = getFood(id);
              const name = food ? localName(food.names, t.lang) : id;
              return (
                <button key={id} type="button" className="chip-btn active" onClick={() => patch({ excludedFoods: draft.excludedFoods.filter((f) => f !== id) })} aria-label={t.t(`Remove ${name} from the list`, `从列表中移除${name}`)}>
                  {name} <span aria-hidden="true">×</span>
                </button>
              );
            })}
          </div>
        )}
        <label className="nz-label">
          {t.t('Find a food to exclude', '查找要排除的食物')}
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.t('e.g. liver, coriander', '例如:肝、香菜')} autoComplete="off" />
        </label>
        {hits.length > 0 && (
          <div className="nz-chips">
            {hits.map((f) => (
              <button
                key={f.id}
                type="button"
                className="chip-btn"
                onClick={() => {
                  patch({ excludedFoods: [...draft.excludedFoods, f.id] });
                  setQuery('');
                }}
              >
                + {localName(f.names, t.lang)}
              </button>
            ))}
          </div>
        )}
        {query.trim() !== '' && hits.length === 0 && <p className="field-note">{t.t('No food with that name in the database.', '食物库里没有这个名字的食物。')}</p>}
      </fieldset>
    </Shell>
  );
}

// ---------------------------------------------------------------------------------------------------- screening

function ScreeningEditor({ profile, onDone, setup, onCancel }: EditorProps) {
  const t = useT();
  const [lifeStage, setLifeStage] = useState<LifeStage>(profile.lifeStage);
  const [conditions, setConditions] = useState<ConditionId[]>(profile.conditions);
  const [medications, setMedications] = useState<MedicationClass[]>(profile.medications);
  // on a first visit nothing is chosen for this one: the person answers it themselves
  const [history, setHistory] = useState<boolean | null>(profile.screeningAnswered ? profile.eatingDisorderHistory : null);
  const none = lifeStage === 'adult' && conditions.length === 0 && medications.length === 0 && history !== true;

  const save = () => {
    updateProfile({ lifeStage, conditions, medications, eatingDisorderHistory: history === true, screeningAnswered: true });
    markAnswered('screening');
    onDone();
  };

  return (
    <Shell
      id="screening"
      why={t.t(
        'Some situations change what safe advice looks like. If one applies, ZiXi switches to general information, withholds personal numbers where they could do harm, and points you to a professional. Answering "none" is a real answer.',
        '有些情况会改变"安全建议"的样子。如果其中一项适用,紫析会改为提供一般性信息,在可能造成伤害的地方不显示个人化数字,并建议你咨询专业人员。回答"都没有"也是有效的回答。',
      )}
      onSubmit={save}
      submitLabel={saveLabel(t, setup, none)}
      setup={setup}
      onCancel={onCancel}
    >
      <fieldset className="nz-field">
        <legend>{t.t('Are you pregnant or breastfeeding?', '你是否怀孕或在哺乳期?')}</legend>
        <Choice<LifeStage> label={t.t('Pregnant or breastfeeding', '怀孕或哺乳')} options={(['adult', 'pregnant', 'lactating'] as const).map((s) => ({ value: s, label: t.tx(LIFE_STAGE_LABELS[s]) }))} value={lifeStage} onChange={setLifeStage} />
      </fieldset>
      <fieldset className="nz-field">
        <legend>{t.t('Has a doctor told you that you have any of these?', '医生是否告诉过你有以下情况?')}</legend>
        <MultiChips<ConditionId> label={t.t('Health conditions', '健康状况')} options={(Object.keys(CONDITION_LABELS) as ConditionId[]).map((c) => ({ value: c, label: t.tx(CONDITION_LABELS[c]) }))} value={conditions} onChange={setConditions} />
      </fieldset>
      <fieldset className="nz-field">
        <legend>{t.t('Do you take any of these regularly?', '你是否长期服用以下药物?')}</legend>
        <MultiChips<MedicationClass> label={t.t('Regular medicines', '长期用药')} options={(Object.keys(MEDICATION_LABELS) as MedicationClass[]).map((m) => ({ value: m, label: t.tx(MEDICATION_LABELS[m]) }))} value={medications} onChange={setMedications} />
      </fieldset>
      <fieldset className="nz-field">
        <legend>{t.t('Have you ever had an eating disorder, or does eating or body image cause you distress?', '你是否曾有进食障碍,或者进食、体像是否让你感到困扰?')}</legend>
        <Choice<'no' | 'yes'>
          label={t.t('Eating-disorder history', '进食障碍史')}
          options={[
            { value: 'no', label: t.t('No', '没有') },
            { value: 'yes', label: t.t('Yes', '有') },
          ]}
          value={history === null ? null : history ? 'yes' : 'no'}
          onChange={(v) => setHistory(v === 'yes')}
        />
        <p className="field-note">{t.t('If yes, ZiXi switches calorie numbers, deficits and weight goals off everywhere and focuses on regular, satisfying meals.', '如果选"有",紫析会在所有地方关闭热量数字、热量缺口与体重目标,把重点放在规律、吃得满足的三餐上。')}</p>
      </fieldset>
    </Shell>
  );
}

// --------------------------------------------------------------------------------------------------------- body

const NUMBER = /^\d+(?:[.,]\d+)?$/;
const toNumber = (raw: string): number | null => {
  const s = raw.trim();
  if (!s) return null;
  return NUMBER.test(s) ? Number(s.replace(',', '.')) : Number.NaN;
};

/** The engine's own words for a figure it will not accept ("height must be between 120 and 230 cm"), in the interface language. */
export function bodyProblemText(problem: string, t: T): string {
  const m = /^(age|height|weight|measured resting rate) must be between ([\d,]+) and ([\d,]+)/.exec(problem);
  if (!m) return problem;
  const [, field, low, high] = m;
  switch (field) {
    case 'age':
      return t.t(`ZiXi's energy equations cover ages ${low} to ${high}.`, `紫析的能量方程适用于 ${low} 至 ${high} 岁。`);
    case 'height':
      return t.t(`Height must be between ${low} and ${high} cm.`, `身高须在 ${low} 至 ${high} 厘米之间。`);
    case 'weight':
      return t.t(`Weight must be between ${low} and ${high} kg.`, `体重须在 ${low} 至 ${high} 公斤之间。`);
    default:
      return t.t(`A measured resting rate must be between ${low} and ${high} kcal a day.`, `实测静息代谢须在每天 ${low} 至 ${high} 千卡之间。`);
  }
}

function BodyEditor({ profile, onDone, setup, onCancel, guidance }: EditorProps) {
  const t = useT();
  const [sex, setSex] = useState<Sex | null>(profile.sex);
  const [year, setYear] = useState(profile.birthYear ? String(profile.birthYear) : '');
  const [height, setHeight] = useState(profile.heightCm ? String(profile.heightCm) : '');
  const [weight, setWeight] = useState(profile.weightKg ? String(profile.weightKg) : '');
  const [rmr, setRmr] = useState(profile.measuredRmrKcal ? String(profile.measuredRmrKcal) : '');
  const [error, setError] = useState<string | null>(null);
  const thisYear = new Date().getFullYear();
  // a measured resting rate is an energy figure: it is not asked for where calorie numbers are switched off
  const askRmr = !setup && guidance.eligibility?.showEnergyNumbers !== false;

  const save = () => {
    const birthYear = toNumber(year);
    const heightCm = toNumber(height);
    const weightKg = toNumber(weight);
    const measured = askRmr ? toNumber(rmr) : profile.measuredRmrKcal;
    if ([birthYear, heightCm, weightKg, measured].some((n) => n !== null && Number.isNaN(n))) return setError(t.t('Please enter plain numbers.', '请填写数字。'));
    if (birthYear !== null && (!Number.isInteger(birthYear) || birthYear < thisYear - 120 || birthYear > thisYear)) return setError(t.t('Please enter your birth year as four digits, for example 1990.', '请用四位数字填写出生年份,例如 1990。'));
    if (heightCm !== null && weightKg !== null) {
      // the engine's own limits; an age it does not cover is still stored, so that its screening can act on it
      const problems = validateBody({ sex: sex ?? 'female', ageYears: 30, heightCm, weightKg, activity: 'inactive', ...(measured ? { measuredRmrKcal: measured } : {}) });
      if (problems.length) return setError(problems.map((p) => bodyProblemText(p, t)).join(' '));
    }
    setError(null);
    updateProfile({ sex, birthYear, heightCm, weightKg, measuredRmrKcal: measured || null });
    markAnswered('body');
    onDone();
  };

  return (
    <Shell
      id="body"
      why={t.t(
        'Sex, age, height and weight are the only inputs to your energy range and nutrient references. This is optional: without it you still get meal plans that respect your requirements, just without personal numbers.',
        '性别、年龄、身高和体重是估算能量区间与营养素参考量的全部依据。这一步可以不填:不填也能得到符合你饮食要求的餐食计划,只是没有个人化的数字。',
      )}
      onSubmit={save}
      submitLabel={saveLabel(t, setup)}
      setup={setup}
      onSkip={() => {
        markAnswered('body');
        onDone();
      }}
      onCancel={onCancel}
      error={error}
    >
      <fieldset className="nz-field">
        <legend>{t.t('Sex (the reference tables and energy equations are given by sex)', '性别(参考量表与能量方程按性别给出)')}</legend>
        <Choice<Sex> label={t.t('Sex', '性别')} options={(['female', 'male'] as const).map((s) => ({ value: s, label: t.tx(SEX_LABELS[s]) }))} value={sex} onChange={setSex} />
      </fieldset>
      <div className="nz-form-grid">
        <label className="nz-label">
          {t.t('Birth year', '出生年份')}
          <input inputMode="numeric" autoComplete="bday-year" value={year} onChange={(e) => setYear(e.target.value)} placeholder="1990" maxLength={4} />
        </label>
        <label className="nz-label">
          {t.t('Height (cm)', '身高(厘米)')}
          <input inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} placeholder="165" maxLength={6} />
        </label>
        <label className="nz-label">
          {t.t('Weight (kg)', '体重(公斤)')}
          <input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="60" maxLength={6} />
        </label>
        {askRmr && (
          <label className="nz-label">
            {t.t('Measured resting rate (kcal/day, optional)', '实测静息代谢(千卡/天,可不填)')}
            <input inputMode="numeric" value={rmr} onChange={(e) => setRmr(e.target.value)} maxLength={5} />
          </label>
        )}
      </div>
      {askRmr && <p className="field-note">{t.t('Only fill in the resting rate if it was measured by indirect calorimetry; it then takes the place of the equation.', '只有做过间接测热法测量才需要填写静息代谢;填写后会以它取代方程估算。')}</p>}
    </Shell>
  );
}

// ----------------------------------------------------------------------------------------------------- activity

function ActivityEditor({ profile, onDone, setup, onCancel }: EditorProps) {
  const t = useT();
  const [activity, setActivity] = useState<Activity | null>(profile.activity);
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    if (!activity) return setError(t.t('Choose the level closest to a usual week, or skip.', '请选择最接近平常一周的活动量,或者跳过。'));
    updateProfile({ activity });
    markAnswered('activity');
    onDone();
  };
  return (
    <Shell
      id="activity"
      why={t.t('How active you are changes the energy estimate more than anything else you can tell us. It is used for that and nothing else.', '在你能提供的信息里,活动量对能量估算的影响最大。它只用于这一处。')}
      onSubmit={save}
      submitLabel={saveLabel(t, setup)}
      setup={setup}
      onSkip={() => {
        markAnswered('activity');
        onDone();
      }}
      onCancel={onCancel}
      error={error}
    >
      <Choice<Activity> stacked label={t.t('Activity level', '活动量')} options={(Object.keys(ACTIVITY_LABELS) as Activity[]).map((a) => ({ value: a, label: t.tx(ACTIVITY_LABELS[a]), hint: t.tx(ACTIVITY_LABELS[a].hint) }))} value={activity} onChange={setActivity} />
    </Shell>
  );
}

// --------------------------------------------------------------------------------------------------------- goal

function GoalEditor({ profile, onDone, setup, onCancel, guidance }: EditorProps) {
  const t = useT();
  const [goal, setGoal] = useState<Goal>(profile.goal);
  const save = () => {
    updateProfile({ goal });
    markAnswered('goal');
    onDone();
  };
  // where the screening withholds energy numbers a goal has nothing to adjust: the engine's notices say why
  if (guidance.eligibility && guidance.eligibility.mode !== 'standard') {
    return (
      <div className="nz-question">
        <Notices items={guidance.eligibility.notices} />
        {!setup && onCancel && (
          <div className="btn-row nz-question-actions">
            <button type="button" className="btn" onClick={onCancel}>
              {t.t('Close', '关闭')}
            </button>
          </div>
        )}
      </div>
    );
  }
  return (
    <Shell
      id="goal"
      why={t.t(
        'A goal adjusts your energy range inside ZiXi\'s safety policy: small steps only, never below a safe floor. It never overrides the health screening.',
        '目标会在紫析的安全策略之内调整你的能量区间:只做小幅调整,绝不低于安全下限,也不会越过健康筛查的结论。',
      )}
      onSubmit={save}
      submitLabel={saveLabel(t, setup)}
      setup={setup}
      onSkip={() => {
        markAnswered('goal');
        onDone();
      }}
      onCancel={onCancel}
    >
      <Choice<Goal> stacked label={t.t('Goal', '目标')} options={(Object.keys(GOAL_LABELS) as Goal[]).map((g) => ({ value: g, label: t.tx(GOAL_LABELS[g]) }))} value={goal} onChange={setGoal} />
    </Shell>
  );
}

// ----------------------------------------------------------------------------------------------------- cuisines

function CuisinesEditor({ profile, onDone, setup, onCancel }: EditorProps) {
  const t = useT();
  const [cuisines, setCuisines] = useState<CuisineId[]>(profile.cuisines);
  // the market's common cuisines come first in the list; that is an ordering of choices, never a selection
  const first = PACKS[profile.residence].cuisines;
  const ordered: CuisineId[] = [...first, ...CUISINES.filter((c) => !first.includes(c))];
  const save = () => {
    updateProfile({ cuisines });
    markAnswered('cuisines');
    onDone();
  };
  return (
    <Shell
      id="cuisines"
      why={t.t(
        'Plans lean towards the cuisines you pick. Nothing is chosen for you: where you live only decides the order of this list, and your background is never used to guess.',
        '计划会向你挑选的菜系倾斜。这里不会替你预选:居住地只决定列表的顺序,也绝不会根据你的背景去猜。',
      )}
      onSubmit={save}
      submitLabel={cuisines.length ? saveLabel(t, setup) : setup ? t.t('No preference: continue', '没有偏好,继续') : t.t('Save: no preference', '保存:没有偏好')}
      setup={setup}
      onCancel={onCancel}
    >
      <MultiChips<CuisineId> label={t.t('Cuisines you enjoy', '喜欢的菜系')} options={ordered.map((c): Option<CuisineId> => ({ value: c, label: t.tx(CUISINE_LABELS[c]) }))} value={cuisines} onChange={setCuisines} />
    </Shell>
  );
}

// ------------------------------------------------------------------------------------------------------- budget

function BudgetEditor({ profile, onDone, setup, onCancel }: EditorProps) {
  const t = useT();
  const [budgetTier, setBudgetTier] = useState<1 | 2 | 3>(profile.budgetTier);
  const [snacks, setSnacks] = useState<0 | 1 | 2>(profile.snacks);
  const [eatingOut, setEatingOut] = useState(profile.eatingOut);
  const hawker = PACKS[profile.residence].features.hawker;
  const save = () => {
    updateProfile({ budgetTier, snacks, eatingOut });
    markAnswered('budget');
    onDone();
  };
  return (
    <Shell
      id="budget"
      why={t.t(
        'So that a plan fits your day: how many times you eat, what it may cost, and whether dishes you would buy rather than cook belong in it. The budget is a hard limit for the planner.',
        '为了让计划贴合你的一天:一天吃几次、大致花费多少、是否包含买来吃而不是自己做的菜。预算对规划器是硬性上限。',
      )}
      onSubmit={save}
      submitLabel={saveLabel(t, setup)}
      setup={setup}
      onSkip={() => {
        markAnswered('budget');
        onDone();
      }}
      onCancel={onCancel}
    >
      <fieldset className="nz-field">
        <legend>{t.t('Budget level (a rough cost level of ingredients, not a price)', '预算档位(食材的粗略成本档位,并非价格)')}</legend>
        <Choice<1 | 2 | 3>
          label={t.t('Budget level', '预算档位')}
          options={[
            { value: 1, label: t.t('Keep it low', '尽量省') },
            { value: 2, label: t.t('Moderate', '适中') },
            { value: 3, label: t.t('Flexible', '宽松') },
          ]}
          value={budgetTier}
          onChange={setBudgetTier}
        />
      </fieldset>
      <fieldset className="nz-field">
        <legend>{t.t('Snacks a day', '每天加餐次数')}</legend>
        <Choice<0 | 1 | 2>
          label={t.t('Snacks a day', '每天加餐次数')}
          options={[
            { value: 0, label: t.t('None', '不加餐') },
            { value: 1, label: t.t('One', '一次') },
            { value: 2, label: t.t('Two', '两次') },
          ]}
          value={snacks}
          onChange={setSnacks}
        />
      </fieldset>
      <fieldset className="nz-field">
        <legend>{t.t('Eating out', '外食')}</legend>
        <Check checked={eatingOut} onChange={setEatingOut}>
          {hawker ? t.t('Include hawker and other eating-out dishes in my plans', '在计划中包含小贩中心等外食菜品') : t.t('Include eating-out dishes in my plans', '在计划中包含外食菜品')}
        </Check>
      </fieldset>
    </Shell>
  );
}

// ---------------------------------------------------------------------------------------------------- dispatcher

export function QuestionEditor({ id, ...props }: EditorProps & { id: QuestionId }) {
  switch (id) {
    case 'allergies':
      return <AllergiesEditor {...props} />;
    case 'screening':
      return <ScreeningEditor {...props} />;
    case 'body':
      return <BodyEditor {...props} />;
    case 'activity':
      return <ActivityEditor {...props} />;
    case 'goal':
      return <GoalEditor {...props} />;
    case 'cuisines':
      return <CuisinesEditor {...props} />;
    case 'budget':
      return <BudgetEditor {...props} />;
  }
}

/** First-run flow: the next question as a card, with what is still to come. */
export function SetupFlow({ profile, answered, guidance, onClose }: { profile: NourishProfile; answered: readonly QuestionId[]; guidance: Guidance; onClose: () => void }) {
  const t = useT();
  const queue = pendingQuestions(profile, answered, guidance.eligibility?.mode ?? null);
  const current = queue[0];
  const safetyLeft = guidance.needs.plan.length > 0;

  if (!current) {
    return (
      <section className="panel nz-setup" aria-labelledby="nz-setup-title">
        <h2 id="nz-setup-title">{t.t('Setup complete', '设置完成')}</h2>
        <p className="settings-text">{t.t('That is everything ZiXi needs for now. You can change any answer under Profile.', '紫析目前需要的信息都齐了。任何一项都可以在"档案"里修改。')}</p>
        {guidance.eligibility && <Notices items={guidance.eligibility.notices} />}
        <button type="button" className="btn primary" onClick={onClose}>
          {t.t('Go to my plan', '查看我的计划')}
        </button>
      </section>
    );
  }

  return (
    <section className="panel nz-setup" aria-labelledby="nz-setup-title">
      <div className="nz-setup-head">
        <span className="nz-step">
          {safetyLeft ? t.t('Safety first', '安全优先') : t.t('Optional', '可选')} · {t.t(`${queue.length} left`, `还剩 ${queue.length} 项`)}
        </span>
        {!safetyLeft && (
          <button type="button" className="chip-btn" onClick={onClose}>
            {t.t('Finish later', '以后再说')}
          </button>
        )}
      </div>
      <h2 id="nz-setup-title">{t.tx(QUESTION_TITLES[current])}</h2>
      {current === 'goal' && guidance.bodyProblems.length > 0 && <Remark tone="caution">{guidance.bodyProblems.map((p) => bodyProblemText(p, t)).join(' ')}</Remark>}
      {/* the key makes each question start from a fresh form */}
      <QuestionEditor key={current} id={current} profile={profile} guidance={guidance} setup onDone={() => undefined} />
    </section>
  );
}
