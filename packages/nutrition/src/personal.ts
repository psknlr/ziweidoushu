/**
 * The personal plan: one day's suggestions for food, drink and movement, and a weight plan where the person set
 * a target, built from everything they chose to bring in, with the reason for every item.
 *
 * The layers, and what each may do:
 *
 *   1. SCIENCE decides. Energy, nutrients, limits, allergens, diet requirements, the health screening and the
 *      safety floors come from the nutrition engine and are computed before this module runs. Nothing below can
 *      change one of them; the tests pin that.
 *   2. TRADITION steers. The constitution the person picked (weight 3; further tendencies half of that), the
 *      weather (2) and the solar term's season (2) each lean the choice between foods that are already
 *      acceptable, the way Chinese food tradition describes: towards warming or cooling foods, moistening or
 *      light ones, and so on.
 *   3. SYMBOLISM colours. The favourable elements of a BaZi reading, the element of a sun sign and the bureau
 *      of a Zi Wei chart (weight 1 each) add a symbolic touch through the five-colour scheme and the old
 *      four-element scheme. A Tarot card contributes a theme for the day and no food at all.
 *
 * A lens is a set of "pushes" (towards some traits, away from others). A food's score is the weighted sum of the
 * pushes it matches, divided by the total weight in play, so it always lies between −1 and 1. The same scores
 * feed the meal planner through one objective worth 15 of its 100 points (PERSONAL_WEIGHTS in optimiser.ts),
 * which is all the influence they have there: no target, limit or hard constraint reads them. Every suggestion
 * carries its reasons, each marked science, practical, tradition or symbolic.
 */
import { CONSTITUTIONS, type ConstitutionId } from './constitution.js';
import { ELEMENT_COLOURS, QUALITY_LABELS, TRADITION_FOODS, foodTraits, type Element5, type Quality } from './food-tradition.js';
import { RECIPES, getFood } from './foodgraph/index.js';
import type { Food, FoodGroup, Recipe } from './foodgraph/schema.js';
import { planMovement, type MovementPlan } from './movement.js';
import { LENS_LABELS, LENS_WEIGHTS, PLAN_PRINCIPLE, SECONDARY_SHARE, reason, type LensId, type Reason, type ReasonBasis, type Text } from './rationale.js';
import { foodAllowed, type Notice } from './safety.js';
import { seasonalFrame, type Season, type SeasonalFrame } from './solar-terms.js';
import type { NutritionTargets } from './targets.js';
import { TEA_NOTES, suggestTeas, type TeaSuggestion } from './teas.js';
import { ageOf, effectiveConstraints, type NourishProfile } from './twin.js';
import { FLUID_CAVEAT, HOT_WEATHER_ADVICE, readWeather, type Weather, type WeatherReading } from './weather.js';
import { planWeight, type WeightGoal, type WeightPlan } from './weight-goal.js';
import { NATURE_LABELS, seasonalFoods, wellnessEligibility, type Nature } from './wellness.js';

export interface ChosenConstitution {
  primary: ConstitutionId;
  secondary: readonly ConstitutionId[];
}

export type SignElement = 'fire' | 'earth' | 'air' | 'water';

/** What the chart side of the product hands over: a few symbols, never a health statement. */
export interface SymbolicInput {
  /** the favourable elements of the BaZi reading, as the chart engine names them */
  bazi?: { favourable: readonly Element5[] } | null;
  sunSign?: { name: Text; element: SignElement } | null;
  /** the five-element bureau (五行局) of the Zi Wei chart */
  ziwei?: { bureau: Element5; name: Text } | null;
  /** the card of the day and its theme, as the Tarot engine words them */
  tarot?: { card: Text; theme: Text } | null;
}

export interface PersonalInput {
  now: Date;
  profile: NourishProfile;
  /** the engine's targets for this person; null while the profile is incomplete */
  targets: NutritionTargets | null;
  constitution: ChosenConstitution | null;
  weather: Weather | null;
  symbolic?: SymbolicInput;
  weightGoal?: WeightGoal | null;
  /** lenses the person switched off */
  off?: readonly LensId[];
}

interface Match {
  natures?: readonly Nature[];
  qualities?: readonly Quality[];
  colours?: readonly Element5[];
  foods?: readonly string[];
}

export interface Push {
  lens: Exclude<LensId, 'engine' | 'goal' | 'tarot'>;
  basis: Extract<ReasonBasis, 'tradition' | 'symbolic'>;
  weight: number;
  towards: Match;
  away: Match;
  /** why this lens leans this way, in a sentence */
  why: Text;
  /** the lens in a few words, for the reason attached to one food or dish: "your constitution (yang-deficient)" */
  short: Text;
}

export interface LensSummary {
  id: LensId;
  basis: ReasonBasis;
  active: boolean;
  title: Text;
  /** what the lens says today; when inactive, why it is not in play */
  summary: Text;
  /** the weight it carries in the food scores; 0 for a lens that scores no food */
  weight: number;
}

export interface FoodSuggestion {
  foodId: string;
  name: Text;
  /** −1 … 1 */
  score: number;
  reasons: Reason[];
}

export interface PersonalPlan {
  date: string;
  principle: Text;
  lenses: LensSummary[];
  /** set when the lenses pull in opposite directions today */
  balanceNote: Text | null;
  pushes: Push[];
  /** foods the lenses lean towards, best first: all of them already pass the person's requirements */
  favour: FoodSuggestion[];
  /** foods tradition would go easy on today; a leaning, not a prohibition */
  goEasy: FoodSuggestion[];
  /** −1 … 1 for every food the lenses have a view on; what the meal planner is given */
  foodScores: Record<string, number>;
  /** which pushes (by index) each food matches */
  matches: Record<string, { towards: number[]; away: number[] }>;
  /** notes for the day: weather, season, the card */
  dayNotes: Reason[];
  teas: TeaSuggestion[];
  teaNotes: Text[];
  movement: MovementPlan;
  weight: WeightPlan | null;
  notices: Notice[];
}

// ------------------------------------------------------------------------------------------------ the lenses

const CONSTITUTION_PUSH: Record<ConstitutionId, { towards: Match; away: Match } | null> = {
  balanced: null,
  qi_deficient: { towards: { qualities: ['strengthening'] }, away: { natures: ['cold'] } },
  yang_deficient: { towards: { natures: ['warm', 'hot'] }, away: { natures: ['cold', 'cool'] } },
  yin_deficient: { towards: { qualities: ['moistening'], natures: ['cool'] }, away: { qualities: ['pungent'], natures: ['hot'] } },
  phlegm_damp: { towards: { qualities: ['draining', 'light'] }, away: { qualities: ['rich'] } },
  damp_heat: { towards: { qualities: ['draining', 'light'], natures: ['cool'] }, away: { qualities: ['rich', 'pungent'], natures: ['hot'] } },
  blood_stasis: { towards: { qualities: ['moving'] }, away: { natures: ['cold'] } },
  qi_stagnation: { towards: { qualities: ['moving'] }, away: { qualities: ['rich'] } },
  // an allergy-prone tendency is a matter of the person's own triggers, which their allergen list already handles
  special: null,
};

const SEASON_PUSH: Record<Season, { towards: Match; away: Match; why: Text }> = {
  spring: { towards: { qualities: ['light'], colours: ['wood'] }, away: { qualities: ['rich'] }, why: { en: 'Spring cooking by tradition turns light and green after winter.', zh: '传统的春季饮食在冬季之后转向清淡与青绿。' } },
  summer: { towards: { natures: ['cool', 'cold'], qualities: ['light', 'draining'] }, away: { qualities: ['rich'], natures: ['hot'] }, why: { en: 'Summer cooking by tradition is light and cooling.', zh: '传统的夏季饮食讲究清淡、清凉。' } },
  autumn: { towards: { qualities: ['moistening'] }, away: { qualities: ['pungent'] }, why: { en: 'Autumn cooking by tradition leans on moistening foods as the air dries.', zh: '传统的秋季饮食在天气转燥时偏重滋润。' } },
  winter: { towards: { natures: ['warm'] }, away: { natures: ['cold'] }, why: { en: 'Winter cooking by tradition is warm and slow-cooked.', zh: '传统的冬季饮食偏温热慢炖。' } },
};

/** The old four-element scheme: each element's qualities, and the foods that were set against them. */
const SIGN_PUSH: Record<SignElement, { towards: Match; qualities: Text; opposite: Text }> = {
  fire: { towards: { natures: ['cool'], qualities: ['moistening'] }, qualities: { en: 'hot and dry', zh: '热而燥' }, opposite: { en: 'cooling, moist', zh: '清凉滋润' } },
  earth: { towards: { natures: ['warm'], qualities: ['moistening'] }, qualities: { en: 'cold and dry', zh: '寒而燥' }, opposite: { en: 'warming, moist', zh: '温暖滋润' } },
  air: { towards: { natures: ['cool'], qualities: ['light'] }, qualities: { en: 'hot and moist', zh: '热而湿' }, opposite: { en: 'cooling, light', zh: '清凉清淡' } },
  water: { towards: { natures: ['warm'], qualities: ['draining'] }, qualities: { en: 'cold and moist', zh: '寒而湿' }, opposite: { en: 'warming, drying', zh: '温暖利湿' } },
};
const SIGN_ELEMENT_NAMES: Record<SignElement, Text> = { fire: { en: 'fire', zh: '火象' }, earth: { en: 'earth', zh: '土象' }, air: { en: 'air', zh: '风象' }, water: { en: 'water', zh: '水象' } };

const SEASON_ZH: Record<Season, string> = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };

interface WeatherPush {
  towards: Match;
  away: Match;
  why: Text;
  short: Text;
}

function weatherPushes(r: WeatherReading): WeatherPush[] {
  const out: WeatherPush[] = [];
  if (r.thermal === 'hot') out.push({ towards: { natures: ['cool', 'cold'], qualities: ['light'] }, away: { natures: ['hot'], qualities: ['rich'] }, why: { en: 'It is hot: tradition eats lighter and cooler in the heat.', zh: '天气炎热:传统上天热时吃得更清淡、更清凉。' }, short: { en: 'today’s heat', zh: '今天的炎热天气' } });
  if (r.thermal === 'cold' || r.thermal === 'cool')
    out.push({
      towards: { natures: ['warm'] },
      away: { natures: ['cold'] },
      why: { en: `It is ${r.thermal} out: tradition turns to warming food and away from cold-natured food.`, zh: `天气${r.thermal === 'cold' ? '寒冷' : '偏凉'}:传统上宜温热之食,少吃寒凉。` },
      short: { en: `today’s ${r.thermal} weather`, zh: `今天${r.thermal === 'cold' ? '寒冷' : '偏凉'}的天气` },
    });
  if (r.humid) out.push({ towards: { qualities: ['draining', 'light'] }, away: { qualities: ['rich'] }, why: { en: 'The air is humid: tradition favours light foods said to drain dampness, and less that is rich or greasy.', zh: '空气潮湿:传统上宜清淡利湿之品,少吃肥甘厚味。' }, short: { en: 'today’s humid air', zh: '今天潮湿的空气' } });
  if (r.dry) out.push({ towards: { qualities: ['moistening'] }, away: { qualities: ['pungent'] }, why: { en: 'The air is dry: tradition favours moistening foods and less that is pungent.', zh: '空气干燥:传统上宜滋润之品,少吃辛辣。' }, short: { en: 'today’s dry air', zh: '今天干燥的空气' } });
  return out;
}

// ------------------------------------------------------------------------------------------------ helpers

const matchOf = (m: Match, traits: ReturnType<typeof foodTraits>): string | null => {
  if (m.foods?.includes(traits.foodId)) return 'food';
  if (traits.nature && m.natures?.includes(traits.nature)) return `nature:${traits.nature}`;
  const quality = traits.qualities.find((q) => m.qualities?.includes(q));
  if (quality) return `quality:${quality}`;
  if (traits.colour && m.colours?.includes(traits.colour)) return `colour:${traits.colour}`;
  return null;
};

const traitText = (hit: string): Text => {
  const [kind, value] = hit.split(':') as [string, string | undefined];
  if (kind === 'nature' && value) return { en: `${NATURE_LABELS[value as Nature].en} in nature`, zh: `性${NATURE_LABELS[value as Nature].zh}` };
  if (kind === 'quality' && value) return { en: QUALITY_LABELS[value as Quality].en, zh: QUALITY_LABELS[value as Quality].zh };
  if (kind === 'colour' && value) return { en: `a ${ELEMENT_COLOURS[value as Element5].colour.en} food`, zh: `${ELEMENT_COLOURS[value as Element5].colour.zh}色食物` };
  return { en: 'a food of the season', zh: '时令食物' };
};

/** Groups a suggestion may come from: whole foods. Sweets, fats, condiments and drinks are never put forward. */
const FAVOUR_GROUPS: readonly FoodGroup[] = ['grains_whole', 'grains_refined', 'starchy_veg', 'vegetables', 'fruit', 'legumes', 'soy_products', 'nuts_seeds', 'meat', 'poultry', 'fish_seafood', 'eggs', 'dairy', 'herbs_spices'];
/** kcal per 100 g from which a food is called energy-dense in a weight plan (a ZiXi convention). */
export const ENERGY_DENSE_KCAL = 400;
const LIGHT_KCAL = 60;

/** How many dishes in the recipe book use each food: a tie-break towards foods a meal plan can actually serve. */
const USED_IN_RECIPES: ReadonlyMap<string, number> = (() => {
  const count = new Map<string, number>();
  for (const recipe of RECIPES) for (const id of new Set(recipe.ingredients.map((i) => i.food))) count.set(id, (count.get(id) ?? 0) + 1);
  return count;
})();

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// ------------------------------------------------------------------------------------------------ the plan

export function buildPersonalPlan(input: PersonalInput): PersonalPlan {
  const { profile, targets, now } = input;
  const off = new Set(input.off ?? []);
  const symbolic = input.symbolic ?? {};
  const age = ageOf(profile, now);
  const eligibility = wellnessEligibility({ ageYears: age, lifeStage: profile.lifeStage, conditions: profile.conditions, medications: profile.medications });
  const constraints = effectiveConstraints(profile);
  const notices: Notice[] = [...eligibility.notices];
  const traditionOk = eligibility.tradition;
  const frame: SeasonalFrame = seasonalFrame(now, { hemisphere: profile.hemisphere, climate: profile.climate });
  const reading = input.weather ? readWeather(input.weather) : null;
  const constitution = input.constitution && traditionOk && !off.has('constitution') ? input.constitution : null;
  const season = traditionOk && !off.has('season') ? frame.localSeason : null;
  const weatherOn = reading !== null && !off.has('weather');

  // ---- collect the pushes
  const pushes: Push[] = [];
  const lenses: LensSummary[] = [];
  const lens = (id: LensId, basis: ReasonBasis, active: boolean, en: string, zh: string, weight = 0) => lenses.push({ id, basis, active, title: LENS_LABELS[id], summary: { en, zh }, weight: active ? weight : 0 });

  lens('engine', 'science', true, targets ? 'Your calories, nutrients, limits and requirements are set by the nutrition engine and are not changed by anything below.' : 'Your nutrition profile is not complete yet, so there are no personal targets; the suggestions below still respect your allergens and diet requirements.', targets ? '你的热量、营养素、限量与饮食要求由营养引擎决定,下面的任何内容都不会改动它们。' : '你的营养资料尚未完善,暂时没有个人目标;以下建议仍会遵守你的过敏原与饮食要求。');

  if (!traditionOk) lens('constitution', 'tradition', false, 'Tradition-based suggestions are for adults.', '基于传统的建议仅面向成年人。');
  else if (!input.constitution) lens('constitution', 'tradition', false, 'No constitution chosen yet. Pick one, or take the informal self-check, to bring this lens in.', '尚未选择体质。选择一种,或做一次非正式自测,即可启用这一视角。');
  else if (off.has('constitution')) lens('constitution', 'tradition', false, 'Switched off.', '已关闭。');
  else if (constitution) {
    const add = (id: ConstitutionId, weight: number) => {
      const p = CONSTITUTION_PUSH[id];
      if (!p) return;
      pushes.push({
        lens: 'constitution',
        basis: 'tradition',
        weight,
        towards: p.towards,
        away: p.away,
        why: { en: `${CONSTITUTIONS[id].name.en}: ${CONSTITUTIONS[id].diet.en}`, zh: `${CONSTITUTIONS[id].name.zh}:${CONSTITUTIONS[id].diet.zh}` },
        short: { en: `the constitution you chose (${CONSTITUTIONS[id].name.en.toLowerCase()})`, zh: `你选择的体质(${CONSTITUTIONS[id].name.zh})` },
      });
    };
    const before = pushes.length;
    add(constitution.primary, LENS_WEIGHTS.constitution);
    for (const id of constitution.secondary) if (id !== constitution.primary) add(id, LENS_WEIGHTS.constitution * SECONDARY_SHARE);
    const c = CONSTITUTIONS[constitution.primary];
    const extra = constitution.secondary.length ? { en: ` Also in play: ${constitution.secondary.map((id) => CONSTITUTIONS[id].name.en).join(', ')}.`, zh: `兼有:${constitution.secondary.map((id) => CONSTITUTIONS[id].name.zh).join('、')}。` } : { en: '', zh: '' };
    lens('constitution', 'tradition', true, `${c.name.en}. ${c.diet.en}${extra.en}`, `${c.name.zh}。${c.diet.zh}${extra.zh}`, pushes.length > before ? LENS_WEIGHTS.constitution : 0);
  }

  if (!traditionOk) lens('season', 'tradition', false, 'Tradition-based suggestions are for adults.', '基于传统的建议仅面向成年人。');
  else if (off.has('season')) lens('season', 'tradition', false, 'Switched off.', '已关闭。');
  else if (!season) lens('season', 'tradition', false, `${frame.term.en}. ${frame.note.en}`, `${frame.term.zh}。${frame.note.zh}`);
  else {
    const p = SEASON_PUSH[season];
    pushes.push({
      lens: 'season',
      basis: 'tradition',
      weight: LENS_WEIGHTS.season,
      towards: { ...p.towards, foods: seasonalFoods(season) },
      away: p.away,
      why: { en: `${frame.term.en} (${season}): ${p.why.en}`, zh: `${frame.term.zh}(${SEASON_ZH[season]}季):${p.why.zh}` },
      short: { en: `the season (${frame.term.en}, ${season})`, zh: `时令(${frame.term.zh},${SEASON_ZH[season]}季)` },
    });
    lens('season', 'tradition', true, `${frame.term.en}. ${frame.theme.en}${frame.relevance === 'mirrored' ? ` ${frame.note.en}` : ''}`, `${frame.term.zh}。${frame.theme.zh}${frame.relevance === 'mirrored' ? frame.note.zh : ''}`, LENS_WEIGHTS.season);
  }

  if (!reading) lens('weather', 'tradition', false, 'No weather given. Describe today’s weather, or switch on live weather for your city.', '尚未提供天气。可以手动描述今天的天气,或开启所在城市的实时天气。');
  else if (off.has('weather')) lens('weather', 'tradition', false, 'Switched off.', '已关闭。');
  else if (!traditionOk) lens('weather', 'tradition', false, 'Tradition-based suggestions are for adults.', '基于传统的建议仅面向成年人。');
  else {
    const list = weatherPushes(reading);
    for (const p of list) pushes.push({ lens: 'weather', basis: 'tradition', weight: LENS_WEIGHTS.weather / list.length, towards: p.towards, away: p.away, why: p.why, short: p.short });
    const where = input.weather?.place ? { en: ` in ${input.weather.place}`, zh: `(${input.weather.place})` } : { en: '', zh: '' };
    lens('weather', 'tradition', true, `${reading.summary.en}${where.en}.${list.length ? '' : ' No leaning for food today.'}`, `${reading.summary.zh}${where.zh}。${list.length ? '' : '今天对食物没有特别的偏向。'}`, list.length ? LENS_WEIGHTS.weather : 0);
  }

  const symbolicOk = traditionOk;
  /** a chart lens that is not in play, with the reason */
  const idle = (id: LensId) => {
    if (!symbolicOk) lens(id, 'symbolic', false, 'Symbolic lenses are for adults.', '象征类视角仅面向成年人。');
    else if (off.has(id)) lens(id, 'symbolic', false, 'Switched off.', '已关闭。');
    else lens(id, 'symbolic', false, 'Choose a saved chart to bring this lens in.', '选择一个已保存的命盘即可启用这一视角。');
  };
  if (symbolic.bazi?.favourable.length && symbolicOk && !off.has('bazi')) {
    const elements = [...new Set(symbolic.bazi.favourable)];
    const en = `Your BaZi reading counts ${elements.map((e) => ELEMENT_COLOURS[e].en).join(' and ')} as favourable. The five-colour scheme pairs ${elements.map((e) => `${ELEMENT_COLOURS[e].en} with ${ELEMENT_COLOURS[e].colour.en} foods`).join(', ')}.`;
    const zh = `你的八字以${elements.map((e) => ELEMENT_COLOURS[e].zh).join('、')}为喜用。五色之说以${elements.map((e) => `${ELEMENT_COLOURS[e].colour.zh}配${ELEMENT_COLOURS[e].zh}`).join('、')}。`;
    pushes.push({ lens: 'bazi', basis: 'symbolic', weight: LENS_WEIGHTS.bazi, towards: { colours: elements }, away: {}, why: { en, zh }, short: { en: 'the favourable elements of your BaZi reading (colour symbolism)', zh: '你八字的喜用五行(五色象征)' } });
    lens('bazi', 'symbolic', true, `${en} A symbolic touch: it says nothing about what your body needs.`, `${zh}仅取其象征意味,并不说明身体需要什么。`, LENS_WEIGHTS.bazi);
  } else idle('bazi');

  if (symbolic.sunSign && symbolicOk && !off.has('sun_sign')) {
    const s = symbolic.sunSign;
    const p = SIGN_PUSH[s.element];
    const en = `${s.name.en} is ${/^[aeiou]/i.test(SIGN_ELEMENT_NAMES[s.element].en) ? 'an' : 'a'} ${SIGN_ELEMENT_NAMES[s.element].en} sign. The old four-element scheme calls ${SIGN_ELEMENT_NAMES[s.element].en} ${p.qualities.en} and sets ${p.opposite.en} foods against it.`;
    const zh = `${s.name.zh}属${SIGN_ELEMENT_NAMES[s.element].zh}星座。古典四元素说认为其性${p.qualities.zh},以${p.opposite.zh}的食物与之相济。`;
    pushes.push({ lens: 'sun_sign', basis: 'symbolic', weight: LENS_WEIGHTS.sun_sign, towards: p.towards, away: {}, why: { en, zh }, short: { en: `your sun sign’s element (${s.name.en}, ${SIGN_ELEMENT_NAMES[s.element].en}; four-element symbolism)`, zh: `你的太阳星座元素(${s.name.zh},${SIGN_ELEMENT_NAMES[s.element].zh};四元素象征)` } });
    lens('sun_sign', 'symbolic', true, `${en} A historical idea, kept as symbolism.`, `${zh}这是历史上的观念,这里只取其象征。`, LENS_WEIGHTS.sun_sign);
  } else idle('sun_sign');

  if (symbolic.ziwei && symbolicOk && !off.has('ziwei')) {
    const z = symbolic.ziwei;
    const en = `Your Zi Wei chart is of the ${z.name.en}. The five-colour scheme pairs ${ELEMENT_COLOURS[z.bureau].en} with ${ELEMENT_COLOURS[z.bureau].colour.en} foods.`;
    const zh = `你的紫微命盘为${z.name.zh}。五色之说以${ELEMENT_COLOURS[z.bureau].colour.zh}配${ELEMENT_COLOURS[z.bureau].zh}。`;
    pushes.push({ lens: 'ziwei', basis: 'symbolic', weight: LENS_WEIGHTS.ziwei, towards: { colours: [z.bureau] }, away: {}, why: { en, zh }, short: { en: `your Zi Wei bureau (${z.name.en}; colour symbolism)`, zh: `你的紫微五行局(${z.name.zh};五色象征)` } });
    lens('ziwei', 'symbolic', true, `${en} Symbolic only.`, `${zh}仅取其象征意味。`, LENS_WEIGHTS.ziwei);
  } else idle('ziwei');

  const tarotOn = Boolean(symbolic.tarot && symbolicOk && !off.has('tarot'));
  if (symbolic.tarot && tarotOn) lens('tarot', 'symbolic', true, `${symbolic.tarot.card.en}: ${symbolic.tarot.theme.en} A theme to reflect on; it chooses no food.`, `${symbolic.tarot.card.zh}:${symbolic.tarot.theme.zh}这是供自省的主题,不参与食物的选择。`);
  else if (!symbolicOk) lens('tarot', 'symbolic', false, 'Symbolic lenses are for adults.', '象征类视角仅面向成年人。');
  else lens('tarot', 'symbolic', false, off.has('tarot') ? 'Switched off.' : 'Draw today’s card in Discover to add a theme for the day.', off.has('tarot') ? '已关闭。' : '在"探索"中抽取今日一牌,可为这一天添一个主题。');

  // ---- score the foods
  const totalWeight = pushes.reduce((s, p) => s + p.weight, 0);
  const foodScores: Record<string, number> = {};
  const matches: PersonalPlan['matches'] = {};
  const hits: Record<string, { towards: { push: number; hit: string }[]; away: { push: number; hit: string }[] }> = {};
  if (totalWeight > 0) {
    const ids = new Set<string>([...TRADITION_FOODS, ...pushes.flatMap((p) => p.towards.foods ?? [])]);
    for (const foodId of ids) {
      const traits = foodTraits(foodId);
      let raw = 0;
      const towards: { push: number; hit: string }[] = [];
      const away: { push: number; hit: string }[] = [];
      pushes.forEach((p, index) => {
        const t = matchOf(p.towards, traits);
        const a = matchOf(p.away, traits);
        if (t) {
          raw += p.weight;
          towards.push({ push: index, hit: t });
        }
        if (a) {
          raw -= p.weight;
          away.push({ push: index, hit: a });
        }
      });
      if (!towards.length && !away.length) continue;
      foodScores[foodId] = Math.round((raw / totalWeight) * 1000) / 1000;
      matches[foodId] = { towards: towards.map((x) => x.push), away: away.map((x) => x.push) };
      hits[foodId] = { towards, away };
    }
  }

  const weightActive = Boolean(input.weightGoal && profile.goal === 'lose_weight' && targets?.energy && targets.eligibility.allowDeficit);
  const describe = (foodId: string, side: 'towards' | 'away'): FoodSuggestion | null => {
    const entry = getFood(foodId);
    const found = hits[foodId];
    if (!entry || !found) return null;
    const list = [...found[side]].sort((a, b) => (pushes[b.push] as Push).weight - (pushes[a.push] as Push).weight).slice(0, 3);
    const reasons: Reason[] = list.map(({ push, hit }) => {
      const p = pushes[push] as Push;
      const trait = traitText(hit);
      const lead = `${trait.en.charAt(0).toUpperCase()}${trait.en.slice(1)}`;
      return side === 'towards'
        ? { basis: p.basis, lens: p.lens, text: { en: `${lead}: fits ${p.short.en}.`, zh: `${trait.zh}:与${p.short.zh}相合。` } }
        : { basis: p.basis, lens: p.lens, text: { en: `${lead}: ${p.short.en} would go easy on it.`, zh: `${trait.zh}:就${p.short.zh}而言宜少吃。` } };
    });
    const kcal = entry.per100g.energy_kcal;
    if (side === 'towards' && weightActive && kcal !== null) {
      if (kcal >= ENERGY_DENSE_KCAL) reasons.push(reason('science', 'goal', `Energy-dense at about ${Math.round(kcal)} kcal per 100 g: a small portion goes a long way inside your calorie range.`, `能量密度高(每 100 克约 ${Math.round(kcal)} 千卡):在你的热量区间内,少量即可。`));
      else if (kcal <= LIGHT_KCAL) reasons.push(reason('science', 'goal', `About ${Math.round(kcal)} kcal per 100 g: filling for few calories.`, `每 100 克约 ${Math.round(kcal)} 千卡:热量低而有饱腹感。`));
    }
    return { foodId, name: { en: entry.names.en, zh: entry.names.zh ?? entry.names.en }, score: foodScores[foodId] ?? 0, reasons };
  };

  const disliked = new Set(profile.dislikedFoods);
  const scored = Object.keys(foodScores).filter((id) => {
    const entry = getFood(id);
    return Boolean(entry && foodAllowed(entry, constraints));
  });
  const density = (id: string) => getFood(id)?.per100g.energy_kcal ?? 0;
  const used = (id: string) => USED_IN_RECIPES.get(id) ?? 0;
  /** Within a run of equally scored foods, food groups take turns, so that one group does not fill the list. */
  const varied = (ids: readonly string[]): string[] => {
    const out: string[] = [];
    for (let i = 0; i < ids.length; ) {
      let j = i;
      while (j < ids.length && foodScores[ids[j] as string] === foodScores[ids[i] as string]) j += 1;
      const seen = new Map<FoodGroup, number>();
      const run = ids.slice(i, j).map((id, at) => {
        const group = (getFood(id) as Food).group;
        const turn = seen.get(group) ?? 0;
        seen.set(group, turn + 1);
        return { id, at, turn };
      });
      out.push(...run.sort((a, b) => a.turn - b.turn || a.at - b.at).map((x) => x.id));
      i = j;
    }
    return out;
  };
  const favour = varied(
    scored
      .filter((id) => {
        const entry = getFood(id);
        if (!entry || (foodScores[id] ?? 0) <= 0 || disliked.has(id)) return false;
        if (!FAVOUR_GROUPS.includes(entry.group) || entry.alcohol) return false;
        return !entry.tags?.some((t) => t === 'processed_meat' || t === 'deep_fried' || t === 'free_sugar' || t === 'high_sodium_condiment');
      })
      // equal scores: the lighter food first under a weight target, then the food more dishes are cooked with
      .sort((a, b) => (foodScores[b] ?? 0) - (foodScores[a] ?? 0) || (weightActive ? density(a) - density(b) : 0) || used(b) - used(a) || a.localeCompare(b)),
  )
    .slice(0, 12)
    .map((id) => describe(id, 'towards'))
    .filter((s): s is FoodSuggestion => s !== null);
  const goEasy = varied(scored.filter((id) => (foodScores[id] ?? 0) < 0).sort((a, b) => (foodScores[a] ?? 0) - (foodScores[b] ?? 0) || used(b) - used(a) || a.localeCompare(b)))
    .slice(0, 8)
    .map((id) => describe(id, 'away'))
    .filter((s): s is FoodSuggestion => s !== null);

  // ---- do the lenses disagree about warm and cool?
  const warmish = (m: Match) => Boolean(m.natures?.some((n) => n === 'warm' || n === 'hot'));
  const coolish = (m: Match) => Boolean(m.natures?.some((n) => n === 'cool' || n === 'cold'));
  const warmLenses = [...new Set(pushes.filter((p) => warmish(p.towards)).map((p) => p.lens))];
  const coolLenses = [...new Set(pushes.filter((p) => coolish(p.towards)).map((p) => p.lens))];
  const balanceNote: Text | null =
    warmLenses.length && coolLenses.length
      ? {
          en: `Your lenses pull in different directions today: ${warmLenses.map((l) => LENS_LABELS[l].en.toLowerCase()).join(' and ')} towards warming foods, ${coolLenses.map((l) => LENS_LABELS[l].en.toLowerCase()).join(' and ')} towards cooling ones. ZiXi weighs them (constitution 3, weather 2, season 2, each chart lens 1), so the heavier side leads and neither extreme comes out on top.`,
          zh: `今天各视角的方向并不一致:${warmLenses.map((l) => LENS_LABELS[l].zh).join('、')}偏向温热,${coolLenses.map((l) => LENS_LABELS[l].zh).join('、')}偏向清凉。紫析按权重综合(体质 3、天气 2、时令 2、每个命盘视角 1):权重大的一方主导,两端的极寒极热都不会排在前面。`,
        }
      : null;

  // ---- notes for the day
  const dayNotes: Reason[] = [];
  if (reading && weatherOn && reading.thermal === 'hot') {
    for (const line of HOT_WEATHER_ADVICE) dayNotes.push({ basis: 'science', lens: 'weather', text: line.text, source: line.source, quote: line.quote });
    dayNotes.push({ basis: 'practical', lens: 'weather', text: FLUID_CAVEAT });
  }
  if (reading && weatherOn && traditionOk) for (const p of weatherPushes(reading)) dayNotes.push({ basis: 'tradition', lens: 'weather', text: p.why });
  if (traditionOk && !off.has('season')) {
    if (frame.term.custom) dayNotes.push(reason('tradition', 'season', `${frame.term.en}: ${frame.term.custom.en}`, `${frame.term.zh}:${frame.term.custom.zh}`));
    if (frame.relevance !== 'seasonal') dayNotes.push({ basis: 'tradition', lens: 'season', text: frame.note });
  }
  if (constitution?.primary === 'special' || constitution?.secondary.includes('special'))
    dayNotes.push(reason('practical', 'constitution', 'For an allergy-prone tendency, what matters is your own triggers: keep your allergen list in Nourish up to date, and introduce anything new in a small amount.', '特禀(易过敏)倾向的关键在于你自己的诱因:请在"滋养"中维护好过敏原清单,任何新食材都先少量尝试。'));
  if (symbolic.tarot && tarotOn) dayNotes.push(reason('symbolic', 'tarot', `Card of the day, ${symbolic.tarot.card.en}: ${symbolic.tarot.theme.en}`, `今日一牌「${symbolic.tarot.card.zh}」:${symbolic.tarot.theme.zh}`));

  // ---- drinks, movement, weight
  const teas = traditionOk ? suggestTeas({ constitution, season, reading: weatherOn ? reading : null, eligibility, constraints, weightGoal: weightActive }) : [];
  const teaNotes: Text[] = traditionOk ? [TEA_NOTES.amount, TEA_NOTES.newToYou, ...(weightActive ? [TEA_NOTES.noSlimming] : []), TEA_NOTES.noDecoctions] : [];

  const movement = planMovement({
    ageYears: age,
    lifeStage: profile.lifeStage,
    conditions: profile.conditions,
    medications: profile.medications,
    eatingDisorderHistory: profile.eatingDisorderHistory,
    activity: profile.activity,
    goal: profile.goal,
    weightKg: profile.weightKg,
    showEnergy: Boolean(targets?.eligibility.showEnergyNumbers && targets.energy),
    constitution,
    reading: weatherOn ? reading : null,
  });

  const weight = input.weightGoal ? planWeight({ goal: input.weightGoal, profileGoal: profile.goal, pack: profile.residence, heightCm: profile.heightCm, weightKg: profile.weightKg, weights: profile.weights, targets, now }) : null;

  return { date: iso(now), principle: PLAN_PRINCIPLE, lenses, balanceNote, pushes, favour, goEasy, foodScores, matches, dayNotes, teas, teaNotes, movement, weight, notices };
}

/**
 * Why a dish fits (or does not fit) the lenses in play: its ingredients grouped under the push they match.
 * Returns nothing when no lens has a view on the dish.
 */
export function mealRationale(recipe: Pick<Recipe, 'ingredients'>, plan: Pick<PersonalPlan, 'pushes' | 'matches'>): Reason[] {
  const out: Reason[] = [];
  const name = (id: string, lang: 'en' | 'zh') => {
    const entry = getFood(id);
    return entry ? (lang === 'zh' ? (entry.names.zh ?? entry.names.en) : entry.names.en.toLowerCase()) : id;
  };
  const order = plan.pushes.map((p, index) => ({ p, index })).sort((a, b) => b.p.weight - a.p.weight);
  for (const side of ['towards', 'away'] as const) {
    for (const { p, index } of order) {
      const foods = [...new Set(recipe.ingredients.map((i) => i.food).filter((id) => plan.matches[id]?.[side].includes(index)))];
      if (!foods.length) continue;
      const en = foods.map((id) => name(id, 'en')).join(', ');
      const zh = foods.map((id) => name(id, 'zh')).join('、');
      out.push(
        side === 'towards'
          ? { basis: p.basis, lens: p.lens, text: { en: `Fits ${p.short.en}: ${en}.`, zh: `与${p.short.zh}相合:${zh}。` } }
          : { basis: p.basis, lens: p.lens, text: { en: `Less of a fit for ${p.short.en}: ${en}.`, zh: `与${p.short.zh}不太相合:${zh}。` } },
      );
    }
  }
  return out;
}
