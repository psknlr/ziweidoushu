/**
 * Assembles the personal plan for the screens: the nutrition profile and targets, the personal settings, the
 * weather the person supplied, and the few symbols a saved chart lends (BaZi favourable elements, sun sign,
 * Zi Wei bureau, today's Tarot card). The plan itself is the engine's (`buildPersonalPlan`); nothing is decided
 * here.
 */
import { useMemo } from 'react';
import { SIGN_ELEMENT, SIGN_ZH, ZiweiEngine, zh as keyZh, type DrawnCard, type SignKey } from '@ziwei/core';
import { WEATHER_PRESETS, buildPersonalPlan, type Element5, type NourishProfile, type NutritionTargets, type PersonalPlan, type SymbolicInput } from '@ziwei/nutrition';
import { currentWeather, personalStore, type PersonalSettings } from './personal-store.js';
import { loadPreset } from './prefs.js';
import { loadProfiles, type Profile } from './profiles.js';
import { dailyCard, tarotStore } from './tarot-store.js';

const SIGN_EN: Record<SignKey, string> = { aries: 'Aries', taurus: 'Taurus', gemini: 'Gemini', cancer: 'Cancer', leo: 'Leo', virgo: 'Virgo', libra: 'Libra', scorpio: 'Scorpio', sagittarius: 'Sagittarius', capricorn: 'Capricorn', aquarius: 'Aquarius', pisces: 'Pisces' };
const BUREAU: Record<string, { element: Element5; en: string }> = {
  water2nd: { element: 'water', en: 'Water-2 bureau' },
  wood3rd: { element: 'wood', en: 'Wood-3 bureau' },
  metal4th: { element: 'metal', en: 'Metal-4 bureau' },
  earth5th: { element: 'earth', en: 'Earth-5 bureau' },
  fire6th: { element: 'fire', en: 'Fire-6 bureau' },
};

export interface ChartSymbols {
  /** the saved chart's name */
  name: string;
  symbolic: Pick<SymbolicInput, 'bazi' | 'sunSign' | 'ziwei'>;
}

const cache = new Map<string, ChartSymbols | null>();

/** The symbols of one saved chart, computed by the chart engines; null when the chart cannot be built. */
export function symbolsOf(profile: Profile, preset = loadPreset()): ChartSymbols | null {
  const key = `${preset}|${profile.id}|${JSON.stringify(profile.input)}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let made: ChartSymbols | null = null;
  try {
    const engine = new ZiweiEngine(preset);
    const chart = engine.fromBirth(profile.input);
    const bazi = engine.bazi(chart);
    const astro = engine.astro(chart);
    const bureau = BUREAU[chart.fiveElementsClass];
    const sun = astro.bigThree.sun;
    made = {
      name: profile.name,
      symbolic: {
        bazi: bazi.yongShen.favorable.length ? { favourable: [...bazi.yongShen.favorable] } : null,
        sunSign: { name: { en: SIGN_EN[sun], zh: SIGN_ZH[sun] }, element: SIGN_ELEMENT[sun] },
        ziwei: bureau ? { bureau: bureau.element, name: { en: bureau.en, zh: keyZh(chart.fiveElementsClass) } } : null,
      },
    };
  } catch {
    made = null;
  }
  cache.set(key, made);
  return made;
}

/** The saved chart the personal plan uses, when one is chosen and still exists. */
export function chosenChart(settings: Pick<PersonalSettings, 'chartProfileId'>, profiles: readonly Profile[] = loadProfiles()): ChartSymbols | null {
  const profile = settings.chartProfileId ? profiles.find((p) => p.id === settings.chartProfileId) : undefined;
  return profile ? symbolsOf(profile) : null;
}

/** How a card of the day reads as a theme: its keywords and the question it invites. */
export function tarotTheme(drawn: DrawnCard): NonNullable<SymbolicInput['tarot']> {
  const words = drawn.reversed ? drawn.card.reversed : drawn.card.upright;
  return {
    card: { en: `${drawn.card.name.en}${drawn.reversed ? ' (reversed)' : ''}`, zh: `${drawn.card.name.zh}${drawn.reversed ? '(逆位)' : ''}` },
    theme: { en: `${words.en.join(', ')}. ${drawn.card.prompt.en}`, zh: `${words.zh.join('、')}。${drawn.card.prompt.zh}` },
  };
}

export interface PersonalView {
  plan: PersonalPlan;
  chart: ChartSymbols | null;
  /** food scores for the meal planner; null when the person does not want the lenses to steer meals, or no lens has a view */
  tradition: { scores: Record<string, number> } | null;
}

export function personalFor(profile: NourishProfile, targets: NutritionTargets | null, settings: PersonalSettings, today: string, card: DrawnCard | null, now = new Date()): PersonalView {
  const chart = chosenChart(settings);
  const plan = buildPersonalPlan({
    now,
    profile,
    targets,
    constitution: settings.constitution,
    weather: currentWeather(settings, WEATHER_PRESETS, now.getTime()),
    symbolic: { ...(chart?.symbolic ?? {}), tarot: card ? tarotTheme(card) : null },
    weightGoal: profile.weightGoal ?? null,
    off: settings.off,
  });
  const has = Object.keys(plan.foodScores).length > 0;
  return { plan, chart, tradition: settings.steerMeals && has ? { scores: plan.foodScores } : null };
}

/**
 * The personal plan as it applies to one calendar day, for the meal planner. Only today has weather (nobody told
 * ZiXi tomorrow's) and only today has a card; other days go by constitution, that day's season and the chart.
 */
export function personalForDate(profile: NourishProfile, targets: NutritionTargets | null, settings: PersonalSettings, date: string, today: string, card: DrawnCard | null = null): PersonalView {
  if (date === today) return personalFor(profile, targets, settings, today, card);
  const [y, m, d] = date.split('-').map(Number);
  const noon = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12);
  return personalFor(profile, targets, { ...settings, weather: { ...settings.weather, mode: 'none' } }, date, null, noon);
}

/** The personal plan for the screens. `today` (a local date) is a dependency so the plan follows the calendar. */
export function usePersonal(profile: NourishProfile, targets: NutritionTargets | null, today: string): PersonalView {
  const settings = personalStore.use();
  const tarot = tarotStore.use();
  return useMemo(() => personalFor(profile, targets, settings, today, dailyCard(tarot, today)), [profile, targets, settings, today, tarot]);
}
