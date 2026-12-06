/**
 * The set-up cards of the personal plan: constitution (picked by hand or through the informal self-check), the
 * saved chart that lends its symbols, how the weather is supplied, the weight target, and whether the lenses may
 * steer the meal planner. Every card says what kind of input it is and what it can and cannot change.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CONSTITUTIONS,
  CONSTITUTION_DISCLAIMER,
  CONSTITUTION_IDS,
  ELEMENT_COLOURS,
  PACE_LABELS,
  SELF_CHECK,
  SELF_CHECK_SCALE,
  WEATHER_PRESETS,
  bmi,
  checkWeightGoal,
  healthyFloorKg,
  readWeather,
  scoreSelfCheck,
  type ConstitutionId,
  type NourishProfile,
  type Pace,
  type WeightGoal,
} from '@ziwei/nutrition';
import { updateProfile } from '../../lib/nourish-store.js';
import type { ChartSymbols } from '../../lib/personal.js';
import { WEATHER_FRESH_MS, personalStore, updatePersonal, type PersonalSettings, type WeatherPlace } from '../../lib/personal-store.js';
import { loadProfiles } from '../../lib/profiles.js';
import { localDate } from '../../lib/tasks.js';
import { toast } from '../../lib/toast.js';
import { WEATHER_CREDIT, fetchWeather, searchPlaces } from '../../lib/weather.js';
import { Choice, Disclosure, MultiChips, Notices, Remark, SourceLink, Switch, useT } from './common.js';
import { fmt } from './labels.js';

const OTHERS = CONSTITUTION_IDS.filter((id) => id !== 'balanced');

// ---------------------------------------------------------------------------------------------- constitution

export function ConstitutionCard({ settings }: { settings: PersonalSettings }) {
  const t = useT();
  const chosen = settings.constitution;
  const result = useMemo(() => scoreSelfCheck(settings.selfCheck), [settings.selfCheck]);
  const answered = Object.keys(settings.selfCheck).length;

  const choose = (primary: ConstitutionId) => updatePersonal({ constitution: { primary, secondary: (chosen?.secondary ?? []).filter((id) => id !== primary) }, constitutionSource: 'chosen' });
  const useResult = () => {
    updatePersonal({ constitution: { primary: result.primary, secondary: result.secondary }, constitutionSource: 'self_check' });
    toast(t.t('Constitution set from your self-check.', '已按自测结果设定体质。'), { tone: 'success' });
  };

  return (
    <section className="panel nz-layer tradition" aria-labelledby="nz-const-title">
      <p className="nz-layer-tag">{t.t('Tradition · your choice, not a diagnosis', '传统说法 · 由你选择,不是诊断')}</p>
      <h2 id="nz-const-title">{t.t('Body constitution', '体质')}</h2>
      <p className="settings-text">{t.tx(CONSTITUTION_DISCLAIMER)}</p>
      <Choice<ConstitutionId>
        label={t.t('Constitution', '体质')}
        stacked
        options={CONSTITUTION_IDS.map((id) => ({ value: id, label: t.tx(CONSTITUTIONS[id].name), hint: t.tx(CONSTITUTIONS[id].picture) }))}
        value={chosen?.primary ?? null}
        onChange={choose}
      />
      {chosen && chosen.primary !== 'balanced' && (
        <fieldset className="nz-field nz-gap">
          <legend>{t.t('Also noticeable (up to two, optional)', '兼有的倾向(最多两种,可不选)')}</legend>
          <MultiChips<ConstitutionId>
            label={t.t('Further tendencies', '兼有的倾向')}
            options={OTHERS.filter((id) => id !== chosen.primary).map((id) => ({ value: id, label: t.tx(CONSTITUTIONS[id].name) }))}
            value={chosen.secondary}
            onChange={(next) => updatePersonal({ constitution: { primary: chosen.primary, secondary: next.slice(-2) } })}
          />
        </fieldset>
      )}
      {chosen && (
        <div className="nz-chips nz-gap">
          <button type="button" className="chip-btn" onClick={() => updatePersonal({ constitution: null, constitutionSource: null })}>
            {t.t('Clear my choice', '清除选择')}
          </button>
        </div>
      )}

      <Disclosure summary={t.t(`Not sure? Take the informal self-check (${answered} of ${SELF_CHECK.length} answered)`, `拿不准?做一次非正式自测(已答 ${answered} / ${SELF_CHECK.length})`)}>
        <p className="field-note">{t.t('How often has each of these been true for you over the past year? There are no right answers.', '过去一年里,下面每一条在你身上出现得有多频繁?没有标准答案。')}</p>
        <ol className="nz-selfcheck">
          {SELF_CHECK.map((item) => (
            <li key={item.id}>
              <p>{t.tx(item.text)}</p>
              <Choice<number>
                label={t.tx(item.text)}
                options={SELF_CHECK_SCALE.map((label, i) => ({ value: i + 1, label: t.tx(label) }))}
                value={settings.selfCheck[item.id] ?? null}
                onChange={(value) => personalStore.set((current) => ({ ...current, selfCheck: { ...current.selfCheck, [item.id]: value } }))}
              />
            </li>
          ))}
        </ol>
        {answered > 0 && (
          <div className="nz-block">
            <h3>{t.t('What your answers lean towards', '你的回答偏向')}</h3>
            <ul className="nz-rows">
              {CONSTITUTION_IDS.map((id) => (
                <li key={id}>
                  <div className="nz-row-head">
                    <span className="nz-row-label">{t.tx(CONSTITUTIONS[id].name)}</span>
                    <span className="nz-row-value">
                      <b>{result.scores[id]}</b> / 100
                    </span>
                  </div>
                  <div className="nz-bar" aria-hidden="true">
                    <span className="nz-bar-fill" style={{ width: `${result.scores[id]}%` }} />
                  </div>
                </li>
              ))}
            </ul>
            <p className="settings-text">
              {result.complete
                ? t.t(`Leading tendency: ${CONSTITUTIONS[result.primary].name.en}${result.secondary.length ? `; also ${result.secondary.map((id) => CONSTITUTIONS[id].name.en).join(', ')}` : ''}.`, `主要倾向:${CONSTITUTIONS[result.primary].name.zh}${result.secondary.length ? `;兼有${result.secondary.map((id) => CONSTITUTIONS[id].name.zh).join('、')}` : ''}。`)
                : t.t('Answer every statement to see a result.', '答完全部题目后显示结果。')}
            </p>
            <div className="nz-chips">
              <button type="button" className="chip-btn accent" disabled={!result.complete} onClick={useResult}>
                {t.t('Use this result', '采用这个结果')}
              </button>
              <button type="button" className="chip-btn" onClick={() => updatePersonal({ selfCheck: {} })}>
                {t.t('Clear answers', '清空作答')}
              </button>
            </div>
          </div>
        )}
      </Disclosure>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------- chart

export function ChartCard({ settings, chart }: { settings: PersonalSettings; chart: ChartSymbols | null }) {
  const t = useT();
  const profiles = useMemo(() => loadProfiles(), []);
  const s = chart?.symbolic;
  return (
    <section className="panel nz-layer symbolic" aria-labelledby="nz-chart-title">
      <p className="nz-layer-tag">{t.t('Symbolic · for reflection, no health meaning', '象征意味 · 供玩味,不具健康含义')}</p>
      <h2 id="nz-chart-title">{t.t('Birth chart symbols', '命盘象征')}</h2>
      <p className="settings-text">
        {t.t(
          'Pick one of your saved charts and ZiXi adds three symbolic touches to the food suggestions: the favourable elements of the BaZi reading, the element of the sun sign, and the five-element bureau of the Zi Wei chart. They carry the smallest weight of all, and they never touch a calorie, a nutrient or a safety rule.',
          '从已保存的命盘中选一个,紫析会为食物建议添上三点象征:八字的喜用五行、太阳星座的元素、紫微命盘的五行局。它们的权重最小,且绝不触及热量、营养素或任何安全规则。',
        )}
      </p>
      {profiles.length === 0 ? (
        <p className="nz-empty">{t.t('No saved chart yet. Enter birth details under Discover and save the chart; it will appear here.', '还没有已保存的命盘。在"探索"中输入出生信息并保存命盘,它就会出现在这里。')}</p>
      ) : (
        <label className="nz-label">
          {t.t('Chart to use', '使用的命盘')}
          <select value={settings.chartProfileId ?? ''} onChange={(e) => updatePersonal({ chartProfileId: e.target.value || null })}>
            <option value="">{t.t('None', '不使用')}</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {settings.chartProfileId && !chart && <Remark tone="caution">{<p>{t.t('This chart could not be read. Choose another, or save it again under Discover.', '这张命盘无法读取。请另选一张,或在"探索"中重新保存。')}</p>}</Remark>}
      {s && (
        <ul className="nz-statements nz-gap">
          {s.bazi && (
            <li>
              <b>{t.t('BaZi favourable elements: ', '八字喜用五行:')}</b>
              {s.bazi.favourable.map((e) => t.tx(ELEMENT_COLOURS[e])).join(t.lang === 'zh' ? '、' : ', ')}
            </li>
          )}
          {s.sunSign && (
            <li>
              <b>{t.t('Sun sign: ', '太阳星座:')}</b>
              {t.tx(s.sunSign.name)}
            </li>
          )}
          {s.ziwei && (
            <li>
              <b>{t.t('Zi Wei bureau: ', '紫微五行局:')}</b>
              {t.tx(s.ziwei.name)}
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

// -------------------------------------------------------------------------------------------------- weather

export function WeatherCard({ settings }: { settings: PersonalSettings }) {
  const t = useT();
  const w = settings.weather;
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<WeatherPlace[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const setWeather = (patch: Partial<PersonalSettings['weather']>) => personalStore.set((current) => ({ ...current, weather: { ...current.weather, ...patch } }));
  const unreachable = t.t('The weather service could not be reached. You can describe the weather by hand instead.', '无法连接天气服务。你可以改为手动描述天气。');

  const refresh = async (place: WeatherPlace) => {
    setBusy(true);
    setProblem(null);
    try {
      const weather = await fetchWeather(place);
      setWeather({ live: { weather, fetchedAt: new Date().toISOString() } });
    } catch {
      if (alive.current) setProblem(unreachable);
    }
    if (alive.current) setBusy(false);
  };

  // with live weather on, a reading older than an hour is fetched again when the card is shown
  const placeKey = w.place ? `${w.place.latitude},${w.place.longitude}` : '';
  useEffect(() => {
    if (w.mode !== 'live' || !w.place) return;
    const age = w.live ? Date.now() - Date.parse(w.live.fetchedAt) : Infinity;
    if (!(age < WEATHER_FRESH_MS)) void refresh(w.place);
    // only the mode and the place decide whether to fetch; the reading itself must not retrigger it
  }, [w.mode, placeKey]);

  const search = async () => {
    setBusy(true);
    setProblem(null);
    setFound(null);
    try {
      const places = await searchPlaces(query, t.lang);
      if (alive.current) setFound(places);
    } catch {
      if (alive.current) setProblem(unreachable);
    }
    if (alive.current) setBusy(false);
  };

  const live = w.mode === 'live' && w.live ? w.live : null;
  return (
    <section className="panel" aria-labelledby="nz-weather-title">
      <h2 id="nz-weather-title">{t.t('Weather', '天气')}</h2>
      <p className="settings-text">
        {t.t(
          'The weather shapes three things: the World Health Organization’s hot-weather advice on drinking and exertion, whether movement is planned indoors or out, and the traditional idea of eating with the weather. It never changes a nutrition target.',
          '天气影响三件事:世界卫生组织关于炎热天气饮水与活动的建议、运动安排在室内还是户外,以及"因时制宜"的传统饮食观。它不会改变任何营养目标。',
        )}
      </p>
      <Choice<PersonalSettings['weather']['mode']>
        label={t.t('How to supply the weather', '天气的来源')}
        options={[
          { value: 'none', label: t.t('Leave it out', '不使用') },
          { value: 'manual', label: t.t('Describe it myself', '手动描述'), hint: t.t('Nothing leaves this device', '数据不离开本机') },
          { value: 'live', label: t.t('Live, by city', '按城市实时获取'), hint: t.t('Asks a weather service', '向天气服务查询') },
        ]}
        value={w.mode}
        onChange={(mode) => setWeather({ mode })}
      />

      {w.mode === 'manual' && (
        <div className="nz-gap">
          <Choice<string> label={t.t('Today’s weather', '今天的天气')} options={WEATHER_PRESETS.map((p) => ({ value: p.id, label: t.tx(p.label) }))} value={w.presetId} onChange={(presetId) => setWeather({ presetId })} />
        </div>
      )}

      {w.mode === 'live' && (
        <div className="nz-gap">
          <Remark>
            <p>
              {t.t(
                'With this on, two things are sent to the weather service Open-Meteo, with no account and nothing else about you: the place name you type, and that place’s coordinates rounded to about a kilometre. Your device’s own location is never used.',
                '开启后,会向天气服务 Open-Meteo 发送两样东西,不带账户,也不带任何其他个人信息:你输入的地名,以及该地约精确到一公里的坐标。绝不使用设备自身的定位。',
              )}
            </p>
          </Remark>
          <form
            className="nz-weight-form"
            onSubmit={(e) => {
              e.preventDefault();
              void search();
            }}
          >
            <label className="nz-label">
              {t.t('City or town', '城市或城镇')}
              <input type="text" value={query} maxLength={60} autoComplete="off" placeholder={t.t('e.g. Singapore', '例如:成都')} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <button type="submit" className="btn ghost" disabled={busy || query.trim().length < 2}>
              {t.t('Find', '查找')}
            </button>
          </form>
          {found && found.length === 0 && <p className="field-note">{t.t('No place of that name was found. Try the nearest larger town.', '没有找到这个地名,试试附近更大的城镇。')}</p>}
          {found && found.length > 0 && (
            <div className="nz-chips nz-gap">
              {found.map((place) => (
                <button
                  key={`${place.label}-${place.latitude}-${place.longitude}`}
                  type="button"
                  className="chip-btn"
                  onClick={() => {
                    setWeather({ place, live: null });
                    setFound(null);
                    setQuery('');
                  }}
                >
                  {place.label}
                </button>
              ))}
            </div>
          )}
          {w.place && (
            <p className="settings-text nz-gap" aria-live="polite">
              <b>{w.place.label}</b>
              {live ? ` · ${t.tx(readWeather(live.weather).summary)}` : busy ? ` · ${t.t('reading the weather…', '正在读取天气…')}` : ` · ${t.t('no reading yet', '尚无读数')}`}
            </p>
          )}
          {w.place && (
            <div className="nz-chips">
              <button type="button" className="chip-btn" disabled={busy} onClick={() => w.place && void refresh(w.place)}>
                {t.t('Refresh', '刷新')}
              </button>
              <button type="button" className="chip-btn" onClick={() => setWeather({ place: null, live: null })}>
                {t.t('Forget this place', '移除这个地点')}
              </button>
            </div>
          )}
          {problem && (
            <Remark tone="caution">
              <p>{problem}</p>
            </Remark>
          )}
          <p className="field-note">
            {t.t('Weather data by ', '天气数据来自 ')}
            <SourceLink href={WEATHER_CREDIT.url}>{WEATHER_CREDIT.name}</SourceLink>
            {t.t(' (CC BY 4.0).', '(CC BY 4.0)。')}
          </p>
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------- weight target

export function WeightGoalCard({ profile }: { profile: NourishProfile }) {
  const t = useT();
  const goal = profile.weightGoal ?? null;
  const [target, setTarget] = useState(goal ? String(goal.targetKg) : '');
  const [pace, setPace] = useState<Pace>(goal?.pace ?? 'gentle');
  useEffect(() => {
    setTarget(goal ? String(goal.targetKg) : '');
    setPace(goal?.pace ?? 'gentle');
  }, [goal?.targetKg, goal?.pace]);

  const ready = Boolean(profile.heightCm && profile.weightKg);
  const value = Number(target.replace(',', '.'));
  const check = useMemo(() => (ready && target.trim() && profile.heightCm && profile.weightKg ? checkWeightGoal({ targetKg: value }, { heightCm: profile.heightCm, weightKg: profile.weightKg }, profile.residence) : null), [ready, target, value, profile.heightCm, profile.weightKg, profile.residence]);
  const floor = profile.heightCm ? healthyFloorKg(profile.residence, profile.heightCm) : null;
  const now = profile.heightCm && profile.weightKg ? bmi(profile.weightKg, profile.heightCm) : null;

  const save = () => {
    if (!check?.ok || !profile.weightKg) return;
    const next: WeightGoal = { targetKg: Math.round(value * 10) / 10, pace, startKg: goal && goal.targetKg === Math.round(value * 10) / 10 ? goal.startKg : profile.weightKg, startDate: goal && goal.targetKg === Math.round(value * 10) / 10 ? goal.startDate : localDate(new Date()) };
    updateProfile({ weightGoal: next, goal: 'lose_weight' });
    toast(t.t('Weight target saved. Your nutrition goal is now gradual weight loss.', '体重目标已保存。你的营养目标现为"循序减重"。'), { tone: 'success' });
  };

  return (
    <section className="panel nz-layer science" aria-labelledby="nz-goal-title">
      <p className="nz-layer-tag">{t.t('Science · decided by the nutrition engine', '科学依据 · 由营养引擎决定')}</p>
      <h2 id="nz-goal-title">{t.t('Weight target', '体重目标')}</h2>
      <p className="settings-text">
        {t.t(
          'Set a target and a pace. The nutrition engine works out the daily deficit inside its safety limits, raises protein, and projects how long it should take. Your constitution, the season and your chart have no say in any of this.',
          '设定目标与速度。营养引擎会在安全界限内算出每日缺口、提高蛋白质,并估算所需时间。体质、时令与命盘对这些都没有发言权。',
        )}
      </p>
      {!ready ? (
        <p className="nz-empty">{t.t('Enter your height and weight in your profile first.', '请先在档案中填写身高与体重。')}</p>
      ) : (
        <>
          <div className="nz-form-grid">
            <label className="nz-label">
              {t.t('Target weight (kg)', '目标体重(公斤)')}
              <input type="number" inputMode="decimal" min={30} max={250} step={0.1} value={target} onChange={(e) => setTarget(e.target.value)} />
            </label>
            <p className="field-note">
              {t.t(`Now: ${fmt(profile.weightKg ?? 0, t.lang, 1)} kg${now ? ` (BMI ${fmt(now, t.lang, 1)})` : ''}.`, `目前:${fmt(profile.weightKg ?? 0, t.lang, 1)} 公斤${now ? `(BMI ${fmt(now, t.lang, 1)})` : ''}。`)}
              {floor !== null ? t.t(` The lowest target ZiXi accepts at your height is ${fmt(floor, t.lang, 1)} kg.`, `以你的身高,紫析接受的最低目标为 ${fmt(floor, t.lang, 1)} 公斤。`) : ''}
            </p>
          </div>
          <fieldset className="nz-field nz-gap">
            <legend>{t.t('Pace', '速度')}</legend>
            <Choice<Pace> label={t.t('Pace', '速度')} options={(['gentle', 'standard'] as const).map((id) => ({ value: id, label: t.tx(PACE_LABELS[id]), hint: t.tx(PACE_LABELS[id].hint) }))} value={pace} onChange={setPace} />
          </fieldset>
          {check && <Notices items={check.notices} />}
          <div className="nz-chips nz-gap">
            <button type="button" className="chip-btn accent" disabled={!check?.ok} onClick={save}>
              {goal ? t.t('Update target', '更新目标') : t.t('Set target', '设定目标')}
            </button>
            {goal && (
              <button
                type="button"
                className="chip-btn"
                onClick={() => {
                  updateProfile({ weightGoal: null, ...(profile.goal === 'lose_weight' ? { goal: 'maintain' as const } : {}) });
                  toast(t.t('Weight target removed. Your nutrition goal is back to maintaining weight.', '体重目标已移除。你的营养目标已改回"保持体重"。'), { tone: 'success' });
                }}
              >
                {t.t('Remove target', '移除目标')}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

// ------------------------------------------------------------------------------------------------- meals switch

export function SteerCard({ settings }: { settings: PersonalSettings }) {
  const t = useT();
  return (
    <section className="panel" aria-labelledby="nz-steer-title">
      <h2 id="nz-steer-title">{t.t('Meal planning', '餐食安排')}</h2>
      <Switch checked={settings.steerMeals} onChange={(steerMeals) => updatePersonal({ steerMeals })}>
        {t.t('Let my lenses help choose the meals', '让这些视角参与选餐')}
      </Switch>
      <p className="field-note">
        {t.t(
          'When on, 15 of the planner’s 100 points go to how well the dishes match your lenses, taken from taste, cuisine, cost and variety. The 50 points for nutrition and guideline agreement stay as they are, and your allergens, diet, calorie range and budget are never traded. Plans made before you change this stay as they are until you ask for a new suggestion.',
          '开启后,规划器的 100 分中有 15 分取决于菜品与你各视角的相合程度,这些分数来自口味、菜系、花费与多样性几项。营养与指南符合度的 50 分保持不变;过敏原、饮食要求、热量区间与预算绝不拿来交换。在此之前生成的计划不会变动,除非你要求换一个建议。',
        )}
      </p>
    </section>
  );
}
