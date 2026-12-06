/**
 * Profile, targets and sources. The five things ZiXi knows about a person are kept visibly apart: where they
 * live, how they describe their culture, what they report about ancestry, their physiology and their goal.
 * Only the last two reach a number. Every target is shown with the basis the engine gives for it, energy always
 * as a range, and what the person's own guideline does not yet cover is listed as a gap rather than papered over.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ACTIVITY_LABELS,
  ADAPTIVE_POLICY,
  ALLERGEN_LABELS,
  GOAL_LABELS,
  PACKS,
  PACK_LIST,
  REFERENCE_LABELS,
  adaptEnergy,
  emptyProfile,
  getFood,
  localName,
  screeningNotes,
  smoothWeights,
  type Basis,
  type NourishProfile,
  type NutritionTargets,
  type PackId,
  type QuestionId,
  type ResolvedReference,
} from '@ziwei/nutrition';
import { IconTrash } from '../Icons.js';
import { addWeight, completeDaysStore, eraseNourish, intakeDays, logStore, removeWeight, updateProfile, type Guidance } from '../../lib/nourish-store.js';
import { erasePersonal } from '../../lib/personal-store.js';
import { toast } from '../../lib/toast.js';
import { Check, Disclosure, FallbackLabel, Notices, Remark, SourceLink, useT } from './common.js';
import { CONDITION_LABELS, CUISINE_LABELS, DATA_STATUS_LABELS, DIET_LABELS, LIFE_STAGE_LABELS, MEDICATION_LABELS, MODE_LABELS, SEX_LABELS, dayLabel, fmt, fmtAuto, gapReason, quantityLabel, unitText } from './labels.js';
import { Sources, type ProfileFocus } from './PlanSection.js';
import { QUESTION_TITLES, QuestionEditor, bodyProblemText } from './questions.js';

interface Props {
  profile: NourishProfile;
  answered: readonly QuestionId[];
  guidance: Guidance;
  today: string;
  /** a setting to open and scroll to (from a plan's "what is missing" or an infeasible result) */
  focus: { target: ProfileFocus; nonce: number } | null;
  onSetup: () => void;
}

const QUESTION_ORDER: readonly QuestionId[] = ['allergies', 'screening', 'body', 'activity', 'goal', 'cuisines', 'budget'];

export function ProfileSection({ profile, answered, guidance, today, focus, onSetup }: Props) {
  const t = useT();
  const [editing, setEditing] = useState<QuestionId | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focus) return;
    if (focus.target !== 'targets' && focus.target !== 'residence') setEditing(focus.target);
    // after the editor has opened
    const timer = window.setTimeout(() => root.current?.querySelector(`[data-focus="${focus.target}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
    return () => window.clearTimeout(timer);
  }, [focus]);

  const pack = PACKS[profile.residence];
  const list = (items: string[]) => items.join(t.lang === 'zh' ? '、' : ', ');
  const notGiven = t.t('Not given', '未填写');

  const summary = (id: QuestionId): string => {
    const c = profile.constraints;
    switch (id) {
      case 'allergies': {
        if (!answered.includes('allergies')) return t.t('Not answered yet', '尚未回答');
        const parts = [
          c.allergens.length ? `${t.t('avoiding', '避开')} ${list(c.allergens.map((a) => { const label: { en: string; zh: string } | undefined = ALLERGEN_LABELS[a]; return label ? t.tx(label) : a; }))}` : null,
          c.pattern !== 'omnivore' ? t.tx(DIET_LABELS[c.pattern]) : null,
          c.halal ? t.t('halal', '清真') : null,
          c.avoidPork && !c.halal ? t.t('no pork', '不吃猪肉') : null,
          c.avoidBeef ? t.t('no beef', '不吃牛肉') : null,
          c.avoidAlcohol && !c.halal ? t.t('no alcohol', '不含酒精') : null,
          c.excludedFoods.length ? `${t.t('never', '从不吃')} ${list(c.excludedFoods.map((f) => { const food = getFood(f); return food ? localName(food.names, t.lang) : f; }))}` : null,
        ].filter((x): x is string => Boolean(x));
        return parts.length ? parts.join(' · ') : t.t('No allergies or diet requirements', '没有过敏或饮食要求');
      }
      case 'screening': {
        if (!profile.screeningAnswered) return t.t('Not answered yet', '尚未回答');
        const parts = [
          profile.lifeStage !== 'adult' ? t.tx(LIFE_STAGE_LABELS[profile.lifeStage]) : null,
          ...profile.conditions.map((x) => t.tx(CONDITION_LABELS[x])),
          ...profile.medications.map((x) => t.tx(MEDICATION_LABELS[x])),
          profile.eatingDisorderHistory ? t.t('calorie numbers switched off', '已关闭热量数字') : null,
        ].filter((x): x is string => Boolean(x));
        return parts.length ? parts.join(' · ') : t.t('None of the listed situations', '没有所列的情况');
      }
      case 'body': {
        const parts = [profile.sex ? t.tx(SEX_LABELS[profile.sex]) : null, profile.birthYear ? t.t(`born ${profile.birthYear}`, `${profile.birthYear} 年生`) : null, profile.heightCm ? `${fmtAuto(profile.heightCm, t.lang)} cm` : null, profile.weightKg ? `${fmtAuto(profile.weightKg, t.lang)} kg` : null].filter((x): x is string => Boolean(x));
        return parts.length ? parts.join(' · ') : notGiven;
      }
      case 'activity':
        return profile.activity ? t.tx(ACTIVITY_LABELS[profile.activity]) : notGiven;
      case 'goal':
        return guidance.eligibility && guidance.eligibility.mode !== 'standard' ? t.t('Not used in your guidance mode', '在你的指导模式下不使用') : t.tx(GOAL_LABELS[profile.goal]);
      case 'cuisines':
        return profile.cuisines.length ? list(profile.cuisines.map((x) => t.tx(CUISINE_LABELS[x]))) : t.t('No preference', '没有偏好');
      case 'budget':
        return [
          [t.t('low budget', '预算从紧'), t.t('moderate budget', '预算适中'), t.t('flexible budget', '预算宽松')][profile.budgetTier - 1] ?? '',
          [t.t('no snacks', '不加餐'), t.t('one snack', '加餐一次'), t.t('two snacks', '加餐两次')][profile.snacks] ?? '',
          profile.eatingOut ? t.t('eating out included', '包含外食') : t.t('home cooking only', '只在家做'),
        ].join(' · ');
    }
  };

  const item = (id: QuestionId, dimension?: string) => (
    <div className="nz-item" data-focus={id} key={id}>
      <div className="nz-item-head">
        <div>
          {dimension && <span className="nz-dimension">{dimension}</span>}
          <h3>{t.tx(QUESTION_TITLES[id])}</h3>
          {editing !== id && <p className="nz-item-summary">{summary(id)}</p>}
        </div>
        {editing !== id && (
          <button type="button" className="chip-btn" onClick={() => setEditing(id)} aria-label={t.t(`Edit: ${QUESTION_TITLES[id].en}`, `修改:${QUESTION_TITLES[id].zh}`)}>
            {t.t('Edit', '修改')}
          </button>
        )}
      </div>
      {editing === id && <QuestionEditor id={id} profile={profile} guidance={guidance} onDone={() => setEditing(null)} onCancel={() => setEditing(null)} />}
    </div>
  );

  const changeResidence = (next: PackId) => {
    if (next === profile.residence) return;
    const base = emptyProfile(next);
    updateProfile({ residence: next, hemisphere: base.hemisphere, climate: base.climate });
    toast(t.t(`Country of residence set to ${PACKS[next].name.en}. Your targets now follow its guidelines.`, `居住地已改为${PACKS[next].name.zh},目标将依据当地指南。`), { tone: 'success' });
  };

  return (
    <div ref={root} className="nz-profile">
      <section className="panel" aria-labelledby="nz-you-title">
        <h2 id="nz-you-title">{t.t('About you', '关于你')}</h2>
        <p className="field-note">
          {t.t(
            'ZiXi keeps five things about you apart, so one can never stand in for another. Only your physiology and your goal reach a number. Everything stays on this device.',
            '紫析把关于你的五件事分开保存,让它们无法互相替代。只有生理数据和目标会进入数字的计算。所有内容都只保存在这台设备上。',
          )}
        </p>
        {guidance.needs.plan.length > 0 && (
          <Remark>
            <p>{t.t('The two safety questions are still open.', '两个安全问题还没有回答。')}</p>
            <button type="button" className="chip-btn accent" onClick={onSetup}>
              {t.t('Answer now', '现在回答')}
            </button>
          </Remark>
        )}

        <div className="nz-item" data-focus="residence">
          <span className="nz-dimension">{t.t('1 · Country of residence', '1 · 居住地')}</span>
          <label className="nz-label">
            {t.t('Where you live decides which dietary guidelines and local features apply. It says nothing about what you like to eat.', '居住地决定适用哪一套膳食指南与本地功能,与你爱吃什么无关。')}
            <select value={profile.residence} onChange={(e) => changeResidence(e.target.value as PackId)}>
              {PACK_LIST.map((p) => (
                <option key={p.id} value={p.id}>
                  {t.tx(p.name)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="nz-item">
          <span className="nz-dimension">{t.t('2 · Cultural identity', '2 · 文化认同')}</span>
          <label className="nz-label">
            {t.t('In your own words, optional. Never used in any calculation.', '用你自己的话填写,可不填。绝不用于任何计算。')}
            <input value={profile.culturalIdentity} onChange={(e) => updateProfile({ culturalIdentity: e.target.value })} maxLength={80} autoComplete="off" />
          </label>
        </div>

        <div className="nz-item">
          <span className="nz-dimension">{t.t('3 · Self-reported ancestry', '3 · 自述的祖源')}</span>
          <p className="field-note">
            {t.t(
              'Optional. Ancestry changes no target, plan, score or suggestion. It has a single possible use: with your separate consent below, one cited screening note (the American Diabetes Association suggests considering diabetes screening from a BMI of 23 for people of Asian ancestry who have other risk factors). That note exists only under the United States country pack.',
              '可不填。祖源不会改变任何目标、计划、评分或建议。它只有一种可能的用途:在你另行同意(见下)之后,显示一条附有出处的筛查提示(美国糖尿病协会建议:有亚裔血统且具备其他风险因素者,BMI 达到 23 时即可考虑筛查糖尿病)。这条提示只存在于"美国"内容包之下。',
            )}
          </p>
          <Check checked={profile.ancestry.asian} onChange={(asian) => updateProfile({ ancestry: { ...profile.ancestry, asian } })}>
            {t.t('Asian ancestry', '亚裔血统')}
          </Check>
          <Check checked={profile.ancestry.screeningConsent} onChange={(screeningConsent) => updateProfile({ ancestry: { ...profile.ancestry, screeningConsent } })}>
            {t.t('I agree to its use for that one cited screening note, and nothing else', '我同意把它用于上述那一条附有出处的筛查提示,且仅限于此')}
          </Check>
        </div>

        {item('body', t.t('4 · Physiology', '4 · 生理数据'))}
        {item('activity')}
        {item('goal', t.t('5 · Goal', '5 · 目标'))}
      </section>

      <section className="panel" aria-labelledby="nz-req-title">
        <h2 id="nz-req-title">{t.t('Requirements and preferences', '饮食要求与偏好')}</h2>
        {QUESTION_ORDER.filter((id) => id !== 'body' && id !== 'activity' && id !== 'goal').map((id) => item(id))}
      </section>

      <section className="panel" aria-labelledby="nz-targets-title" data-focus="targets">
        <h2 id="nz-targets-title">{t.t('Your targets', '你的目标')}</h2>
        <Targets profile={profile} guidance={guidance} onEdit={(id) => setEditing(id)} />
      </section>

      {guidance.targets?.energy && guidance.showEnergy && <WeightLog profile={profile} targets={guidance.targets} today={today} />}

      <section className="panel" aria-labelledby="nz-pack-title">
        <h2 id="nz-pack-title">{t.t(`Guidelines and data: ${pack.name.en}`, `指南与数据:${pack.name.zh}`)}</h2>
        <h3>{t.t('Guidelines', '指南')}</h3>
        <ul className="nz-sources-list">
          {[...pack.guidelines, ...(pack.bmi.source ? [pack.bmi.source] : [])].map((g) => (
            <li key={g.url + g.title}>
              <p className="nz-source-title">{g.title}</p>
              <p className="nz-source-meta">
                {g.publisher} · {g.version} · <SourceLink href={g.url}>{t.t('Open the source', '打开来源')}</SourceLink>
              </p>
            </li>
          ))}
        </ul>
        <h3>{t.t('Food data', '食物数据')}</h3>
        <ul className="nz-sources-list">
          {pack.dataSources.map((s) => (
            <li key={s.name}>
              <p className="nz-source-title">
                {s.name} <span className={`nz-tag data ${s.status}`}>{t.tx(DATA_STATUS_LABELS[s.status])}</span>
              </p>
              <p className="nz-source-meta">
                {t.t('Licence: ', '许可:')}
                {s.licence}
              </p>
              <p className="nz-source-meta">{s.note}</p>
            </li>
          ))}
        </ul>
        <h3>{t.t('Rules ZiXi works under', '紫析遵循的规则')}</h3>
        <ul className="nz-statements">
          {pack.regulatory.map((r) => (
            <li key={r.en}>{t.tx(r)}</li>
          ))}
        </ul>
      </section>

      <DeleteData />
    </div>
  );
}

// -------------------------------------------------------------------------------------------------------- targets

function BasisLine({ basis }: { basis: Basis }) {
  const t = useT();
  return (
    <p className="nz-basis">
      {t.tx(basis)} <FallbackLabel from={basis.fallbackFrom} />
    </p>
  );
}

function Target({ name, value, children }: { name: string; value: string; children?: ReactNode }) {
  return (
    <li className="nz-target">
      <div className="nz-row-head">
        <span className="nz-row-label">{name}</span>
        <span className="nz-row-value">
          <b>{value}</b>
        </span>
      </div>
      {children}
    </li>
  );
}

function Targets({ profile, guidance, onEdit }: { profile: NourishProfile; guidance: Guidance; onEdit: (id: QuestionId) => void }) {
  const t = useT();
  const targets = guidance.targets;
  const n = (x: number) => fmt(x, t.lang);
  const notes = useMemo(() => screeningNotes(profile), [profile]);

  if (!targets) {
    const missing = guidance.needs.targets;
    return (
      <>
        {guidance.eligibility && <Notices items={guidance.eligibility.notices} />}
        {guidance.bodyProblems.length > 0 ? (
          <Remark tone="caution">
            <p>
              {t.t('ZiXi cannot estimate personal numbers from the body data as entered. ', '按目前填写的身体数据,紫析无法估算个人化数字。')}
              {guidance.bodyProblems.map((p) => bodyProblemText(p, t)).join(' ')}
            </p>
            <button type="button" className="chip-btn accent" onClick={() => onEdit('body')}>
              {t.t('Check body data', '检查身体数据')}
            </button>
          </Remark>
        ) : (
          <>
            <p className="settings-text">{t.t('There are no personal targets yet. ZiXi does not guess them: it still needs the following.', '目前还没有个人化目标。紫析不会凭空猜测,还需要以下信息。')}</p>
            <ul className="nz-missing">
              {missing.map((q) => (
                <li key={q}>
                  <button type="button" className="chip-btn accent" onClick={() => onEdit(q)}>
                    {t.tx(QUESTION_TITLES[q])}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {guidance.planTargets && <p className="field-note">{t.t('Until then, plans follow your requirements and general healthy-eating patterns, without numbers.', '在此之前,计划会依据你的饮食要求和一般的健康饮食模式,不含数字。')}</p>}
      </>
    );
  }

  const energy = targets.energy;
  return (
    <>
      <p className="nz-mode">
        <span className={`nz-tag mode ${targets.mode}`}>{t.tx(MODE_LABELS[targets.mode])}</span> {t.tx(MODE_LABELS[targets.mode].hint)}
      </p>
      <Notices items={targets.notices} />
      <Notices items={notes} />

      <ul className="nz-targets">
        {energy && (
          <Target name={t.t('Energy, a day', '每日能量')} value={t.t(`${n(energy.low)}–${n(energy.high)} kcal`, `${n(energy.low)}–${n(energy.high)} 千卡`)}>
            <BasisLine basis={energy.basis} />
            <p className="nz-basis">{t.t(`Estimated maintenance: ${n(energy.maintenance.low)}–${n(energy.maintenance.high)} kcal a day.`, `估算的维持水平:每天 ${n(energy.maintenance.low)}–${n(energy.maintenance.high)} 千卡。`)}</p>
            <p className="field-note">{t.tx(energy.maintenance.note)}</p>
            <Disclosure summary={t.t('How the range was estimated', '区间是怎么估算的')}>
              <ul className="nz-methods">
                {energy.maintenance.methods.map((m) => (
                  <li key={m.id}>
                    <span>{t.tx(m.label)}</span>
                    <span>{t.t(`about ${n(m.kcal)} kcal`, `约 ${n(m.kcal)} 千卡`)}</span>
                    <small>
                      {m.source} <SourceLink href={m.source_url}>{t.t('Source', '来源')}</SourceLink>
                    </small>
                  </li>
                ))}
              </ul>
              <p className="field-note">{t.t('The methods disagree by a few hundred kilocalories for the same person. That spread is why ZiXi shows a range and never a single figure.', '对同一个人,不同方法的结果会相差几百千卡。正因为有这样的差异,紫析只给区间,不给单一数字。')}</p>
            </Disclosure>
          </Target>
        )}
        {targets.protein && (
          <Target name={t.t('Protein', '蛋白质')} value={`${n(targets.protein.low)}–${n(targets.protein.high)} ${unitText(targets.protein.unit, t.lang)}`}>
            <BasisLine basis={targets.protein.basis} />
          </Target>
        )}
        {targets.carbohydrate && (
          <Target name={t.t('Carbohydrate', '碳水化合物')} value={`${n(targets.carbohydrate.low)}–${n(targets.carbohydrate.high)} ${unitText(targets.carbohydrate.unit, t.lang)}`}>
            <BasisLine basis={targets.carbohydrate.basis} />
          </Target>
        )}
        {targets.fat && (
          <Target name={t.t('Fat', '脂肪')} value={`${n(targets.fat.low)}–${n(targets.fat.high)} ${unitText(targets.fat.unit, t.lang)}`}>
            <BasisLine basis={targets.fat.basis} />
          </Target>
        )}
        {targets.fibre && (
          <Target name={t.t('Dietary fibre', '膳食纤维')} value={t.t(`at least ${n(targets.fibre.min)} ${targets.fibre.unit}`, `至少 ${n(targets.fibre.min)} ${unitText(targets.fibre.unit, 'zh')}`)}>
            <BasisLine basis={targets.fibre.basis} />
          </Target>
        )}
        {targets.limits.map((limit) => (
          <Target key={limit.quantity} name={t.tx(quantityLabel(limit.quantity))} value={t.t(`up to ${n(limit.max)} ${limit.unit}`, `不超过 ${n(limit.max)} ${unitText(limit.unit, 'zh')}`)}>
            <BasisLine basis={limit.basis} />
          </Target>
        ))}
      </ul>

      {targets.references.length > 0 && (
        <Disclosure summary={t.t(`Vitamins, minerals and essential fats: ${targets.references.length} references to aim for`, `维生素、矿物质与必需脂肪酸:${targets.references.length} 项参考量`)}>
          <ReferenceList items={targets.references} />
        </Disclosure>
      )}
      {targets.upperLimits.length > 0 && (
        <Disclosure summary={t.t(`Tolerable upper intake levels: ${targets.upperLimits.length}`, `可耐受最高摄入量:${targets.upperLimits.length} 项`)}>
          <p className="field-note">{t.t('An upper level is not a target. A plan is never allowed to exceed one that applies to food.', '最高摄入量不是目标。适用于食物的上限,计划绝不允许超过。')}</p>
          <ReferenceList items={targets.upperLimits} upper />
        </Disclosure>
      )}

      {targets.gaps.length > 0 && (
        <div className="nz-block">
          <h3>{t.t('Not used yet', '尚未使用')}</h3>
          <p className="field-note">{t.t("Your country's guideline lists these, but ZiXi has not verified a value yet, so they are not used. Where another reference stands in, it is labelled.", '你所在国家的指南列有这些项目,但紫析尚未核实其数值,因此没有使用。凡是借用其他参考值的地方都会标明。')}</p>
          <ul className="nz-statements">
            {targets.gaps.map((g) => (
              <li key={`${g.quantity}-${g.reference_type}`}>
                {t.tx(quantityLabel(g.quantity))} ({g.reference_type in REFERENCE_LABELS ? t.tx(REFERENCE_LABELS[g.reference_type as keyof typeof REFERENCE_LABELS]) : g.reference_type}): {gapReason(g.reason, t.lang)}
              </li>
            ))}
          </ul>
        </div>
      )}

      <Disclosure summary={t.t('Sources behind these targets', '这些目标的来源')}>
        <Sources targets={targets} profile={profile} numberFree={false} />
      </Disclosure>
    </>
  );
}

const APPLIES_TO: Record<NonNullable<ResolvedReference['rule']['applies_to']>, { en: string; zh: string } | null> = {
  total_intake: null,
  supplements_and_fortified: { en: 'applies to supplements and fortified foods only', zh: '仅适用于补充剂与强化食品' },
  preformed_only: { en: 'applies to the preformed vitamin only', zh: '仅适用于预形成的维生素' },
  synthetic_forms: { en: 'applies to synthetic forms only', zh: '仅适用于合成形式' },
};

function ReferenceList({ items, upper }: { items: readonly ResolvedReference[]; upper?: boolean }) {
  const t = useT();
  return (
    <ul className="nz-refs">
      {items.map((r) => {
        const applies = r.rule.applies_to ? APPLIES_TO[r.rule.applies_to] : null;
        return (
          <li key={r.rule.policy_id}>
            <span className="nz-row-label">{t.tx(quantityLabel(r.quantity))}</span>
            <span className="nz-row-value">
              <b>{fmtAuto(r.value, t.lang)}</b> {unitText(r.unit, t.lang)}
            </span>
            <small>
              {upper ? 'UL' : r.reference_type} · {t.tx(REFERENCE_LABELS[r.reference_type])}
              {applies ? ` · ${t.tx(applies)}` : ''} <FallbackLabel from={r.fallbackFrom} />
            </small>
          </li>
        );
      })}
    </ul>
  );
}

// ------------------------------------------------------------------------------------------------------ weight log

function WeightLog({ profile, targets, today }: { profile: NourishProfile; targets: NutritionTargets; today: string }) {
  const t = useT();
  const log = logStore.use();
  const completeDays = completeDaysStore.use();
  const [date, setDate] = useState(today);
  const [kg, setKg] = useState('');
  const [error, setError] = useState<string | null>(null);
  const trend = useMemo(() => smoothWeights(profile.weights), [profile.weights]);
  const maintenance = targets.energy?.maintenance ?? null;
  const adaptive = useMemo(() => {
    if (!maintenance) return null;
    try {
      // the prior is the engine's own estimate: its centre, and half the width of its range as the spread
      return adaptEnergy({ mean: maintenance.central, sd: (maintenance.high - maintenance.low) / 2 }, intakeDays(log, completeDays), profile.weights);
    } catch {
      return null;
    }
  }, [maintenance, log, completeDays, profile.weights]);
  const n = (x: number) => fmt(x, t.lang);

  const add = () => {
    const value = /^\d+(?:[.,]\d+)?$/.test(kg.trim()) ? Number(kg.trim().replace(',', '.')) : Number.NaN;
    if (!(value > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) return setError(t.t('Enter a weight in kilograms and a date that is not in the future.', '请填写公斤数,日期不能晚于今天。'));
    setError(null);
    addWeight(date, value);
    setKg('');
  };

  const rows = [...profile.weights].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);

  return (
    <section className="panel" aria-labelledby="nz-weight-title">
      <h2 id="nz-weight-title">{t.t('Weight log', '体重记录')}</h2>
      <p className="field-note">
        {t.t(
          'Optional. A weigh-in is one reading: the trend smooths the day-to-day swings, so one salty dinner does not read as a change. Nothing here sets a goal or changes your targets by itself.',
          '可以不记。一次称重只是一个读数:趋势线会抹平每天的起伏,一顿偏咸的晚饭不会被当成变化。这里不会设定目标,也不会自行更改你的目标。',
        )}
      </p>
      <form
        className="nz-form-grid nz-weight-form"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label className="nz-label">
          {t.t('Date', '日期')}
          <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="nz-label">
          {t.t('Weight (kg)', '体重(公斤)')}
          <input inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} maxLength={6} />
        </label>
        <button type="submit" className="btn">
          {t.t('Add weigh-in', '添加称重')}
        </button>
      </form>
      {error && (
        <p className="field-note warn" role="alert">
          {error}
        </p>
      )}
      {rows.length === 0 ? (
        <p className="nz-empty">{t.t('No weigh-ins yet.', '还没有称重记录。')}</p>
      ) : (
        <table className="nz-table">
          <thead>
            <tr>
              <th scope="col">{t.t('Date', '日期')}</th>
              <th scope="col">{t.t('Reading', '读数')}</th>
              <th scope="col">{t.t('Trend', '趋势')}</th>
              <th scope="col">
                <span className="nz-sr">{t.t('Remove', '删除')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((w) => (
              <tr key={w.date}>
                <td>{dayLabel(w.date, t.lang)}</td>
                <td>{fmt(w.kg, t.lang, 1)} kg</td>
                <td>{fmt(trend.find((x) => x.date === w.date)?.kg ?? w.kg, t.lang, 1)} kg</td>
                <td>
                  <button type="button" className="icon-btn danger" onClick={() => removeWeight(w.date)} aria-label={t.t(`Remove the weigh-in of ${dayLabel(w.date, 'en')}`, `删除 ${dayLabel(w.date, 'zh')} 的称重`)}>
                    <IconTrash size={18} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {adaptive && (
        <div className="nz-block">
          <h3>{t.t('Learning from your own records', '从你自己的记录中学习')}</h3>
          {adaptive.status === 'updated' ? (
            <>
              <p className="settings-text">
                {t.t(
                  `Your records put your maintenance energy at roughly ${n(adaptive.belief.mean - adaptive.belief.sd)}–${n(adaptive.belief.mean + adaptive.belief.sd)} kcal a day.`,
                  `按你的记录,维持能量大约在每天 ${n(adaptive.belief.mean - adaptive.belief.sd)}–${n(adaptive.belief.mean + adaptive.belief.sd)} 千卡。`,
                )}{' '}
                {t.tx(adaptive.reason)}
              </p>
              <p className="field-note">{t.t('This is shown for your information. Your targets above still use the equation estimate.', '此处仅供你参考。上面的目标仍然使用方程估算。')}</p>
            </>
          ) : (
            <>
              <p className="settings-text">{t.t('Not enough records yet to say anything.', '记录还不够,暂时无法给出结论。')} {t.tx(adaptive.reason)}</p>
              <p className="field-note">
                {t.t(
                  `It needs at least ${ADAPTIVE_POLICY.minDays} days of food records, ${fmt(ADAPTIVE_POLICY.minCompleteShare * 100, 'en')}% of them marked complete in the Log, and ${ADAPTIVE_POLICY.minWeighIns} weigh-ins in the same period. So far ${adaptive.daysUsed} complete ${adaptive.daysUsed === 1 ? 'day' : 'days'}.`,
                  `至少需要 ${ADAPTIVE_POLICY.minDays} 天的饮食记录,其中 ${fmt(ADAPTIVE_POLICY.minCompleteShare * 100, 'zh')}% 在"记录"里标为完整,并且同期有 ${ADAPTIVE_POLICY.minWeighIns} 次称重。目前有 ${adaptive.daysUsed} 个完整的记录日。`,
                )}
              </p>
            </>
          )}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------- delete

function DeleteData() {
  const t = useT();
  const [confirming, setConfirming] = useState(false);
  return (
    <section className="panel" aria-labelledby="nz-delete-title">
      <h2 id="nz-delete-title">{t.t('Your data', '你的数据')}</h2>
      <p className="field-note">
        {t.t(
          'Your Nourish profile, plans, food log, preferences and personal-plan settings (constitution, self-check answers, weight target, weather place) are stored on this device only, and are part of your own backup file. Nothing is sent anywhere unless you ask ZiXi a question about it in chat, or switch on live weather, which sends the place you chose to the weather service.',
          '你的"滋养"档案、计划、饮食记录、偏好以及个人方案的设置(体质、自测作答、体重目标、天气地点)只保存在这台设备上,并包含在你自己的备份文件里。除非你在对话中就此向紫析提问,或开启实时天气(会把你选择的地点发送给天气服务),否则不会发送到任何地方。',
        )}
      </p>
      {confirming ? (
        <div className="nz-notice violation" role="alertdialog" aria-labelledby="nz-delete-ask">
          <p id="nz-delete-ask">{t.t('Delete your Nourish profile, plans, food log, preferences and personal-plan settings from this device? This cannot be undone.', '要从这台设备上删除你的"滋养"档案、计划、饮食记录、偏好与个人方案设置吗?此操作无法撤销。')}</p>
          <div className="btn-row">
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                eraseNourish();
                erasePersonal();
                toast(t.t('Your Nourish data was deleted from this device.', '已从这台设备上删除你的"滋养"数据。'), { tone: 'success' });
              }}
            >
              {t.t('Yes, delete everything', '是的,全部删除')}
            </button>
            <button type="button" className="btn" onClick={() => setConfirming(false)}>
              {t.t('Keep my data', '保留我的数据')}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn danger" onClick={() => setConfirming(true)}>
          {t.t('Delete my Nourish data', '删除我的"滋养"数据')}
        </button>
      )}
    </section>
  );
}
