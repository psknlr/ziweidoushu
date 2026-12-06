/**
 * Movement: a week's outline of physical activity for an adult, with the reason for each part.
 *
 * Three kinds of statement, kept apart:
 *  - how MUCH to do comes from public-health guidance, quoted as it stands on the cited page (each sentence was
 *    read on 2026-12-06). Nothing else may set an amount;
 *  - how much energy an activity uses is the 2024 Adult Compendium of Physical Activities: one MET is the
 *    energy of sitting quietly, and energy ≈ MET × body weight (kg) × hours. It is an estimate for an average
 *    adult and can be well off for one person;
 *  - WHICH activities are put forward is a choice: the weather decides indoors or out (practical), and the
 *    constitution the person picked leans the list the way tradition describes (labelled as tradition).
 *
 * Who gets what: adults only. In pregnancy and while breastfeeding, and with a health condition that needs a
 * care team, the plan is a gentle outline with the note to check with that team first, and no vigorous
 * activity is suggested. Energy figures are left out wherever the nutrition engine withholds calorie numbers.
 */
import type { ConstitutionId } from './constitution.js';
import { CONSTITUTIONS } from './constitution.js';
import type { LifeStage } from './registry.js';
import { reason, type Reason, type Text } from './rationale.js';
import { CONDITIONS_NEEDING_CARE_TEAM, type ConditionId, type MedicationClass, type Notice } from './safety.js';
import type { Goal } from './targets.js';
import type { Activity as ActivityLevel } from './energy.js';
import { HOT_WEATHER_ADVICE, type WeatherReading } from './weather.js';

export type Intensity = 'light' | 'moderate' | 'vigorous';
export type MoveKind = 'aerobic' | 'strength' | 'mind_body' | 'flexibility';

export interface MoveActivity {
  id: string;
  name: Text;
  /** the Compendium's code and MET value for the activity as described there */
  code: string;
  compendium: string;
  met: number;
  intensity: Intensity;
  kind: MoveKind;
  where: 'indoor' | 'outdoor' | 'either';
  /** also trains balance */
  balance?: boolean;
}

export const COMPENDIUM = { title: '2024 Adult Compendium of Physical Activities', url: 'https://pacompendium.com/' } as const;

/** ZiXi's labels for intensity by MET value: under 3 light, 3 to under 6 moderate, 6 and above vigorous. */
export const intensityOf = (met: number): Intensity => (met < 3 ? 'light' : met < 6 ? 'moderate' : 'vigorous');

const act = (id: string, en: string, zh: string, code: string, compendium: string, met: number, kind: MoveKind, where: MoveActivity['where'], balance = false): MoveActivity => ({
  id,
  name: { en, zh },
  code,
  compendium,
  met,
  intensity: intensityOf(met),
  kind,
  where,
  ...(balance ? { balance: true } : {}),
});

export const MOVE_ACTIVITIES: readonly MoveActivity[] = [
  act('walk', 'Walking, moderate pace', '中速步行', '17190', 'walking, 2.8 to 3.4 mph, level, moderate pace, firm surface', 3.8, 'aerobic', 'either'),
  act('brisk-walk', 'Brisk walking', '快走', '17200', 'walking, 3.5 to 3.9 mph, level, brisk, firm surface', 4.8, 'aerobic', 'either'),
  act('jog', 'Jogging', '慢跑', '12020', 'jogging, general', 7.5, 'aerobic', 'either'),
  act('run', 'Running, about 10 km/h', '跑步(约 10 公里/小时)', '12050', 'running, 6 to 6.3 mph', 9.3, 'aerobic', 'either'),
  act('cycle', 'Cycling, leisurely', '休闲骑行', '01020', 'bicycling, 10 to 11.9 mph, leisure, slow, light effort', 6.8, 'aerobic', 'outdoor'),
  act('stationary-bike', 'Stationary bike, light to moderate', '室内单车(轻至中等)', '01216', 'bicycling, stationary, 60 watts, light to moderate effort', 5.0, 'aerobic', 'indoor'),
  act('swim', 'Swimming laps, easy', '游泳(慢速)', '18240', 'swimming laps, freestyle, slow, light or moderate effort, recreational', 5.8, 'aerobic', 'indoor'),
  act('hike', 'Hiking', '徒步', '17080', 'hiking, cross country', 6.0, 'aerobic', 'outdoor'),
  act('stairs', 'Stair climbing', '爬楼梯', '17131', 'stair climbing, general', 6.8, 'aerobic', 'indoor'),
  act('aerobics', 'Aerobics class', '有氧操', '02000', 'aerobic, general', 7.3, 'aerobic', 'indoor'),
  act('square-dance', 'Square dancing', '广场舞', '03029', 'Chinese square dance', 7.3, 'aerobic', 'outdoor'),
  act('badminton', 'Badminton, social', '羽毛球(娱乐)', '15030', 'badminton, social singles and doubles, general', 5.5, 'aerobic', 'indoor'),
  act('table-tennis', 'Table tennis', '乒乓球', '15660', 'table tennis, ping pong', 4.0, 'aerobic', 'indoor'),
  act('basketball', 'Basketball', '篮球', '15055', 'basketball, general', 7.5, 'aerobic', 'either'),
  act('rope', 'Rope skipping', '跳绳', '02068', 'rope skipping, general', 11.0, 'aerobic', 'either'),
  act('strength', 'Strength training', '力量训练', '02054', 'resistance (weight) training, multiple exercises, 8–15 reps at varied resistance', 3.5, 'strength', 'indoor'),
  act('bodyweight', 'Bodyweight exercises', '自重训练', '02030', 'calisthenics, light or moderate effort, general', 3.5, 'strength', 'indoor'),
  act('tai-chi', 'Tai chi or qigong (such as baduanjin)', '太极拳或气功(如八段锦)', '15670', 'tai chi, qi gong, general', 3.3, 'mind_body', 'either', true),
  act('yoga', 'Yoga, Hatha', '哈他瑜伽', '02150', 'yoga, Hatha', 2.3, 'mind_body', 'indoor', true),
  act('pilates', 'Pilates', '普拉提', '02105', 'Pilates, general', 2.8, 'mind_body', 'indoor'),
  act('stretch', 'Gentle stretching', '轻柔拉伸', '02101', 'stretching, mild', 2.3, 'flexibility', 'indoor'),
];

export const getMoveActivity = (id: string): MoveActivity | undefined => MOVE_ACTIVITIES.find((a) => a.id === id);

/**
 * Energy used, kcal: MET × kg × hours. This is the total for the time spent, including what the body would
 * have used at rest; the extra above resting is (MET − 1) × kg × hours.
 */
export const activityKcal = (met: number, weightKg: number, minutes: number): { total: number; aboveRest: number } => {
  const hours = minutes / 60;
  return { total: Math.round(met * weightKg * hours), aboveRest: Math.round(Math.max(0, met - 1) * weightKg * hours) };
};

export interface Guideline {
  id: string;
  text: Text;
  quote: string;
  source: { title: string; url: string };
}

const CDC_ADULTS = { title: 'CDC: Adult Activity, an overview (Dec. 20, 2023)', url: 'https://www.cdc.gov/physical-activity-basics/guidelines/adults.html' };
const CDC_OLDER = { title: 'CDC: Older Adult Activity, an overview (Dec. 4, 2025)', url: 'https://www.cdc.gov/physical-activity-basics/guidelines/older-adults.html' };
const CDC_WEIGHT = { title: 'CDC: Physical Activity and Your Weight and Health (Apr. 7, 2026)', url: 'https://www.cdc.gov/healthy-weight-growth/physical-activity/index.html' };
const WHO_ACTIVITY = { title: 'World Health Organization: Physical activity (fact sheet)', url: 'https://www.who.int/news-room/fact-sheets/detail/physical-activity' };

/** The guidance the outline rests on. Each `quote` is the sentence as read on the page. */
export const MOVEMENT_GUIDELINES = {
  aerobic: {
    id: 'aerobic-150',
    text: { en: 'At least 150 minutes of moderate activity a week, for example 30 minutes on 5 days.', zh: '每周至少 150 分钟中等强度活动,例如每周 5 天、每天 30 分钟。' },
    quote: 'Adults need at least 150 minutes of moderate-intensity physical activity a week, such as 30 minutes a day, 5 days a week.',
    source: CDC_ADULTS,
  },
  vigorous: {
    id: 'vigorous-75',
    text: { en: 'Or 75 minutes of vigorous activity, or an equivalent mix of the two.', zh: '也可以是 75 分钟高强度活动,或两者的等量组合。' },
    quote: 'This can also be 75 minutes of vigorous-intensity or an equivalent combination of moderate- and vigorous-intensity physical activity.',
    source: CDC_ADULTS,
  },
  strength: {
    id: 'strength-2',
    text: { en: 'Muscle-strengthening work on 2 or more days a week, covering all the major muscle groups.', zh: '每周 2 天或以上的肌肉力量练习,覆盖各主要肌群。' },
    quote: 'Muscle-strengthening activities on 2 or more days a week that work all major muscle groups.',
    source: CDC_ADULTS,
  },
  more: {
    id: 'more-is-more',
    text: { en: 'Going beyond 150 minutes brings further benefit.', zh: '超过 150 分钟会带来更多益处。' },
    quote: "If you go beyond 150 minutes a week of moderate-intensity activity, or 75 minutes a week of vigorous-intensity activity or an equivalent combination, you'll gain even more health benefits.",
    source: CDC_ADULTS,
  },
  older: {
    id: 'older-balance',
    text: { en: 'From 65, add balance activities to the aerobic and strength work each week.', zh: '65 岁起,每周在有氧与力量练习之外加入平衡练习。' },
    quote: 'If you are 65 or older, you need aerobic, muscle-strengthening, and balance activities each week.',
    source: CDC_OLDER,
  },
  weight: {
    id: 'weight-needs-diet-too',
    text: { en: 'For losing weight, activity works together with what you eat: on its own it takes a large amount.', zh: '减重需要运动与饮食配合:只靠运动,需要的运动量很大。' },
    quote: 'To lose weight and keep it off, you will need a high amount of physical activity unless you also adjust your diet',
    source: CDC_WEIGHT,
  },
  who: {
    id: 'who-150',
    text: { en: 'The World Health Organization gives the same weekly minimum.', zh: '世界卫生组织给出的每周下限与此相同。' },
    quote: 'at least 150 minutes of moderate-intensity physical activity per week',
    source: WHO_ACTIVITY,
  },
} as const satisfies Record<string, Guideline>;

/** Where the person is starting from; chosen from the activity level they reported, never from a chart. */
export type MoveLevel = 'starting' | 'regular' | 'building';

/** ZiXi's weekly outlines. Only `regular` is the guideline minimum itself; the other two are steps towards and beyond it. */
export const MOVE_LEVELS: Record<MoveLevel, { aerobicDays: number; minutes: number; label: Text; note: Text }> = {
  starting: {
    aerobicDays: 3,
    minutes: 20,
    label: { en: 'Getting started', zh: '起步' },
    note: { en: 'A first step of 3 × 20 minutes, to be built up towards 150 minutes a week. This step is ZiXi’s suggestion, not a guideline figure.', zh: '先从每周 3 次、每次 20 分钟开始,逐步加到每周 150 分钟。这一步是紫析的建议,并非指南数字。' },
  },
  regular: {
    aerobicDays: 5,
    minutes: 30,
    label: { en: 'The weekly minimum', zh: '每周基本量' },
    note: { en: '5 × 30 minutes: the guideline’s own example of 150 minutes a week.', zh: '每周 5 次、每次 30 分钟:即指南所举的每周 150 分钟。' },
  },
  building: {
    aerobicDays: 5,
    minutes: 45,
    label: { en: 'Beyond the minimum', zh: '超出基本量' },
    note: { en: '5 × 45 minutes. The guideline says more than 150 minutes brings further benefit; the size of this step is ZiXi’s suggestion.', zh: '每周 5 次、每次 45 分钟。指南指出超过 150 分钟益处更多;具体加多少是紫析的建议。' },
  },
};

export type MoveMode = 'standard' | 'gentle' | 'withheld';

export interface MoveContext {
  ageYears: number | null;
  lifeStage: LifeStage;
  conditions: readonly ConditionId[];
  /** medicines the person told us about; a diabetes medicine counts like a care-team condition */
  medications?: readonly MedicationClass[];
  eatingDisorderHistory: boolean;
  /** how active the person said they are */
  activity: ActivityLevel | null;
  goal: Goal;
  weightKg: number | null;
  /** the nutrition engine shows calorie numbers to this person */
  showEnergy: boolean;
  constitution: { primary: ConstitutionId; secondary: readonly ConstitutionId[] } | null;
  reading: WeatherReading | null;
}

export interface MoveSuggestion {
  activity: MoveActivity;
  minutes: number;
  /** estimated energy for those minutes; null when figures are withheld or the weight is unknown */
  kcal: { total: number; aboveRest: number } | null;
  reasons: Reason[];
}

export interface MoveDay {
  /** 0 = the first day of the outline */
  day: number;
  sessions: { activityId: string; minutes: number }[];
  rest: boolean;
}

export interface MovementPlan {
  mode: MoveMode;
  level: MoveLevel | null;
  /** minutes of aerobic activity the outline adds up to */
  weeklyAerobicMinutes: number;
  strengthDays: number;
  suggestions: MoveSuggestion[];
  week: MoveDay[];
  /** the guidance the amounts rest on, quoted */
  guidelines: Guideline[];
  /** adaptations for today's weather and for the constitution, each with its kind of reason */
  adaptations: Reason[];
  notices: Notice[];
}

/** The screening's care-team conditions, and high blood pressure: harder activity is agreed with the care team first. */
const CARE_TEAM: readonly ConditionId[] = [...CONDITIONS_NEEDING_CARE_TEAM, 'hypertension'];

/** Activities tradition leans a constitution towards; the first match in the ranking wins ties. */
const CONSTITUTION_MOVES: Record<ConstitutionId, readonly string[]> = {
  balanced: [],
  qi_deficient: ['walk', 'tai-chi', 'yoga', 'stretch'],
  yang_deficient: ['walk', 'brisk-walk', 'tai-chi', 'bodyweight'],
  yin_deficient: ['swim', 'tai-chi', 'yoga', 'walk'],
  phlegm_damp: ['brisk-walk', 'cycle', 'stationary-bike', 'swim', 'jog', 'hike'],
  damp_heat: ['swim', 'jog', 'badminton', 'basketball', 'cycle'],
  blood_stasis: ['brisk-walk', 'square-dance', 'tai-chi', 'aerobics', 'table-tennis'],
  qi_stagnation: ['hike', 'square-dance', 'badminton', 'jog', 'table-tennis', 'basketball'],
  special: ['swim', 'stationary-bike', 'yoga', 'tai-chi'],
};
/** Tradition asks these tendencies not to sweat heavily: vigorous activities are ranked last for them. */
const NO_HEAVY_SWEAT: readonly ConstitutionId[] = ['qi_deficient', 'yang_deficient', 'yin_deficient'];

const levelFor = (ctx: MoveContext): MoveLevel => {
  if (!ctx.activity || ctx.activity === 'inactive') return 'starting';
  if (ctx.goal === 'lose_weight' || ctx.goal === 'performance') return 'building';
  return 'regular';
};

export function planMovement(ctx: MoveContext): MovementPlan {
  const notices: Notice[] = [];
  const empty = (mode: MoveMode): MovementPlan => ({ mode, level: null, weeklyAerobicMinutes: 0, strengthDays: 0, suggestions: [], week: [], guidelines: [], adaptations: [], notices });

  if (ctx.ageYears !== null && ctx.ageYears < 18) {
    notices.push({ code: 'movement_minor', severity: 'block', en: 'The movement outline is written for adults. Children and teenagers have their own activity guidance.', zh: '运动安排面向成年人。儿童与青少年另有适用的运动指南。' });
    return empty('withheld');
  }

  let mode: MoveMode = 'standard';
  if (ctx.lifeStage !== 'adult') {
    mode = 'gentle';
    notices.push({ code: 'movement_pregnancy', severity: 'caution', en: 'During pregnancy and after birth, check what suits you with your midwife or doctor before starting or stepping up. The outline below is kept gentle.', zh: '孕期与产后,在开始或加量之前请先向助产士或医生确认适合你的活动。以下安排保持在柔和强度。' });
  }
  if (ctx.conditions.some((c) => CARE_TEAM.includes(c)) || ctx.medications?.includes('diabetes_medication')) {
    mode = 'gentle';
    notices.push({ code: 'movement_condition', severity: 'caution', en: 'With the health condition or medicine you told us about, agree any new or harder activity with your care team first. The outline below is kept gentle.', zh: '基于你告知的健康状况或用药,新增或加大运动量之前请先与医疗团队商定。以下安排保持在柔和强度。' });
  }
  if (ctx.ageYears === null) {
    notices.push({ code: 'movement_age_unknown', severity: 'info', en: 'This outline is written for adults. Add your birth year in your Nourish profile so that ZiXi can check it suits your age.', zh: '这份安排面向成年人。请在"滋养"资料中填写出生年份,以便紫析确认它适合你的年龄。' });
  }
  if (ctx.eatingDisorderHistory) {
    mode = 'gentle';
    notices.push({ code: 'movement_no_numbers', severity: 'info', en: 'Movement here is for enjoyment and wellbeing: no calorie figures are shown.', zh: '这里的运动以愉悦与身心舒适为目的,不显示热量数字。' });
  }
  const showKcal = ctx.showEnergy && !ctx.eatingDisorderHistory && ctx.weightKg !== null && mode === 'standard';

  const level: MoveLevel = mode === 'gentle' ? 'starting' : levelFor(ctx);
  const shape = MOVE_LEVELS[level];
  const older = ctx.ageYears !== null && ctx.ageYears >= 65;
  const r = ctx.reading;
  const outdoorsHard = Boolean(r && (r.thermal === 'hot' || r.wet || r.windy || r.thermal === 'cold'));
  const c = ctx.constitution;
  const leaning = c ? [...CONSTITUTION_MOVES[c.primary], ...c.secondary.flatMap((id) => CONSTITUTION_MOVES[id])] : [];
  const gentleOnly = mode === 'gentle' || Boolean(c && NO_HEAVY_SWEAT.includes(c.primary));

  // ---- rank the activities
  const ranked = MOVE_ACTIVITIES.filter((a) => !(mode === 'gentle' && a.intensity === 'vigorous')).map((a) => {
    const reasons: Reason[] = [];
    let score = 0;
    const lean = leaning.indexOf(a.id);
    if (c && lean >= 0) {
      score += lean < CONSTITUTION_MOVES[c.primary].length ? 3 : 1.5;
      const own = lean < CONSTITUTION_MOVES[c.primary].length ? c.primary : (c.secondary.find((id) => CONSTITUTION_MOVES[id].includes(a.id)) ?? c.primary);
      reasons.push(reason('tradition', 'constitution', `Tradition counts this among the activities that suit the ${CONSTITUTIONS[own].name.en.toLowerCase()} tendency.`, `传统上认为这是适合${CONSTITUTIONS[own].name.zh}的活动之一。`));
    }
    if (gentleOnly && a.intensity === 'vigorous') score -= 3;
    if (r && outdoorsHard) {
      if (a.where === 'indoor') {
        score += 2;
        reasons.push(reason('practical', 'weather', `Indoors, so today’s weather (${r.summary.en.split(':')[0]?.toLowerCase()}) does not get in the way.`, `在室内进行,不受今天天气(${r.summary.zh.split(':')[0]})影响。`));
      } else if (a.where === 'outdoor') score -= 2;
    } else if (r && a.where !== 'indoor' && (r.thermal === 'mild' || r.thermal === 'warm')) {
      score += 1;
      reasons.push(reason('practical', 'weather', 'The weather is good for being outside today.', '今天的天气适合户外活动。'));
    }
    if (r?.thermal === 'hot' && a.id === 'swim') score += 1;
    // on a hot day the advice is to take it a notch easier: hard efforts go to the back
    if (r?.thermal === 'hot' && a.intensity === 'vigorous') score -= 3;
    if (level === 'starting' && a.intensity === 'vigorous') score -= 2;
    if (level === 'starting' && (a.id === 'walk' || a.id === 'brisk-walk')) score += 1;
    if (older && a.balance) {
      score += 1.5;
      reasons.push({ ...reason('science', 'engine', MOVEMENT_GUIDELINES.older.text.en, MOVEMENT_GUIDELINES.older.text.zh), source: MOVEMENT_GUIDELINES.older.source, quote: MOVEMENT_GUIDELINES.older.quote });
    }
    reasons.push(
      reason(
        'science',
        'engine',
        `${a.intensity === 'light' ? 'Light' : a.intensity === 'moderate' ? 'Moderate' : 'Vigorous'} intensity: ${a.met} MET in the Compendium (code ${a.code}).`,
        `${a.intensity === 'light' ? '低' : a.intensity === 'moderate' ? '中等' : '高'}强度:运动纲要中为 ${a.met} MET(编码 ${a.code})。`,
      ),
    );
    return { a, score, reasons };
  });
  ranked.sort((x, y) => y.score - x.score || MOVE_ACTIVITIES.indexOf(x.a) - MOVE_ACTIVITIES.indexOf(y.a));

  const best = (kind: MoveKind, n: number) => ranked.filter((x) => x.a.kind === kind).slice(0, n);
  const aerobic = best('aerobic', 3);
  const strength = best('strength', 1);
  const mindBody = best('mind_body', older ? 2 : 1);
  const minutesFor = (a: MoveActivity) => (a.kind === 'aerobic' ? shape.minutes : a.kind === 'strength' ? 20 : a.kind === 'mind_body' ? 20 : 10);
  const suggestions: MoveSuggestion[] = [...aerobic, ...strength, ...mindBody].map(({ a, reasons }) => ({
    activity: a,
    minutes: minutesFor(a),
    kcal: showKcal && ctx.weightKg ? activityKcal(a.met, ctx.weightKg, minutesFor(a)) : null,
    reasons,
  }));

  // ---- the week: aerobic days spread out, strength on two of them or on their own, one easy day
  const week: MoveDay[] = Array.from({ length: 7 }, (_, day) => ({ day, sessions: [], rest: false }));
  const aerobicDays = shape.aerobicDays === 5 ? [0, 1, 3, 4, 5] : [0, 2, 4];
  aerobicDays.forEach((day, i) => {
    const pick = aerobic[i % Math.max(1, Math.min(2, aerobic.length))];
    if (pick) (week[day] as MoveDay).sessions.push({ activityId: pick.a.id, minutes: shape.minutes });
  });
  const strengthDays = mode === 'gentle' ? [3] : [1, 4];
  if (strength[0]) for (const day of strengthDays) (week[day] as MoveDay).sessions.push({ activityId: (strength[0] as { a: MoveActivity }).a.id, minutes: 20 });
  const calmDays = older ? [2, 6] : [2];
  if (mindBody.length) calmDays.forEach((day, i) => (week[day] as MoveDay).sessions.push({ activityId: (mindBody[i % mindBody.length] as { a: MoveActivity }).a.id, minutes: 20 }));
  for (const d of week) d.rest = d.sessions.length === 0;

  // ---- the guidance behind the amounts
  const guidelines: Guideline[] = [MOVEMENT_GUIDELINES.aerobic, MOVEMENT_GUIDELINES.vigorous, MOVEMENT_GUIDELINES.strength];
  if (level === 'building') guidelines.push(MOVEMENT_GUIDELINES.more);
  if (older) guidelines.push(MOVEMENT_GUIDELINES.older);
  if (ctx.goal === 'lose_weight') guidelines.push(MOVEMENT_GUIDELINES.weight);

  // ---- adaptations for today
  const adaptations: Reason[] = [reason('practical', 'engine', shape.note.en, shape.note.zh)];
  if (r?.thermal === 'hot') {
    const line = HOT_WEATHER_ADVICE[1];
    if (line) adaptations.push({ basis: 'science', lens: 'weather', text: { en: `It is hot today. ${line.text.en} Move early or late, or indoors, and take it a notch easier.`, zh: `今天炎热。${line.text.zh}把运动放在清晨、傍晚或室内,强度降一档。` }, source: line.source, quote: line.quote });
    const drink = HOT_WEATHER_ADVICE[0];
    if (drink) adaptations.push({ basis: 'science', lens: 'weather', text: drink.text, source: drink.source, quote: drink.quote });
  }
  if (r?.thermal === 'cold') adaptations.push(reason('practical', 'weather', 'It is cold today: warm up for longer, dress in layers you can take off, and keep your hands and head covered outside.', '今天寒冷:延长热身,分层穿衣便于增减,户外注意手部和头部保暖。'));
  if (r?.wet) adaptations.push(reason('practical', 'weather', 'Wet outside: the indoor options are listed first, and wet ground is slippery.', '外面有雨雪:已把室内项目排在前面;地面湿滑,注意防滑。'));
  if (r?.windy && !r.wet) adaptations.push(reason('practical', 'weather', 'Windy today: indoor options are listed first.', '今天风大:已把室内项目排在前面。'));
  if (r?.humid && r.thermal !== 'hot') adaptations.push(reason('practical', 'weather', 'Humid air makes the same effort feel harder: go by how you feel rather than by pace.', '湿度高时同样的强度会更吃力:以自身感觉为准,不必追求配速。'));
  if (c && c.primary !== 'balanced') adaptations.push(reason('tradition', 'constitution', `${CONSTITUTIONS[c.primary].name.en}: ${CONSTITUTIONS[c.primary].movement.en}`, `${CONSTITUTIONS[c.primary].name.zh}:${CONSTITUTIONS[c.primary].movement.zh}`));
  if (ctx.goal === 'lose_weight') adaptations.push({ basis: 'science', lens: 'goal', text: MOVEMENT_GUIDELINES.weight.text, source: MOVEMENT_GUIDELINES.weight.source, quote: MOVEMENT_GUIDELINES.weight.quote });

  return {
    mode,
    level,
    weeklyAerobicMinutes: week.reduce((sum, d) => sum + d.sessions.filter((s) => getMoveActivity(s.activityId)?.kind === 'aerobic').reduce((a, s) => a + s.minutes, 0), 0),
    strengthDays: week.filter((d) => d.sessions.some((s) => getMoveActivity(s.activityId)?.kind === 'strength')).length,
    suggestions,
    week,
    guidelines,
    adaptations,
    notices,
  };
}
