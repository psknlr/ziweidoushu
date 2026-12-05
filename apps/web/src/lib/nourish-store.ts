/**
 * What Nourish keeps on this device: the person's nutrition profile, which setup questions they answered,
 * planned days, the food log and what they liked. Nothing here is sent anywhere; the keys are part of the
 * person's own backup file. Planned days are stored small (dish, slot, portion) and rebuilt from the FoodGraph.
 */
import {
  ageOf,
  computeTargets,
  emptyProfile,
  logTotals,
  restoreDay,
  screenEligibility,
  toMealPrefs,
  toTargetInput,
  validateBody,
  wellnessEligibility,
  type Arm,
  type DayPlan,
  type Eligibility,
  type IntakeDay,
  type LogEntry,
  type MealPrefs,
  type NourishProfile,
  type NutrientTotals,
  type NutritionTargets,
  type PackId,
  type QuestionId,
  type StoredMeal,
} from '@ziwei/nutrition';
import { localStore } from './local-store.js';
import { localDate } from './tasks.js';

const PACKS: readonly PackId[] = ['SG', 'US', 'CN'];

/** A first guess at the country pack from the device's region and time zone; the person can change it. */
export function guessPack(languages: readonly string[], timeZone: string): PackId {
  if (/Singapore/i.test(timeZone)) return 'SG';
  if (/^Asia\/(Shanghai|Chongqing|Harbin|Urumqi)/.test(timeZone)) return 'CN';
  if (/^America\//.test(timeZone) || /^Pacific\/Honolulu/.test(timeZone)) return 'US';
  for (const tag of languages) {
    const region = tag.split('-')[1]?.toUpperCase();
    if (region === 'SG' || region === 'US' || region === 'CN') return region;
  }
  return 'SG';
}

function parseProfile(raw: string | null): NourishProfile | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<NourishProfile> | null;
    if (!data || typeof data !== 'object' || !PACKS.includes(data.residence as PackId)) return null;
    const base = emptyProfile(data.residence as PackId);
    // fields added by later versions get their defaults; constraints are merged so a missing list is an empty list
    return { ...base, ...data, constraints: { ...base.constraints, ...(data.constraints ?? {}) }, ancestry: { ...base.ancestry, ...(data.ancestry ?? {}) }, version: 1 };
  } catch {
    return null;
  }
}

/** null until the person starts Nourish setup */
export const profileStore = localStore<NourishProfile | null>('ziwei.nourish.profile.v1', parseProfile);

const parseList = <T,>(raw: string | null): T[] => {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw) as unknown;
    return Array.isArray(data) ? (data as T[]) : [];
  } catch {
    return [];
  }
};

export const answeredStore = localStore<QuestionId[]>('ziwei.nourish.answered.v1', (raw) => parseList<QuestionId>(raw));

export interface StoredPlan {
  /** local date, YYYY-MM-DD */
  date: string;
  meals: StoredMeal[];
  seed: number;
}

const KEEP_PLAN_DAYS = 21;
const KEEP_LOG_DAYS = 120;

const daysAgo = (days: number, now = new Date()): string => localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));

export const plansStore = localStore<StoredPlan[]>('ziwei.nourish.plans.v1', (raw) => parseList<StoredPlan>(raw).filter((p) => p && typeof p.date === 'string' && Array.isArray(p.meals)));
export const logStore = localStore<LogEntry[]>('ziwei.nourish.log.v1', (raw) => parseList<LogEntry>(raw).filter((e) => e && typeof e.id === 'string' && typeof e.date === 'string'));
export const armsStore = localStore<Arm[]>('ziwei.nourish.arms.v1', (raw) => parseList<Arm>(raw).filter((a) => a && typeof a.id === 'string'));

export function savePlan(date: string, meals: StoredMeal[], seed: number, now = new Date()): void {
  const cutoff = daysAgo(KEEP_PLAN_DAYS, now);
  plansStore.set((plans) => [...plans.filter((p) => p.date !== date && p.date >= cutoff), { date, meals, seed }].sort((a, b) => a.date.localeCompare(b.date)));
}

export const removePlan = (date: string): void => plansStore.set((plans) => plans.filter((p) => p.date !== date));

export function planFor(plans: readonly StoredPlan[], date: string): { stored: StoredPlan; day: DayPlan } | null {
  const stored = plans.find((p) => p.date === date);
  if (!stored) return null;
  const day = restoreDay(stored.meals);
  return day ? { stored, day } : null;
}

/** Dishes planned in the days before `date`, oldest first: what the planner treats as recently eaten. */
export function recentRecipes(plans: readonly StoredPlan[], date: string, days = 5): string[] {
  const from = localDate(new Date(new Date(`${date}T12:00:00`).getTime() - days * 86_400_000));
  return plans.filter((p) => p.date >= from && p.date < date).flatMap((p) => p.meals.map((m) => m.recipe));
}

let entryCounter = 0;
export function addLogEntry(entry: Omit<LogEntry, 'id'>, now = new Date()): LogEntry {
  const full: LogEntry = { ...entry, id: `l${now.getTime().toString(36)}${(entryCounter++).toString(36)}` };
  const cutoff = daysAgo(KEEP_LOG_DAYS, now);
  logStore.set((log) => [...log.filter((e) => e.date >= cutoff), full]);
  return full;
}

export const removeLogEntry = (id: string): void => logStore.set((log) => log.filter((e) => e.id !== id));

export const entriesOn = (log: readonly LogEntry[], date: string): LogEntry[] => log.filter((e) => e.date === date);

export function totalsOn(log: readonly LogEntry[], date: string): NutrientTotals | null {
  const entries = entriesOn(log, date);
  return entries.length ? logTotals(entries) : null;
}

/** Targets for a profile, or null while the setup is incomplete. A profile the engine rejects gives null, not a crash. */
export function targetsFor(profile: NourishProfile | null, now = new Date()): NutritionTargets | null {
  if (!profile) return null;
  const input = toTargetInput(profile, now);
  if (!input) return null;
  try {
    return computeTargets(input);
  } catch {
    return null;
  }
}

/** Days the person marked as fully logged (local dates): the only days the adaptive energy estimate may use. */
export const completeDaysStore = localStore<string[]>('ziwei.nourish.complete.v1', (raw) => parseList<string>(raw).filter((d) => typeof d === 'string'));

export const setDayComplete = (date: string, complete: boolean, now = new Date()): void => {
  const cutoff = daysAgo(KEEP_LOG_DAYS, now);
  completeDaysStore.set((days) => {
    const rest = days.filter((d) => d !== date && d >= cutoff);
    return complete ? [...rest, date].sort() : rest;
  });
};

export const updateProfile = (patch: Partial<NourishProfile>): void =>
  profileStore.set((current) => (current ? { ...current, ...patch, updatedAt: new Date().toISOString() } : current));

export const markAnswered = (id: QuestionId): void => answeredStore.set((list) => (list.includes(id) ? list : [...list, id]));

/** Remove everything Nourish stored on this device. */
export function eraseNourish(): void {
  for (const store of [profileStore, answeredStore, plansStore, logStore, armsStore, completeDaysStore]) {
    try {
      localStorage.removeItem(store.key);
    } catch {
      // nothing stored
    }
    store.reload();
  }
}

// --------------------------------------------------------------------------------------- guidance for the Nourish tab

/**
 * With no birth year the person is screened as an adult of no particular age (the screening only treats ages
 * below 18 and from 65 differently), which is what the engine's own `wellnessEligibility` does for a null age.
 */
const AGE_NOT_GIVEN = 30;

export interface Guidance {
  /** the engine's targets; null while body data or the health screening is missing, or when the engine rejects the figures */
  targets: NutritionTargets | null;
  /** the engine's screening decision from what the person has said so far; null until the screening is answered */
  eligibility: Eligibility | null;
  /**
   * What the planner is given: `targets` when there are any; otherwise, once the screening is answered, a stand-in
   * that holds no figure at all (no energy, no ranges, no limits, no references), so a person who gave no body
   * data still gets meals that respect their requirements. Null until the screening is answered.
   */
  planTargets: NutritionTargets | null;
  /** `planTargets` is the figure-free stand-in */
  numberFree: boolean;
  /** calorie figures may be shown outside the plan (food log, dish estimates): the engine's screening decision */
  showEnergy: boolean;
  /** setup questions still needed before a plan may be made (safety), and before personal targets exist */
  needs: { plan: QuestionId[]; targets: QuestionId[] };
  /** the engine's reasons for rejecting the body figures, in its own (English) words; empty when there are none */
  bodyProblems: string[];
}

/** Everything the Nourish tab needs to know about what may be shown and planned for a profile. All decisions are the engine's. */
export function guidanceFor(profile: NourishProfile, answered: readonly QuestionId[], now = new Date()): Guidance {
  const plan: QuestionId[] = [];
  if (!answered.includes('allergies')) plan.push('allergies');
  if (!profile.screeningAnswered) plan.push('screening');
  const needTargets: QuestionId[] = [...plan];
  if (!profile.sex || !profile.birthYear || !profile.heightCm || !profile.weightKg) needTargets.push('body');
  if (!profile.activity) needTargets.push('activity');

  let targets: NutritionTargets | null = null;
  let bodyProblems: string[] = [];
  const input = toTargetInput(profile, now);
  if (input) {
    try {
      targets = computeTargets(input);
    } catch (error) {
      bodyProblems = validateBody(input.body);
      if (!bodyProblems.length) bodyProblems = [error instanceof Error ? error.message : String(error)];
    }
  }

  const eligibility: Eligibility | null =
    targets?.eligibility ??
    (profile.screeningAnswered
      ? screenEligibility({
          ageYears: ageOf(profile, now) ?? AGE_NOT_GIVEN,
          lifeStage: profile.lifeStage,
          conditions: profile.conditions,
          medications: profile.medications,
          eatingDisorderHistory: profile.eatingDisorderHistory,
        })
      : null);

  const standIn: NutritionTargets | null =
    !targets && eligibility
      ? {
          pack: profile.residence,
          mode: eligibility.mode,
          eligibility: { ...eligibility, allowDeficit: false, allowSurplus: false, showEnergyNumbers: false },
          energy: null,
          protein: null,
          carbohydrate: null,
          fat: null,
          fibre: null,
          limits: [],
          references: [],
          upperLimits: [],
          gaps: [],
          notices: eligibility.notices,
        }
      : null;

  return {
    targets,
    eligibility,
    planTargets: targets ?? standIn,
    numberFree: !targets && standIn !== null,
    showEnergy: eligibility?.showEnergyNumbers ?? false,
    needs: { plan, targets: needTargets },
    bodyProblems,
  };
}

/** Meal preferences for the planner. The engine decides whether medicinal-style dishes may be offered to this person. */
export const mealPrefsFor = (profile: NourishProfile, now = new Date()): MealPrefs => toMealPrefs(profile, now);

/** One weigh-in per day: a second entry for a date replaces the first. */
export const addWeight = (date: string, kg: number): void =>
  profileStore.set((current) => (current ? { ...current, weights: [...current.weights.filter((w) => w.date !== date), { date, kg }].sort((a, b) => a.date.localeCompare(b.date)), updatedAt: new Date().toISOString() } : current));

export const removeWeight = (date: string): void =>
  profileStore.set((current) => (current ? { ...current, weights: current.weights.filter((w) => w.date !== date), updatedAt: new Date().toISOString() } : current));

/** The food log as the adaptive energy model reads it: estimated energy per logged day, and whether the person marked the day complete. */
export function intakeDays(log: readonly LogEntry[], completeDays: readonly string[]): IntakeDay[] {
  const dates = [...new Set(log.map((e) => e.date))].sort();
  return dates.map((date) => ({ date, kcal: logTotals(entriesOn(log, date)).values.energy_kcal, complete: completeDays.includes(date) }));
}
