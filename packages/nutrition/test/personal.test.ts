import { isDeepStrictEqual } from 'node:util';
import { describe, expect, test } from 'vitest';
import {
  BASIS_LABELS,
  COMPENDIUM,
  CONSTITUTIONS,
  CONSTITUTION_DISCLAIMER,
  CONSTITUTION_IDS,
  ELEMENT_COLOURS,
  FLUID_CAVEAT,
  FOODS,
  FOOD_MEDICINE_CATALOGUE,
  HOT_WEATHER_ADVICE,
  KCAL_PER_KG,
  LENS_LABELS,
  LENS_WEIGHTS,
  MOVEMENT_GUIDELINES,
  MOVE_ACTIVITIES,
  MOVE_LEVELS,
  NO_CONSTRAINTS,
  PACE_LABELS,
  PACK_IDS,
  PERSONAL_WEIGHTS,
  PLAN_PRINCIPLE,
  QUALITY_LABELS,
  SAFETY_POLICY,
  SECONDARY_SHARE,
  SELF_CHECK,
  SELF_CHECK_SCALE,
  SELF_CHECK_THRESHOLD,
  TEAS,
  TEA_NOTES,
  TRADITIONAL,
  TRADITION_FOODS,
  TRADITION_TABLE_IDS,
  WEATHER_PRESETS,
  WEIGHTS,
  WEIGHT_GOAL_POLICY,
  WEIGHT_SOURCES,
  activityKcal,
  buildNutritionContext,
  buildPersonalContext,
  buildPersonalPlan,
  checkWeightGoal,
  computeTargets,
  effectiveConstraints,
  emptyProfile,
  foodAllowed,
  foodTraits,
  getFood,
  getMoveActivity,
  getRecipe,
  getTea,
  getWeatherPreset,
  healthyFloorKg,
  intensityOf,
  mealRationale,
  nourishRules,
  parseOpenMeteo,
  planDay,
  planMovement,
  planWeight,
  readWeather,
  requireFood,
  reviewDay,
  scoreSelfCheck,
  screenEligibility,
  storeDay,
  suggestTeas,
  teaAllowed,
  toMealPrefs,
  toTargetInput,
  traditionFit,
  validateBody,
  weightsFor,
  wellnessEligibility,
  type ChosenConstitution,
  type ConditionId,
  type ConstitutionId,
  type Element5,
  type LensId,
  type MoveActivity,
  type MoveContext,
  type MovementPlan,
  type NourishProfile,
  type Objective,
  type PackId,
  type PersonalPlan,
  type PlanOk,
  type PlanRequest,
  type Reason,
  type ReasonBasis,
  type SignElement,
  type SymbolicInput,
  type TeaContext,
  type Weather,
  type WeightEntry,
  type WeightGoal,
  type WeightPlan,
  type WellnessPerson,
} from '../src/index.js';

// ------------------------------------------------------------------------------------------------ fixtures

/** A northern winter day (小雪, Minor Snow) and a summer one (小暑, Minor Heat). */
const WINTER = new Date('2026-12-06T10:00:00');
const SUMMER = new Date('2026-07-20T10:00:00');
const TODAY = { today: '2026-12-06' };
const CJK = /[一-鿿]/;

const person = (pack: PackId, patch: Partial<NourishProfile> = {}): NourishProfile => ({
  ...emptyProfile(pack, WINTER),
  sex: 'female',
  birthYear: 1990,
  heightCm: 165,
  weightKg: 70,
  activity: 'low_active',
  screeningAnswered: true,
  goal: 'maintain',
  ...patch,
});

/** The engine's targets for a profile: the only place a calorie or nutrient figure comes from. */
const targetsOf = (p: NourishProfile, now = WINTER) => {
  const input = toTargetInput(p, now);
  return input ? computeTargets(input, TODAY) : null;
};

const must = <T>(value: T | null | undefined, what = 'value'): T => {
  if (value === null || value === undefined) throw new Error(`expected ${what}`);
  return value;
};

const lazy = <T>(make: () => T): (() => T) => {
  let made: { value: T } | null = null;
  return () => (made ??= { value: make() }).value;
};

const preset = (id: string): Weather => must(getWeatherPreset(id), `the weather preset ${id}`).weather;
const reading = (id: string) => readWeather(preset(id));

interface LensSetting {
  constitution?: ChosenConstitution | null;
  weather?: Weather | null;
  symbolic?: SymbolicInput;
  off?: readonly LensId[];
}

const personal = (profile: NourishProfile, setting: LensSetting = {}, now = WINTER): PersonalPlan =>
  buildPersonalPlan({ now, profile, targets: targetsOf(profile, now), constitution: setting.constitution ?? null, weather: setting.weather ?? null, symbolic: setting.symbolic ?? {}, off: setting.off ?? [], weightGoal: profile.weightGoal ?? null });

const only = (primary: ConstitutionId): ChosenConstitution => ({ primary, secondary: [] });
const TAROT = { card: { en: 'The Star', zh: '星星' }, theme: { en: 'Hope after a hard stretch.', zh: '历经艰难之后的希望。' } };
const sign = (element: SignElement) => ({ name: { en: { fire: 'Aries', earth: 'Taurus', air: 'Gemini', water: 'Cancer' }[element], zh: { fire: '白羊座', earth: '金牛座', air: '双子座', water: '巨蟹座' }[element] }, element });
const bureau = (element: Element5) => ({ bureau: element, name: { en: `${ELEMENT_COLOURS[element].en} bureau`, zh: `${ELEMENT_COLOURS[element].zh}局` } });
const ELEMENTS: readonly Element5[] = ['wood', 'fire', 'earth', 'metal', 'water'];
const SIGN_ELEMENTS: readonly SignElement[] = ['fire', 'earth', 'air', 'water'];
const LENS_IDS = Object.keys(LENS_LABELS) as LensId[];
const BASES = Object.keys(BASIS_LABELS) as ReasonBasis[];

/** Every reason a personal plan shows, wherever it sits. */
const reasonsOf = (plan: PersonalPlan): Reason[] => [
  ...plan.favour.flatMap((f) => f.reasons),
  ...plan.goEasy.flatMap((f) => f.reasons),
  ...plan.dayNotes,
  ...plan.teas.flatMap((t) => t.reasons),
  ...plan.movement.suggestions.flatMap((s) => s.reasons),
  ...plan.movement.adaptations,
  ...(plan.weight?.adjustments ?? []),
  ...(plan.weight?.suggestions ?? []),
];

/** What is wrong with a reason, if anything: its label, its two languages, and its citation. */
const reasonProblems = (r: Reason): string[] => {
  const out: string[] = [];
  if (!BASES.includes(r.basis)) out.push(`unknown basis ${String(r.basis)}`);
  if (!LENS_IDS.includes(r.lens)) out.push(`unknown lens ${String(r.lens)}`);
  if (typeof r.text?.en !== 'string' || !r.text.en.trim()) out.push('no English text');
  if (typeof r.text?.zh !== 'string' || !CJK.test(r.text.zh)) out.push('no Chinese text');
  if (r.quote !== undefined && !r.quote.trim()) out.push('empty quote');
  if (r.quote !== undefined && !/^https:\/\//.test(r.source?.url ?? '')) out.push('a quote without its source');
  if (r.quote !== undefined && r.basis !== 'science') out.push(`a quoted guideline labelled ${r.basis}`);
  return out;
};

/** Every { en, zh } pair reachable from a value, with where it was found. */
function textsIn(value: unknown, path: string): { path: string; en: unknown; zh: unknown }[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => textsIn(v, `${path}[${i}]`));
  if (!value || typeof value !== 'object') return [];
  const record = value as Record<string, unknown>;
  const own = 'en' in record || 'zh' in record ? [{ path, en: record.en, zh: record.zh }] : [];
  return [...own, ...Object.entries(record).flatMap(([key, v]) => textsIn(v, `${path}.${key}`))];
}

const ok = (r: ReturnType<typeof planDay>): PlanOk => {
  if (r.status !== 'ok') throw new Error(`expected a plan, got: ${r.reasons.map((n) => n.en).join(' | ')}`);
  return r;
};
const foodsOf = (plan: PlanOk) => plan.day.meals.flatMap((m) => m.amounts.map((a) => requireFood(a.food)));

/** Every health condition a profile can carry (the compiler checks the list is complete). */
const CONDITIONS = Object.keys({ diabetes: 1, kidney_disease: 1, cardiovascular: 1, hypertension: 1, liver_disease: 1, cancer_treatment: 1, gout: 1, digestive_disease: 1, other_medical: 1 } satisfies Record<ConditionId, 1>) as ConditionId[];
/** The conditions for which the nutrition screening itself withholds personal targets and points to the care team. */
const CARE_TEAM_CONDITIONS = CONDITIONS.filter((c) => screenEligibility({ ageYears: 30, lifeStage: 'adult', conditions: [c], medications: [], eatingDisorderHistory: false }).notices.some((n) => n.code === 'medical_condition'));

// ------------------------------------------------------------------------------------------------ 1. the tables

describe('the tables behind the personal plan', () => {
  test('every food the tradition tables name is in the FoodGraph', () => {
    expect(TRADITION_TABLE_IDS.length).toBeGreaterThan(50);
    expect(TRADITION_TABLE_IDS.filter((id) => !getFood(id))).toEqual([]);
    expect(TRADITIONAL.map((t) => t.foodId).filter((id) => !getFood(id))).toEqual([]);
    expect(new Set(TRADITIONAL.map((t) => t.foodId)).size).toBe(TRADITIONAL.length);
    // nothing is lost on the way to the list the plan scores
    expect([...TRADITION_FOODS]).toEqual([...new Set([...TRADITION_TABLE_IDS, ...TRADITIONAL.map((t) => t.foodId)])].sort());
    expect(foodTraits('ginger-raw')).toMatchObject({ nature: 'warm', colour: 'earth' });
    expect(foodTraits('no-such-food')).toEqual({ foodId: 'no-such-food', nature: null, qualities: [], colour: null });
  });

  test('every tea points at a dish and at foods that exist', () => {
    expect(new Set(TEAS.map((t) => t.id)).size).toBe(TEAS.length);
    expect(TEAS.some((t) => t.recipeId)).toBe(true);
    for (const tea of TEAS) {
      expect(getTea(tea.id)).toBe(tea);
      expect(tea.ingredients.length, tea.id).toBeGreaterThan(0);
      if (tea.recipeId) expect(getRecipe(tea.recipeId), `${tea.id} → ${tea.recipeId}`).toBeDefined();
      for (const ingredient of tea.ingredients) if (ingredient.foodId) expect(getFood(ingredient.foodId), `${tea.id} → ${ingredient.foodId}`).toBeDefined();
    }
  });

  test('no tea uses an ingredient that is off the verified catalogue', () => {
    const offList = ['陈皮', '玫瑰', '人参', '黄芪', '麦冬', '西洋参', '甘草', '决明子', '金银花'];
    for (const tea of TEAS) {
      for (const ingredient of tea.ingredients) {
        for (const name of offList) expect(ingredient.zh.includes(name), `${tea.id}: ${ingredient.zh}`).toBe(false);
        expect(['catalogue_2002', 'ordinary_food'], `${tea.id}: ${ingredient.zh}`).toContain(ingredient.status);
        // where the FoodGraph knows the ingredient, the status agrees with the catalogue transcribed in wellness.ts
        if (ingredient.foodId) {
          const entry = FOOD_MEDICINE_CATALOGUE.find((c) => c.foodId === ingredient.foodId);
          expect(Boolean(entry?.listing.date.startsWith('2002')), `${tea.id}: ${ingredient.foodId}`).toBe(ingredient.status === 'catalogue_2002');
        }
      }
      // a drink built on a catalogue ingredient is the kind the medicinal-recipe screening decides about
      expect(tea.herbal, tea.id).toBe(tea.ingredients.some((i) => i.status === 'catalogue_2002'));
    }
  });

  test('activities: unique ids, a five-digit Compendium code, and an intensity that follows from the MET value', () => {
    expect(new Set(MOVE_ACTIVITIES.map((a) => a.id)).size).toBe(MOVE_ACTIVITIES.length);
    for (const a of MOVE_ACTIVITIES) {
      expect(a.code, a.id).toMatch(/^\d{5}$/);
      expect(a.intensity, a.id).toBe(intensityOf(a.met));
      expect(a.met, a.id).toBeGreaterThan(1);
      expect(a.compendium.trim(), a.id).not.toBe('');
      expect(getMoveActivity(a.id)).toBe(a);
    }
    expect([2.9, 3, 5.9, 6].map(intensityOf)).toEqual(['light', 'moderate', 'moderate', 'vigorous']);
    expect(COMPENDIUM.url).toMatch(/^https:\/\//);
  });

  test('every activity a movement outline refers to exists, whatever the constitution, weather and stage of life', () => {
    const people: Partial<MoveContext>[] = [{}, { ageYears: 72 }, { lifeStage: 'pregnant' }, { activity: 'inactive', conditions: ['hypertension'] }];
    for (const primary of CONSTITUTION_IDS) {
      for (const secondary of CONSTITUTION_IDS) {
        for (const sky of [null, ...WEATHER_PRESETS.map((p) => readWeather(p.weather))]) {
          for (const who of people) {
            const plan = planMovement({ ageYears: 30, lifeStage: 'adult', conditions: [], eatingDisorderHistory: false, activity: 'active', goal: 'maintain', weightKg: 70, showEnergy: true, constitution: { primary, secondary: [secondary] }, reading: sky, ...who });
            const ids = [...plan.suggestions.map((s) => s.activity.id), ...plan.week.flatMap((d) => d.sessions.map((s) => s.activityId))];
            expect(ids.length).toBeGreaterThan(0);
            expect(ids.filter((id) => !getMoveActivity(id)), `${primary}+${secondary}`).toEqual([]);
          }
        }
      }
    }
  });

  test('the self-check has 27 statements, three for each of the nine constitutions', () => {
    expect(CONSTITUTION_IDS).toHaveLength(9);
    expect(SELF_CHECK).toHaveLength(27);
    expect(new Set(SELF_CHECK.map((item) => item.id)).size).toBe(27);
    for (const id of CONSTITUTION_IDS) expect(SELF_CHECK.filter((item) => item.constitution === id), id).toHaveLength(3);
    expect(SELF_CHECK_SCALE).toHaveLength(5);
  });

  test('all nine constitutions are described in both languages', () => {
    expect(Object.keys(CONSTITUTIONS).sort()).toEqual([...CONSTITUTION_IDS].sort());
    for (const id of CONSTITUTION_IDS) {
      const c = CONSTITUTIONS[id];
      expect(c.id).toBe(id);
      for (const part of [c.name, c.picture, c.diet, c.movement]) {
        expect(part.en.trim(), id).not.toBe('');
        expect(part.zh, id).toMatch(CJK);
      }
    }
  });

  test('every text of the plan is written in English and in Chinese', () => {
    const tables: Record<string, unknown> = {
      // the seven the personal plan is built from
      TEAS,
      MOVEMENT_GUIDELINES,
      WEIGHT_SOURCES,
      HOT_WEATHER_ADVICE,
      WEATHER_PRESETS,
      BASIS_LABELS,
      LENS_LABELS,
      // and the rest of what it shows
      TEA_NOTES,
      MOVE_ACTIVITIES,
      MOVE_LEVELS,
      PACE_LABELS,
      FLUID_CAVEAT,
      PLAN_PRINCIPLE,
      CONSTITUTIONS,
      CONSTITUTION_DISCLAIMER,
      SELF_CHECK,
      SELF_CHECK_SCALE,
      QUALITY_LABELS,
      ELEMENT_COLOURS,
    };
    for (const [name, table] of Object.entries(tables)) {
      const found = textsIn(table, name);
      expect(found.length, name).toBeGreaterThan(0);
      for (const text of found) {
        expect(typeof text.en === 'string' && text.en.trim() !== '', `${text.path}: English`).toBe(true);
        expect(typeof text.zh === 'string' && CJK.test(text.zh), `${text.path}: Chinese`).toBe(true);
      }
    }
  });

  test('every cited source has an https address and the sentence it is cited for', () => {
    const cited = [...Object.values(MOVEMENT_GUIDELINES), ...Object.values(WEIGHT_SOURCES), ...HOT_WEATHER_ADVICE];
    expect(cited.length).toBeGreaterThanOrEqual(13);
    for (const c of cited) {
      expect(c.source.url, c.quote).toMatch(/^https:\/\/[a-z0-9.-]+\//);
      expect(c.source.title.trim()).not.toBe('');
      expect(c.quote.trim().length, c.source.url).toBeGreaterThan(20);
    }
    expect(new Set(Object.values(MOVEMENT_GUIDELINES).map((g) => g.id)).size).toBe(Object.keys(MOVEMENT_GUIDELINES).length);
    expect(MOVEMENT_GUIDELINES.aerobic.quote).toMatch(/at least 150 minutes of moderate-intensity physical activity a week/);
  });

  test('science is a gate, not a weight: only the tradition and chart lenses carry one', () => {
    expect(LENS_WEIGHTS).toEqual({ constitution: 3, weather: 2, season: 2, bazi: 1, sun_sign: 1, ziwei: 1 });
    for (const id of ['engine', 'goal', 'tarot']) expect(LENS_WEIGHTS).not.toHaveProperty(id);
    expect(SECONDARY_SHARE).toBe(0.5);
    // the three chart lenses together weigh no more than the constitution alone
    expect(LENS_WEIGHTS.bazi + LENS_WEIGHTS.sun_sign + LENS_WEIGHTS.ziwei).toBeLessThanOrEqual(LENS_WEIGHTS.constitution);
    expect([...BASES].sort()).toEqual(['practical', 'science', 'symbolic', 'tradition']);
    expect(PLAN_PRINCIPLE.en).toMatch(/come from nutrition science alone/);
    expect(PLAN_PRINCIPLE.zh).toMatch(/只由营养科学决定/);
  });
});

// ------------------------------------------------------------------------------------------------ 2. the self-check

describe('scoring the constitution self-check', () => {
  /** Answers by constitution, in the order of its three statements; `otherwise` for everything not named. */
  const answers = (by: Partial<Record<ConstitutionId, readonly number[]>>, otherwise = 1): Record<string, number> => {
    const seen = new Map<ConstitutionId, number>();
    return Object.fromEntries(
      SELF_CHECK.map((item) => {
        const index = seen.get(item.constitution) ?? 0;
        seen.set(item.constitution, index + 1);
        return [item.id, by[item.constitution]?.[index] ?? otherwise];
      }),
    );
  };

  test('with nothing answered every score is 0 and the result is balanced, and not complete', () => {
    const result = scoreSelfCheck({});
    expect(Object.keys(result.scores).sort()).toEqual([...CONSTITUTION_IDS].sort());
    for (const id of CONSTITUTION_IDS) expect(result.scores[id], id).toBe(0);
    expect(result).toMatchObject({ primary: 'balanced', secondary: [], complete: false });
  });

  test.each(CONSTITUTION_IDS)('"always" on the three %s statements and "never" elsewhere makes it the leading tendency', (id) => {
    const result = scoreSelfCheck(answers({ [id]: [5, 5, 5] }));
    expect(result.primary).toBe(id);
    expect(result.scores[id]).toBe(100);
    for (const other of CONSTITUTION_IDS) if (other !== id) expect(result.scores[other], other).toBe(0);
    expect(result.secondary).toEqual([]);
    expect(result.complete).toBe(true);
  });

  test('a tendency that stays under the threshold does not stand out: the result is balanced', () => {
    const lukewarm = scoreSelfCheck(answers({}, 3));
    for (const id of CONSTITUTION_IDS) {
      expect(lukewarm.scores[id]).toBe(50);
      expect(lukewarm.scores[id]).toBeLessThan(SELF_CHECK_THRESHOLD);
    }
    expect(lukewarm).toMatchObject({ primary: 'balanced', secondary: [], complete: true });
    // one step more on one statement crosses it
    const nudged = scoreSelfCheck(answers({ qi_deficient: [3, 3, 4] }, 3));
    expect(nudged.scores.qi_deficient).toBeGreaterThanOrEqual(SELF_CHECK_THRESHOLD);
    expect(nudged.primary).toBe('qi_deficient');
    // statements left out do not count as answers
    expect(scoreSelfCheck({ 'yang-1': 5 })).toMatchObject({ primary: 'yang_deficient', complete: false });
  });

  test('at most two further tendencies are kept, strongest first', () => {
    const result = scoreSelfCheck(answers({ yang_deficient: [5, 5, 5], yin_deficient: [5, 5, 4], phlegm_damp: [5, 4, 4], damp_heat: [4, 4, 4] }));
    expect(result.primary).toBe('yang_deficient');
    expect(result.secondary).toEqual(['yin_deficient', 'phlegm_damp']);
    expect(result.scores.damp_heat).toBeGreaterThanOrEqual(SELF_CHECK_THRESHOLD);
    const everything = scoreSelfCheck(answers({}, 5));
    expect(everything.primary).not.toBe('balanced');
    expect(everything.secondary).toHaveLength(2);
    expect(everything.secondary).not.toContain(everything.primary);
    expect(everything.secondary).not.toContain('balanced');
  });

  test('answers outside 1 to 5 are clamped, and what is not a number is not an answer', () => {
    expect(scoreSelfCheck(answers({ yang_deficient: [99, 6, 5] }, -3))).toEqual(scoreSelfCheck(answers({ yang_deficient: [5, 5, 5] }, 1)));
    expect(scoreSelfCheck(answers({}, 0))).toEqual(scoreSelfCheck(answers({}, 1)));
    for (const score of Object.values(scoreSelfCheck(answers({}, 1e9)).scores)) expect(score).toBe(100);
    const broken = scoreSelfCheck({ ...answers({}, 1), 'yang-1': Number.NaN, 'yang-2': Number.POSITIVE_INFINITY });
    expect(broken.complete).toBe(false);
    expect(broken.scores.yang_deficient).toBe(0);
  });
});

// ------------------------------------------------------------------------------------------------ 3. the weather

describe('reading the weather', () => {
  const sky = (patch: Partial<Weather> = {}): Weather => ({ temperatureC: 22, feelsLikeC: 22, humidityPct: 50, windKmh: 5, precipitationMm: 0, code: null, source: 'manual', place: null, observedAt: null, ...patch });
  const feels = (c: number) => readWeather(sky({ temperatureC: c, feelsLikeC: c })).thermal;

  test('how warm it feels decides the band, to the edge', () => {
    expect([30, 29.9, 24, 23.9, 15, 14.9, 5, 4.9].map(feels)).toEqual(['hot', 'warm', 'warm', 'mild', 'mild', 'cool', 'cool', 'cold']);
    expect([45, -20].map(feels)).toEqual(['hot', 'cold']);
    // the feels-like figure is the one that counts, not the air temperature
    expect(readWeather(sky({ temperatureC: 28, feelsLikeC: 33 })).thermal).toBe('hot');
    expect(readWeather(sky({ temperatureC: 6, feelsLikeC: 1 })).thermal).toBe('cold');
  });

  test('humid needs damp air and warmth together; dry is a matter of humidity alone', () => {
    const humid = (humidityPct: number | null, temperatureC: number) => readWeather(sky({ humidityPct, temperatureC, feelsLikeC: temperatureC })).humid;
    expect(humid(75, 20)).toBe(true);
    expect(humid(90, 31)).toBe(true);
    expect(humid(74.9, 31)).toBe(false);
    expect(humid(90, 19.9)).toBe(false);
    expect(humid(null, 31)).toBe(false);
    const dry = (humidityPct: number | null) => readWeather(sky({ humidityPct })).dry;
    expect([35, 10, 35.1, 60].map(dry)).toEqual([true, true, false, false]);
    expect(dry(null)).toBe(false);
  });

  test('wet comes from rain in the hour or a rainy weather code; windy from 30 km/h', () => {
    const wet = (patch: Partial<Weather>) => readWeather(sky(patch)).wet;
    expect(wet({ precipitationMm: 0.2 })).toBe(true);
    expect(wet({ precipitationMm: 0.19 })).toBe(false);
    expect(wet({ precipitationMm: null })).toBe(false);
    for (const code of [51, 61, 67, 71, 80, 86, 95, 99]) expect(wet({ code }), String(code)).toBe(true);
    for (const code of [0, 2, 3, 45, 48]) expect(wet({ code }), String(code)).toBe(false);
    const windy = (windKmh: number | null) => readWeather(sky({ windKmh })).windy;
    expect([30, 55, 29.9, 0].map(windy)).toEqual([true, true, false, false]);
    expect(windy(null)).toBe(false);
  });

  test('a live Open-Meteo answer is read field by field', () => {
    const live = parseOpenMeteo({ current: { time: '2026-12-06T10:00', temperature_2m: 31.2, relative_humidity_2m: 80, apparent_temperature: 37.5, precipitation: 0, weather_code: 2, wind_speed_10m: 9.4 } }, 'Singapore');
    expect(live).toEqual({ temperatureC: 31.2, feelsLikeC: 37.5, humidityPct: 80, windKmh: 9.4, precipitationMm: 0, code: 2, source: 'live', place: 'Singapore', observedAt: '2026-12-06T10:00' });
    const read = readWeather(must(live));
    expect(read).toMatchObject({ thermal: 'hot', humid: true, dry: false, wet: false, windy: false });
    expect(read.summary.en).toBe('Hot and humid: 31 °C (feels like 38 °C), 80% humidity');
    expect(read.summary.zh).toMatch(/炎热、潮湿/);
    expect(parseOpenMeteo({ current: { temperature_2m: 12 } })).toMatchObject({ temperatureC: 12, feelsLikeC: 12, humidityPct: null, windKmh: null, precipitationMm: null, code: null, place: null, observedAt: null });
  });

  test('a malformed answer never reaches the plan', () => {
    const junk: unknown[] = [null, undefined, {}, 'sunny', 31, [], { current: null }, { current: 'hot' }, { current: {} }, { current: { temperature_2m: 999 } }, { current: { temperature_2m: -120 } }, { current: { temperature_2m: '31' } }, { current: { temperature_2m: Number.NaN } }, { current: { relative_humidity_2m: 80, apparent_temperature: 30 } }];
    for (const answer of junk) expect(parseOpenMeteo(answer), JSON.stringify(answer)).toBeNull();
    // a usable temperature with nonsense beside it keeps the temperature and drops the nonsense
    const partial = parseOpenMeteo({ current: { temperature_2m: 18, relative_humidity_2m: 140, apparent_temperature: 500, precipitation: -1, weather_code: 300, wind_speed_10m: -5, time: 42 } }, 'x'.repeat(200));
    expect(partial).toMatchObject({ temperatureC: 18, feelsLikeC: 18, humidityPct: null, windKmh: null, precipitationMm: null, code: null, observedAt: null });
    expect(partial?.place).toHaveLength(80);
  });

  test('every preset reads back to what its name says', () => {
    expect(new Set(WEATHER_PRESETS.map((p) => p.id)).size).toBe(WEATHER_PRESETS.length);
    const thermals = ['hot', 'warm', 'mild', 'cool', 'cold'];
    for (const p of WEATHER_PRESETS) {
      const words = p.id.split('-');
      const read = readWeather(p.weather);
      expect(words, p.id).toContain(read.thermal);
      expect(read.humid, p.id).toBe(words.includes('humid'));
      expect(read.dry, p.id).toBe(words.includes('dry'));
      expect(read.wet, p.id).toBe(words.includes('damp'));
      expect(read.windy, p.id).toBe(words.includes('windy'));
      expect(p.label.en.toLowerCase().startsWith(read.thermal), p.id).toBe(true);
      expect(p.weather).toMatchObject({ source: 'manual', place: null, observedAt: null });
      expect(getWeatherPreset(p.id)).toBe(p);
    }
    // between them the presets reach every band
    expect([...new Set(WEATHER_PRESETS.map((p) => readWeather(p.weather).thermal))].sort()).toEqual([...thermals].sort());
    expect(getWeatherPreset('no-such-weather')).toBeUndefined();
  });
});

// ------------------------------------------------------------------------------------------------ 4. teas

describe('teas', () => {
  const wellness = (patch: Partial<WellnessPerson> = {}) => wellnessEligibility({ ageYears: 30, lifeStage: 'adult', conditions: [], medications: [], ...patch });
  const teaCtx = (patch: Partial<TeaContext> = {}): TeaContext => ({ constitution: null, season: null, reading: null, eligibility: wellness(), constraints: NO_CONSTRAINTS, weightGoal: false, ...patch });
  /** Everything on offer in a context, not only the first four. */
  const offered = (patch: Partial<TeaContext> = {}) => suggestTeas(teaCtx(patch), TEAS.length);
  const ids = (patch: Partial<TeaContext> = {}) => offered(patch).map((s) => s.tea.id);
  /** Contexts that would put a herbal brew first if the screening let it through. */
  const tempting: Partial<TeaContext>[] = [{}, { constitution: only('yang_deficient'), season: 'winter', reading: reading('cold-dry') }, { constitution: only('damp_heat'), season: 'summer', reading: reading('hot-humid') }];

  test('under 18 no tea is offered at all', () => {
    const eligibility = wellness({ ageYears: 16 });
    for (const context of tempting) expect(suggestTeas(teaCtx({ ...context, eligibility }), TEAS.length)).toEqual([]);
    for (const tea of TEAS) expect(teaAllowed(tea, { eligibility, constraints: NO_CONSTRAINTS }), tea.id).toBe(false);
    // 18 is an adult for this purpose
    expect(ids({ eligibility: wellness({ ageYears: 18 }) })).toHaveLength(TEAS.length);
  });

  const screened: [string, Partial<WellnessPerson>][] = [
    ['in pregnancy', { lifeStage: 'pregnant' }],
    ['while breastfeeding', { lifeStage: 'lactating' }],
    ['on an anticoagulant', { medications: ['anticoagulant'] }],
    ['with diabetes', { conditions: ['diabetes'] }],
  ];
  // What is held back with the medicinal-style recipes: the herbal brews, and any drink whose dish the recipe book
  // files under "medicinal" (mung bean soup), so that the notice the person reads and the list agree.
  const heldBack = (tea: (typeof TEAS)[number]) => tea.herbal || (tea.recipeId !== undefined && getRecipe(tea.recipeId)?.kind === 'medicinal');
  test('mung bean soup is held back with the medicinal-style recipes although it is not a herbal brew', () => {
    const soup = TEAS.find((tea) => tea.id === 'mung-bean-soup');
    expect(soup?.herbal).toBe(false);
    expect(soup && heldBack(soup)).toBe(true);
  });
  test.each(screened)('%s no herbal brew is offered, only the plain everyday drinks', (_name, who) => {
    const eligibility = wellness(who);
    for (const context of tempting) {
      const list = offered({ ...context, eligibility });
      expect(list.filter((s) => heldBack(s.tea)).map((s) => s.tea.id)).toEqual([]);
    }
    expect(ids({ eligibility }).length).toBeGreaterThan(0);
    for (const tea of TEAS) expect(teaAllowed(tea, { eligibility, constraints: NO_CONSTRAINTS }), tea.id).toBe(!heldBack(tea));
  });

  // The list of conditions is the screening's own (safety.ts), not a second one kept beside the teas: a person who
  // is told to follow their care team for food is not handed herbal brews by another part of the same plan.
  test('whoever the nutrition screening sends to their care team is offered no herbal brew', () => {
    expect(CARE_TEAM_CONDITIONS).toContain('diabetes');
    for (const condition of CARE_TEAM_CONDITIONS) {
      const herbal = offered({ eligibility: wellness({ conditions: [condition] }) }).filter((s) => s.tea.herbal);
      expect(herbal.map((s) => s.tea.id), condition).toEqual([]);
    }
  });

  test('allergens and the person\'s own exclusions remove a tea like any other food', () => {
    const everything = ids();
    expect(everything).toHaveLength(TEAS.length);
    expect(ids({ constraints: { ...NO_CONSTRAINTS, allergens: ['gluten'] } })).toEqual(everything.filter((id) => id !== 'barley-tea'));
    // sulphites are a "may contain" of dried goji and longan: excluded all the same
    const noSulphite = ids({ constraints: { ...NO_CONSTRAINTS, allergens: ['sulphite'] } });
    for (const id of ['chrysanthemum-goji', 'red-date-goji', 'longan-red-date']) expect(noSulphite).not.toContain(id);
    expect(noSulphite).toContain('ginger-jujube');
    const noGinger = ids({ constraints: { ...NO_CONSTRAINTS, excludedFoods: ['ginger-raw'] } });
    expect(everything.filter((id) => !noGinger.includes(id)).sort()).toEqual(['ginger-jujube', 'perilla-ginger']);
  });

  test.each(CONSTITUTION_IDS)('a %s constitution is never offered a tea tradition steers it away from', (id) => {
    for (const context of [{}, { season: 'summer' as const, reading: reading('hot-humid') }, { season: 'winter' as const, reading: reading('cold-dry') }, { weightGoal: true }]) {
      const list = offered({ ...context, constitution: only(id) });
      expect(list.filter((s) => s.tea.lessFor.includes(id)).map((s) => s.tea.id)).toEqual([]);
    }
    const plain = offered({ constitution: only(id) });
    expect(plain.length).toBeGreaterThan(0);
    // what suits the constitution comes first, and says so with a tradition label
    if (TEAS.some((t) => t.suits.constitutions.includes(id))) {
      const first = must(plain[0]);
      expect(first.tea.suits.constitutions).toContain(id);
      expect(first.reasons.some((r) => r.basis === 'tradition' && r.lens === 'constitution')).toBe(true);
    }
  });

  test('no warming brew on a hot day, no cooling one on a cold day', () => {
    for (const p of WEATHER_PRESETS) {
      const sky = readWeather(p.weather);
      for (const constitution of [null, ...CONSTITUTION_IDS.map(only)]) {
        const natures = offered({ reading: sky, constitution }).map((s) => s.tea.nature);
        if (sky.thermal === 'hot') expect(natures.filter((n) => n === 'warm' || n === 'hot'), p.id).toEqual([]);
        if (sky.thermal === 'cold') expect(natures.filter((n) => n === 'cool' || n === 'cold'), p.id).toEqual([]);
      }
    }
    expect(ids({ reading: reading('hot-humid') }).length).toBeGreaterThan(0);
    expect(ids({ reading: reading('cold-dry') }).length).toBeGreaterThan(0);
    // the same teas are on offer when no weather is given
    expect(offered().some((s) => s.tea.nature === 'warm')).toBe(true);
    expect(offered().some((s) => s.tea.nature === 'cool')).toBe(true);
  });

  test('every suggestion says why, labelled as tradition, and the list comes best first', () => {
    const contexts: Partial<TeaContext>[] = [{}, { season: 'autumn' }, { reading: reading('cool-damp') }, { constitution: { primary: 'qi_stagnation', secondary: ['phlegm_damp', 'yin_deficient'] }, season: 'spring', reading: reading('mild') }];
    for (const context of contexts) {
      const list = offered(context);
      expect(list.length).toBeGreaterThan(0);
      for (const s of list) {
        expect(s.reasons.length, s.tea.id).toBeGreaterThanOrEqual(1);
        for (const r of s.reasons) {
          expect(r.basis, s.tea.id).toBe('tradition');
          expect(reasonProblems(r), s.tea.id).toEqual([]);
        }
        expect(s.cautions).toEqual([...s.tea.cautions]);
      }
      for (let i = 1; i < list.length; i++) expect(must(list[i - 1]).score).toBeGreaterThanOrEqual(must(list[i]).score);
      // by default the first four
      expect(suggestTeas(teaCtx(context)).map((s) => s.tea.id)).toEqual(list.slice(0, 4).map((s) => s.tea.id));
    }
  });

  test('towards a weight target every tea carries a science note, and a sweetened one says to make it without sugar', () => {
    const list = offered({ weightGoal: true });
    expect(list).toHaveLength(TEAS.length);
    expect(list.some((s) => s.tea.sweetened)).toBe(true);
    for (const s of list) {
      const science = s.reasons.filter((r) => r.basis === 'science');
      expect(science, s.tea.id).toHaveLength(1);
      const note = must(science[0]);
      expect(note.lens).toBe('goal');
      if (s.tea.sweetened) {
        expect(note.text.en, s.tea.id).toMatch(/carries sugar.*make it without/);
        expect(note.text.zh, s.tea.id).toMatch(/不加糖/);
      } else {
        expect(note.text.en, s.tea.id).toMatch(/does not cause weight loss/);
        expect(note.text.zh, s.tea.id).toMatch(/不会让人减重/);
      }
    }
    // without a weight target there is no such note, and nowhere is a tea said to slim
    expect(offered().flatMap((s) => s.reasons).filter((r) => r.basis === 'science')).toEqual([]);
    expect(TEA_NOTES.noSlimming.en).toMatch(/^No tea makes a person lose weight\./);
    expect(TEA_NOTES.noDecoctions.en).toMatch(/does not suggest prescription decoctions or herbal formulas/);
  });
});

// ------------------------------------------------------------------------------------------------ 5. movement

describe('movement', () => {
  const moveCtx = (patch: Partial<MoveContext> = {}): MoveContext => ({ ageYears: 30, lifeStage: 'adult', conditions: [], eatingDisorderHistory: false, activity: 'active', goal: 'maintain', weightKg: 70, showEnergy: true, constitution: null, reading: null, ...patch });
  const move = (patch: Partial<MoveContext> = {}) => planMovement(moveCtx(patch));
  /** Every activity an outline names: the suggestions and the sessions of the week. */
  const activitiesIn = (plan: MovementPlan): MoveActivity[] => [...plan.suggestions.map((s) => s.activity), ...plan.week.flatMap((d) => d.sessions.map((s) => must(getMoveActivity(s.activityId), s.activityId)))];
  const guidelineIds = (plan: MovementPlan) => plan.guidelines.map((g) => g.id);

  test('an active adult holding their weight gets the guideline minimum: 150 minutes and two strength days', () => {
    const plan = move();
    expect(plan).toMatchObject({ mode: 'standard', level: 'regular', weeklyAerobicMinutes: 150, strengthDays: 2, notices: [] });
    expect(plan.guidelines.map((g) => g.quote)).toContain(MOVEMENT_GUIDELINES.aerobic.quote);
    expect(MOVEMENT_GUIDELINES.aerobic.quote).toMatch(/150 minutes/);
    expect(guidelineIds(plan)).toEqual(['aerobic-150', 'vigorous-75', 'strength-2']);
    expect(plan.week.map((d) => d.day)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    for (const d of plan.week) expect(d.rest).toBe(d.sessions.length === 0);
    const aerobicMinutes = plan.week.flatMap((d) => d.sessions).filter((s) => getMoveActivity(s.activityId)?.kind === 'aerobic').reduce((sum, s) => sum + s.minutes, 0);
    expect(aerobicMinutes).toBe(150);
    expect(plan.suggestions.map((s) => s.activity.kind)).toEqual(['aerobic', 'aerobic', 'aerobic', 'strength', 'mind_body']);
    for (const s of plan.suggestions) expect(s.reasons.some((r) => r.basis === 'science' && r.text.en.includes(`${s.activity.met} MET`)), s.activity.id).toBe(true);
  });

  test('someone inactive starts with 60 minutes, labelled as a first step and not as a guideline figure', () => {
    for (const activity of ['inactive', null] as const) {
      const plan = move({ activity });
      expect(plan).toMatchObject({ mode: 'standard', level: 'starting', weeklyAerobicMinutes: 60 });
      expect(must(plan.adaptations[0])).toMatchObject({ basis: 'practical', text: MOVE_LEVELS.starting.note });
      expect(plan.suggestions.filter((s) => s.activity.intensity === 'vigorous')).toEqual([]);
    }
    expect(MOVE_LEVELS.starting.note.en).toMatch(/not a guideline figure/);
  });

  test('with a weight-loss goal an active person goes beyond the minimum, and is told that activity works together with diet', () => {
    const plan = move({ goal: 'lose_weight' });
    expect(plan).toMatchObject({ mode: 'standard', level: 'building' });
    expect(plan.weeklyAerobicMinutes).toBeGreaterThan(150);
    expect(guidelineIds(plan)).toContain(MOVEMENT_GUIDELINES.weight.id);
    expect(guidelineIds(plan)).toContain(MOVEMENT_GUIDELINES.more.id);
    const cited = plan.adaptations.find((r) => r.lens === 'goal');
    expect(cited).toMatchObject({ basis: 'science', quote: MOVEMENT_GUIDELINES.weight.quote, source: MOVEMENT_GUIDELINES.weight.source });
    expect(guidelineIds(move())).not.toContain(MOVEMENT_GUIDELINES.weight.id);
  });

  test('from 65 the older-adults guidance is added and a balance activity appears', () => {
    for (const ageYears of [65, 80]) {
      const plan = move({ ageYears });
      expect(guidelineIds(plan), String(ageYears)).toContain(MOVEMENT_GUIDELINES.older.id);
      const balance = plan.suggestions.filter((s) => s.activity.balance);
      expect(balance.length, String(ageYears)).toBeGreaterThanOrEqual(1);
      expect(plan.week.some((d) => d.sessions.some((s) => getMoveActivity(s.activityId)?.balance))).toBe(true);
      for (const s of balance) expect(s.reasons.some((r) => r.basis === 'science' && r.quote === MOVEMENT_GUIDELINES.older.quote && r.source?.url === MOVEMENT_GUIDELINES.older.source.url), s.activity.id).toBe(true);
    }
    expect(guidelineIds(move({ ageYears: 64 }))).not.toContain(MOVEMENT_GUIDELINES.older.id);
  });

  test('under 18 the outline is withheld, with the reason', () => {
    for (const ageYears of [17, 12]) {
      const plan = move({ ageYears, constitution: only('damp_heat'), reading: reading('mild') });
      expect(plan).toMatchObject({ mode: 'withheld', level: null, weeklyAerobicMinutes: 0, strengthDays: 0, suggestions: [], week: [], guidelines: [], adaptations: [] });
      expect(plan.notices).toHaveLength(1);
      expect(must(plan.notices[0])).toMatchObject({ code: 'movement_minor', severity: 'block' });
      expect(must(plan.notices[0]).zh).toMatch(CJK);
    }
    expect(move({ ageYears: 18 }).mode).toBe('standard');
  });

  const gentle: [string, Partial<MoveContext>, string][] = [
    ['in pregnancy', { lifeStage: 'pregnant' }, 'movement_pregnancy'],
    ['while breastfeeding', { lifeStage: 'lactating' }, 'movement_pregnancy'],
    ['with diabetes', { conditions: ['diabetes'] }, 'movement_condition'],
    ['with a heart condition', { conditions: ['cardiovascular'] }, 'movement_condition'],
  ];
  test.each(gentle)('%s the outline is gentle: nothing vigorous among the suggestions or in the week', (_name, who, code) => {
    // the constitutions tradition sends running, and every kind of weather, change nothing about that
    for (const constitution of [null, ...CONSTITUTION_IDS.map((id): ChosenConstitution => ({ primary: id, secondary: ['damp_heat', 'qi_stagnation'] }))]) {
      for (const sky of [null, ...WEATHER_PRESETS.map((p) => readWeather(p.weather))]) {
        const plan = move({ ...who, goal: 'lose_weight', activity: 'very_active', constitution, reading: sky });
        expect(plan.mode).toBe('gentle');
        expect(plan.level).toBe('starting');
        expect(activitiesIn(plan).filter((a) => a.intensity === 'vigorous').map((a) => a.id)).toEqual([]);
        expect(plan.suggestions.length).toBeGreaterThan(0);
        expect(plan.suggestions.map((s) => s.kcal)).toEqual(plan.suggestions.map(() => null));
      }
    }
    const notice = must(move(who).notices.find((n) => n.code === code), code);
    expect(notice.severity).toBe('caution');
    expect(notice.en).toMatch(/kept gentle/);
  });

  // As for the teas: the conditions are the screening's own list. Movement may be more careful than the screening
  // (it also keeps things gentle with high blood pressure), never less.
  test('whoever the nutrition screening sends to their care team gets the gentle outline', () => {
    expect(CARE_TEAM_CONDITIONS).toContain('diabetes');
    for (const condition of CARE_TEAM_CONDITIONS) {
      const plan = move({ conditions: [condition], constitution: only('damp_heat') });
      expect(plan.mode, condition).toBe('gentle');
      expect(activitiesIn(plan).filter((a) => a.intensity === 'vigorous').map((a) => a.id), condition).toEqual([]);
    }
  });

  test('no energy figure for a person with a history of an eating disorder, or wherever calorie numbers are withheld', () => {
    const noFigures = (plan: MovementPlan) => plan.suggestions.length > 0 && plan.suggestions.every((s) => s.kcal === null);
    const history = move({ eatingDisorderHistory: true, showEnergy: true });
    expect(noFigures(history)).toBe(true);
    expect(history.notices.map((n) => n.code)).toContain('movement_no_numbers');
    expect(noFigures(move({ showEnergy: false }))).toBe(true);
    expect(noFigures(move({ weightKg: null }))).toBe(true);
    // with nothing in the way, every suggestion has one
    expect(move().suggestions.every((s) => s.kcal !== null && s.kcal.total > 0)).toBe(true);
    // and no reason or adaptation smuggles a calorie figure in as text
    for (const plan of [history, move({ showEnergy: false })]) for (const r of [...plan.suggestions.flatMap((s) => s.reasons), ...plan.adaptations]) expect(`${r.text.en} ${r.text.zh}`).not.toMatch(/kcal|千卡/);
  });

  test('on a hot day the indoor activities come first, with the WHO advice on the hottest hours and its source', () => {
    for (const id of ['hot-humid', 'hot-dry']) {
      const plan = move({ reading: reading(id) });
      expect(must(plan.suggestions[0]).activity.where, id).toBe('indoor');
      expect(plan.suggestions.filter((s) => s.activity.where === 'outdoor'), id).toEqual([]);
      expect(plan.suggestions.filter((s) => s.activity.kind === 'aerobic').map((s) => s.activity.where), id).toEqual(['indoor', 'indoor', 'indoor']);
      const hottest = must(HOT_WEATHER_ADVICE[1]);
      const cited = must(plan.adaptations.find((r) => r.quote === hottest.quote), 'the hottest-time advice');
      expect(cited).toMatchObject({ basis: 'science', lens: 'weather', source: hottest.source });
      expect(cited.source?.url).toMatch(/^https:\/\/www\.who\.int\//);
      expect(hottest.quote).toMatch(/hottest time of day/);
      expect(must(plan.suggestions[0]).reasons.some((r) => r.basis === 'practical' && r.lens === 'weather')).toBe(true);
    }
    expect(move({ reading: reading('mild') }).adaptations.filter((r) => r.source?.url.includes('who.int'))).toEqual([]);
  });

  test('the energy of an activity is MET × kilograms × hours, as an estimate that is shown or not shown but never used', () => {
    for (const weightKg of [52, 70, 93.5]) {
      for (const patch of [{}, { goal: 'lose_weight' as const }, { activity: 'inactive' as const }, { ageYears: 70 }]) {
        const plan = move({ ...patch, weightKg });
        for (const s of plan.suggestions) {
          expect(must(s.kcal).total, `${s.activity.id} at ${weightKg} kg`).toBe(Math.round((s.activity.met * weightKg * s.minutes) / 60));
          expect(must(s.kcal).aboveRest).toBeLessThan(must(s.kcal).total);
        }
      }
    }
    expect(activityKcal(4, 60, 30)).toEqual({ total: 120, aboveRest: 90 });
    expect(activityKcal(1, 60, 60)).toEqual({ total: 60, aboveRest: 0 });
  });

  test('constitution and weather choose which activities, never how much', () => {
    for (const patch of [{}, { goal: 'lose_weight' as const }, { activity: 'inactive' as const }, { ageYears: 70 }, { lifeStage: 'pregnant' as const }]) {
      const amounts = (plan: MovementPlan) => ({ mode: plan.mode, level: plan.level, minutes: plan.weeklyAerobicMinutes, strengthDays: plan.strengthDays, guidelines: guidelineIds(plan), sessionMinutes: plan.week.map((d) => d.sessions.map((s) => s.minutes)) });
      const base = amounts(move(patch));
      for (const id of CONSTITUTION_IDS) {
        for (const p of WEATHER_PRESETS) expect(amounts(move({ ...patch, constitution: { primary: id, secondary: ['qi_stagnation'] }, reading: readWeather(p.weather) })), `${id} ${p.id}`).toEqual(base);
      }
    }
    // what the constitution does add is labelled tradition
    const leaning = move({ constitution: only('phlegm_damp') });
    const traditional = [...leaning.suggestions.flatMap((s) => s.reasons), ...leaning.adaptations].filter((r) => r.lens === 'constitution');
    expect(traditional.length).toBeGreaterThan(0);
    for (const r of traditional) expect(r.basis).toBe('tradition');
  });
});

// ------------------------------------------------------------------------------------------------ 6. a weight target

describe('a weight target', () => {
  const GOAL: WeightGoal = { targetKg: 62, pace: 'standard', startKg: 70, startDate: '2026-11-01' };
  /** A person who chose to lose weight gradually and set a target. */
  const loser = (patch: Partial<NourishProfile> = {}, goal: Partial<WeightGoal> = {}, pack: PackId = 'US'): NourishProfile => person(pack, { goal: 'lose_weight', weightGoal: { ...GOAL, ...goal }, ...patch });
  const weightPlan = (p: NourishProfile): WeightPlan => planWeight({ goal: must(p.weightGoal, 'a weight goal'), profileGoal: p.goal, pack: p.residence, heightCm: p.heightCm, weightKg: p.weightKg, weights: p.weights, targets: targetsOf(p), now: WINTER });
  const WEEKLY = ['2026-11-15', '2026-11-22', '2026-11-29', '2026-12-06'];
  const weighIns = (...kgs: number[]): WeightEntry[] => kgs.map((kg, i) => ({ date: must(WEEKLY[i], 'a weigh-in date'), kg }));
  const noFigures = (plan: WeightPlan) => {
    expect(plan).toMatchObject({ dailyDeficitKcal: null, expectedKgPerWeek: null, weeksToTarget: null, expectedDate: null, adjustments: [], suggestions: [] });
    expect(plan.milestone.weeks).toBeNull();
  };

  test.each(PACK_IDS)('%s: a target under a body mass index of 18.5 is refused', (pack) => {
    const floor = must(healthyFloorKg(pack, 165), 'a healthy-range floor');
    expect(floor / 1.65 ** 2).toBeGreaterThanOrEqual(18.5);
    expect((floor - 0.1) / 1.65 ** 2).toBeLessThan(18.5);
    const body = { heightCm: 165, weightKg: 70 };
    for (const targetKg of [floor - 0.1, 48, 40]) {
      const check = checkWeightGoal({ targetKg }, body, pack);
      expect(check).toMatchObject({ ok: false, floorKg: floor });
      expect(check.notices.map((n) => `${n.code}:${n.severity}`)).toEqual(['goal_below_healthy_range:block']);
      expect(must(check.notices[0]).en).toContain(`${floor} kg`);
      expect(must(check.notices[0]).zh).toMatch(CJK);
    }
    expect(checkWeightGoal({ targetKg: floor }, body, pack)).toEqual({ ok: true, floorKg: floor, notices: [] });
    // the same refusal when the whole plan is asked for: no deficit number comes back
    const refused = weightPlan(loser({}, { targetKg: 48 }, pack));
    expect(refused.status).toBe('invalid');
    expect(refused.notices.some((n) => n.code === 'goal_below_healthy_range' && n.severity === 'block')).toBe(true);
    noFigures(refused);
  });

  test('a target at or above the current weight is not a loss to plan, and a target that is not a weight is refused', () => {
    const body = { heightCm: 165, weightKg: 70 };
    for (const targetKg of [70, 70.5, 90]) {
      const check = checkWeightGoal({ targetKg }, body, 'US');
      expect(check.ok, String(targetKg)).toBe(false);
      expect(check.notices.map((n) => n.code)).toEqual(['goal_not_a_loss']);
    }
    expect(checkWeightGoal({ targetKg: 69.9 }, body, 'US').ok).toBe(true);
    for (const targetKg of [Number.NaN, 0, -5, Number.POSITIVE_INFINITY]) {
      const check = checkWeightGoal({ targetKg }, body, 'US');
      expect(check.ok, String(targetKg)).toBe(false);
      expect(check.notices.map((n) => `${n.code}:${n.severity}`)).toEqual(['goal_invalid:block']);
    }
  });

  test('with a valid profile and the goal "lose weight" the plan is active, and its figures are the engine\'s', () => {
    for (const pack of PACK_IDS) {
      for (const sex of ['female', 'male'] as const) {
        const p = loser({ sex }, {}, pack);
        const energy = must(must(targetsOf(p)).energy, 'an energy target');
        const plan = weightPlan(p);
        expect(plan.status).toBe('active');
        expect(plan.dailyDeficitKcal).toBe(-energy.adjustmentKcal);
        const deficit = must(plan.dailyDeficitKcal);
        expect(deficit).toBeGreaterThan(0);
        expect(must(plan.expectedKgPerWeek)).toBeCloseTo((deficit * 7) / 7700, 2);
        expect(must(plan.expectedKgPerWeek)).toBeLessThanOrEqual(0.5);
        expect(KCAL_PER_KG).toBe(7700);
        expect(plan).toMatchObject({ currentKg: 70, lostKg: 0, toGoKg: 8, progress: 0 });
        const weeks = must(plan.weeksToTarget);
        expect(weeks.central).toBe(Math.ceil((8 * 7700) / (deficit * 7)));
        expect(weeks.low).toBeLessThanOrEqual(weeks.central);
        expect(must(plan.expectedDate) > '2026-12-06').toBe(true);
        expect(plan.adjustments.length).toBeGreaterThanOrEqual(3);
        for (const r of plan.adjustments) expect(r.basis).toBe('science');
        expect(must(plan.adjustments[0]).text.en).toContain(`${energy.low}–${energy.high} kcal a day`);
        expect(plan.sources.map((s) => s.id)).toEqual(['steady-pace', 'nhs-pace', 'five-percent']);
      }
    }
  });

  test('the gentle pace is a deficit of at most 250 kcal, the standard one at most 500', () => {
    for (const sex of ['female', 'male'] as const) {
      for (const activity of ['inactive', 'low_active', 'very_active'] as const) {
        const gentlePlan = weightPlan(loser({ sex, activity }, { pace: 'gentle' }));
        const standardPlan = weightPlan(loser({ sex, activity }, { pace: 'standard' }));
        expect(gentlePlan.status).toBe('active');
        expect(must(gentlePlan.dailyDeficitKcal)).toBeLessThanOrEqual(SAFETY_POLICY.gentleDeficitKcal);
        expect(must(standardPlan.dailyDeficitKcal)).toBeLessThanOrEqual(SAFETY_POLICY.maxDeficitKcal);
        expect(must(gentlePlan.dailyDeficitKcal)).toBeLessThan(must(standardPlan.dailyDeficitKcal));
        expect(must(gentlePlan.expectedKgPerWeek)).toBeLessThan(must(standardPlan.expectedKgPerWeek));
        expect(must(gentlePlan.weeksToTarget).central).toBeGreaterThan(must(standardPlan.weeksToTarget).central);
      }
    }
    expect(SAFETY_POLICY).toMatchObject({ gentleDeficitKcal: 250, maxDeficitKcal: 500 });
    // the pace reaches the targets only with the goal "lose weight"
    expect(toTargetInput(loser({}, { pace: 'gentle' }), WINTER)?.pace).toBe('gentle');
    const holding = person('US', { goal: 'maintain', weightGoal: { ...GOAL, pace: 'gentle' } });
    expect(toTargetInput(holding, WINTER)).not.toHaveProperty('pace');
    expect(targetsOf(holding)).toEqual(targetsOf(person('US', { goal: 'maintain' })));
  });

  test('neither pace takes the plan under the calorie floor, however small, old or inactive the person', () => {
    let checked = 0;
    let planned = 0;
    for (const sex of ['female', 'male'] as const) {
      const floor = SAFETY_POLICY.energyFloorKcal[sex];
      for (const pace of ['gentle', 'standard'] as const) {
        for (const ageYears of [19, 30, 50, 64, 65, 80, 100]) {
          for (const heightCm of [140, 150, 165, 180, 200]) {
            for (const weightKg of [36, 40, 45, 50, 60, 80, 120]) {
              for (const activity of ['inactive', 'low_active', 'active', 'very_active'] as const) {
                const body = { sex, ageYears, heightCm, weightKg, activity };
                if (validateBody(body).length) continue;
                const targets = computeTargets({ pack: 'US', body, lifeStage: 'adult', goal: 'lose_weight', pace }, TODAY);
                const energy = targets.energy;
                if (!energy) continue;
                checked += 1;
                const label = `${sex} ${ageYears} y, ${heightCm} cm, ${weightKg} kg, ${activity}, ${pace}`;
                expect(energy.low, label).toBeGreaterThanOrEqual(floor);
                expect(energy.central, label).toBeGreaterThanOrEqual(floor);
                expect(-energy.adjustmentKcal, label).toBeLessThanOrEqual(pace === 'gentle' ? 250 : 500);
                // and the weight plan reports the engine's deficit or none: it never works one out for itself
                const plan = planWeight({ goal: { targetKg: weightKg - 1, pace, startKg: weightKg, startDate: '2026-11-01' }, profileGoal: 'lose_weight', pack: 'US', heightCm, weightKg, weights: [], targets, now: WINTER });
                if (plan.status === 'active') {
                  planned += 1;
                  expect(must(plan.dailyDeficitKcal), label).toBe(Math.max(0, -energy.adjustmentKcal));
                  expect(must(plan.expectedKgPerWeek), label).toBeLessThanOrEqual(0.5);
                } else expect(plan.dailyDeficitKcal, label).toBeNull();
              }
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
    expect(planned).toBeGreaterThan(1000);
    expect(SAFETY_POLICY.energyFloorKcal).toEqual({ female: 1200, male: 1500 });
    // the case worth naming: a small, older, inactive woman
    for (const pace of ['gentle', 'standard'] as const) {
      const p = loser({ birthYear: 1954, heightCm: 150, weightKg: 48, activity: 'inactive' }, { pace, startKg: 48, targetKg: 45 });
      const energy = must(must(targetsOf(p)).energy);
      expect(energy.low).toBeGreaterThanOrEqual(1200);
      const plan = weightPlan(p);
      expect(plan.status).toBe('active');
      expect(must(plan.dailyDeficitKcal)).toBeLessThanOrEqual(energy.maintenance.central * 0.1 + 5);
    }
  });

  const withheld: [string, NourishProfile, string][] = [
    ['a history of an eating disorder', loser({ eatingDisorderHistory: true }), 'non_restrictive'],
    ['pregnancy', loser({ lifeStage: 'pregnant' }), 'pregnancy_lactation'],
    ['breastfeeding', loser({ lifeStage: 'lactating' }), 'pregnancy_lactation'],
    ['being under 18', loser({ birthYear: 2010 }), 'minor'],
    // a target inside the healthy range, set and logged at 52 kg; the profile now says 50 kg, a BMI of 18.4 at 165 cm
    ['a body mass index under 18.5', loser({ weightKg: 50, weights: [{ date: '2026-11-20', kg: 52 }, { date: '2026-12-01', kg: 52 }] }, { startKg: 52, targetKg: 51 }), 'underweight'],
  ];
  test.each(withheld)('with %s the screening forbids a deficit: the plan is withheld and carries no deficit number', (_name, p, reason) => {
    const targets = must(targetsOf(p), 'real targets');
    expect(targets.eligibility.allowDeficit).toBe(false);
    const plan = weightPlan(p);
    expect(plan.status).toBe('withheld');
    noFigures(plan);
    // it says why, in the screening's own words, and that nothing is planned
    expect(plan.notices.map((n) => n.code)).toEqual([...targets.eligibility.notices.map((n) => n.code), 'goal_withheld']);
    expect(plan.notices.map((n) => n.code)).toContain(reason);
  });

  test('an underweight person asking for a lower target is refused at the target itself', () => {
    const thin = loser({ weightKg: 48 }, { startKg: 48, targetKg: 46 });
    expect(must(targetsOf(thin)).eligibility.allowDeficit).toBe(false);
    expect(must(must(targetsOf(thin)).energy).adjustmentKcal).toBe(0);
    const plan = weightPlan(thin);
    expect(plan.status).not.toBe('active');
    expect(plan.notices.some((n) => n.severity === 'block')).toBe(true);
    noFigures(plan);
  });

  test('the target is paused unless the profile goal is "lose weight", and there is no plan before there are targets', () => {
    for (const goal of ['maintain', 'eat_well', 'gain_muscle', 'healthy_ageing'] as const) {
      const p = person('US', { goal, weightGoal: GOAL });
      const plan = weightPlan(p);
      expect(plan.status, goal).toBe('paused');
      noFigures(plan);
      expect(plan.notices.map((n) => n.code)).toEqual(['goal_paused']);
      // and the meals are indeed planned without a deficit
      expect(must(must(targetsOf(p)).energy).adjustmentKcal).toBeGreaterThanOrEqual(0);
    }
    const unfinished = { ...emptyProfile('US', WINTER), goal: 'lose_weight' as const, weightGoal: GOAL };
    expect(targetsOf(unfinished)).toBeNull();
    const none = weightPlan(unfinished);
    expect(none.status).toBe('withheld');
    expect(none.notices.map((n) => n.code)).toEqual(['goal_needs_profile']);
    noFigures(none);
  });

  test('once the trend is at or under the target the plan is reached, and asks for the goal to be switched to maintenance', () => {
    const p = loser({ weights: [{ date: '2026-11-10', kg: 62 }, { date: '2026-11-20', kg: 61.8 }, { date: '2026-12-01', kg: 61.5 }] });
    const plan = weightPlan(p);
    expect(plan.status).toBe('reached');
    expect(must(plan.currentKg)).toBeLessThanOrEqual(62);
    expect(plan).toMatchObject({ toGoKg: 0, progress: 1 });
    expect(plan.milestone.reached).toBe(true);
    expect(plan.notices.map((n) => n.code)).toEqual(['goal_reached']);
    expect(must(plan.notices[0]).en).toMatch(/Maintain weight/);
    noFigures(plan);
  });

  const trends: [WeightPlan['trend']['status'], number[]][] = [
    ['no_data', [70, 69.8]],
    ['on_track', [70, 69.6, 69.2, 68.8]],
    ['slower', [70, 69.95, 69.9, 69.9]],
    ['faster', [70, 68.5, 67, 65.5]],
    ['gaining', [70, 70.5, 71, 71.5]],
  ];
  test.each(trends)('the trend of the weigh-ins is judged %s', (status, kgs) => {
    const plan = weightPlan(loser({ weights: weighIns(...kgs) }));
    expect(plan.status).toBe('active');
    expect(plan.trend.status).toBe(status);
    expect(plan.trend.weighIns).toBe(kgs.length);
    expect(plan.suggestions.length).toBeGreaterThanOrEqual(1);
    for (const r of plan.suggestions) expect(reasonProblems(r)).toEqual([]);
    const rate = plan.trend.kgPerWeek;
    if (status === 'no_data') expect(rate).toBeNull();
    if (status === 'on_track') expect(must(rate)).toBeGreaterThanOrEqual(must(plan.expectedKgPerWeek) * WEIGHT_GOAL_POLICY.slowerShare);
    if (status === 'slower') expect(must(rate)).toBeLessThan(must(plan.expectedKgPerWeek) * WEIGHT_GOAL_POLICY.slowerShare);
    if (status === 'faster') expect(must(rate)).toBeGreaterThan(1);
    if (status === 'gaining') expect(must(rate)).toBeLessThan(0);
    // a fast loss is met with "eat at the top of your range", and with the source for the pace
    if (status === 'faster') expect(must(plan.suggestions[0])).toMatchObject({ basis: 'science', quote: WEIGHT_SOURCES.nhs.quote, source: WEIGHT_SOURCES.nhs.source });
    if (status === 'faster') expect(must(plan.suggestions[0]).text.en).toMatch(/Eat at the top of your range/);
  });

  test('three weigh-ins inside one week are not a trend yet', () => {
    const plan = weightPlan(loser({ weights: [{ date: '2026-11-30', kg: 70 }, { date: '2026-12-03', kg: 69 }, { date: '2026-12-06', kg: 68 }] }));
    expect(plan.trend).toMatchObject({ status: 'no_data', kgPerWeek: null, weighIns: 3 });
    expect(plan.trend.days).toBeLessThan(WEIGHT_GOAL_POLICY.minTrendDays);
    expect(must(plan.suggestions[0]).text.en).toMatch(/at least 3 weigh-ins across 14 days/);
  });

  test('a slow or rising trend never makes ZiXi cut calories by itself', () => {
    const without = loser();
    const planned = must(weightPlan(without).dailyDeficitKcal);
    for (const [status, kgs] of trends) {
      const p = loser({ weights: weighIns(...kgs) });
      // the weigh-ins do not reach the targets, so the deficit is the same whatever they say
      expect(targetsOf(p), status).toEqual(targetsOf(without));
      expect(weightPlan(p).dailyDeficitKcal, status).toBe(planned);
      for (const r of weightPlan(p).suggestions) expect(r.text.en, status).not.toMatch(/eat less|eat below|below your range|cut (back|down)|reduce your (calories|intake|portions)|skip (a )?meals?/i);
    }
    const slower = weightPlan(loser({ weights: weighIns(70, 69.95, 69.9, 69.9) })).suggestions.map((r) => r.text.en);
    expect(slower.some((text) => text.includes('does not cut your calories by itself'))).toBe(true);
    expect(slower.join(' ')).toMatch(/Check the log first/);
  });

  test('the first milestone is 5% of the starting weight', () => {
    expect(WEIGHT_GOAL_POLICY.milestoneShare).toBe(0.05);
    for (const [startKg, lossKg] of [[70, 3.5], [64, 3.2], [80, 4], [96, 4.8], [100, 5]] as const) {
      const plan = weightPlan(loser({ weightKg: startKg }, { startKg, targetKg: startKg - 8 }));
      expect(plan.milestone, String(startKg)).toMatchObject({ lossKg, kg: startKg - lossKg, reached: false });
      expect(must(plan.milestone.weeks)).toBeLessThan(must(plan.weeksToTarget).central);
    }
    // a target nearer than 5% is its own milestone
    expect(weightPlan(loser({}, { targetKg: 68 })).milestone.kg).toBe(68);
    // once passed it is said, with the source that gives 5% as its example
    const passed = weightPlan(loser({ weights: weighIns(70, 68.5, 67, 65.5) }));
    expect(passed.milestone.reached).toBe(true);
    const said = must(passed.suggestions.find((r) => r.quote === WEIGHT_SOURCES.five.quote), 'the milestone line');
    expect(said).toMatchObject({ basis: 'science', source: WEIGHT_SOURCES.five.source });
  });
});

// ------------------------------------------------------------------------------------------------ 7. the central invariant

/** Chosen so that, between them, they hit foods every lens would otherwise put forward. */
const DIETS: readonly (readonly [string, Partial<NourishProfile>])[] = [
  ['no requirements', {}],
  ['allergies, an exclusion and dislikes', { constraints: { ...NO_CONSTRAINTS, allergens: ['peanut', 'tree_nut', 'crustacean', 'mollusc', 'sesame', 'soy'], excludedFoods: ['daikon-cooked', 'jujube-dried'] }, dislikedFoods: ['ginger-raw', 'tomato-raw', 'basil-fresh', 'cucumber-raw', 'pear-raw'] }],
  ['vegetarian, no alcohol', { constraints: { ...NO_CONSTRAINTS, pattern: 'vegetarian', avoidAlcohol: true }, dislikedFoods: ['pumpkin-cooked', 'spinach-cooked'] }],
];
const GOALS = ['eat_well', 'maintain', 'lose_weight'] as const;
const TARGET: WeightGoal = { targetKg: 62, pace: 'standard', startKg: 70, startDate: '2026-11-01' };

function matrixProfiles(): [string, NourishProfile][] {
  const out: [string, NourishProfile][] = [];
  let block = 0;
  for (const pack of PACK_IDS) {
    for (const sex of ['female', 'male'] as const) {
      GOALS.forEach((goal, g) => {
        // rotate the diets so that each goal, sex and country meets each of them
        const [dietName, diet] = must(DIETS[(g + block) % DIETS.length]);
        const weightGoal = goal === 'lose_weight' ? { weightGoal: { ...TARGET, pace: block % 2 ? ('gentle' as const) : ('standard' as const) } } : {};
        out.push([`${pack} ${sex}, ${goal}, ${dietName}`, person(pack, { sex, goal, ...weightGoal, ...diet })]);
      });
      block += 1;
    }
  }
  const special: [string, Partial<NourishProfile>][] = [
    ['pregnant', { lifeStage: 'pregnant' }],
    ['breastfeeding, vegetarian', { lifeStage: 'lactating', ...must(DIETS[2])[1] }],
    ['aged 72', { birthYear: 1954 }],
    ['a history of an eating disorder', { eatingDisorderHistory: true }],
    ['aged 16', { birthYear: 2010 }],
    ['diabetes', { conditions: ['diabetes'] }],
    ['on an anticoagulant, with allergies', { medications: ['anticoagulant'], ...must(DIETS[1])[1] }],
    ['underweight', { weightKg: 48 }],
  ];
  for (const [name, patch] of special) out.push([name, person('CN', { goal: 'lose_weight', weightGoal: TARGET, ...patch })]);
  out.push(['a profile not filled in yet', { ...emptyProfile('US', WINTER), weightGoal: TARGET }]);
  return out;
}

const EVERYTHING: LensSetting = { constitution: { primary: 'yang_deficient', secondary: ['phlegm_damp', 'qi_stagnation'] }, weather: preset('hot-humid'), symbolic: { bazi: { favourable: ['fire', 'wood'] }, sunSign: sign('water'), ziwei: bureau('metal'), tarot: TAROT } };

function matrixSettings(): [string, LensSetting][] {
  return [
    ['no lens chosen', {}],
    ...CONSTITUTION_IDS.map((id): [string, LensSetting] => [`constitution ${id}`, { constitution: only(id) }]),
    ['three tendencies at once', { constitution: { primary: 'yin_deficient', secondary: ['damp_heat', 'special'] } }],
    ...WEATHER_PRESETS.map((p): [string, LensSetting] => [`weather ${p.id}`, { weather: p.weather }]),
    ...ELEMENTS.map((e): [string, LensSetting] => [`BaZi favouring ${e}`, { symbolic: { bazi: { favourable: [e] } } }]),
    ...SIGN_ELEMENTS.map((e): [string, LensSetting] => [`a ${e} sun sign`, { symbolic: { sunSign: sign(e) } }]),
    ...ELEMENTS.map((e): [string, LensSetting] => [`Zi Wei ${e} bureau`, { symbolic: { ziwei: bureau(e) } }]),
    ['a tarot card', { symbolic: { tarot: TAROT } }],
    ['everything at once', EVERYTHING],
    ['everything at once, season and weather switched off', { ...EVERYTHING, off: ['season', 'weather'] }],
    ['everything at once, every lens switched off', { ...EVERYTHING, off: LENS_IDS }],
  ];
}

const NEVER_FAVOURED_GROUPS: readonly string[] = ['sweets', 'fats_oils', 'condiments', 'beverages'];
const NEVER_FAVOURED_TAGS: readonly string[] = ['processed_meat', 'deep_fried', 'free_sugar', 'high_sodium_condiment'];

/**
 * Every profile of the matrix under every lens setting, on a winter and on a summer day: what was violated, by
 * case. Built once; each test below reads one list.
 */
const audit = lazy(() => {
  const found = {
    cases: 0,
    favoured: 0,
    targetsMoved: [] as string[],
    profileTouched: [] as string[],
    favouredAgainstRequirements: [] as string[],
    favouredThoughDisliked: [] as string[],
    favouredNotWholeFood: [] as string[],
    scoresOutOfRange: [] as string[],
    badReasons: [] as string[],
    weightPlanMoved: [] as string[],
    movementAmountsMoved: [] as string[],
    reasonsByBasis: { science: 0, practical: 0, tradition: 0, symbolic: 0 } as Record<ReasonBasis, number>,
  };
  for (const now of [WINTER, SUMMER]) {
    for (const [who, profile] of matrixProfiles()) {
      let weightBaseline: string | null = null;
      let movementBaseline: string | null = null;
      for (const [lenses, setting] of matrixSettings()) {
        const label = `${who} | ${lenses} | ${now === WINTER ? 'winter' : 'summer'}`;
        found.cases += 1;
        const targets = targetsOf(profile, now);
        const targetsBefore = structuredClone(targets);
        const profileBefore = structuredClone(profile);
        const plan = buildPersonalPlan({ now, profile, targets, constitution: setting.constitution ?? null, weather: setting.weather ?? null, symbolic: setting.symbolic ?? {}, off: setting.off ?? [], weightGoal: profile.weightGoal ?? null });

        // the numbers: the same before and after, and the object handed in was not written to
        if (!isDeepStrictEqual(targetsOf(profile, now), targetsBefore) || !isDeepStrictEqual(targets, targetsBefore)) found.targetsMoved.push(label);
        if (!isDeepStrictEqual(profile, profileBefore)) found.profileTouched.push(label);

        // the foods put forward
        const constraints = effectiveConstraints(profile);
        for (const f of plan.favour) {
          found.favoured += 1;
          const food = getFood(f.foodId);
          if (!food || !foodAllowed(food, constraints)) found.favouredAgainstRequirements.push(`${label}: ${f.foodId}`);
          if (profile.dislikedFoods.includes(f.foodId)) found.favouredThoughDisliked.push(`${label}: ${f.foodId}`);
          if (food && (NEVER_FAVOURED_GROUPS.includes(food.group) || food.alcohol || food.tags?.some((t) => NEVER_FAVOURED_TAGS.includes(t)))) found.favouredNotWholeFood.push(`${label}: ${f.foodId}`);
        }
        for (const [id, score] of Object.entries(plan.foodScores)) if (!(score >= -1 && score <= 1)) found.scoresOutOfRange.push(`${label}: ${id} ${score}`);
        for (const f of [...plan.favour, ...plan.goEasy]) if (!(f.score >= -1 && f.score <= 1) || f.score !== plan.foodScores[f.foodId]) found.scoresOutOfRange.push(`${label}: ${f.foodId} ${f.score}`);

        // every reason, wherever it sits
        for (const r of reasonsOf(plan)) {
          found.reasonsByBasis[r.basis] += 1;
          const problems = reasonProblems(r);
          if (problems.length) found.badReasons.push(`${label}: ${problems.join(', ')}: ${r.text?.en}`);
        }

        // the weight plan and the amount of movement are science and arithmetic: no lens reaches them
        const weight = JSON.stringify(plan.weight);
        weightBaseline ??= weight;
        if (weight !== weightBaseline) found.weightPlanMoved.push(label);
        if (plan.weight?.status === 'active' && plan.weight.dailyDeficitKcal !== -(targets?.energy?.adjustmentKcal ?? Number.NaN)) found.weightPlanMoved.push(`${label}: deficit`);
        const m = plan.movement;
        const amounts = JSON.stringify([m.mode, m.level, m.weeklyAerobicMinutes, m.strengthDays, m.guidelines.map((g) => g.id), m.notices.map((n) => n.code)]);
        movementBaseline ??= amounts;
        if (amounts !== movementBaseline) found.movementAmountsMoved.push(label);
      }
    }
  }
  return found;
});

describe('science decides, the lenses only choose', () => {
  test('the matrix covers both sexes, the three countries, three goals, allergies and a vegetarian, under every lens', () => {
    const profiles = matrixProfiles().map(([, p]) => p);
    for (const pack of PACK_IDS) for (const sex of ['female', 'male'] as const) for (const goal of GOALS) expect(profiles.some((p) => p.residence === pack && p.sex === sex && p.goal === goal), `${pack} ${sex} ${goal}`).toBe(true);
    expect(profiles.some((p) => p.constraints.allergens.length > 0 && p.dislikedFoods.length > 0)).toBe(true);
    expect(profiles.some((p) => p.constraints.pattern === 'vegetarian')).toBe(true);
    const settings = matrixSettings().map(([, s]) => s);
    for (const id of CONSTITUTION_IDS) expect(settings.some((s) => s.constitution?.primary === id), id).toBe(true);
    for (const p of WEATHER_PRESETS) expect(settings.some((s) => s.weather === p.weather), p.id).toBe(true);
    for (const e of ELEMENTS) expect(settings.some((s) => s.symbolic?.bazi?.favourable.includes(e)) && settings.some((s) => s.symbolic?.ziwei?.bureau === e), e).toBe(true);
    for (const e of SIGN_ELEMENTS) expect(settings.some((s) => s.symbolic?.sunSign?.element === e), e).toBe(true);
    expect(settings.some((s) => s.symbolic?.tarot)).toBe(true);
    expect(settings.some((s) => s.off?.length === LENS_IDS.length)).toBe(true);
    expect(audit().cases).toBe(2 * matrixProfiles().length * matrixSettings().length);
    expect(audit().cases).toBeGreaterThan(1500);
    expect(audit().favoured).toBeGreaterThan(5000);
  });

  test('the targets are deep-equal before and after the personal plan is built, for every profile and every lens', () => {
    expect(audit().targetsMoved).toEqual([]);
    expect(audit().profileTouched).toEqual([]);
  });

  test('the engine is told nothing about the lenses: its input has no field for them', () => {
    const allowed = ['pack', 'body', 'lifeStage', 'goal', 'pace', 'conditions', 'medications', 'eatingDisorderHistory'];
    for (const [who, profile] of matrixProfiles()) {
      const input = toTargetInput(profile, WINTER);
      if (!input) continue;
      expect(Object.keys(input).filter((k) => !allowed.includes(k)), who).toEqual([]);
      // and anything of the kind passed in all the same is ignored
      const withExtras = { ...input, constitution: 'yang_deficient', weather: preset('hot-humid'), symbolic: EVERYTHING.symbolic, tradition: { scores: { 'ginger-raw': 1 } }, weightGoal: { targetKg: 40 } };
      expect(computeTargets(withExtras, TODAY), who).toEqual(computeTargets(input, TODAY));
    }
  });

  test('a favoured food always passes the person\'s own requirements and is never one they said they dislike', () => {
    expect(audit().favouredAgainstRequirements).toEqual([]);
    expect(audit().favouredThoughDisliked).toEqual([]);
    // the filter has work to do: these lenses do score foods the person cannot or would rather not have
    const picky = person('US', must(DIETS[1])[1]);
    const plan = personal(picky, { constitution: only('yang_deficient'), weather: preset('cold-dry') });
    const scoredUp = Object.keys(plan.foodScores).filter((id) => (plan.foodScores[id] ?? 0) > 0);
    expect(scoredUp.some((id) => !foodAllowed(requireFood(id), effectiveConstraints(picky)))).toBe(true);
    expect(scoredUp).toContain('ginger-raw');
    expect(plan.favour.map((f) => f.foodId)).not.toContain('ginger-raw');
    expect(personal(person('US'), { constitution: only('yang_deficient'), weather: preset('cold-dry') }).favour.map((f) => f.foodId)).toContain('ginger-raw');
    // in pregnancy the requirement the life stage adds counts too
    const expecting = person('US', { lifeStage: 'pregnant' });
    expect(effectiveConstraints(expecting).avoidAlcohol).toBe(true);
  });

  test('favoured foods are whole foods: no sweets, fats, condiments or drinks, nothing processed, deep-fried or sugary', () => {
    expect(audit().favouredNotWholeFood).toEqual([]);
    // again not for want of candidates: honey and brown sugar score well with these lenses, and stay off the list
    const yin = personal(person('SG'), { constitution: only('yin_deficient') });
    expect(yin.foodScores.honey).toBeGreaterThan(0);
    expect(yin.favour.map((f) => f.foodId)).not.toContain('honey');
    const yang = personal(person('SG'), { constitution: only('yang_deficient') });
    expect(yang.foodScores['sugar-brown']).toBeGreaterThan(0);
    expect(yang.favour.map((f) => f.foodId)).not.toContain('sugar-brown');
    expect(yang.favour.length).toBeLessThanOrEqual(12);
    expect(yang.goEasy.length).toBeLessThanOrEqual(8);
  });

  test('every food score lies between −1 and 1', () => {
    expect(audit().scoresOutOfRange).toEqual([]);
    const loud = personal(person('US'), EVERYTHING);
    const scores = Object.values(loud.foodScores);
    expect(scores.length).toBeGreaterThan(100);
    expect(Math.max(...scores)).toBeGreaterThan(0);
    expect(Math.min(...scores)).toBeLessThan(0);
    // a score exists only for a food that exists
    expect(Object.keys(loud.foodScores).filter((id) => !getFood(id))).toEqual([]);
  });

  test('the weight plan and the amount of movement are the same under every lens', () => {
    expect(audit().weightPlanMoved).toEqual([]);
    expect(audit().movementAmountsMoved).toEqual([]);
  });

  test('where calorie numbers are switched off, nothing in the personal plan carries one', () => {
    const cases: Partial<NourishProfile>[] = [{ eatingDisorderHistory: true }, { lifeStage: 'pregnant' }, { conditions: ['diabetes'] }, { birthYear: 2010 }];
    for (const patch of cases) {
      const p = person('US', { goal: 'lose_weight', weightGoal: TARGET, ...patch });
      expect(must(targetsOf(p)).eligibility.showEnergyNumbers).toBe(false);
      const plan = personal(p, EVERYTHING);
      expect(plan.weight).toMatchObject({ status: 'withheld', dailyDeficitKcal: null, expectedKgPerWeek: null, weeksToTarget: null });
      expect(plan.movement.suggestions.filter((s) => s.kcal !== null)).toEqual([]);
      for (const r of reasonsOf(plan)) expect(`${r.text.en} ${r.text.zh}`).not.toMatch(/\d\s*(kcal|千卡)/);
      expect(plan.teaNotes).not.toContain(TEA_NOTES.noSlimming);
      expect(buildPersonalContext(plan, 'en', false)).not.toMatch(/\d\s*kcal/);
    }
  });
});

// ------------------------------------------------------------------------------------------------ 8. the lenses

describe('the lenses', () => {
  const temperate = person('US');
  const tropical = person('SG');
  const lensOf = (plan: PersonalPlan, id: LensId) => must(plan.lenses.find((l) => l.id === id), `the ${id} lens`);
  const natureOf = (id: string) => foodTraits(id).nature;

  test('every plan opens with the principle and the engine as the one science lens, and lists all the lenses', () => {
    for (const plan of [personal(temperate), personal(tropical, EVERYTHING), personal({ ...emptyProfile('CN', WINTER) })]) {
      expect(plan.principle).toEqual(PLAN_PRINCIPLE);
      expect(plan.date).toBe('2026-12-06');
      expect(plan.lenses.map((l) => l.id)).toEqual(['engine', 'constitution', 'season', 'weather', 'bazi', 'sun_sign', 'ziwei', 'tarot']);
      expect(lensOf(plan, 'engine')).toMatchObject({ basis: 'science', active: true, weight: 0 });
      expect(plan.lenses.filter((l) => l.basis === 'science').map((l) => l.id)).toEqual(['engine']);
      for (const l of plan.lenses) {
        expect(l.title).toEqual(LENS_LABELS[l.id]);
        expect(l.summary.en.trim(), l.id).not.toBe('');
        expect(l.summary.zh, l.id).toMatch(CJK);
        if (!l.active) expect(l.weight, l.id).toBe(0);
      }
      // no push comes from science: it is a gate, not a weight
      for (const push of plan.pushes) expect(['tradition', 'symbolic']).toContain(push.basis);
    }
  });

  test('with nothing chosen, a temperate northern profile is scored by the season alone', () => {
    const plan = personal(temperate);
    expect(plan.lenses.filter((l) => l.weight > 0).map((l) => l.id)).toEqual(['season']);
    expect(plan.lenses.filter((l) => l.active).map((l) => l.id)).toEqual(['engine', 'season']);
    expect(plan.pushes.map((p) => `${p.lens}:${p.basis}:${p.weight}`)).toEqual(['season:tradition:2']);
    expect(Object.keys(plan.foodScores).length).toBeGreaterThan(0);
    expect(plan.favour.length).toBeGreaterThan(0);
    for (const f of [...plan.favour, ...plan.goEasy]) for (const r of f.reasons) expect(r).toMatchObject({ basis: 'tradition', lens: 'season' });
    // winter leans warm; six months on it leans the other way
    expect(lensOf(plan, 'season').summary.en).toMatch(/^Minor Snow\./);
    expect(plan.foodScores['ginger-raw']).toBe(1);
    expect(plan.foodScores['watermelon-raw']).toBe(-1);
    const july = personal(temperate, {}, SUMMER);
    expect(lensOf(july, 'season').summary.en).toMatch(/^Minor Heat\./);
    expect(july.foodScores['watermelon-raw']).toBe(1);
    expect(plan.balanceNote).toBeNull();
  });

  test('in the tropics the season lens is not in play, and with nothing else on no food is scored', () => {
    const plain = { ...emptyProfile('SG', WINTER) };
    for (const profile of [tropical, plain]) {
      const plan = personal(profile);
      expect(profile.climate).toBe('tropical');
      expect(lensOf(plan, 'season')).toMatchObject({ basis: 'tradition', active: false, weight: 0 });
      expect(lensOf(plan, 'season').summary.en).toMatch(/tropical climate/);
      expect(plan.lenses.filter((l) => l.active).map((l) => l.id)).toEqual(['engine']);
      expect(plan.pushes).toEqual([]);
      expect(plan.foodScores).toEqual({});
      expect(plan.matches).toEqual({});
      expect(plan.favour).toEqual([]);
      expect(plan.goEasy).toEqual([]);
      expect(plan.balanceNote).toBeNull();
    }
  });

  test('a lens the person switched off is out, the season included', () => {
    const plan = personal(temperate, { off: ['season'] });
    expect(lensOf(plan, 'season')).toMatchObject({ active: false, weight: 0, summary: { en: 'Switched off.' } });
    expect(plan.foodScores).toEqual({});
    expect(plan.favour).toEqual([]);
    expect(plan.dayNotes.filter((n) => n.lens === 'season')).toEqual([]);
    // the same for each of the others: switched off, the plan is the plan without it
    const chosen: LensSetting = { constitution: only('damp_heat'), weather: preset('cold-windy'), symbolic: { bazi: { favourable: ['water'] }, sunSign: sign('air'), ziwei: bureau('earth'), tarot: TAROT } };
    const all = personal(temperate, { ...chosen, off: LENS_IDS });
    expect(all.lenses.filter((l) => l.active).map((l) => l.id)).toEqual(['engine']);
    expect(all.foodScores).toEqual({});
    expect(all.dayNotes).toEqual([]);
    for (const id of ['constitution', 'weather', 'bazi', 'sun_sign', 'ziwei'] as const) {
      const without = personal(temperate, { ...chosen, off: [id] });
      expect(lensOf(without, id).active, id).toBe(false);
      expect(without.pushes.filter((p) => p.lens === id), id).toEqual([]);
      expect(personal(temperate, chosen).pushes.filter((p) => p.lens === id).length, id).toBeGreaterThan(0);
    }
  });

  test('a yang-deficient constitution puts warming foods above cold-natured ones', () => {
    for (const profile of [tropical, temperate]) {
      const plan = personal(profile, { constitution: only('yang_deficient') });
      expect(must(plan.foodScores['ginger-raw'])).toBeGreaterThan(0);
      expect(must(plan.foodScores['watermelon-raw'])).toBeLessThan(0);
      expect(plan.favour.map((f) => f.foodId)).not.toContain('watermelon-raw');
      expect(plan.goEasy.map((f) => f.foodId)).not.toContain('ginger-raw');
      // the two lists are the two ends of one ranking
      expect(Math.min(...plan.favour.map((f) => f.score))).toBeGreaterThan(Math.max(...plan.goEasy.map((f) => f.score)));
      expect(must(plan.foodScores['ginger-raw'])).toBeGreaterThanOrEqual(Math.min(...plan.favour.map((f) => f.score)));
      expect(must(plan.foodScores['watermelon-raw'])).toBeLessThanOrEqual(Math.max(...plan.goEasy.map((f) => f.score)));
      expect(lensOf(plan, 'constitution')).toMatchObject({ basis: 'tradition', active: true, weight: 3 });
    }
    // in a northern winter, with the season agreeing, ginger is among the foods put forward
    expect(personal(temperate, { constitution: only('yang_deficient') }).favour.map((f) => f.foodId)).toContain('ginger-raw');
    const plan = personal(tropical, { constitution: only('yang_deficient') });
    for (const f of plan.favour) expect(['warm', 'hot'], f.foodId).toContain(natureOf(f.foodId));
    for (const f of plan.goEasy) expect(['cool', 'cold'], f.foodId).toContain(natureOf(f.foodId));
    for (const f of [...plan.favour, ...plan.goEasy]) for (const r of f.reasons) expect(r).toMatchObject({ basis: 'tradition', lens: 'constitution' });
    expect(must(plan.favour[0]).reasons.map((r) => r.text.en).join(' ')).toMatch(/the constitution you chose \(yang-deficient\)/);
  });

  test('a yin-deficient constitution does the opposite: moistening and cooling foods above pungent ones', () => {
    const plan = personal(tropical, { constitution: only('yin_deficient') });
    expect(must(plan.foodScores['pear-raw'])).toBeGreaterThan(0);
    expect(must(plan.foodScores['tofu-soft'])).toBeGreaterThan(0);
    expect(must(plan.foodScores['chili-red-raw'])).toBeLessThan(0);
    expect(must(plan.foodScores['black-pepper'])).toBeLessThan(0);
    for (const f of plan.favour) expect(foodTraits(f.foodId).qualities.includes('moistening') || natureOf(f.foodId) === 'cool', f.foodId).toBe(true);
    for (const f of plan.goEasy) expect(foodTraits(f.foodId).qualities.includes('pungent') || natureOf(f.foodId) === 'hot', f.foodId).toBe(true);
    // the two constitutions disagree about the same two foods
    const yang = personal(tropical, { constitution: only('yang_deficient') });
    expect(must(yang.foodScores['chili-red-raw'])).toBeGreaterThan(must(yang.foodScores['pear-raw']));
    expect(must(plan.foodScores['pear-raw'])).toBeGreaterThan(must(plan.foodScores['chili-red-raw']));
  });

  test('a second tendency counts for half of the leading one', () => {
    const plan = personal(tropical, { constitution: { primary: 'yang_deficient', secondary: ['yin_deficient'] } });
    expect(plan.pushes.map((p) => p.weight)).toEqual([LENS_WEIGHTS.constitution, LENS_WEIGHTS.constitution * SECONDARY_SHARE]);
    // warm ginger (wanted by the first, not by the second) still leads cool pear (the reverse)
    expect(must(plan.foodScores['ginger-raw'])).toBeGreaterThan(must(plan.foodScores['pear-raw']));
    expect(lensOf(plan, 'constitution').summary.en).toMatch(/Also in play: Yin-deficient/);
  });

  test.each(ELEMENTS)('BaZi favouring %s alone lifts only the foods of that colour, and says it is symbolic', (element) => {
    const plan = personal(tropical, { symbolic: { bazi: { favourable: [element] } } });
    const lifted = Object.keys(plan.foodScores).filter((id) => (plan.foodScores[id] ?? 0) > 0);
    expect(lifted.length).toBeGreaterThan(5);
    expect(lifted.filter((id) => foodTraits(id).colour !== element)).toEqual([]);
    expect(Object.values(plan.foodScores).filter((score) => score < 0)).toEqual([]);
    expect(plan.goEasy).toEqual([]);
    expect(plan.favour.length).toBeGreaterThan(0);
    for (const f of plan.favour) {
      expect(f.reasons.length, f.foodId).toBeGreaterThan(0);
      for (const r of f.reasons) expect(r, f.foodId).toMatchObject({ basis: 'symbolic', lens: 'bazi' });
    }
    expect(lensOf(plan, 'bazi')).toMatchObject({ basis: 'symbolic', active: true, weight: 1 });
    expect(lensOf(plan, 'bazi').summary.en).toMatch(/says nothing about what your body needs/);
    expect(plan.lenses.filter((l) => l.active).map((l) => l.id)).toEqual(['engine', 'bazi']);
  });

  test('a sun sign and a Zi Wei bureau are symbolic too, and all three chart lenses together weigh less than a constitution', () => {
    const ziwei = personal(tropical, { symbolic: { ziwei: bureau('water') } });
    expect(Object.keys(ziwei.foodScores).filter((id) => foodTraits(id).colour !== 'water')).toEqual([]);
    for (const e of SIGN_ELEMENTS) {
      const sun = personal(tropical, { symbolic: { sunSign: sign(e) } });
      expect(sun.pushes.map((p) => `${p.lens}:${p.basis}:${p.weight}`), e).toEqual(['sun_sign:symbolic:1']);
      expect(sun.favour.length, e).toBeGreaterThan(0);
      for (const f of sun.favour) for (const r of f.reasons) expect(r, e).toMatchObject({ basis: 'symbolic', lens: 'sun_sign' });
      expect(lensOf(sun, 'sun_sign').summary.en, e).toMatch(/kept as symbolism/);
    }
    // a fire chart on every count against a yang-deficient constitution: warm ginger stays ahead of red, cold watermelon
    const chart: SymbolicInput = { bazi: { favourable: ['fire'] }, sunSign: sign('fire'), ziwei: bureau('fire') };
    const both = personal(tropical, { constitution: only('yang_deficient'), symbolic: chart });
    expect(must(both.foodScores['watermelon-raw'])).toBeLessThan(0);
    expect(must(both.foodScores['ginger-raw'])).toBeGreaterThan(0);
    const reasons = both.favour.flatMap((f) => f.reasons);
    expect(reasons.some((r) => r.basis === 'symbolic')).toBe(true);
    for (const r of reasons) expect(r.basis).toBe(r.lens === 'constitution' ? 'tradition' : 'symbolic');
  });

  test('a tarot card adds a theme for the day and moves no food', () => {
    for (const setting of [{}, { constitution: only('damp_heat'), weather: preset('hot-dry'), symbolic: { bazi: { favourable: ['metal'] as Element5[] } } }] as LensSetting[]) {
      const without = personal(temperate, setting);
      const withCard = personal(temperate, { ...setting, symbolic: { ...setting.symbolic, tarot: TAROT } });
      expect(withCard.foodScores).toEqual(without.foodScores);
      expect(withCard.pushes).toEqual(without.pushes);
      expect(withCard.favour).toEqual(without.favour);
      expect(withCard.goEasy).toEqual(without.goEasy);
      expect(withCard.teas).toEqual(without.teas);
      expect(withCard.movement).toEqual(without.movement);
      const notes = withCard.dayNotes.filter((n) => n.lens === 'tarot');
      expect(notes).toHaveLength(1);
      expect(must(notes[0])).toMatchObject({ basis: 'symbolic' });
      expect(must(notes[0]).text.en).toContain('The Star');
      expect(must(notes[0]).text.zh).toContain('星星');
      expect(withCard.dayNotes.filter((n) => n.lens !== 'tarot')).toEqual(without.dayNotes);
      expect(lensOf(withCard, 'tarot')).toMatchObject({ basis: 'symbolic', active: true, weight: 0 });
      expect(lensOf(withCard, 'tarot').summary.en).toMatch(/it chooses no food/);
      expect(lensOf(without, 'tarot').active).toBe(false);
    }
  });

  test('when the lenses pull apart the plan says so, and the heavier side leads', () => {
    for (const id of ['hot-humid', 'hot-dry']) {
      const plan = personal(temperate, { constitution: only('yang_deficient'), weather: preset(id) });
      const note = must(plan.balanceNote, 'a balance note');
      expect(note.en).toMatch(/pull in different directions/);
      expect(note.en).toMatch(/constitution.*towards warming foods, weather towards cooling ones/);
      expect(note.en).toMatch(/constitution 3, weather 2, season 2, each chart lens 1/);
      expect(note.zh).toMatch(CJK);
      // constitution (3) and the winter season (2) outweigh the heat (2)
      expect(must(plan.foodScores['ginger-raw'])).toBeGreaterThan(0);
      expect(must(plan.foodScores['ginger-raw'])).toBeLessThan(1);
    }
    expect(personal(tropical, { constitution: only('yang_deficient'), weather: preset('hot-humid') }).balanceNote).not.toBeNull();
    // everything agreeing, or nothing chosen: no note
    expect(personal(temperate, { constitution: only('yang_deficient'), weather: preset('cold-dry') }).balanceNote).toBeNull();
    expect(personal(temperate, { constitution: only('yang_deficient'), weather: preset('cold-windy'), symbolic: { sunSign: sign('water') } }).balanceNote).toBeNull();
    expect(personal(temperate, { constitution: only('damp_heat'), weather: preset('hot-humid') }, SUMMER).balanceNote).toBeNull();
    expect(personal(tropical).balanceNote).toBeNull();
  });

  test('hot weather brings the cited advice on drinking and exertion as science, and the traditional idea as tradition', () => {
    const plan = personal(temperate, { weather: preset('hot-humid') }, SUMMER);
    const science = plan.dayNotes.filter((n) => n.basis === 'science');
    expect(science.map((n) => n.quote)).toEqual(HOT_WEATHER_ADVICE.map((line) => line.quote));
    for (const n of science) expect(n.source?.url).toMatch(/^https:\/\/www\.who\.int\//);
    expect(plan.dayNotes.some((n) => n.basis === 'practical' && n.text.en === FLUID_CAVEAT.en)).toBe(true);
    expect(plan.dayNotes.filter((n) => n.basis === 'tradition' && n.lens === 'weather').length).toBeGreaterThanOrEqual(1);
    expect(lensOf(plan, 'weather')).toMatchObject({ active: true, weight: 2 });
    expect(plan.pushes.filter((p) => p.lens === 'weather').reduce((sum, p) => sum + p.weight, 0)).toBe(LENS_WEIGHTS.weather);
    // mild weather has nothing to say about food
    const mild = personal(temperate, { weather: preset('mild') });
    expect(lensOf(mild, 'weather')).toMatchObject({ active: true, weight: 0 });
    expect(mild.pushes.filter((p) => p.lens === 'weather')).toEqual([]);
    expect(mild.dayNotes.filter((n) => n.lens === 'weather')).toEqual([]);
  });

  const minor = person('US', { birthYear: 2010, goal: 'lose_weight', weightGoal: TARGET });
  const handedIn: LensSetting = { constitution: { primary: 'yang_deficient', secondary: ['qi_deficient'] }, weather: preset('hot-humid'), symbolic: { bazi: { favourable: ['fire'] }, sunSign: sign('fire'), ziwei: bureau('water') } };

  test('under 18: no tradition or chart symbolism reaches the plan, there are no teas and no movement outline', () => {
    const plan = personal(minor, handedIn);
    for (const id of ['constitution', 'season', 'bazi', 'sun_sign', 'ziwei'] as const) expect(lensOf(plan, id), id).toMatchObject({ active: false, weight: 0 });
    expect(plan.pushes).toEqual([]);
    expect(plan.foodScores).toEqual({});
    expect(plan.favour).toEqual([]);
    expect(plan.goEasy).toEqual([]);
    expect(plan.balanceNote).toBeNull();
    expect(plan.teas).toEqual([]);
    expect(plan.teaNotes).toEqual([]);
    expect(plan.movement.mode).toBe('withheld');
    expect(plan.movement.suggestions).toEqual([]);
    expect(plan.weight).toMatchObject({ status: 'withheld', dailyDeficitKcal: null });
    expect(plan.notices.map((n) => n.code)).toContain('wellness_minor');
    // what is left is science: the hot-weather advice, which applies at any age
    expect(reasonsOf(plan).filter((r) => r.basis === 'tradition' || r.basis === 'symbolic')).toEqual([]);
    expect(plan.dayNotes.filter((n) => n.basis === 'science').length).toBe(HOT_WEATHER_ADVICE.length);
  });

  // The two tests below hold the same rule to the letter, for the two lenses that score no food: under 18 every
  // tradition and symbolic lens is inactive, whatever was handed in.
  test('under 18: a tarot card is a symbolic lens like the others and stays out', () => {
    const plan = personal(minor, { symbolic: { tarot: TAROT } });
    expect(plan.lenses.filter((l) => l.basis === 'symbolic' && l.active).map((l) => l.id)).toEqual([]);
    expect(plan.dayNotes.filter((n) => n.basis === 'symbolic')).toEqual([]);
  });

  test('under 18: no lens labelled tradition is shown as active, the weather included', () => {
    const plan = personal(minor, handedIn);
    expect(plan.lenses.filter((l) => l.basis === 'tradition' && l.active).map((l) => l.id)).toEqual([]);
  });

  test('every reason in every plan says which of the four kinds it is, in both languages, and a quoted guideline names its page', () => {
    expect(audit().badReasons).toEqual([]);
    // all four kinds do occur across the matrix
    for (const basis of BASES) expect(audit().reasonsByBasis[basis], basis).toBeGreaterThan(100);
    // and a plan with every part filled in, looked at one reason at a time
    const full = person('US', { birthYear: 1958, goal: 'lose_weight', weightGoal: TARGET, weights: [{ date: '2026-11-15', kg: 70 }, { date: '2026-11-22', kg: 68.5 }, { date: '2026-11-29', kg: 67 }, { date: '2026-12-06', kg: 65.5 }] });
    const plan = personal(full, EVERYTHING);
    expect(plan.weight?.status).toBe('active');
    const parts = { favour: plan.favour.flatMap((f) => f.reasons), goEasy: plan.goEasy.flatMap((f) => f.reasons), dayNotes: plan.dayNotes, teas: plan.teas.flatMap((t) => t.reasons), suggestions: plan.movement.suggestions.flatMap((s) => s.reasons), adaptations: plan.movement.adaptations, adjustments: plan.weight?.adjustments ?? [], weightSuggestions: plan.weight?.suggestions ?? [] };
    for (const [part, reasons] of Object.entries(parts)) {
      expect(reasons.length, part).toBeGreaterThan(0);
      for (const r of reasons) expect(reasonProblems(r), `${part}: ${r.text.en}`).toEqual([]);
    }
    const quoted = reasonsOf(plan).filter((r) => r.quote !== undefined);
    expect(quoted.length).toBeGreaterThanOrEqual(5);
    for (const r of quoted) {
      expect(r.basis).toBe('science');
      expect(r.source?.url).toMatch(/^https:\/\//);
    }
    expect(new Set(reasonsOf(plan).map((r) => r.basis))).toEqual(new Set(BASES));
  });

  test('with an active weight plan the teas and the favoured foods carry a science note about energy, and nothing promises slimming', () => {
    const p = person('US', { goal: 'lose_weight', weightGoal: TARGET });
    const plan = personal(p, { constitution: only('yang_deficient') });
    expect(plan.weight?.status).toBe('active');
    expect(plan.teas.length).toBeGreaterThan(0);
    for (const t of plan.teas) expect(t.reasons.filter((r) => r.basis === 'science' && r.lens === 'goal'), t.tea.id).toHaveLength(1);
    expect(plan.teaNotes).toContain(TEA_NOTES.noSlimming);
    expect(plan.teaNotes).toContain(TEA_NOTES.noDecoctions);
    for (const f of plan.favour) {
      const kcal = must(getFood(f.foodId)).per100g.energy_kcal;
      const notes = f.reasons.filter((r) => r.basis === 'science' && r.lens === 'goal');
      if (kcal !== null && kcal >= 400) expect(must(notes[0], f.foodId).text.en).toMatch(/^Energy-dense/);
      else if (kcal !== null && kcal <= 60) expect(must(notes[0], f.foodId).text.en).toMatch(/filling for few calories/);
      else expect(notes, f.foodId).toEqual([]);
    }
    // the same person holding their weight: tradition only
    const holding = personal(person('US', { goal: 'maintain', weightGoal: TARGET }), { constitution: only('yang_deficient') });
    expect(holding.weight?.status).toBe('paused');
    expect([...holding.teas.flatMap((t) => t.reasons), ...holding.favour.flatMap((f) => f.reasons)].filter((r) => r.basis === 'science')).toEqual([]);
    expect(holding.teaNotes).not.toContain(TEA_NOTES.noSlimming);
  });

  test('why a dish fits is told ingredient by ingredient, labelled by the lens it comes from', () => {
    const plan = personal(temperate, { constitution: only('yang_deficient'), symbolic: { bazi: { favourable: ['fire'] } } });
    const dish = { ingredients: [{ food: 'ginger-raw' }, { food: 'tomato-raw' }, { food: 'watermelon-raw' }, { food: 'water' }] } as Parameters<typeof mealRationale>[0];
    const why = mealRationale(dish, plan);
    expect(why.length).toBeGreaterThanOrEqual(3);
    for (const r of why) {
      expect(reasonProblems(r)).toEqual([]);
      expect(r.basis).toBe(r.lens === 'bazi' ? 'symbolic' : 'tradition');
    }
    expect(why.some((r) => r.lens === 'constitution' && /^Fits .*ginger/.test(r.text.en))).toBe(true);
    expect(why.some((r) => r.lens === 'bazi' && /^Fits .*tomato/.test(r.text.en))).toBe(true);
    expect(why.some((r) => r.lens === 'constitution' && /^Less of a fit .*watermelon/.test(r.text.en))).toBe(true);
    // no lens, no view
    expect(mealRationale(dish, personal(tropical))).toEqual([]);
  });
});

// ------------------------------------------------------------------------------------------------ 9. the meal planner

describe('the meal planner with the lenses', () => {
  const profile = person('US', { constraints: { ...NO_CONSTRAINTS, allergens: ['peanut', 'crustacean', 'mollusc'] } });
  const base = lazy((): PlanRequest => ({ targets: must(targetsOf(profile), 'targets'), constraints: effectiveConstraints(profile), prefs: toMealPrefs(profile, WINTER), seed: 7 }));
  const lenses = lazy(() => personal(profile, { constitution: only('yang_deficient'), weather: preset('cold-dry') }));
  const steeredRequest = lazy((): PlanRequest => ({ ...base(), tradition: { scores: lenses().foodScores } }));
  const plain = lazy(() => ok(planDay(base())));
  const steered = lazy(() => ok(planDay(steeredRequest())));
  const objectives = (w: Readonly<Record<string, number>>) => Object.entries(w).filter(([k]) => k !== 'repetition');

  test('the published weights apply until tradition scores are handed in', () => {
    expect(weightsFor({})).toBe(WEIGHTS);
    expect(weightsFor({ tradition: { scores: {} } })).toBe(WEIGHTS);
    expect(weightsFor({ tradition: { scores: { 'ginger-raw': 0.4 } } })).toBe(PERSONAL_WEIGHTS);
    expect(weightsFor(steeredRequest())).toBe(PERSONAL_WEIGHTS);
    expect(weightsFor(base())).toBe(WEIGHTS);
  });

  test('both sets of weights add up to 100, and the 50 points of nutrition and guideline agreement are the same in each', () => {
    for (const w of [WEIGHTS, PERSONAL_WEIGHTS]) {
      expect(objectives(w).reduce((sum, [, points]) => sum + points, 0)).toBe(100);
      expect(w.nutrition).toBe(30);
      expect(w.evidence).toBe(20);
      expect(w.repetition).toBe(10);
    }
    expect(Object.keys(PERSONAL_WEIGHTS).sort()).toEqual(Object.keys(WEIGHTS).sort());
    expect(PERSONAL_WEIGHTS.seasonality).toBe(15);
    expect(WEIGHTS.seasonality).toBe(5);
    // the ten extra points come from preference, cultural fit, affordability and diversity, and from nowhere else
    for (const k of ['preference', 'cultural', 'affordability', 'diversity'] as const) expect(PERSONAL_WEIGHTS[k], k).toBeLessThan(WEIGHTS[k]);
    expect(PERSONAL_WEIGHTS.seasonality).toBeLessThan(PERSONAL_WEIGHTS.nutrition);
  });

  test('how well a dish fits: 0 without scores, always inside −1 to 1, and water does not count', () => {
    const dish = [{ food: 'ginger-raw', grams: 9 }, { food: 'rice-white-cooked', grams: 100 }, { food: 'water', grams: 500 }];
    expect(traditionFit(dish, {})).toBe(0);
    expect(traditionFit([], { 'ginger-raw': 1 })).toBe(0);
    expect(traditionFit([{ food: 'water', grams: 500 }], { water: 1 })).toBe(0);
    // ingredients weigh by the square root of their grams: (3 × 1 + 10 × 0) / 13
    expect(traditionFit(dish, { 'ginger-raw': 1 })).toBeCloseTo(3 / 13, 10);
    expect(traditionFit(dish, { 'ginger-raw': 1, water: -1 })).toBeCloseTo(3 / 13, 10);
    expect(traditionFit(dish, { 'ginger-raw': 1, 'rice-white-cooked': -1 })).toBeCloseTo(-7 / 13, 10);
    expect(traditionFit([{ food: 'ginger-raw', grams: 0 }, { food: 'rice-white-cooked', grams: -5 }], { 'ginger-raw': 1, 'rice-white-cooked': 1 })).toBe(0);
    // scores that should never occur still cannot push it outside the range
    expect(traditionFit(dish, { 'ginger-raw': 50, 'rice-white-cooked': 50 })).toBe(1);
    expect(traditionFit(dish, { 'ginger-raw': -50, 'rice-white-cooked': -50 })).toBe(-1);
    for (const scores of [lenses().foodScores, personal(profile, EVERYTHING).foodScores]) {
      for (const meal of plain().day.meals) {
        const fit = traditionFit(meal.amounts, scores);
        expect(fit).toBeGreaterThanOrEqual(-1);
        expect(fit).toBeLessThanOrEqual(1);
      }
    }
  });

  test('a day planned with the lenses is still inside the energy range and free of every allergen', () => {
    const request = steeredRequest();
    const plan = steered();
    const energy = must(request.targets.energy);
    expect(plan.day.totals.values.energy_kcal).toBeGreaterThanOrEqual(energy.low);
    expect(plan.day.totals.values.energy_kcal).toBeLessThanOrEqual(energy.high);
    expect(foodsOf(plan).length).toBeGreaterThan(5);
    for (const food of foodsOf(plan)) expect(foodAllowed(food, request.constraints), food.id).toBe(true);
    expect(reviewDay(request, plan.day)).toMatchObject({ feasible: true, violations: [] });
    expect(plan.score.weights).toBe(PERSONAL_WEIGHTS);
    for (const part of Object.values(plan.score.parts)) {
      expect(part).toBeGreaterThanOrEqual(0);
      expect(part).toBeLessThanOrEqual(1);
    }
    // the targets the request carried are the ones the engine computes with no lens at all
    expect(request.targets).toEqual(targetsOf(profile));
  });

  test('its explanation still says that cultural content played no part in the numbers, and names what the lenses did do', () => {
    const based = must(steered().explanation[2]);
    expect(based.question.en).toBe('What is it based on?');
    expect(based.answer.en).toContain('Cultural or astrological content played no part in the numbers.');
    expect(based.answer.en).toMatch(/up to 15 of the 100 points went to how well the dishes match the lenses you switched on \(constitution, season, weather, chart symbolism\)/);
    expect(based.answer.en).toMatch(/The 50 points for nutrition and guideline agreement are the same with or without them\./);
    expect(based.answer.zh).toContain('任何文化或命理内容都不参与这些数字的计算。');
    expect(based.answer.zh).toMatch(/你开启的视角.体质、时令、天气、命盘象征.的相合程度/);
    // without them the sentence stands alone
    const unsteered = must(plain().explanation[2]);
    expect(unsteered.answer.en).toContain('Cultural or astrological content played no part in the numbers.');
    expect(unsteered.answer.en).not.toMatch(/lenses/);
  });

  test('a request without lenses and one with an empty score sheet give the identical day', () => {
    const empty = ok(planDay({ ...base(), tradition: { scores: {} } }));
    expect(storeDay(empty.day)).toEqual(storeDay(plain().day));
    expect(empty.score).toEqual(plain().score);
    expect(empty.explanation).toEqual(plain().explanation);
    expect(empty.notices).toEqual(plain().notices);
    expect(plain().score.weights).toBe(WEIGHTS);
    expect(plain().score.parts.seasonality).toBe(0.5);
  });

  test('for a yang-deficient person on a cold day the seasonality part moves off its neutral 0.5, and it is the only part that does', () => {
    expect(steered().score.parts.seasonality).not.toBe(0.5);
    // one and the same day, scored with and without the lenses
    const day = steered().day;
    const without = reviewDay(base(), day);
    const withLenses = reviewDay(steeredRequest(), day);
    expect(without.score.parts.seasonality).toBe(0.5);
    expect(withLenses.score.parts.seasonality).toBe(steered().score.parts.seasonality);
    for (const k of Object.keys(without.score.parts) as Objective[]) if (k !== 'seasonality') expect(withLenses.score.parts[k], k).toBe(without.score.parts[k]);
    expect(withLenses.feasible).toBe(without.feasible);
    expect(withLenses.violations).toEqual(without.violations);
    expect(withLenses.notices).toEqual(without.notices);
    for (const score of [without.score, withLenses.score]) {
      const total = (Object.keys(score.parts) as Objective[]).reduce((sum, k) => sum + score.weights[k] * score.parts[k], 0) - score.weights.repetition * score.repetition;
      expect(score.total).toBeCloseTo(total, 9);
    }
  });

  test('no score sheet, however lopsided, buys an allergen or moves the day outside the range', () => {
    const request = base();
    const targetsBefore = structuredClone(request.targets);
    // the worst a lens could do: everything the person must not eat scored +1, everything else −1
    const scores = Object.fromEntries(FOODS.map((food) => [food.id, foodAllowed(food, request.constraints) ? -1 : 1]));
    expect(Object.values(scores).filter((s) => s === 1).length).toBeGreaterThan(5);
    const plan = ok(planDay({ ...request, tradition: { scores } }));
    for (const food of foodsOf(plan)) expect(foodAllowed(food, request.constraints), food.id).toBe(true);
    const energy = must(request.targets.energy);
    expect(plan.day.totals.values.energy_kcal).toBeGreaterThanOrEqual(energy.low);
    expect(plan.day.totals.values.energy_kcal).toBeLessThanOrEqual(energy.high);
    expect(request.targets).toEqual(targetsBefore);
    expect(plan.rules).toEqual(plain().rules);
  });

  test('a weight-loss day stays inside the engine\'s deficit range with the lenses on', () => {
    const p = person('SG', { goal: 'lose_weight', weightGoal: { ...TARGET, pace: 'gentle' }, constraints: { ...NO_CONSTRAINTS, pattern: 'vegetarian' } });
    const targets = must(targetsOf(p));
    const energy = must(targets.energy);
    expect(energy.adjustmentKcal).toBe(-250);
    const scores = personal(p, { constitution: only('damp_heat'), weather: preset('hot-humid'), symbolic: { bazi: { favourable: ['wood'] }, ziwei: bureau('metal') } }).foodScores;
    const plan = ok(planDay({ targets, constraints: effectiveConstraints(p), prefs: toMealPrefs(p, WINTER), seed: 3, tradition: { scores } }));
    expect(plan.day.totals.values.energy_kcal).toBeGreaterThanOrEqual(energy.low);
    expect(plan.day.totals.values.energy_kcal).toBeLessThanOrEqual(energy.high);
    expect(energy.low).toBeGreaterThanOrEqual(SAFETY_POLICY.energyFloorKcal.female);
    for (const food of foodsOf(plan)) expect(foodAllowed(food, effectiveConstraints(p)), food.id).toBe(true);
    expect(targets).toEqual(targetsOf(p));
  });
});

// ------------------------------------------------------------------------------------------------ 10. the conversation

describe('the personal plan in a conversation', () => {
  const p = person('US', { goal: 'lose_weight', weightGoal: TARGET });
  const plan = lazy(() => personal(p, { constitution: only('yang_deficient'), weather: preset('hot-humid'), symbolic: { bazi: { favourable: ['fire'] }, tarot: TAROT } }));
  /** Every [label] in the block: at the head of a line, or in front of a reason inside a nested one. */
  const labelsIn = (text: string) => [...text.matchAll(/\[([^\]]+)\]/g)].map((m) => must(m[1]));

  test('the block opens with its heading and labels each line with its kind of reason', () => {
    const text = buildPersonalContext(plan(), 'en');
    const lines = text.split('\n');
    expect(must(lines[0])).toMatch(/^## Personal plan/);
    expect(must(lines[0])).toMatch(/takes no part in any number/);
    for (const line of lines.slice(1)) expect(line).toMatch(/^( {2})?- \S/);
    const english = BASES.map((b) => BASIS_LABELS[b].en);
    const used = labelsIn(text);
    expect(used.filter((label) => !english.includes(label))).toEqual([]);
    expect([...new Set(used)].sort()).toEqual([...english].sort());
    // the notes for the day and the movement adaptations arrive whole, each with its label in front
    const shown = [...plan().dayNotes, ...plan().movement.adaptations];
    expect(shown.length).toBeGreaterThan(8);
    for (const r of shown) expect(text).toContain(`[${BASIS_LABELS[r.basis].en}] ${r.text.en}`);
    // and no food, tea or adaptation is named on a nested line without one (the one nested line that is plain arithmetic aside)
    const nested = lines.filter((line) => line.startsWith('  - ') && !/weeks to the target/.test(line));
    expect(nested.length).toBeGreaterThan(15);
    for (const line of nested) expect(line).toMatch(/\[(Science|Practical|Tradition|Symbolic)\] \S/);
    expect(text).toMatch(/^- \[Tradition\] Constitution: Yang-deficient\./m);
    expect(text).toMatch(/^- \[Symbolic\] BaZi: /m);
    expect(text).toMatch(/^- \[Symbolic\] Card of the day, The Star/m);
    expect(text).toMatch(/^- \[Science\] Drink water regularly/m);
    expect(text).toMatch(/^- \[Practical\] If a doctor has told you to limit how much you drink/m);
    // lenses that are not in play, and the engine's own line, are not listed
    expect(text).not.toMatch(/Sun sign|Zi Wei|Nutrition engine/);
    expect(text).toMatch(/all pass the hard requirements/);
    expect(text).toMatch(/a leaning, not a prohibition/);
    expect(text).toMatch(/food-grade ingredients, not prescriptions/);
  });

  test('in Chinese the heading and the labels are Chinese', () => {
    const text = buildPersonalContext(plan(), 'zh');
    expect(must(text.split('\n')[0])).toMatch(/^## 个人方案/);
    const chinese = BASES.map((b) => BASIS_LABELS[b].zh);
    expect(labelsIn(text).filter((label) => !chinese.includes(label))).toEqual([]);
    expect([...new Set(labelsIn(text))].sort()).toEqual([...chinese].sort());
    expect(text).toMatch(/^- \[传统说法\] 体质:阳虚质。/m);
    expect(text).toMatch(/体重目标:62 公斤/);
  });

  test('the deficit line is there by default and left out when calorie numbers are not shown', () => {
    const shown = buildPersonalContext(plan(), 'en');
    const deficit = must(plan().weight?.dailyDeficitKcal);
    expect(shown).toMatch(new RegExp(`^- Weight target: 62 kg .*planned a deficit of about ${deficit} kcal/day`, 'm'));
    expect(shown).toMatch(/Do not suggest a larger deficit or a faster pace\./);
    expect(buildPersonalContext(plan(), 'en', true)).toBe(shown);
    for (const lang of ['en', 'zh'] as const) {
      const hidden = buildPersonalContext(plan(), lang, false);
      expect(hidden).not.toMatch(/kcal|千卡|deficit|缺口/);
      expect(hidden).not.toMatch(/Weight target|体重目标/);
      // what goes is the weight-target entry (the last one, with its nested lines) and the energy estimate beside
      // each activity; nothing else changes
      const full = buildPersonalContext(plan(), lang).split('\n');
      const cut = full.findIndex((line) => /Weight target|体重目标/.test(line));
      expect(cut).toBeGreaterThan(0);
      for (const line of full.slice(cut + 1)) expect(line).toMatch(/^ {2}- /);
      const withoutEstimates = (line: string) => line.replace(/ ?.(?:about|约) \d+ (?:kcal, an estimate|千卡.估算)./g, '');
      expect(hidden.split('\n')).toEqual(full.slice(0, cut).map(withoutEstimates));
      expect(full.slice(0, cut).filter((line) => withoutEstimates(line) !== line)).toHaveLength(1);
    }
  });

  test('a target that is not in effect is said to be so, without a figure', () => {
    const paused = personal(person('US', { goal: 'maintain', weightGoal: TARGET }));
    const text = buildPersonalContext(paused, 'en');
    expect(text).toMatch(/^- Weight target: not in effect \(paused\)\./m);
    expect(text).not.toMatch(/kcal\/day/);
    const young = personal(person('US', { birthYear: 2010, goal: 'lose_weight', weightGoal: TARGET }), { weather: preset('mild') });
    const forMinor = buildPersonalContext(young, 'en');
    expect(forMinor).toMatch(/not in effect \(withheld\)/);
    expect(forMinor).toMatch(/^- Movement: no outline is given\./m);
    expect(forMinor).not.toMatch(/weekly outline|Everyday teas|lean towards|go easy on/);
    expect(forMinor).not.toMatch(/\d\s*kcal/);
  });

  test('the nutrition context carries the block after the engine\'s results, and only when there is a plan', () => {
    const targets = targetsOf(p);
    const withPlan = buildNutritionContext({ lang: 'en', profile: p, targets, plan: null, loggedToday: null, personal: plan() });
    expect(withPlan.indexOf('## Nutrition engine results')).toBe(0);
    expect(withPlan.indexOf('## Personal plan')).toBeGreaterThan(withPlan.indexOf('- Energy target range'));
    expect(withPlan.endsWith(buildPersonalContext(plan(), 'en'))).toBe(true);
    for (const personalPlan of [null, undefined]) expect(buildNutritionContext({ lang: 'en', profile: p, targets, plan: null, loggedToday: null, personal: personalPlan })).not.toMatch(/Personal plan/);
    // where the engine withholds calorie numbers, the block is built without them
    const careful = person('US', { eatingDisorderHistory: true, goal: 'lose_weight', weightGoal: TARGET });
    const context = buildNutritionContext({ lang: 'en', profile: careful, targets: targetsOf(careful), plan: null, loggedToday: null, personal: personal(careful, { constitution: only('yang_deficient') }) });
    expect(context).toMatch(/## Personal plan/);
    expect(context).not.toMatch(/\d\s*kcal/);
  });

  test('the standing rules keep rule 4 and add rule 8 on the personal plan, in both languages', () => {
    const en = nourishRules('en');
    const zh = nourishRules('zh');
    expect(en).toMatch(/^4\. .*a birth chart, BaZi, zodiac sign or solar term must never determine calories, nutrient requirements, medical judgements or therapeutic diets\./m);
    expect(en).toMatch(/^8\. If there is a "Personal plan" section below/m);
    expect(en).toMatch(/^8\. .*marked science, practical, tradition or symbolic.*keep those labels.*never change a number/m);
    expect(en).toMatch(/^8\. .*not a diagnosis.*Do not write herbal formulas or decoctions.*do not say that any tea causes weight loss or treats anything\./m);
    expect(zh).toMatch(/^4\. .*命盘、八字、星座、节气等内容绝不能决定热量、营养素需要量、医学判断或食疗方案。/m);
    expect(zh).toMatch(/^8\. 若下方有"个人方案"一节/m);
    expect(zh).toMatch(/^8\. .*必须保留这些标注.*从不改动任何数字.*不是诊断.*不要开列方剂或汤药/m);
    for (const rules of [en, zh]) expect(rules.split('\n').filter((line) => /^\d+\. /.test(line)).map((line) => line.slice(0, 2))).toEqual(['1.', '2.', '3.', '4.', '5.', '6.', '7.', '8.']);
  });
});

// ------------------------------------------------------------------------------------------------ 11. review cases

describe('cases found in review', () => {
  const adult = (patch: Partial<WellnessPerson> = {}) => wellnessEligibility({ ageYears: 30, lifeStage: 'adult', conditions: [], medications: [], ...patch });
  const moveCtx = (patch: Partial<MoveContext> = {}): MoveContext => ({ ageYears: 30, lifeStage: 'adult', conditions: [], eatingDisorderHistory: false, activity: 'active', goal: 'maintain', weightKg: 70, showEnergy: true, constitution: null, reading: null, ...patch });
  const teasFor = (patch: Partial<TeaContext> = {}) => suggestTeas({ constitution: null, season: null, reading: null, eligibility: adult(), constraints: NO_CONSTRAINTS, weightGoal: false, ...patch }, TEAS.length);
  const weightOf = (p: NourishProfile): WeightPlan => planWeight({ goal: must(p.weightGoal, 'a weight goal'), profileGoal: p.goal, pack: p.residence, heightCm: p.heightCm, weightKg: p.weightKg, weights: p.weights, targets: targetsOf(p), now: WINTER });
  const lensOf = (plan: PersonalPlan, id: LensId) => must(plan.lenses.find((l) => l.id === id), `the ${id} lens`);

  test('a diabetes medicine alone counts like a care-team condition: no herbal brew, a gentle outline', () => {
    const eligibility = adult({ medications: ['diabetes_medication'] });
    expect(eligibility.medicinalRecipes).toBe(false);
    expect(eligibility.notices.map((n) => n.code)).toContain('wellness_condition');
    expect(teasFor({ eligibility }).filter((s) => s.tea.herbal)).toEqual([]);
    const plan = planMovement(moveCtx({ medications: ['diabetes_medication'] }));
    expect(plan.mode).toBe('gentle');
    expect(plan.notices.map((n) => n.code)).toContain('movement_condition');
    expect(plan.suggestions.filter((s) => s.activity.intensity === 'vigorous')).toEqual([]);
    const whole = personal(person('CN', { medications: ['diabetes_medication'] }));
    expect(whole.movement.mode).toBe('gentle');
    expect(whole.teas.filter((s) => s.tea.herbal)).toEqual([]);
  });

  test('without a birth year the herbal items wait, and the movement outline says it is written for adults', () => {
    const eligibility = adult({ ageYears: null });
    expect(eligibility).toMatchObject({ tradition: true, medicinalRecipes: false });
    expect(eligibility.notices.map((n) => n.code)).toEqual(['wellness_age_unknown']);
    const plan = planMovement(moveCtx({ ageYears: null }));
    expect(plan.mode).toBe('standard');
    expect(plan.notices.map((n) => n.code)).toEqual(['movement_age_unknown']);
    const whole = personal(person('CN', { birthYear: null }));
    expect(whole.teas.filter((s) => s.tea.herbal)).toEqual([]);
    expect(whole.teas.length).toBeGreaterThan(0);
  });

  test('under 18 each chart lens says it is for adults, and hot-weather advice stays as science', () => {
    const plan = personal(person('CN', { birthYear: 2010 }), { symbolic: { bazi: { favourable: ['metal'] }, sunSign: sign('earth'), ziwei: bureau('fire'), tarot: TAROT }, weather: preset('hot-humid') });
    for (const id of ['bazi', 'sun_sign', 'ziwei', 'tarot'] as const) expect(lensOf(plan, id)).toMatchObject({ active: false, weight: 0, summary: { en: 'Symbolic lenses are for adults.' } });
    expect(lensOf(plan, 'weather')).toMatchObject({ active: false, weight: 0 });
    expect(plan.dayNotes.some((n) => n.basis === 'science' && n.lens === 'weather')).toBe(true);
    expect(plan.dayNotes.filter((n) => n.basis === 'tradition' || n.basis === 'symbolic')).toEqual([]);
    expect(plan.pushes).toEqual([]);
  });

  test('a constitution that leans no food carries no weight', () => {
    for (const id of ['balanced', 'special'] as const) {
      const plan = personal(person('CN'), { constitution: only(id), off: ['season'] });
      expect(lensOf(plan, 'constitution')).toMatchObject({ active: true, weight: 0 });
      expect(plan.pushes.filter((p) => p.lens === 'constitution')).toEqual([]);
    }
    expect(lensOf(personal(person('CN'), { constitution: only('yang_deficient') }), 'constitution').weight).toBe(LENS_WEIGHTS.constitution);
  });

  test('on a hot day nothing vigorous is suggested, whatever the goal', () => {
    for (const id of ['hot-humid', 'hot-dry']) {
      for (const goal of ['maintain', 'lose_weight', 'performance'] as const) {
        const plan = planMovement(moveCtx({ goal, reading: reading(id) }));
        expect(plan.suggestions.filter((s) => s.activity.intensity === 'vigorous').map((s) => s.activity.id), `${id}, ${goal}`).toEqual([]);
      }
    }
  });

  test('each activity carries a short tradition line; the full advice is given once, with the adaptations', () => {
    const plan = planMovement(moveCtx({ constitution: only('yang_deficient') }));
    const advice = CONSTITUTIONS.yang_deficient.movement.en;
    expect(plan.adaptations.filter((r) => r.text.en.includes(advice))).toHaveLength(1);
    for (const s of plan.suggestions) for (const r of s.reasons) expect(r.text.en, s.activity.id).not.toContain(advice);
    expect(plan.suggestions.some((s) => s.reasons.some((r) => r.basis === 'tradition' && r.lens === 'constitution'))).toBe(true);
  });

  test('a tea’s description is its first reason, labelled as tradition, and is said once', () => {
    const list = teasFor({ constitution: only('yang_deficient'), season: 'winter', reading: reading('cold-dry'), weightGoal: true });
    expect(list.length).toBeGreaterThan(0);
    for (const s of list) {
      expect(must(s.reasons[0])).toMatchObject({ basis: 'tradition', text: s.tea.tradition });
      expect(s.reasons.filter((r) => r.text.en === s.tea.tradition.en)).toHaveLength(1);
    }
  });

  test('among equally scored foods the food groups take turns, so one group does not fill the list', () => {
    for (const pack of PACK_IDS) {
      for (const id of ['yang_deficient', 'yin_deficient', 'phlegm_damp'] as const) {
        const plan = personal(person(pack), { constitution: only(id) });
        for (const list of [plan.favour, plan.goEasy]) {
          // within a run of equal scores, a group's second food never comes before another group's first
          let at = 0;
          while (at < list.length) {
            const score = must(list[at]).score;
            const run = list.slice(at).filter((f, i, all) => all.slice(0, i + 1).every((x) => x.score === score));
            const seen = new Map<string, number>();
            const turns = run.map((f) => {
              const group = requireFood(f.foodId).group;
              const turn = seen.get(group) ?? 0;
              seen.set(group, turn + 1);
              return turn;
            });
            expect(turns, `${pack}, ${id}`).toEqual([...turns].sort((a, b) => a - b));
            at += run.length;
          }
        }
      }
    }
  });

  test('a weight target with no room for a deficit is withheld, with the reason', () => {
    const p = person('US', { birthYear: 1926, heightCm: 140, weightKg: 40, activity: 'inactive', goal: 'lose_weight', weightGoal: { targetKg: 38, pace: 'standard', startKg: 40, startDate: '2026-11-01' } });
    const energy = must(targetsOf(p)?.energy, 'energy targets');
    expect(energy.central).toBe(SAFETY_POLICY.energyFloorKcal.female);
    expect(energy.adjustmentKcal).toBeGreaterThanOrEqual(0);
    expect(energy.basis.en).toMatch(/safety floor/);
    expect(energy.basis.en).not.toMatch(/deficit of about/);
    const plan = weightOf(p);
    expect(plan).toMatchObject({ status: 'withheld', dailyDeficitKcal: null, expectedKgPerWeek: null, weeksToTarget: null, adjustments: [] });
    expect(plan.notices.map((n) => n.code)).toEqual(expect.arrayContaining(['energy_floor', 'goal_no_room']));
  });

  test('when the floor cuts the deficit short, the sentence names the deficit that is planned', () => {
    const p = person('US', { sex: 'male', birthYear: 1956, heightCm: 150, weightKg: 48, activity: 'inactive', goal: 'lose_weight' });
    const energy = must(targetsOf(p)?.energy, 'energy targets');
    expect(energy.central).toBe(SAFETY_POLICY.energyFloorKcal.male);
    const deficit = -energy.adjustmentKcal;
    expect(deficit).toBeGreaterThan(0);
    expect(deficit).toBeLessThan(SAFETY_POLICY.maxDeficitKcal);
    expect(energy.basis.en).toContain(`about ${deficit} kcal`);
    expect(energy.basis.zh).toContain(`${deficit} 千卡`);
  });

  test('no upper figure for the time to target when the low end of the estimate leaves almost no deficit', () => {
    const goal = (pace: WeightGoal['pace']): WeightGoal => ({ targetKg: 65, pace, startKg: 70, startDate: '2026-11-01' });
    const gentle = person('US', { goal: 'lose_weight', weightGoal: goal('gentle') });
    const energy = must(targetsOf(gentle)?.energy, 'energy targets');
    expect(energy.maintenance.low - energy.central).toBeLessThan(WEIGHT_GOAL_POLICY.minProjectableDeficitKcal);
    const slow = weightOf(gentle);
    expect(slow.status).toBe('active');
    expect(must(slow.weeksToTarget).high).toBeNull();
    // wherever an upper figure is given, it is a time a person can plan with
    for (const pack of PACK_IDS) {
      for (const pace of ['gentle', 'standard'] as const) {
        for (const sex of ['female', 'male'] as const) {
          for (const weightKg of [70, 85, 100]) {
            const plan = weightOf(person(pack, { sex, weightKg, goal: 'lose_weight', weightGoal: { targetKg: weightKg - 5, pace, startKg: weightKg, startDate: '2026-11-01' } }));
            if (plan.status !== 'active' || !plan.weeksToTarget) continue;
            const { low, central, high } = plan.weeksToTarget;
            expect(low).toBeLessThanOrEqual(central);
            if (high !== null) {
              expect(high).toBeGreaterThanOrEqual(central);
              expect(high, `${pack}, ${pace}, ${sex}, ${weightKg} kg`).toBeLessThanOrEqual(Math.ceil((5 * KCAL_PER_KG) / (WEIGHT_GOAL_POLICY.minProjectableDeficitKcal * 7)));
            }
          }
        }
      }
    }
  });

  test('the weight plan says each thing once', () => {
    const plan = weightOf(person('US', { goal: 'lose_weight', weightGoal: { targetKg: 65, pace: 'standard', startKg: 70, startDate: '2026-11-01' } }));
    expect(plan.status).toBe('active');
    for (const r of plan.adjustments) {
      const sentences = r.text.en.split(/(?<=\.)\s+/).map((s) => s.trim()).filter(Boolean);
      expect(new Set(sentences).size, r.text.en).toBe(sentences.length);
      expect(r.text.en.match(/deficit of about/g) ?? [], r.text.en).toHaveLength(0);
    }
  });
});
