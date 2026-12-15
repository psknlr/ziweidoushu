/**
 * Log: what the person ate on a day, and what that adds up to beside their targets. A day with nothing logged
 * is simply empty. Totals keep unknown values unknown (a figure the source lacks is not zero), and calorie
 * figures are left out wherever the engine's screening switches them off.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type Food,
  type LogEntry,
  type Meal,
  type NourishProfile,
  type NutrientTotals,
  type Recipe,
  dashboard,
  effectiveConstraints,
  entryAmounts,
  foodAllowed,
  getFood,
  getRecipe,
  localName,
  searchFoods,
  searchRecipes,
  substitutes,
  sumNutrients,
} from '@ziwei/nutrition';
import { IconTrash } from '../Icons.js';
import { addLogEntry, completeDaysStore, entriesOn, logStore, removeLogEntry, setDayComplete, totalsOn, type Guidance } from '../../lib/nourish-store.js';
import { toast } from '../../lib/toast.js';
import { Check, Disclosure, Notices, NutrientRows, Remark, useT } from './common.js';
import { PhotoLog } from './PhotoLog.js';
import { KIND_LABELS, MEAL_LABELS, dayLabel, fmt, fmtAuto, longDayLabel, mealAt, shiftDate } from './labels.js';

interface Props {
  profile: NourishProfile;
  guidance: Guidance;
  today: string;
  onAsk: (question: string) => void;
  onSetup: () => void;
}

type Picked = { kind: 'food'; food: Food } | { kind: 'recipe'; recipe: Recipe };

const MEALS: readonly Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const DISH_PORTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

export function LogSection({ profile, guidance, today, onAsk, onSetup }: Props) {
  const t = useT();
  const log = logStore.use();
  const completeDays = completeDaysStore.use();
  const [date, setDate] = useState(today);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Picked | null>(null);
  const [view, setView] = useState<'essential' | 'professional'>('essential');
  const lastToday = useRef(today);
  useEffect(() => {
    if (lastToday.current !== today) {
      setDate((d) => (d === lastToday.current ? today : d));
      lastToday.current = today;
    }
  }, [today]);

  const showEnergy = guidance.showEnergy;
  const entries = useMemo(() => entriesOn(log, date), [log, date]);
  const totals = useMemo(() => totalsOn(log, date), [log, date]);
  const q = query.trim();
  const foods = useMemo(() => (q ? searchFoods(q, 8) : []), [q]);
  const dishes = useMemo(() => (q ? searchRecipes(q, 8) : []), [q]);
  // the engine drops the energy row when the person's targets say so; without targets the screening decides
  const rows = useMemo(() => (totals ? dashboard(totals, guidance.targets, view).filter((r) => showEnergy || r.id !== 'energy_kcal') : []), [totals, guidance.targets, view, showEnergy]);

  const pick = (next: Picked) => {
    setPicked(next);
    setQuery('');
  };

  const ask = () => {
    const names = entries
      .map((e) => {
        if (e.kind === 'mix') return e.name ?? null;
        const names = e.kind === 'food' ? getFood(e.ref)?.names : getRecipe(e.ref)?.names;
        return names ? localName(names, t.lang) : null;
      })
      .filter((n): n is string => Boolean(n))
      .join(t.lang === 'zh' ? '、' : ', ');
    onAsk(
      t.t(
        `Here is what I logged in Nourish on ${longDayLabel(date, 'en')}: ${names}. What stands out against my targets, and what would be one easy change for next time?`,
        `这是我 ${longDayLabel(date, 'zh')} 在"滋养"里的饮食记录:${names}。对照我的目标,有哪些地方值得注意?下次最容易做到的一个调整是什么?`,
      ),
    );
  };

  return (
    <>
      <section className="panel" aria-labelledby="nz-log-title">
        <div className="nz-head">
          <h2 id="nz-log-title">{t.t('Food log', '饮食记录')}</h2>
        </div>
        <div className="nz-datebar" role="group" aria-label={t.t('Day shown', '显示的日期')}>
          <button type="button" className="icon-btn" onClick={() => setDate(shiftDate(date, -1))} aria-label={t.t('Previous day', '前一天')}>
            <span aria-hidden="true">‹</span>
          </button>
          <span className="nz-date" aria-live="polite">
            {date === today ? t.t('Today', '今天') : ''} {dayLabel(date, t.lang)}
          </span>
          <button type="button" className="icon-btn" onClick={() => setDate(shiftDate(date, 1))} disabled={date >= today} aria-label={t.t('Next day', '后一天')}>
            <span aria-hidden="true">›</span>
          </button>
          {date !== today && (
            <button type="button" className="chip-btn" onClick={() => setDate(today)}>
              {t.t('Back to today', '回到今天')}
            </button>
          )}
        </div>

        <label className="nz-label">
          {t.t('Add a food or a dish', '添加食物或菜品')}
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.t('Search: rice, laksa, 豆腐…', '搜索:米饭、叻沙、tofu…')} autoComplete="off" />
        </label>
        <PhotoLog date={date} profile={profile} showEnergy={showEnergy} />
        {q && (
          <div className="nz-results" role="region" aria-label={t.t('Search results', '搜索结果')}>
            {foods.length === 0 && dishes.length === 0 && <p className="field-note">{t.t('Nothing with that name in the database. Try a simpler word, or the main ingredient.', '食物库里没有这个名字。试试更简单的词,或者主要食材。')}</p>}
            {dishes.length > 0 && (
              <>
                <h3>{t.t('Dishes', '菜品')}</h3>
                <div className="nz-chips">
                  {dishes.map((r) => (
                    <button key={r.id} type="button" className="chip-btn" onClick={() => pick({ kind: 'recipe', recipe: r })}>
                      {localName(r.names, t.lang)}
                    </button>
                  ))}
                </div>
              </>
            )}
            {foods.length > 0 && (
              <>
                <h3>{t.t('Foods', '食物')}</h3>
                <div className="nz-chips">
                  {foods.map((f) => (
                    <button key={f.id} type="button" className="chip-btn" onClick={() => pick({ kind: 'food', food: f })}>
                      {localName(f.names, t.lang)}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {picked && <AddForm key={picked.kind === 'food' ? picked.food.id : picked.recipe.id} picked={picked} date={date} showEnergy={showEnergy} onClose={() => setPicked(null)} />}

        {entries.length === 0 ? (
          <p className="nz-empty">{t.t('Nothing logged for this day.', '这一天没有记录。')}</p>
        ) : (
          <div className="nz-entries">
            {MEALS.map((meal) => {
              const list = entries.filter((e) => e.meal === meal);
              if (!list.length) return null;
              return (
                <div key={meal} className="nz-entry-group">
                  <h3>{t.tx(MEAL_LABELS[meal])}</h3>
                  <ul>
                    {list.map((entry) => (
                      <EntryRow key={entry.id} entry={entry} profile={profile} showEnergy={showEnergy} onPick={pick} />
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
        {entries.length > 0 && guidance.targets?.energy && showEnergy && (
          <Check checked={completeDays.includes(date)} onChange={(v) => setDayComplete(date, v)} hint={t.t('Only days marked like this are used, after two weeks, to refine your energy estimate. Leave it off whenever you are not sure.', '只有这样标记的日子,才会在两周之后用于修正你的能量估算。不确定时不必勾选。')}>
            {t.t('This is everything I ate that day', '这是我当天吃的全部')}
          </Check>
        )}
      </section>

      <section className="panel" aria-labelledby="nz-dash-title">
        <div className="nz-head">
          <h2 id="nz-dash-title">{t.t('What it adds up to', '合计与对照')}</h2>
          <div className="seg small" role="group" aria-label={t.t('Level of detail', '详略程度')}>
            <button type="button" className={view === 'essential' ? 'seg-btn active' : 'seg-btn'} aria-pressed={view === 'essential'} onClick={() => setView('essential')}>
              {t.t('Essential', '精简')}
            </button>
            <button type="button" className={view === 'professional' ? 'seg-btn active' : 'seg-btn'} aria-pressed={view === 'professional'} onClick={() => setView('professional')}>
              {t.t('Professional', '专业')}
            </button>
          </div>
        </div>
        {guidance.eligibility ? (
          <Notices items={guidance.eligibility.notices.filter((n) => n.severity !== 'info')} />
        ) : (
          <Remark>
            <p>{t.t('Calorie figures stay hidden until the health screening question is answered.', '在回答健康筛查问题之前,不显示热量数字。')}</p>
            <button type="button" className="chip-btn accent" onClick={onSetup}>
              {t.t('Answer now', '现在回答')}
            </button>
          </Remark>
        )}
        {!totals ? (
          <p className="nz-empty">{t.t('Log something and its nutrients appear here, beside your references.', '记录之后,营养素会显示在这里,并与你的参考量对照。')}</p>
        ) : (
          <>
            <p className="field-note">
              {guidance.targets
                ? t.t('Estimates from standard food data, beside the references that apply to you. A reference is not a pass mark: one day above or below it is ordinary.', '以下是按标准食物数据得出的估算,并与适用于你的参考量对照。参考量不是及格线:某一天高一点或低一点都很平常。')
                : t.t('Estimates from standard food data. Personal references appear once your profile has what the engine needs.', '以下是按标准食物数据得出的估算。档案补全引擎所需的信息后,会显示个人参考量。')}
            </p>
            <NutrientRows rows={rows} label={t.t('Logged intake against your references', '已记录摄入量与参考量对照')} />
            <div className="btn-row">
              <button type="button" className="btn ghost" onClick={ask}>
                {t.t('Ask ZiXi about this', '就此问问紫析')}
              </button>
            </div>
          </>
        )}
      </section>
    </>
  );
}

// ------------------------------------------------------------------------------------------------------ add form

function AddForm({ picked, date, showEnergy, onClose }: { picked: Picked; date: string; showEnergy: boolean; onClose: () => void }) {
  const t = useT();
  const [meal, setMeal] = useState<Meal>(() => mealAt(new Date()));
  const firstPortion = picked.kind === 'food' ? picked.food.portions[0] : undefined;
  const [grams, setGrams] = useState(firstPortion ? String(firstPortion.grams) : '100');
  const [scale, setScale] = useState<number>(1);
  const [mods, setMods] = useState<string[]>([]);
  const name = localName(picked.kind === 'food' ? picked.food.names : picked.recipe.names, t.lang);
  const gramsValue = /^\d+(?:[.,]\d+)?$/.test(grams.trim()) ? Number(grams.trim().replace(',', '.')) : Number.NaN;
  const valid = picked.kind === 'recipe' || (gramsValue > 0 && gramsValue <= 5000);

  const entry: Omit<LogEntry, 'id'> | null = !valid
    ? null
    : picked.kind === 'food'
      ? { date, meal, kind: 'food', ref: picked.food.id, grams: gramsValue }
      : { date, meal, kind: 'recipe', ref: picked.recipe.id, scale, ...(mods.length ? { modifications: mods } : {}) };
  let estimate: NutrientTotals | null = null;
  if (entry) {
    try {
      estimate = sumNutrients(entryAmounts({ ...entry, id: 'draft' }));
    } catch {
      estimate = null;
    }
  }

  const add = () => {
    if (!entry) return;
    addLogEntry(entry);
    toast(t.t(`${name} added to ${dayLabel(date, t.lang)}.`, `已把${name}加入 ${dayLabel(date, t.lang)}。`), { tone: 'success' });
    onClose();
  };

  return (
    <form
      className="nz-add"
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
      aria-label={t.t(`Add ${name}`, `添加${name}`)}
    >
      <div className="nz-head">
        <h3>{name}</h3>
        <span className="nz-tag">{picked.kind === 'food' ? t.t('Food', '食物') : t.tx(KIND_LABELS[picked.recipe.kind])}</span>
      </div>
      {picked.kind === 'food' ? (
        <>
          <div className="nz-chips" role="group" aria-label={t.t('Everyday portions', '常见份量')}>
            {picked.food.portions.map((p) => (
              <button key={`${p.label.en}-${p.grams}`} type="button" className={gramsValue === p.grams ? 'chip-btn active' : 'chip-btn'} aria-pressed={gramsValue === p.grams} onClick={() => setGrams(String(p.grams))}>
                {localName(p.label, t.lang)} · {fmtAuto(p.grams, t.lang)} g
              </button>
            ))}
          </div>
          <div className="nz-form-grid">
            <label className="nz-label">
              {t.t('Amount (grams)', '份量(克)')}
              <input inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} maxLength={7} aria-invalid={!valid} />
            </label>
            <MealSelect value={meal} onChange={setMeal} />
          </div>
          {picked.food.note && <p className="field-note">{picked.food.note}</p>}
        </>
      ) : (
        <>
          <div className="nz-form-grid">
            <label className="nz-label">
              {t.t('Portion', '份量')}
              <select value={scale} onChange={(e) => setScale(Number(e.target.value))}>
                {DISH_PORTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p === 1 ? t.t('1 portion', '1 份') : t.t(`${p} × portion`, `${p} 份`)}
                  </option>
                ))}
              </select>
            </label>
            <MealSelect value={meal} onChange={setMeal} />
          </div>
          {picked.recipe.modifications && picked.recipe.modifications.length > 0 && (
            <fieldset className="nz-field">
              <legend>{t.t('As you had it', '实际吃法')}</legend>
              <div className="nz-chips">
                {picked.recipe.modifications.map((m) => {
                  const on = mods.includes(m.id);
                  return (
                    <button key={m.id} type="button" className={on ? 'chip-btn active' : 'chip-btn'} aria-pressed={on} onClick={() => setMods(on ? mods.filter((x) => x !== m.id) : [...mods, m.id])}>
                      {localName(m.label, t.lang)}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}
          {picked.recipe.note && <p className="field-note">{t.tx(picked.recipe.note)}</p>}
        </>
      )}
      {!valid && (
        <p className="field-note warn" role="alert">
          {t.t('Enter the amount in grams as a number.', '请用数字填写克数。')}
        </p>
      )}
      {estimate && (
        <p className="nz-meal-facts" aria-live="polite">
          <span>{t.t('Estimate:', '估算:')}</span>
          {showEnergy && <span>{t.t(`about ${fmt(estimate.values.energy_kcal, t.lang)} kcal`, `约 ${fmt(estimate.values.energy_kcal, t.lang)} 千卡`)}</span>}
          <span>{t.t(`protein ${fmtAuto(estimate.values.protein_g, t.lang)} g`, `蛋白质 ${fmtAuto(estimate.values.protein_g, t.lang)} g`)}</span>
          <span>{t.t(`sodium ${fmt(estimate.values.sodium_mg, t.lang)} mg`, `钠 ${fmt(estimate.values.sodium_mg, t.lang)} mg`)}</span>
        </p>
      )}
      <div className="btn-row">
        <button type="submit" className="btn primary" disabled={!valid}>
          {t.t('Add to log', '加入记录')}
        </button>
        <button type="button" className="btn" onClick={onClose}>
          {t.t('Cancel', '取消')}
        </button>
      </div>
    </form>
  );
}

function MealSelect({ value, onChange }: { value: Meal; onChange: (meal: Meal) => void }) {
  const t = useT();
  return (
    <label className="nz-label">
      {t.t('Meal', '餐次')}
      <select value={value} onChange={(e) => onChange(e.target.value as Meal)}>
        {MEALS.map((m) => (
          <option key={m} value={m}>
            {t.tx(MEAL_LABELS[m])}
          </option>
        ))}
      </select>
    </label>
  );
}

// -------------------------------------------------------------------------------------------------------- entries

function EntryRow({ entry, profile, showEnergy, onPick }: { entry: LogEntry; profile: NourishProfile; showEnergy: boolean; onPick: (picked: Picked) => void }) {
  const t = useT();
  const food = entry.kind === 'food' ? getFood(entry.ref) : undefined;
  const recipe = entry.kind === 'recipe' ? getRecipe(entry.ref) : undefined;
  // a dish the food data does not have, logged from a photo as its ingredients
  const mix = entry.kind === 'mix' ? entryAmounts(entry) : null;
  const known = Boolean(food ?? recipe) || Boolean(mix?.length);
  const name = food ? localName(food.names, t.lang) : recipe ? localName(recipe.names, t.lang) : mix ? (entry.name ?? t.t('A dish', '一道菜')) : entry.ref;
  const totals = useMemo(() => {
    try {
      return known ? sumNutrients(entryAmounts(entry)) : null;
    } catch {
      return null;
    }
  }, [entry, known]);
  const mods = recipe && entry.modifications?.length ? entry.modifications.map((id) => recipe.modifications?.find((m) => m.id === id)).filter((m): m is NonNullable<typeof m> => Boolean(m)) : [];
  const amount = mix
    ? `${fmtAuto(mix.reduce((sum, i) => sum + i.grams, 0), t.lang)} g`
    : entry.kind === 'food'
      ? `${fmtAuto(entry.grams ?? 0, t.lang)} g`
      : (entry.scale ?? 1) === 1
        ? t.t('1 portion', '1 份')
        : t.t(`${entry.scale} × portion`, `${entry.scale} 份`);

  return (
    <li className="nz-entry">
      <div className="nz-entry-main">
        <div>
          <b>
            {name}
            {entry.via === 'photo' && <span className="nz-tag">{t.t('Photo', '照片')}</span>}
          </b>
          <small>
            {amount}
            {mods.length > 0 && ` · ${mods.map((m) => localName(m.label, t.lang)).join(t.lang === 'zh' ? '、' : ', ')}`}
            {totals && showEnergy && ` · ${t.t(`about ${fmt(totals.values.energy_kcal, t.lang)} kcal`, `约 ${fmt(totals.values.energy_kcal, t.lang)} 千卡`)}`}
            {totals && ` · ${t.t(`protein ${fmtAuto(totals.values.protein_g, t.lang)} g`, `蛋白质 ${fmtAuto(totals.values.protein_g, t.lang)} g`)}`}
            {!known && ` · ${t.t('no longer in the food database, so it is not counted', '已不在食物库中,因此未计入')}`}
          </small>
        </div>
        <button type="button" className="icon-btn danger" onClick={() => removeLogEntry(entry.id)} aria-label={t.t(`Remove ${name} from the log`, `从记录中删除${name}`)}>
          <IconTrash size={18} />
        </button>
      </div>
      {food && (
        <Disclosure summary={t.t('Similar foods', '相近的食物')}>
          <SimilarFoods food={food} profile={profile} onPick={onPick} />
        </Disclosure>
      )}
      {mix && mix.length > 0 && (
        <Disclosure summary={t.t('Estimated from its ingredients', '按配料估算')}>
          <p className="field-note">
            {mix
              .map((i) => {
                const f = getFood(i.food);
                return `${f ? localName(f.names, t.lang) : i.food} ${fmtAuto(i.grams, t.lang)} g`;
              })
              .join(t.lang === 'zh' ? '、' : ', ')}
          </p>
        </Disclosure>
      )}
    </li>
  );
}

/** Foods of the same group and preparation, most alike first. The engine never offers one that breaks the person's requirements. */
function SimilarFoods({ food, profile, onPick }: { food: Food; profile: NourishProfile; onPick: (picked: Picked) => void }) {
  const t = useT();
  const similar = useMemo(() => {
    try {
      const constraints = effectiveConstraints(profile);
      return substitutes(food.id, (candidate) => foodAllowed(candidate, constraints));
    } catch {
      return [];
    }
  }, [food.id, profile]);
  if (!similar.length) return <p className="field-note">{t.t('No similar food in the database fits your requirements.', '食物库里没有符合你要求的相近食物。')}</p>;
  return (
    <>
      <p className="field-note">{t.t('Alike in energy and main nutrients per 100 g, and compatible with your requirements. Choose one to log it.', '每 100 克的能量与主要营养素相近,且符合你的饮食要求。点选即可记录。')}</p>
      <div className="nz-chips">
        {similar.map((s) => (
          <button key={s.food.id} type="button" className="chip-btn" onClick={() => onPick({ kind: 'food', food: s.food })}>
            {localName(s.food.names, t.lang)} <small>{fmt(s.similarity * 100, t.lang)}%</small>
          </button>
        ))}
      </div>
    </>
  );
}
