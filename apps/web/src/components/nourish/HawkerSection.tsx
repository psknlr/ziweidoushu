/**
 * ZiXi Hawker (Singapore pack): what a dish or a drink order roughly contains, and which small request at the
 * stall changes it most. Everything is a standard-recipe estimate from the engine. Compatibility with the
 * person's requirements is the engine's check: a dish that fails it stays in the list, marked, with the reason.
 * Halal is one of the engine's three ingredient-level states and is never presented as certification.
 */
import { useMemo, useState } from 'react';
import {
  ALLERGEN_LABELS,
  type AllergenId,
  type DietConstraints,
  type DrinkOrder,
  NUTRI_GRADE_MEANING,
  NUTRI_GRADE_SOURCE,
  type Notice,
  type NourishProfile,
  type OrderingTip,
  PACKS,
  type Recipe,
  type RecipeCheck,
  checkRecipe,
  drinkGradeEstimate,
  effectiveConstraints,
  getFood,
  getRecipe,
  hawkerDishes,
  hawkerDrinks,
  localName,
  orderingTips,
  parseDrinkOrder,
  recipeNutrients,
} from '@ziwei/nutrition';
import { addLogEntry, type Guidance } from '../../lib/nourish-store.js';
import { toast } from '../../lib/toast.js';
import { NoticeBox, Remark, SourceLink, useT, type T } from './common.js';
import { HALAL_LABELS, fmt, fmtAuto, mealAt, violationText } from './labels.js';

interface Props {
  profile: NourishProfile;
  guidance: Guidance;
  today: string;
  /** the allergy and diet question has been answered, so "no conflict" means something */
  requirementsKnown: boolean;
  onSetup: () => void;
}

const EXAMPLES = ['kopi o kosong', 'teh c siew dai peng', 'kopi gao', 'teh o'];
const NO_MODS: readonly string[] = [];

const hasRequirements = (c: DietConstraints) => c.allergens.length > 0 || c.pattern !== 'omnivore' || c.halal || c.avoidPork || c.avoidBeef || c.avoidAlcohol || c.excludedFoods.length > 0;

export function HawkerSection({ profile, guidance, today, requirementsKnown, onSetup }: Props) {
  const t = useT();
  // what the person entered, plus what their life stage adds (no alcohol in pregnancy and while breastfeeding)
  const constraints = useMemo(() => effectiveConstraints(profile), [profile]);
  const showEnergy = guidance.showEnergy;
  const dishes = useMemo(() => hawkerDishes().map((recipe) => ({ recipe, check: safeCheck(recipe, constraints) })), [constraints]);
  const drinks = useMemo(() => hawkerDrinks().map((recipe) => ({ recipe, check: safeCheck(recipe, constraints) })), [constraints]);
  // the engine attaches the same cross-contact caution to every stall dish and drink when the person has allergens
  const crossContact = [...dishes, ...drinks].flatMap((d) => d.check?.cautions ?? []).find((c) => c.code === 'allergen_cross_contact') ?? null;
  const marked = requirementsKnown && hasRequirements(constraints);
  const grades = PACKS[profile.residence].features.beverageGrades;

  const logIt = (recipe: Recipe, modifications: readonly string[]) => {
    addLogEntry({ date: today, meal: recipe.kind === 'drink' ? 'snack' : mealAt(new Date()), kind: 'recipe', ref: recipe.id, scale: 1, ...(modifications.length ? { modifications: [...modifications] } : {}) });
    toast(t.t(`${localName(recipe.names, 'en')} added to today's log.`, `已把${localName(recipe.names, 'zh')}加入今天的记录。`), { tone: 'success' });
  };

  return (
    <>
      <section className="panel" aria-labelledby="nz-hawker-title">
        <h2 id="nz-hawker-title">{t.t('Hawker dishes', '小贩中心菜品')}</h2>
        <p className="settings-text">
          {t.t(
            'Estimates for one typical serving, built from a standard recipe and USDA ingredient values. They are not official figures: stalls differ, and a real plate can be a fifth more or less.',
            '以下是一份常见份量的估算,按标准做法和 USDA 食材数据推算。它们不是官方数值:各摊位做法不同,实际的一盘可能多两成或少两成。',
          )}
        </p>
        {!requirementsKnown && (
          <Remark>
            <p>{t.t('Tell ZiXi about allergies and diet requirements first, and each dish here will be checked against them.', '先告诉紫析你的过敏与饮食要求,这里的每道菜就会逐一核对。')}</p>
            <button type="button" className="chip-btn accent" onClick={onSetup}>
              {t.t('Answer now', '现在回答')}
            </button>
          </Remark>
        )}
        {crossContact && <NoticeBox notice={crossContact} />}
        {!showEnergy && guidance.eligibility && <p className="field-note">{t.t('Calorie figures are switched off for you, so dishes are shown by sodium and saturated fat.', '已为你关闭热量数字,因此菜品只显示钠与饱和脂肪。')}</p>}
        <ul className="nz-dishes">
          {dishes.map(({ recipe, check }) => (
            <Dish key={recipe.id} recipe={recipe} check={check} marked={marked} showEnergy={showEnergy} onLog={logIt} />
          ))}
        </ul>
      </section>

      <OrderReader constraints={constraints} showEnergy={showEnergy} marked={marked} grades={grades} onLog={logIt} />

      <section className="panel" aria-labelledby="nz-drinks-title">
        <h2 id="nz-drinks-title">{t.t('Kopi and teh', '咖啡与茶')}</h2>
        {crossContact && <NoticeBox notice={crossContact} />}
        <ul className="nz-dishes">
          {drinks.map(({ recipe, check }) => (
            <Dish key={recipe.id} recipe={recipe} check={check} marked={marked} showEnergy={showEnergy} onLog={logIt} drink grades={grades} />
          ))}
        </ul>
      </section>
    </>
  );
}

function safeCheck(recipe: Recipe, constraints: DietConstraints, modifications: readonly string[] = []): RecipeCheck | null {
  try {
    return checkRecipe(recipe, constraints, modifications);
  } catch {
    return null;
  }
}

// --------------------------------------------------------------------------------------------------- compatibility

/** The engine's verdict on a dish for this person: what breaks a requirement, the halal state, and its cautions. */
function Compatibility({ check, marked, skipCrossContact }: { check: RecipeCheck | null; marked: boolean; skipCrossContact?: boolean }) {
  const t = useT();
  if (!check) return <p className="field-note">{t.t('This dish could not be checked against your requirements.', '这道菜暂时无法对照你的要求核对。')}</p>;
  const reasons = uniqueReasons(check, t);
  const cautions = check.cautions.filter((c) => !(skipCrossContact && c.code === 'allergen_cross_contact'));
  return (
    <div className="nz-compat">
      {!check.ok && (
        <Remark tone="violation">
          <p>
            <b>{t.t('Not compatible with your requirements', '不符合你的饮食要求')}</b>
          </p>
          <ul>
            {reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </Remark>
      )}
      {check.ok && marked && <p className="nz-compat-ok">{t.t('No conflict with your requirements among the listed ingredients.', '所列食材与你的饮食要求没有冲突。')}</p>}
      {check.halal && (
        <p className={`nz-halal ${check.halal}`}>
          <b>{t.tx(HALAL_LABELS[check.halal])}</b>
          {check.halal === 'not_compatible' && <span> {t.t('The recipe as entered contains pork or alcohol.', '按录入的做法,这道菜含猪肉或酒精。')}</span>}
        </p>
      )}
      {cautions.map((c: Notice) => (
        <NoticeBox key={c.code} notice={c} />
      ))}
    </div>
  );
}

function uniqueReasons(check: RecipeCheck, t: T): string[] {
  const out: string[] = [];
  for (const v of check.violations) {
    const food = getFood(v.food);
    const name = food ? localName(food.names, t.lang) : v.food;
    const text = violationText(v, name, (id) => (id in ALLERGEN_LABELS ? t.tx(ALLERGEN_LABELS[id as AllergenId]) : id), t.lang);
    if (!out.includes(text)) out.push(text);
  }
  return out;
}

function StatusTag({ check, marked }: { check: RecipeCheck | null; marked: boolean }) {
  const t = useT();
  if (!check) return null;
  if (!check.ok) return <span className="nz-tag no">{t.t('Not compatible', '不相容')}</span>;
  if (check.halal === 'needs_certified_source') return <span className="nz-tag ask">{t.t('Check the source', '需确认来源')}</span>;
  if (marked) return <span className="nz-tag ok">{t.t('No listed conflict', '所列食材无冲突')}</span>;
  return null;
}

// ------------------------------------------------------------------------------------------------------------ dish

function tipEffect(tip: OrderingTip, showEnergy: boolean, t: T): string {
  const d = tip.delta;
  const parts: { value: number; text: string }[] = [];
  if (showEnergy && d.energy_kcal !== 0) parts.push({ value: d.energy_kcal, text: t.t(`${fmt(Math.abs(d.energy_kcal), t.lang)} kcal`, `${fmt(Math.abs(d.energy_kcal), t.lang)} 千卡`) });
  if (d.sodium_mg !== 0) parts.push({ value: d.sodium_mg, text: t.t(`${fmt(Math.abs(d.sodium_mg), t.lang)} mg sodium`, `${fmt(Math.abs(d.sodium_mg), t.lang)} mg 钠`) });
  if (d.sat_fat_g !== 0) parts.push({ value: d.sat_fat_g, text: t.t(`${fmtAuto(Math.abs(d.sat_fat_g), t.lang)} g saturated fat`, `${fmtAuto(Math.abs(d.sat_fat_g), t.lang)} g 饱和脂肪`) });
  if (d.added_sugars_g !== 0) parts.push({ value: d.added_sugars_g, text: t.t(`${fmtAuto(Math.abs(d.added_sugars_g), t.lang)} g added sugars`, `${fmtAuto(Math.abs(d.added_sugars_g), t.lang)} g 添加糖`) });
  if (d.fibre_g > 0) parts.push({ value: d.fibre_g, text: t.t(`${fmtAuto(d.fibre_g, t.lang)} g fibre`, `${fmtAuto(d.fibre_g, t.lang)} g 膳食纤维`) });
  const join = (list: typeof parts) => list.map((p) => p.text).join(t.lang === 'zh' ? '、' : ', ');
  const saves = parts.filter((p) => p.value < 0);
  const adds = parts.filter((p) => p.value > 0);
  const out: string[] = [];
  if (saves.length) out.push(t.t(`saves about ${join(saves)}`, `大约减少 ${join(saves)}`));
  if (adds.length) out.push(t.t(`adds about ${join(adds)}`, `大约增加 ${join(adds)}`));
  return out.length ? out.join(t.lang === 'zh' ? ';' : '; ') : t.t('little change in these figures', '这几项变化很小');
}

function Facts({ recipe, modifications = NO_MODS, showEnergy, drink }: { recipe: Recipe; modifications?: readonly string[]; showEnergy: boolean; drink?: boolean }) {
  const t = useT();
  const totals = useMemo(() => {
    try {
      return recipeNutrients(recipe, modifications);
    } catch {
      return null;
    }
  }, [recipe, modifications]);
  if (!totals) return null;
  const v = totals.values;
  return (
    <p className="nz-meal-facts">
      {showEnergy && <span>{t.t(`about ${fmt(v.energy_kcal, t.lang)} kcal`, `约 ${fmt(v.energy_kcal, t.lang)} 千卡`)}</span>}
      {drink ? <span>{t.t(`sugars ${fmtAuto(v.sugars_g, t.lang)} g`, `糖 ${fmtAuto(v.sugars_g, t.lang)} g`)}</span> : <span>{t.t(`sodium ${fmt(v.sodium_mg, t.lang)} mg`, `钠 ${fmt(v.sodium_mg, t.lang)} mg`)}</span>}
      <span>{t.t(`saturated fat ${fmtAuto(v.sat_fat_g, t.lang)} g`, `饱和脂肪 ${fmtAuto(v.sat_fat_g, t.lang)} g`)}</span>
      {!drink && <span>{t.t(`protein ${fmt(v.protein_g, t.lang)} g`, `蛋白质 ${fmt(v.protein_g, t.lang)} g`)}</span>}
    </p>
  );
}

function Dish({ recipe, check, marked, showEnergy, onLog, drink, grades }: { recipe: Recipe; check: RecipeCheck | null; marked: boolean; showEnergy: boolean; onLog: (recipe: Recipe, modifications: readonly string[]) => void; drink?: boolean; grades?: boolean }) {
  const t = useT();
  const tips = useMemo(() => {
    try {
      return orderingTips(recipe);
    } catch {
      return [];
    }
  }, [recipe]);
  const name = localName(recipe.names, t.lang);
  const other = t.lang === 'zh' ? recipe.names.en : recipe.names.zh;
  const glance = useMemo(() => {
    try {
      const v = recipeNutrients(recipe).values;
      const second = drink ? t.t(`sugars ${fmtAuto(v.sugars_g, t.lang)} g`, `糖 ${fmtAuto(v.sugars_g, t.lang)} g`) : t.t(`sodium ${fmt(v.sodium_mg, t.lang)} mg`, `钠 ${fmt(v.sodium_mg, t.lang)} mg`);
      return showEnergy ? `${t.t(`about ${fmt(v.energy_kcal, t.lang)} kcal`, `约 ${fmt(v.energy_kcal, t.lang)} 千卡`)} · ${second}` : second;
    } catch {
      return '';
    }
  }, [recipe, drink, showEnergy, t]);
  return (
    <li className={check && !check.ok ? 'nz-dish excluded' : 'nz-dish'}>
      <details className="nz-details">
        <summary>
          <span className="nz-dish-name">
            <b>{name}</b>
            {glance && <small>{glance}</small>}
          </span>
          <StatusTag check={check} marked={marked} />
        </summary>
        <div className="nz-details-body">
          {other && other !== name && <p className="nz-dish-other">{other}</p>}
          <Facts recipe={recipe} showEnergy={showEnergy} drink={drink} />
          {drink && grades && <Grade recipe={recipe} modifications={NO_MODS} compact />}
          <Compatibility check={check} marked={marked} />
          {tips.length > 0 && (
            <>
              <h4>{t.t('At the stall', '点餐时')}</h4>
              <ul className="nz-tips">
                {tips.map((tip) => (
                  <li key={tip.modification}>
                    <b>
                      {t.t('Ask for: ', '可以说:')}
                      {localName(tip.label, t.lang).toLowerCase()}
                    </b>
                    <span aria-hidden="true"> → </span>
                    <span>{tipEffect(tip, showEnergy, t)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {recipe.note && <p className="field-note">{t.tx(recipe.note)}</p>}
          <button type="button" className="chip-btn" onClick={() => onLog(recipe, [])}>
            {t.t('Log this as served', '按常规做法记录')}
          </button>
        </div>
      </details>
    </li>
  );
}

// ----------------------------------------------------------------------------------------------------- nutri-grade

function Grade({ recipe, modifications, compact }: { recipe: Recipe; modifications: readonly string[]; compact?: boolean }) {
  const t = useT();
  const grade = useMemo(() => {
    try {
      return drinkGradeEstimate(recipe, modifications);
    } catch {
      return null;
    }
  }, [recipe, modifications]);
  if (!grade) return null;
  return (
    <div className={compact ? 'nz-grade compact' : 'nz-grade'}>
      <span className={`nz-grade-letter g${grade.grade}`} aria-hidden="true">
        {grade.grade}
      </span>
      <div>
        <p className="nz-grade-title">
          {t.t(`Estimated Nutri-Grade ${grade.grade}, not the official mark`, `估算的 Nutri-Grade 等级 ${grade.grade},并非官方标识`)}
        </p>
        <p className="nz-grade-figures">
          {t.t(`Per 100 ml: sugar ${fmt(grade.sugarGPer100ml, t.lang, 1)} g (grade ${grade.sugarGrade}), saturated fat ${fmt(grade.satFatGPer100ml, t.lang, 1)} g (grade ${grade.satFatGrade}).`, `每 100 毫升:糖 ${fmt(grade.sugarGPer100ml, t.lang, 1)} g(${grade.sugarGrade} 级),饱和脂肪 ${fmt(grade.satFatGPer100ml, t.lang, 1)} g(${grade.satFatGrade} 级)。`)}
        </p>
        {!compact && <p className="nz-grade-figures">{t.tx(NUTRI_GRADE_MEANING[grade.grade])}</p>}
        <p className="field-note">
          {t.tx(grade.caveat)} {!compact && <SourceLink href={NUTRI_GRADE_SOURCE.url}>{NUTRI_GRADE_SOURCE.title}</SourceLink>}
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------- order reader

/** What the person said that the estimate could not take into account. */
function unreflected(order: DrinkOrder, t: T): string[] {
  const out: string[] = [];
  if (order.sugar === 'none' && !order.modifications.includes('kosong')) out.push(t.t('no sugar', '不加糖'));
  if (order.sugar === 'less' && !order.modifications.includes('siew-dai')) out.push(t.t('less sweet', '少甜'));
  if (order.sugar === 'more') out.push(t.t('extra sweet', '加甜'));
  if (order.strength === 'strong' && !order.modifications.includes('gao')) out.push(t.t('strong', '浓'));
  if (order.strength === 'weak') out.push(t.t('weak', '淡'));
  return out;
}

function OrderReader({ constraints, showEnergy, marked, grades, onLog }: { constraints: DietConstraints; showEnergy: boolean; marked: boolean; grades: boolean; onLog: (recipe: Recipe, modifications: readonly string[]) => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const typed = text.trim();
  const order = useMemo(() => (typed ? parseDrinkOrder(typed) : null), [typed]);
  const recipe = order ? getRecipe(order.recipeId) : undefined;
  const modifications = useMemo(() => order?.modifications ?? [], [order]);
  const check = recipe ? safeCheck(recipe, constraints, modifications) : null;
  const missed = order ? unreflected(order, t) : [];

  return (
    <section className="panel" aria-labelledby="nz-order-title">
      <h2 id="nz-order-title">{t.t('Read my drink order', '读懂我的饮品点单')}</h2>
      <label className="nz-label">
        {t.t('Type it the way you would say it at the stall', '照你在摊位上说的那样输入')}
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="kopi o kosong" autoComplete="off" autoCapitalize="none" spellCheck={false} />
      </label>
      <div className="nz-chips" role="group" aria-label={t.t('Examples', '示例')}>
        {EXAMPLES.map((example) => (
          <button key={example} type="button" className="chip-btn" onClick={() => setText(example)}>
            {example}
          </button>
        ))}
      </div>
      <div className="nz-order" aria-live="polite">
        {typed && !order && <p className="field-note">{t.t('ZiXi reads orders that begin with kopi or teh (coffee or tea).', '紫析能读懂以 kopi 或 teh(咖啡或茶)开头的点单。')}</p>}
        {order && (
          <>
            <p className="nz-order-meaning">{t.tx(order.meaning)}</p>
            {order.unknown.length > 0 && <p className="field-note warn">{t.t(`Not understood: ${order.unknown.join(', ')}`, `没有读懂:${order.unknown.join('、')}`)}</p>}
            {recipe ? (
              <>
                <Facts recipe={recipe} modifications={modifications} showEnergy={showEnergy} drink />
                {missed.length > 0 && <p className="field-note warn">{t.t(`The estimate is for the standard recipe and does not reflect: ${missed.join(', ')}.`, `估算按标准配方计算,没有反映:${missed.join('、')}。`)}</p>}
                {grades && <Grade recipe={recipe} modifications={modifications} />}
                <Compatibility check={check} marked={marked} />
                <button type="button" className="chip-btn accent" onClick={() => onLog(recipe, modifications)}>
                  {t.t('Log this drink', '记录这杯饮品')}
                </button>
              </>
            ) : (
              <p className="field-note">{t.t('There is no estimate for this drink yet.', '这种饮品暂时没有估算。')}</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
