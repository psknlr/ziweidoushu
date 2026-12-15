/**
 * Log a meal from a photo: take one (or choose one), have it read into dishes and foods of the FoodGraph, check
 * and correct what was read, then save it to the day's log. Every figure shown is the engine's, from the same food
 * data as anything logged by hand; the model only says what is on the plate and how much (lib/meal-photo.ts).
 * Calorie figures follow the person's screening as everywhere in Nourish: hidden when it says so.
 */
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ALLERGEN_LABELS,
  NUTRIENTS,
  NUTRIENT_IDS,
  checkFood,
  effectiveConstraints,
  getFood,
  getRecipe,
  localName,
  photoItemAmounts,
  photoItemEntry,
  sumNutrients,
  type AllergenId,
  type Meal,
  type NourishProfile,
  type NutrientId,
  type NutrientTotals,
  type PhotoItem,
  type PhotoReading,
} from '@ziwei/nutrition';
import { IconTrash } from '../Icons.js';
import { useDirect } from '../../lib/direct-model.js';
import { newPhotoTurn, photoBlocked, photoReader, readMealPhoto, shrinkPhoto, type PhotoReader } from '../../lib/meal-photo.js';
import { addLogEntry } from '../../lib/nourish-store.js';
import { useTaoAccount } from '../../lib/taochronos.js';
import { toast } from '../../lib/toast.js';
import { Disclosure, useT, type T } from './common.js';
import { MEAL_LABELS, dayLabel, fmt, fmtAuto, mealAt, violationText } from './labels.js';

const MEALS: readonly Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const PORTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4] as const;
const MIX_SCALES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
/** The figures shown for the whole meal, in this order. */
const FACTS: readonly NutrientId[] = ['energy_kcal', 'protein_g', 'carbohydrate_g', 'fat_g', 'fibre_g', 'sugars_g', 'sodium_mg'];

/** One item as the person corrects it: a food's grams as typed, a mix's amount as a share of what was read. */
interface Draft {
  key: string;
  item: PhotoItem;
  gramsText: string;
  mixScale: number;
}

type Stage =
  | { at: 'idle' }
  | { at: 'preparing' }
  | { at: 'reading'; photo: string; turn: string; remark: string }
  | { at: 'failed'; photo: string; turn: string; remark: string; message: string }
  | { at: 'read'; photo: string; turn: string; remark: string; reading: PhotoReading; reader: PhotoReader; drafts: Draft[] };

const gramsOf = (text: string): number => (/^\d+(?:[.,]\d+)?$/.test(text.trim()) ? Number(text.trim().replace(',', '.')) : Number.NaN);
const validGrams = (g: number) => Number.isFinite(g) && g > 0 && g <= 5000;

/** The item as it will be logged, with the person's corrections; null while a food's grams are not a number. */
function corrected(d: Draft): PhotoItem | null {
  if (d.item.kind === 'food') {
    const g = gramsOf(d.gramsText);
    return validGrams(g) ? { ...d.item, grams: Math.round(g) } : null;
  }
  if (d.item.kind === 'mix') return d.mixScale === 1 ? d.item : { ...d.item, items: d.item.items.map((i) => ({ food: i.food, grams: Math.max(1, Math.round(i.grams * d.mixScale)) })) };
  return d.item;
}

function totalsOf(items: readonly PhotoItem[]): NutrientTotals | null {
  const amounts = items.flatMap(photoItemAmounts);
  if (!amounts.length) return null;
  try {
    return sumNutrients(amounts);
  } catch {
    return null;
  }
}

const unitText = (unit: string) => (unit === 'ug' ? 'µg' : unit);

export function PhotoLog({ date, profile, showEnergy }: { date: string; profile: NourishProfile; showEnergy: boolean }) {
  const t = useT();
  const tao = useTaoAccount();
  const grant = useDirect();
  const blocked = useMemo(() => photoBlocked(), []);
  const [stage, setStage] = useState<Stage>({ at: 'idle' });
  const [remark, setRemark] = useState('');
  const [meal, setMeal] = useState<Meal>(() => mealAt(new Date()));
  const camera = useRef<HTMLInputElement>(null);
  const album = useRef<HTMLInputElement>(null);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  if (blocked === 'no_service') return null;
  const reader = photoReader(grant);
  const signedIn = tao.state === 'in';

  const read = async (photo: string, turn: string, said: string) => {
    running.current?.abort();
    const ctl = new AbortController();
    running.current = ctl;
    setStage({ at: 'reading', photo, turn, remark: said });
    try {
      const { reading, reader: by } = await readMealPhoto({ photo, remark: said, lang: t.lang, turn, signal: ctl.signal });
      if (ctl.signal.aborted) return;
      const drafts = reading.items.map((item, n) => ({ key: `${turn}-${n}`, item, gramsText: item.kind === 'food' ? String(item.grams) : '', mixScale: 1 }));
      setStage({ at: 'read', photo, turn, remark: said, reading, reader: by, drafts });
    } catch (error) {
      if (ctl.signal.aborted || (error as { name?: string })?.name === 'AbortError') return;
      setStage({ at: 'failed', photo, turn, remark: said, message: error instanceof Error ? error.message : String(error) });
    } finally {
      if (running.current === ctl) running.current = null;
    }
  };

  const chosen = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // the same photo may be chosen again
    if (!file) return;
    setStage({ at: 'preparing' });
    try {
      const photo = await shrinkPhoto(file, t.lang);
      await read(photo, newPhotoTurn(), remark);
    } catch (error) {
      setStage({ at: 'idle' });
      toast(error instanceof Error ? error.message : String(error), { tone: 'error' });
    }
  };

  const close = () => {
    running.current?.abort();
    running.current = null;
    setStage({ at: 'idle' });
    setRemark('');
  };

  if (blocked === 'package' || blocked === 'old_ios') {
    return (
      <p className="field-note nz-photo-off">
        {blocked === 'old_ios'
          ? t.t('Logging a meal from a photo needs version 0.9.3 of the app or later. Update the app to use it.', '拍照记录饮食需要 0.9.3 或更新版本的 App。更新 App 后即可使用。')
          : t.t('Logging a meal from a photo works in the online version: connect to the internet and open it again.', '拍照记录饮食需要在线版:连上网络后重新打开即可使用。')}
      </p>
    );
  }

  const busy = stage.at === 'preparing' || stage.at === 'reading';
  const counted = reader.by === 'tao';

  return (
    <div className="nz-photo">
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void chosen(e)} />
      <input ref={album} type="file" accept="image/*" hidden onChange={(e) => void chosen(e)} />
      {stage.at === 'idle' || stage.at === 'preparing' ? (
        <>
          <div className="nz-photo-actions">
            <button type="button" className="btn primary" disabled={!signedIn || busy} onClick={() => camera.current?.click()}>
              <IconCameraSmall /> {t.t('Take a photo', '拍照识别')}
            </button>
            <button type="button" className="btn" disabled={!signedIn || busy} onClick={() => album.current?.click()}>
              {t.t('Choose a photo', '从相册选')}
            </button>
          </div>
          {stage.at === 'preparing' && (
            <p className="field-note" role="status">
              <span className="spinner" aria-hidden="true" /> {t.t('Preparing the photo…', '正在处理照片…')}
            </p>
          )}
          {signedIn ? (
            <>
              <label className="nz-label nz-photo-remark">
                {t.t('Anything to add? (optional)', '补充说明(可不填)')}
                <input value={remark} onChange={(e) => setRemark(e.target.value)} maxLength={120} placeholder={t.t('e.g. I ate half of it; no sugar in the coffee', '例如:只吃了一半;咖啡没加糖')} />
              </label>
              <p className="field-note">
                {counted
                  ? t.t(`Photograph the meal from above. ${reader.label} reads what is on the plate; ZiXi works out calories and nutrients from its food data, for you to check before saving. Each photo counts as one of today's questions.`, `从上方拍下这一餐。${reader.label} 识别盘中的食物,紫析按食物库算出热量与营养,你核对后再保存。每张照片计 1 次今日提问。`)
                  : t.t(`Photograph the meal from above. ${reader.label} reads what is on the plate from your phone; ZiXi works out calories and nutrients from its food data, for you to check before saving. Not counted against today's questions.`, `从上方拍下这一餐。${reader.label} 从手机直接识别盘中的食物,紫析按食物库算出热量与营养,你核对后再保存。不计入今日提问次数。`)}
              </p>
            </>
          ) : (
            <p className="field-note">{t.t('Sign in to your TaoChronos account (You → Account) to log meals from photos.', '登录 TaoChronos 账户(「我」→ 账户)后,可以拍照记录饮食。')}</p>
          )}
        </>
      ) : (
        <section className="nz-add nz-photo-card" aria-label={t.t('Meal from a photo', '照片识别')} aria-busy={busy}>
          <div className="nz-photo-top">
            <img className="nz-photo-thumb" src={stage.photo} alt={t.t('The photo being read', '正在识别的照片')} />
            <div className="nz-photo-head">
              <h3>{t.t('Meal from a photo', '照片识别')}</h3>
              {stage.at === 'reading' && (
                <p className="field-note" role="status">
                  <span className="spinner" aria-hidden="true" /> {t.t(`${reader.label} is reading the photo… this can take half a minute.`, `${reader.label} 正在识别照片…可能需要半分钟。`)}
                </p>
              )}
              {stage.at === 'failed' && (
                <p className="field-note warn" role="alert">
                  {stage.message}
                </p>
              )}
              {stage.at === 'read' && <small className="nz-photo-by">{t.t(`Read by ${stage.reader.label}`, `由 ${stage.reader.label} 识别`)}</small>}
            </div>
          </div>
          {stage.at === 'read' && <Reading stage={stage} profile={profile} showEnergy={showEnergy} date={date} meal={meal} onMeal={setMeal} onDrafts={(drafts) => setStage({ ...stage, drafts })} onSaved={close} t={t} />}
          <div className="btn-row">
            {stage.at === 'reading' && (
              <button type="button" className="btn" onClick={close}>
                {t.t('Cancel', '取消')}
              </button>
            )}
            {stage.at === 'failed' && (
              <>
                <button type="button" className="btn primary" onClick={() => void read(stage.photo, stage.turn, stage.remark)}>
                  {t.t('Retry', '重试')}
                </button>
                <button type="button" className="btn" onClick={close}>
                  {t.t('Close', '关闭')}
                </button>
              </>
            )}
            {stage.at === 'read' && (
              <>
                <button type="button" className="btn ghost" onClick={() => void read(stage.photo, stage.turn, stage.remark)}>
                  {t.t('Read again', '重新识别')}
                </button>
                <button type="button" className="btn ghost" onClick={close}>
                  {t.t('Discard', '放弃')}
                </button>
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

function Reading({
  stage,
  profile,
  showEnergy,
  date,
  meal,
  onMeal,
  onDrafts,
  onSaved,
  t,
}: {
  stage: Extract<Stage, { at: 'read' }>;
  profile: NourishProfile;
  showEnergy: boolean;
  date: string;
  meal: Meal;
  onMeal: (meal: Meal) => void;
  onDrafts: (drafts: Draft[]) => void;
  onSaved: () => void;
  t: T;
}) {
  const { reading, drafts } = stage;
  const items = drafts.map(corrected);
  const ready = items.filter((i): i is PhotoItem => i !== null);
  const totals = useMemo(() => totalsOf(ready), [ready]);
  const constraints = useMemo(() => {
    try {
      return effectiveConstraints(profile);
    } catch {
      return null;
    }
  }, [profile]);

  const change = (key: string, next: Partial<Draft>) => onDrafts(drafts.map((d) => (d.key === key ? { ...d, ...next } : d)));
  const remove = (key: string) => onDrafts(drafts.filter((d) => d.key !== key));

  const save = () => {
    if (!ready.length || ready.length !== drafts.length) return;
    for (const item of ready) addLogEntry(photoItemEntry(item, date, meal));
    const where = `${t.tx(MEAL_LABELS[meal])} · ${dayLabel(date, t.lang)}`;
    toast(t.t(`${ready.length} ${ready.length === 1 ? 'item' : 'items'} saved to ${where}.`, `已把 ${ready.length} 项存入${where}。`), { tone: 'success' });
    onSaved();
  };

  if (!drafts.length) {
    return (
      <>
        <p className="nz-photo-none">
          {reading.food
            ? t.t('Nothing in this photo matched the food data. Try a clearer photo, or add the food by searching above.', '照片里的东西没能对应到食物库。换一张更清楚的照片,或用上面的搜索手动添加。')
            : t.t('No food or drink was found in this photo.', '这张照片里没有找到食物或饮品。')}
        </p>
        {reading.note && <p className="field-note">{reading.note}</p>}
      </>
    );
  }

  return (
    <>
      <ul className="nz-photo-items">
        {drafts.map((d, n) => (
          <PhotoRow key={d.key} draft={d} ready={items[n] ?? null} showEnergy={showEnergy} constraints={constraints} onChange={(next) => change(d.key, next)} onRemove={() => remove(d.key)} t={t} />
        ))}
      </ul>
      {reading.dropped > 0 && (
        <p className="field-note">
          {t.t(`${reading.dropped} more ${reading.dropped === 1 ? 'thing' : 'things'} in the photo could not be matched to the food data. Add ${reading.dropped === 1 ? 'it' : 'them'} by searching above if you ate ${reading.dropped === 1 ? 'it' : 'them'}.`, `照片里还有 ${reading.dropped} 样东西没能对应到食物库;如果吃了,请用上面的搜索手动添加。`)}
        </p>
      )}
      {reading.note && <p className="field-note">{reading.note}</p>}
      {totals && <MealFacts totals={totals} showEnergy={showEnergy} t={t} />}
      <p className="field-note">
        {t.t(
          'An estimate from the photo: portions, and oil, sugar and sauce you cannot see, may differ. Check the items and amounts before saving. Wrong item? Remove it and add the right one by searching above. The photo itself is not kept.',
          '这是根据照片的估算:份量,以及看不见的油、糖和酱料,都可能有出入。保存前请核对每一项和份量。认错了?删掉这一项,再用上面的搜索添加正确的。照片本身不会保存。',
        )}
      </p>
      <div className="nz-form-grid">
        <label className="nz-label">
          {t.t('Meal', '餐次')}
          <select value={meal} onChange={(e) => onMeal(e.target.value as Meal)}>
            {MEALS.map((m) => (
              <option key={m} value={m}>
                {t.tx(MEAL_LABELS[m])}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn primary" disabled={!ready.length || ready.length !== drafts.length} onClick={save}>
          {t.t(`Save to ${dayLabel(date, t.lang)}`, `存入 ${dayLabel(date, t.lang)} 的记录`)}
        </button>
      </div>
    </>
  );
}

function PhotoRow({
  draft,
  ready,
  showEnergy,
  constraints,
  onChange,
  onRemove,
  t,
}: {
  draft: Draft;
  ready: PhotoItem | null;
  showEnergy: boolean;
  constraints: ReturnType<typeof effectiveConstraints> | null;
  onChange: (next: Partial<Draft>) => void;
  onRemove: () => void;
  t: T;
}) {
  const { item } = draft;
  const totals = useMemo(() => (ready ? totalsOf([ready]) : null), [ready]);
  const listed = item.kind === 'recipe' ? getRecipe(item.ref) : item.kind === 'food' ? getFood(item.ref) : undefined;
  const source =
    item.kind === 'mix'
      ? t.t('Not in the food data; estimated from its ingredients: ', '食物库里没有这道菜,按配料估算:') +
        item.items
          .map((i) => {
            const food = getFood(i.food);
            return `${food ? localName(food.names, t.lang) : i.food} ${fmtAuto(Math.round(i.grams * draft.mixScale), t.lang)} g`;
          })
          .join(t.lang === 'zh' ? '、' : ', ')
      : listed
        ? t.t('Food data: ', '食物库:') + localName(listed.names, t.lang)
        : '';
  // what of it breaks the person's requirements (allergens, diet, what they excluded)
  const conflicts = useMemo(() => {
    if (!constraints || !ready) return [];
    const out: string[] = [];
    for (const amount of photoItemAmounts(ready)) {
      const food = getFood(amount.food);
      if (!food) continue;
      for (const v of checkFood(food, constraints)) {
        const text = violationText(v, localName(food.names, t.lang), (id) => (id in ALLERGEN_LABELS ? t.tx(ALLERGEN_LABELS[id as AllergenId]) : id), t.lang);
        if (!out.includes(text)) out.push(text);
      }
    }
    return out;
  }, [constraints, ready, t.lang]);
  const gramsBad = item.kind === 'food' && !validGrams(gramsOf(draft.gramsText));
  const portions = item.kind === 'recipe' && !PORTIONS.includes(item.scale as (typeof PORTIONS)[number]) ? [...PORTIONS, item.scale].sort((a, b) => a - b) : PORTIONS;

  return (
    <li className="nz-photo-item">
      <div className="nz-entry-main">
        <div>
          <b>
            {item.name}
            {item.confidence === 'low' && <span className="nz-tag ask">{t.t('Not sure', '不太确定')}</span>}
          </b>
          {source && <small>{source}</small>}
        </div>
        <button type="button" className="icon-btn danger" onClick={onRemove} aria-label={t.t(`Remove ${item.name}`, `删除${item.name}`)}>
          <IconTrash size={18} />
        </button>
      </div>
      <div className="nz-photo-amount">
        {item.kind === 'recipe' && (
          <label className="nz-label">
            {t.t('Portion', '份量')}
            <select value={item.scale} onChange={(e) => onChange({ item: { ...item, scale: Number(e.target.value) } })}>
              {portions.map((p) => (
                <option key={p} value={p}>
                  {p === 1 ? t.t('1 portion', '1 份') : t.t(`${p} × portion`, `${p} 份`)}
                </option>
              ))}
            </select>
          </label>
        )}
        {item.kind === 'food' && (
          <label className="nz-label">
            {t.t('Amount (grams)', '份量(克)')}
            <input inputMode="decimal" value={draft.gramsText} onChange={(e) => onChange({ gramsText: e.target.value })} maxLength={7} aria-invalid={gramsBad} />
          </label>
        )}
        {item.kind === 'mix' && (
          <label className="nz-label">
            {t.t('Amount', '份量')}
            <select value={draft.mixScale} onChange={(e) => onChange({ mixScale: Number(e.target.value) })}>
              {MIX_SCALES.map((s) => (
                <option key={s} value={s}>
                  {s === 1 ? t.t('As read from the photo', '按照片识别的量') : t.t(`${s} × that`, `识别量的 ${s} 倍`)}
                </option>
              ))}
            </select>
          </label>
        )}
        {totals && (
          <p className="nz-meal-facts" aria-live="polite">
            {showEnergy && <span>{t.t(`about ${fmt(totals.values.energy_kcal, t.lang)} kcal`, `约 ${fmt(totals.values.energy_kcal, t.lang)} 千卡`)}</span>}
            <span>{t.t(`protein ${fmtAuto(totals.values.protein_g, t.lang)} g`, `蛋白质 ${fmtAuto(totals.values.protein_g, t.lang)} g`)}</span>
            <span>{t.t(`carbs ${fmtAuto(totals.values.carbohydrate_g, t.lang)} g`, `碳水 ${fmtAuto(totals.values.carbohydrate_g, t.lang)} g`)}</span>
            <span>{t.t(`fat ${fmtAuto(totals.values.fat_g, t.lang)} g`, `脂肪 ${fmtAuto(totals.values.fat_g, t.lang)} g`)}</span>
          </p>
        )}
      </div>
      {gramsBad && (
        <p className="field-note warn" role="alert">
          {t.t('Enter the amount in grams as a number (up to 5000).', '请用数字填写克数(最多 5000)。')}
        </p>
      )}
      {conflicts.length > 0 && (
        <p className="field-note warn nz-photo-conflict">
          {t.t('Check your requirements: ', '注意你的饮食要求:')}
          {conflicts.join(t.lang === 'zh' ? ';' : '; ')}
        </p>
      )}
    </li>
  );
}

function MealFacts({ totals, showEnergy, t }: { totals: NutrientTotals; showEnergy: boolean; t: T }) {
  const shown = FACTS.filter((n) => showEnergy || n !== 'energy_kcal');
  const value = (n: NutrientId) => {
    const partial = totals.coverage[n] < 0.95;
    return `${partial ? '≥ ' : ''}${n === 'energy_kcal' || n === 'sodium_mg' ? fmt(totals.values[n], t.lang) : fmtAuto(totals.values[n], t.lang)} ${unitText(NUTRIENTS[n].unit)}`;
  };
  const rest = NUTRIENT_IDS.filter((n) => !FACTS.includes(n));
  return (
    <div className="nz-photo-total">
      <h4>{t.t('This meal', '这一餐合计')}</h4>
      <dl className="nz-photo-facts">
        {shown.map((n) => (
          <div key={n}>
            <dt>{t.tx(NUTRIENTS[n].names)}</dt>
            <dd>{value(n)}</dd>
          </div>
        ))}
      </dl>
      <Disclosure summary={t.t('All nutrients', '全部营养素')}>
        <dl className="nz-photo-facts all">
          {rest.map((n) => (
            <div key={n}>
              <dt>{t.tx(NUTRIENTS[n].names)}</dt>
              <dd>{totals.coverage[n] === 0 ? t.t('no data', '无数据') : value(n)}</dd>
            </div>
          ))}
        </dl>
        <p className="field-note">{t.t('“≥” marks a total the food data only partly covers: unknown is not zero.', '「≥」表示食物数据只覆盖了其中一部分:未知不等于零,实际可能更高。')}</p>
      </Disclosure>
    </div>
  );
}

function IconCameraSmall() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1z" />
      <circle cx="12" cy="13.5" r="3.5" />
    </svg>
  );
}
