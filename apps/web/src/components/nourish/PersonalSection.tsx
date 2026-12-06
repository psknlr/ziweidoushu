/**
 * The personal plan: what today's suggestions for food, drinks and movement are, and why. The plan is the
 * engine's (`buildPersonalPlan`); this screen shows it and keeps the set-up. Every suggestion carries a tag for
 * the kind of reason it rests on, and the science layer (calories, nutrients, safety) is never a lens.
 */
import { useState, type FormEvent } from 'react';
import {
  COMPENDIUM,
  LENS_WEIGHTS,
  MOVE_LEVELS,
  NATURE_LABELS,
  PLAN_PRINCIPLE,
  getMoveActivity,
  type LensId,
  type LensSummary,
  type MoveActivity,
  type MovementPlan,
  type NourishProfile,
  type PersonalPlan,
  type TeaSuggestion,
  type WeightPlan,
} from '@ziwei/nutrition';
import type { NourishSection } from '../../lib/nav.js';
import { addWeight, type Guidance } from '../../lib/nourish-store.js';
import { usePersonal } from '../../lib/personal.js';
import { personalStore, setLens, type PersonalSettings } from '../../lib/personal-store.js';
import { toast } from '../../lib/toast.js';
import { Disclosure, Notices, Remark, Switch, useT, type T } from './common.js';
import { fmt, longDayLabel } from './labels.js';
import { ChartCard, ConstitutionCard, SteerCard, WeatherCard, WeightGoalCard } from './PersonalSetup.js';
import { BasisLegend, BasisTag, Cited, ReasonList } from './reasons.js';

export interface PersonalSectionProps {
  profile: NourishProfile;
  guidance: Guidance;
  today: string;
  onAsk: (question: string) => void;
  onSection: (section: NourishSection) => void;
  /** open the Tarot screen, where the card of the day is drawn */
  onTarot: () => void;
}

type Tab = 'today' | 'setup';

const INTENSITY: Record<MoveActivity['intensity'], { en: string; zh: string }> = { light: { en: 'light', zh: '低强度' }, moderate: { en: 'moderate', zh: '中等强度' }, vigorous: { en: 'vigorous', zh: '高强度' } };
/** Lenses the person can switch off. The engine is not one of them: it is the gate, not a lens. */
const SWITCHABLE: readonly LensId[] = ['constitution', 'season', 'weather', 'bazi', 'sun_sign', 'ziwei', 'tarot'];

const hasSetup = (s: PersonalSettings, profile: NourishProfile) => Boolean(s.constitution || s.chartProfileId || s.weather.mode !== 'none' || profile.weightGoal);

export function PersonalSection({ profile, guidance, today, onAsk, onSection, onTarot }: PersonalSectionProps) {
  const t = useT();
  const settings = personalStore.use();
  const { plan, chart } = usePersonal(profile, guidance.targets, today);
  const [tab, setTab] = useState<Tab>(() => (hasSetup(settings, profile) ? 'today' : 'setup'));

  return (
    <div className="nz-personal">
      <section className="panel" aria-labelledby="nz-personal-title">
        <div className="nz-head">
          <h2 id="nz-personal-title">{t.t('Personal plan', '个人方案')}</h2>
          <span className="nz-tag">{longDayLabel(today, t.lang)}</span>
        </div>
        <p className="settings-text">{t.tx(PLAN_PRINCIPLE)}</p>
        <Disclosure summary={t.t('The four kinds of reason', '四类理由')}>
          <BasisLegend />
        </Disclosure>
        <div className="seg nz-gap" role="tablist" aria-label={t.t('Personal plan views', '个人方案视图')}>
          {(['today', 'setup'] as const).map((id) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'seg-btn active' : 'seg-btn'} onClick={() => setTab(id)}>
              {id === 'today' ? t.t('Today', '今日') : t.t('Set up', '设置')}
            </button>
          ))}
        </div>
      </section>

      {tab === 'setup' ? (
        <>
          <ConstitutionCard settings={settings} />
          <WeatherCard settings={settings} />
          <WeightGoalCard profile={profile} />
          <ChartCard settings={settings} chart={chart} />
          <SteerCard settings={settings} />
          <button type="button" className="btn primary block" onClick={() => setTab('today')}>
            {t.t('See today’s plan', '查看今日方案')}
          </button>
        </>
      ) : (
        <>
          <Notices items={plan.notices} />
          <LensPanel plan={plan} settings={settings} onSetup={() => setTab('setup')} onTarot={onTarot} />
          <FoodPanel plan={plan} steer={settings.steerMeals} onPlan={() => onSection('plan')} onSetup={() => setTab('setup')} />
          <TeaPanel plan={plan} />
          <MovementPanel movement={plan.movement} />
          <WeightPanel weight={plan.weight} today={today} onSetup={() => setTab('setup')} />
          <section className="panel" aria-labelledby="nz-personal-ask">
            <h2 id="nz-personal-ask">{t.t('Talk it through', '聊一聊')}</h2>
            <p className="settings-text">{t.t('ZiXi can explain any part of this plan. It is given the plan as you see it here and may not change its numbers.', '紫析可以为你讲解这份方案的任何部分。它拿到的就是你在这里看到的方案,且不得改动其中的数字。')}</p>
            <div className="nz-chips">
              <button type="button" className="chip-btn accent" onClick={() => onAsk(t.t('Walk me through my personal plan for today: what to eat, drink and do, and the reason behind each suggestion.', '请带我过一遍今天的个人方案:吃什么、喝什么、做什么运动,以及每条建议背后的理由。'))}>
                {t.t('Explain today’s plan', '讲解今日方案')}
              </button>
              {plan.weight?.status === 'active' && (
                <button type="button" className="chip-btn" onClick={() => onAsk(t.t('How is my weight target going, and what does the plan suggest I look at next?', '我的体重目标进展如何?方案建议我接下来留意什么?'))}>
                  {t.t('Review my weight target', '回顾体重目标')}
                </button>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------- lenses

function LensPanel({ plan, settings, onSetup, onTarot }: { plan: PersonalPlan; settings: PersonalSettings; onSetup: () => void; onTarot: () => void }) {
  const t = useT();
  const weightOf = (l: LensSummary) => (l.active && l.weight > 0 ? t.t(`weight ${l.weight}`, `权重 ${l.weight}`) : null);
  return (
    <section className="panel" aria-labelledby="nz-lens-title">
      <h2 id="nz-lens-title">{t.t('What shapes today', '今日的依据')}</h2>
      <ul className="nz-lenses">
        {plan.lenses.map((l) => {
          const switchable = SWITCHABLE.includes(l.id);
          const off = settings.off.includes(l.id);
          const needsSetup = !l.active && !off && l.id !== 'engine';
          return (
            <li key={l.id} className={l.active ? 'nz-lens on' : 'nz-lens'}>
              <div className="nz-lens-head">
                <span className="nz-lens-name">
                  <BasisTag basis={l.basis} /> <b>{t.tx(l.title)}</b>
                  {weightOf(l) && <span className="nz-lens-weight">{weightOf(l)}</span>}
                </span>
                {switchable && (l.active || off) && (
                  <Switch checked={!off} onChange={(on) => setLens(l.id, on)}>
                    <span className="nz-sr">{t.t(`Use ${l.title.en}`, `启用${l.title.zh}`)}</span>
                  </Switch>
                )}
                {needsSetup && (
                  <button type="button" className="chip-btn" onClick={l.id === 'tarot' ? onTarot : onSetup}>
                    {l.id === 'tarot' ? t.t('Draw a card', '去抽牌') : t.t('Set up', '去设置')}
                  </button>
                )}
              </div>
              <p className="nz-lens-text">{t.tx(l.summary)}</p>
            </li>
          );
        })}
      </ul>
      <p className="field-note">
        {t.t(
          `Weights say how much a lens may tip a choice between foods that already fit: constitution ${LENS_WEIGHTS.constitution}, weather ${LENS_WEIGHTS.weather}, season ${LENS_WEIGHTS.season}, each chart lens ${LENS_WEIGHTS.bazi}. The nutrition engine has no weight: it is the gate every suggestion must pass first.`,
          `权重表示某个视角在"已经合适"的食物之间能左右取舍的程度:体质 ${LENS_WEIGHTS.constitution}、天气 ${LENS_WEIGHTS.weather}、时令 ${LENS_WEIGHTS.season}、每个命盘视角 ${LENS_WEIGHTS.bazi}。营养引擎不设权重:它是每条建议都必须先通过的关口。`,
        )}
      </p>
      {plan.balanceNote && (
        <Remark>
          <p>{t.tx(plan.balanceNote)}</p>
        </Remark>
      )}
      {plan.dayNotes.length > 0 && (
        <div className="nz-block">
          <h3>{t.t('Notes for the day', '今日提示')}</h3>
          <ReasonList reasons={plan.dayNotes} />
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------------------------------------------------------------ food

function FoodPanel({ plan, steer, onPlan, onSetup }: { plan: PersonalPlan; steer: boolean; onPlan: () => void; onSetup: () => void }) {
  const t = useT();
  const any = plan.favour.length > 0 || plan.goEasy.length > 0;
  return (
    <section className="panel" aria-labelledby="nz-pfood-title">
      <h2 id="nz-pfood-title">{t.t('Food', '饮食')}</h2>
      {!any ? (
        <>
          <p className="nz-empty">{t.t('No lens has a view on food yet. Choose a constitution, describe the weather or pick a chart, and suggestions with their reasons appear here.', '目前还没有哪个视角对食物有看法。选择体质、描述天气或选一张命盘后,这里会出现附带理由的建议。')}</p>
          <div className="nz-chips nz-gap">
            <button type="button" className="chip-btn accent" onClick={onSetup}>
              {t.t('Set up', '去设置')}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="settings-text">
            {t.t(
              'Every food here already passes your allergens and diet requirements. These are leanings for choosing among foods, not amounts: how much to eat is the meal plan’s job, inside your targets.',
              '这里的每种食物都已通过你的过敏原与饮食要求。它们只是取舍时的偏向,不涉及份量:吃多少由餐食计划在你的目标之内安排。',
            )}
          </p>
          {plan.favour.length > 0 && (
            <div className="nz-block">
              <h3>{t.t('Lean towards', '可以多选')}</h3>
              <ul className="nz-foods">
                {plan.favour.map((f) => (
                  <li key={f.foodId} className="nz-food">
                    <h4>{t.tx(f.name)}</h4>
                    <ReasonList reasons={f.reasons} label={t.t(`Why ${f.name.en}`, `为什么选${f.name.zh}`)} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {plan.goEasy.length > 0 && (
            <div className="nz-block">
              <h3>{t.t('Go easy on, by tradition', '按传统宜少')}</h3>
              <p className="field-note">{t.t('A leaning, not a prohibition: none of these is unsafe for you, and none is removed from your plans.', '只是偏向,并非禁忌:它们对你都没有安全问题,也不会从你的计划里剔除。')}</p>
              <ul className="nz-foods">
                {plan.goEasy.map((f) => (
                  <li key={f.foodId} className="nz-food">
                    <h4>{t.tx(f.name)}</h4>
                    <ReasonList reasons={f.reasons} label={t.t(`Why go easy on ${f.name.en}`, `为什么少吃${f.name.zh}`)} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="nz-block">
            <p className="settings-text">
              {steer
                ? t.t('New meal suggestions take these leanings into account, and each dish says where it fits.', '新的餐食建议会参考这些偏向,每道菜也会注明它与哪一项相合。')
                : t.t('These leanings are not steering your meal plans (see Set up).', '这些偏向目前不参与餐食计划的选择(见"设置")。')}
            </p>
            <div className="nz-chips">
              <button type="button" className="chip-btn accent" onClick={onPlan}>
                {t.t('Open the meal plan', '打开餐食计划')}
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

// ------------------------------------------------------------------------------------------------------ teas

function TeaCard({ item }: { item: TeaSuggestion }) {
  const t = useT();
  const { tea } = item;
  return (
    <li className="nz-food nz-tea">
      <h4>
        {t.tx(tea.name)} <span className="nz-tag">{t.tx(NATURE_LABELS[tea.nature])}</span>
        {tea.caffeine && <span className="nz-tag ask">{t.t('caffeine', '含咖啡因')}</span>}
        {tea.sweetened && <span className="nz-tag ask">{t.t('usually sweetened', '通常加糖')}</span>}
      </h4>
      <ReasonList reasons={item.reasons} />
      <Disclosure summary={t.t('Ingredients and how to make it', '用料与做法')}>
        <ul className="nz-statements">
          {tea.ingredients.map((i) => (
            <li key={i.zh}>
              <b>{t.lang === 'zh' ? i.zh : `${i.en} (${i.zh})`}</b> · {t.tx(i.amount)}{' '}
              <span className="nz-tag">{i.status === 'catalogue_2002' ? t.t('on the 2002 food-and-medicine list', '2002 年药食同源名单内') : t.t('ordinary food', '普通食物')}</span>
            </li>
          ))}
        </ul>
        <p className="settings-text nz-gap">{t.tx(tea.how)}</p>
      </Disclosure>
      {item.cautions.length > 0 && (
        <Remark tone="caution">
          {item.cautions.map((c) => (
            <p key={c.en}>{t.tx(c)}</p>
          ))}
        </Remark>
      )}
    </li>
  );
}

function TeaPanel({ plan }: { plan: PersonalPlan }) {
  const t = useT();
  if (!plan.teaNotes.length) return null;
  return (
    <section className="panel nz-layer tradition" aria-labelledby="nz-tea-title">
      <p className="nz-layer-tag">{t.t('Tradition · everyday drinks, not medicine', '传统说法 · 家常茶饮,不是药')}</p>
      <h2 id="nz-tea-title">{t.t('Teas and drinks', '茶饮')}</h2>
      {plan.teas.length === 0 ? (
        <p className="nz-empty">{t.t('No drink is suggested today: none fits your requirements and the lenses in play.', '今天没有推荐的茶饮:没有同时符合你的饮食要求与当前视角的选择。')}</p>
      ) : (
        <ul className="nz-foods">
          {plan.teas.map((item) => (
            <TeaCard key={item.tea.id} item={item} />
          ))}
        </ul>
      )}
      <ul className="nz-statements nz-gap">
        {plan.teaNotes.map((n) => (
          <li key={n.en}>{t.tx(n)}</li>
        ))}
      </ul>
    </section>
  );
}

// -------------------------------------------------------------------------------------------------- movement

function sessionText(day: MovementPlan['week'][number], t: T): string {
  if (day.rest || !day.sessions.length) return t.t('Rest, or an easy walk', '休息,或轻松散步');
  return day.sessions
    .map((s) => {
      const a = getMoveActivity(s.activityId);
      return a ? t.t(`${a.name.en}, ${s.minutes} min`, `${a.name.zh} ${s.minutes} 分钟`) : '';
    })
    .filter(Boolean)
    .join(t.lang === 'zh' ? ';' : '; ');
}

function MovementPanel({ movement }: { movement: MovementPlan }) {
  const t = useT();
  const level = movement.level ? MOVE_LEVELS[movement.level] : null;
  return (
    <section className="panel nz-layer science" aria-labelledby="nz-move-title">
      <p className="nz-layer-tag">{t.t('Science · amounts from public guidelines', '科学依据 · 运动量出自公共指南')}</p>
      <h2 id="nz-move-title">{t.t('Movement', '运动')}</h2>
      <Notices items={movement.notices} />
      {movement.mode !== 'withheld' && level && (
        <>
          <p className="settings-text">
            <b>{t.tx(level.label)}</b> · {t.t(`${movement.weeklyAerobicMinutes} minutes of aerobic activity a week, strength work on ${movement.strengthDays} ${movement.strengthDays === 1 ? 'day' : 'days'}.`, `每周 ${movement.weeklyAerobicMinutes} 分钟有氧活动,${movement.strengthDays} 天力量练习。`)}
          </p>
          <ReasonList reasons={movement.adaptations} />

          <div className="nz-block">
            <h3>{t.t('Suggested for you', '为你推荐')}</h3>
            <ul className="nz-foods">
              {movement.suggestions.map((s) => (
                <li key={s.activity.id} className="nz-food">
                  <h4>
                    {t.tx(s.activity.name)} <span className="nz-tag">{t.tx(INTENSITY[s.activity.intensity])}</span>
                  </h4>
                  <p>
                    {t.t(`${s.minutes} minutes`, `${s.minutes} 分钟`)}
                    {s.kcal && t.t(` · about ${fmt(s.kcal.total, t.lang)} kcal in all, ${fmt(s.kcal.aboveRest, t.lang)} of it above resting (an estimate)`, ` · 合计约 ${fmt(s.kcal.total, t.lang)} 千卡,其中高于静息的部分约 ${fmt(s.kcal.aboveRest, t.lang)} 千卡(估算)`)}
                  </p>
                  <ReasonList reasons={s.reasons} />
                </li>
              ))}
            </ul>
          </div>

          <div className="nz-block">
            <h3>{t.t('A week in outline', '一周安排')}</h3>
            <ol className="nz-moveweek">
              {movement.week.map((day) => (
                <li key={day.day} className={day.rest ? 'rest' : undefined}>
                  <span className="nz-moveweek-day">{t.t(`Day ${day.day + 1}`, `第 ${day.day + 1} 天`)}</span>
                  <span>{sessionText(day, t)}</span>
                </li>
              ))}
            </ol>
            <p className="field-note">{t.t('Start the week on whichever day suits you, and swap in any activity of similar effort you enjoy. This is an outline for healthy adults, not a training programme.', '从哪一天开始都可以,也可以换成任何强度相近、你喜欢的活动。这是面向健康成年人的安排示例,不是训练计划。')}</p>
          </div>

          <Disclosure summary={t.t('Where the amounts come from', '运动量的出处')}>
            <Cited items={movement.guidelines} />
            <p className="field-note">
              {t.t('Energy figures use MET values from the ', '能量估算采用的 MET 值出自 ')}
              <a className="nz-link" href={COMPENDIUM.url} target="_blank" rel="noopener noreferrer">
                {COMPENDIUM.title}
              </a>
              {t.t(': kcal = MET × body weight (kg) × hours. They are estimates for a typical adult, and are not added to your calorie range.', ':千卡 = MET × 体重(公斤)× 小时。这是针对一般成年人的估算,不会加进你的热量区间。')}
            </p>
          </Disclosure>
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------- weight

const TREND: Record<WeightPlan['trend']['status'], { en: string; zh: string }> = {
  no_data: { en: 'Not enough weigh-ins yet', zh: '称重次数还不够' },
  on_track: { en: 'On track', zh: '符合预期' },
  slower: { en: 'Slower than planned', zh: '慢于预期' },
  faster: { en: 'Faster than planned', zh: '快于预期' },
  gaining: { en: 'Trending up', zh: '趋势上升' },
};

function WeighIn({ today }: { today: string }) {
  const t = useT();
  const [value, setValue] = useState('');
  const kg = Number(value.replace(',', '.'));
  const valid = Number.isFinite(kg) && kg >= 30 && kg <= 300;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    addWeight(today, Math.round(kg * 10) / 10);
    setValue('');
    toast(t.t('Weigh-in saved for today.', '已保存今天的称重。'), { tone: 'success' });
  };
  return (
    <form className="nz-weight-form" onSubmit={submit}>
      <label className="nz-label">
        {t.t('Today’s weight (kg)', '今天的体重(公斤)')}
        <input type="number" inputMode="decimal" min={30} max={300} step={0.1} value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <button type="submit" className="btn ghost" disabled={!valid}>
        {t.t('Save', '保存')}
      </button>
    </form>
  );
}

function WeightPanel({ weight, today, onSetup }: { weight: WeightPlan | null; today: string; onSetup: () => void }) {
  const t = useT();
  const n = (v: number, digits = 1) => fmt(v, t.lang, digits);
  return (
    <section className="panel nz-layer science" aria-labelledby="nz-wplan-title">
      <p className="nz-layer-tag">{t.t('Science · decided by the nutrition engine', '科学依据 · 由营养引擎决定')}</p>
      <h2 id="nz-wplan-title">{t.t('Weight target', '体重目标')}</h2>
      {!weight ? (
        <>
          <p className="nz-empty">{t.t('No weight target set. With one, ZiXi works out a safe daily deficit, projects the time it should take and follows your trend.', '尚未设定体重目标。设定后,紫析会算出安全的每日缺口、估算所需时间,并跟踪你的趋势。')}</p>
          <div className="nz-chips nz-gap">
            <button type="button" className="chip-btn accent" onClick={onSetup}>
              {t.t('Set a target', '设定目标')}
            </button>
          </div>
        </>
      ) : (
        <>
          <Notices items={weight.notices} />
          <dl className="nz-figures">
            <div>
              <dt>{t.t('Target', '目标')}</dt>
              <dd>{n(weight.goal.targetKg)} kg</dd>
            </div>
            {weight.currentKg !== null && (
              <div>
                <dt>{t.t('Now (trend)', '目前(趋势值)')}</dt>
                <dd>{n(weight.currentKg)} kg</dd>
              </div>
            )}
            {weight.toGoKg !== null && (
              <div>
                <dt>{t.t('To go', '还差')}</dt>
                <dd>{n(weight.toGoKg)} kg</dd>
              </div>
            )}
            {weight.expectedKgPerWeek !== null && weight.expectedKgPerWeek > 0 && (
              <div>
                <dt>{t.t('Expected pace', '预期速度')}</dt>
                <dd>{t.t(`${n(weight.expectedKgPerWeek, 2)} kg a week`, `每周 ${n(weight.expectedKgPerWeek, 2)} 公斤`)}</dd>
              </div>
            )}
            {weight.weeksToTarget && (
              <div>
                <dt>{t.t('Time to target', '预计用时')}</dt>
                <dd>
                  {t.t(`about ${weight.weeksToTarget.central} weeks`, `约 ${weight.weeksToTarget.central} 周`)}
                  <small>
                    {weight.weeksToTarget.high !== null
                      ? t.t(` (${weight.weeksToTarget.low}–${weight.weeksToTarget.high}, because maintenance is an estimate)`, `(${weight.weeksToTarget.low}–${weight.weeksToTarget.high} 周,因为维持水平是估算值)`)
                      : t.t(` (${weight.weeksToTarget.low} or more, because maintenance is an estimate)`, `(${weight.weeksToTarget.low} 周或更久,因为维持水平是估算值)`)}
                  </small>
                </dd>
              </div>
            )}
            <div>
              <dt>{t.t('Trend', '趋势')}</dt>
              <dd>
                {t.tx(TREND[weight.trend.status])}
                {weight.trend.kgPerWeek !== null && <small>{t.t(` (${n(weight.trend.kgPerWeek, 2)} kg a week over ${weight.trend.days} days)`, `(近 ${weight.trend.days} 天每周 ${n(weight.trend.kgPerWeek, 2)} 公斤)`)}</small>}
              </dd>
            </div>
          </dl>
          {weight.progress !== null && (
            <div className="nz-gap">
              <div className="nz-row-head">
                <span className="nz-row-label">{t.t('Progress', '进度')}</span>
                <span className="nz-row-value">
                  {weight.lostKg !== null && weight.lostKg > 0 ? t.t(`${n(weight.lostKg)} kg down from ${n(weight.goal.startKg)} kg`, `从 ${n(weight.goal.startKg)} 公斤减去 ${n(weight.lostKg)} 公斤`) : t.t(`start: ${n(weight.goal.startKg)} kg`, `起点:${n(weight.goal.startKg)} 公斤`)}
                </span>
              </div>
              <div className="nz-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(weight.progress * 100)} aria-label={t.t('Progress towards the target', '向目标的进度')}>
                <span className="nz-bar-fill" style={{ width: `${Math.round(weight.progress * 100)}%` }} />
              </div>
              <p className="field-note">
                {weight.milestone.reached
                  ? t.t(`First milestone passed: ${n(weight.milestone.kg)} kg (5% of your starting weight).`, `已越过第一个里程碑:${n(weight.milestone.kg)} 公斤(起始体重的 5%)。`)
                  : t.t(`First milestone: ${n(weight.milestone.kg)} kg, 5% of your starting weight${weight.milestone.weeks !== null ? `, in about ${weight.milestone.weeks} weeks` : ''}.`, `第一个里程碑:${n(weight.milestone.kg)} 公斤,即起始体重的 5%${weight.milestone.weeks !== null ? `,约需 ${weight.milestone.weeks} 周` : ''}。`)}
              </p>
            </div>
          )}
          {weight.suggestions.length > 0 && (
            <div className="nz-block">
              <h3>{t.t('What to look at next', '接下来留意')}</h3>
              <ReasonList reasons={weight.suggestions} />
            </div>
          )}
          {weight.adjustments.length > 0 && (
            <div className="nz-block">
              <h3>{t.t('What the engine changed for this target', '引擎为这个目标所作的调整')}</h3>
              <ReasonList reasons={weight.adjustments} />
            </div>
          )}
          <div className="nz-block">
            <h3>{t.t('Weigh in', '记录体重')}</h3>
            <WeighIn today={today} />
            <p className="field-note">{t.t('Projections assume about 7,700 kcal per kilogram of body weight, a common rule of thumb. Real change is uneven: water and salt move the scale from day to day.', '估算按每公斤体重约 7,700 千卡这一常用经验值计算。实际变化并不均匀:水分与盐分会让体重每天起伏。')}</p>
          </div>
          <Disclosure summary={t.t('What public guidance says about pace', '公共指南对减重速度的说法')}>
            <Cited items={weight.sources} />
          </Disclosure>
        </>
      )}
    </section>
  );
}
