/**
 * What the Nourish tab stores on the device and how it decides what may be shown and planned.
 */
import { beforeEach, describe, expect, test } from 'vitest';
import { emptyProfile, planDay, storeDay, toMealPrefs, type NourishProfile } from '@ziwei/nutrition';
import { localStore, reloadLocalStores } from '../src/lib/local-store.js';
import {
  addLogEntry,
  addWeight,
  answeredStore,
  entriesOn,
  eraseNourish,
  guessPack,
  guidanceFor,
  intakeDays,
  logStore,
  markAnswered,
  mealPrefsFor,
  planFor,
  plansStore,
  profileStore,
  recentRecipes,
  removeLogEntry,
  removePlan,
  removeWeight,
  savePlan,
  targetsFor,
  totalsOn,
  updateProfile,
} from '../src/lib/nourish-store.js';

const mem = new Map<string, string>();
const NOW = new Date(2026, 11, 5, 9);

beforeEach(() => {
  mem.clear();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
    clear: () => mem.clear(),
    key: (i: number) => [...mem.keys()][i] ?? null,
    get length() {
      return mem.size;
    },
  } as Storage;
  reloadLocalStores();
});

const filled = (patch: Partial<NourishProfile> = {}): NourishProfile => ({ ...emptyProfile('SG', NOW), sex: 'female', birthYear: 1996, heightCm: 165, weightKg: 60, activity: 'low_active', screeningAnswered: true, goal: 'maintain', ...patch });

describe('a value kept on the device', () => {
  test('is read once, written on every change, and tells its listeners', () => {
    const store = localStore<number>('ziwei.test.counter', (raw) => (raw ? Number(JSON.parse(raw)) : 0));
    let heard = 0;
    const stop = store.subscribe(() => (heard += 1));
    expect(store.get()).toBe(0);
    store.set(2);
    store.set((n) => n + 1);
    expect(store.get()).toBe(3);
    expect(mem.get('ziwei.test.counter')).toBe('3');
    expect(heard).toBe(2);
    stop();
    store.set(9);
    expect(heard).toBe(2);
  });

  test('is read again after a backup is restored', () => {
    const store = localStore<string>('ziwei.test.name', (raw) => (raw ? (JSON.parse(raw) as string) : ''));
    expect(store.get()).toBe('');
    mem.set('ziwei.test.name', JSON.stringify('restored'));
    reloadLocalStores();
    expect(store.get()).toBe('restored');
  });

  test('every Nourish key starts with "ziwei." so the backup file includes it', () => {
    for (const store of [profileStore, answeredStore, plansStore, logStore]) expect(store.key).toMatch(/^ziwei\.nourish\./);
  });
});

describe('the first guess at the country pack', () => {
  test('the time zone decides first, then the region of the language, then Singapore', () => {
    expect(guessPack(['en-US'], 'Asia/Singapore')).toBe('SG');
    expect(guessPack(['en-GB'], 'Asia/Shanghai')).toBe('CN');
    expect(guessPack(['zh-CN'], 'America/New_York')).toBe('US');
    expect(guessPack(['zh-CN'], 'Europe/Berlin')).toBe('CN');
    expect(guessPack(['en-SG'], 'Europe/London')).toBe('SG');
    expect(guessPack(['fr-FR'], 'Europe/Paris')).toBe('SG');
  });

  test('the language a person reads never decides it against where they live', () => {
    // a Chinese-speaking resident of Singapore gets Singapore's guidelines, not China's
    expect(guessPack(['zh-CN', 'zh'], 'Asia/Singapore')).toBe('SG');
  });
});

describe('the stored profile', () => {
  test('there is none until the person starts, and a damaged one is ignored', () => {
    expect(profileStore.get()).toBeNull();
    mem.set(profileStore.key, '{broken');
    profileStore.reload();
    expect(profileStore.get()).toBeNull();
    mem.set(profileStore.key, JSON.stringify({ residence: 'FR' }));
    profileStore.reload();
    expect(profileStore.get()).toBeNull();
  });

  test('a profile saved by an older version gets defaults for what it lacks', () => {
    mem.set(profileStore.key, JSON.stringify({ residence: 'US', sex: 'male', constraints: { allergens: ['peanut'] } }));
    profileStore.reload();
    const p = profileStore.get()!;
    expect(p).toMatchObject({ residence: 'US', sex: 'male', version: 1, snacks: 1, foodWellness: false });
    expect(p.constraints).toMatchObject({ allergens: ['peanut'], pattern: 'omnivore', halal: false, excludedFoods: [] });
    expect(p.ancestry).toEqual({ asian: false, screeningConsent: false });
  });

  test('updates, weigh-ins and answered questions are saved', () => {
    profileStore.set(filled());
    updateProfile({ goal: 'lose_weight' });
    expect(profileStore.get()?.goal).toBe('lose_weight');
    addWeight('2026-12-03', 60.4);
    addWeight('2026-12-01', 60.9);
    addWeight('2026-12-03', 60.2);
    expect(profileStore.get()?.weights).toEqual([{ date: '2026-12-01', kg: 60.9 }, { date: '2026-12-03', kg: 60.2 }]);
    removeWeight('2026-12-01');
    expect(profileStore.get()?.weights).toHaveLength(1);
    markAnswered('allergies');
    markAnswered('allergies');
    expect(answeredStore.get()).toEqual(['allergies']);
    expect(JSON.parse(mem.get(profileStore.key)!).goal).toBe('lose_weight');
  });
});

describe('what may be shown and planned', () => {
  test('no plan before the allergy and screening questions are answered', () => {
    const fresh = emptyProfile('SG', NOW);
    const g = guidanceFor(fresh, [], NOW);
    expect(g.needs.plan).toEqual(['allergies', 'screening']);
    expect(g.planTargets).toBeNull();
    expect(g.targets).toBeNull();
    expect(g.showEnergy).toBe(false);
  });

  test('without body details the plan is still possible, with no figure of any kind', () => {
    const p = { ...emptyProfile('SG', NOW), screeningAnswered: true };
    const g = guidanceFor(p, ['allergies'], NOW);
    expect(g.needs.plan).toEqual([]);
    expect(g.needs.targets).toEqual(['body', 'activity']);
    expect(g.targets).toBeNull();
    expect(g.numberFree).toBe(true);
    expect(g.planTargets).toMatchObject({ energy: null, protein: null, fibre: null, limits: [], references: [], upperLimits: [] });
    expect(g.planTargets?.eligibility).toMatchObject({ allowDeficit: false, allowSurplus: false, showEnergyNumbers: false });
    const plan = planDay({ targets: g.planTargets!, constraints: p.constraints, prefs: toMealPrefs(p), seed: 1 });
    expect(plan.status).toBe('ok');
  });

  test('with everything answered the engine targets are used as they are', () => {
    const g = guidanceFor(filled(), ['allergies'], NOW);
    expect(g.numberFree).toBe(false);
    expect(g.targets?.energy).toMatchObject({ low: 2070, high: 2290 });
    expect(g.planTargets).toBe(g.targets);
    expect(g.showEnergy).toBe(true);
    expect(g.needs).toEqual({ plan: [], targets: [] });
  });

  test('calorie figures stay hidden for anyone the screening routes away from them', () => {
    expect(guidanceFor(filled({ eatingDisorderHistory: true }), ['allergies'], NOW).showEnergy).toBe(false);
    expect(guidanceFor(filled({ lifeStage: 'pregnant' }), ['allergies'], NOW).showEnergy).toBe(false);
    expect(guidanceFor(filled({ conditions: ['kidney_disease'] }), ['allergies'], NOW).showEnergy).toBe(false);
    const noBody = { ...emptyProfile('SG', NOW), screeningAnswered: true, eatingDisorderHistory: true };
    expect(guidanceFor(noBody, ['allergies'], NOW)).toMatchObject({ showEnergy: false, numberFree: true });
  });

  test('figures the engine cannot use are reported, not turned into a crash or a guess', () => {
    const g = guidanceFor(filled({ heightCm: 20 }), ['allergies'], NOW);
    expect(g.targets).toBeNull();
    expect(g.bodyProblems).toEqual(['height must be between 120 and 230 cm']);
    expect(g.numberFree).toBe(true);
    expect(targetsFor(filled({ heightCm: 20 }), NOW)).toBeNull();
    expect(targetsFor(null, NOW)).toBeNull();
  });

  test('medicinal-style dishes are held back for anyone the engine holds them back for', () => {
    expect(mealPrefsFor(filled({ foodWellness: true }), NOW).foodWellness).toBe(true);
    expect(mealPrefsFor(filled({ foodWellness: true, medications: ['anticoagulant'] }), NOW).foodWellness).toBe(false);
    expect(mealPrefsFor(filled({ foodWellness: true, conditions: ['kidney_disease'] }), NOW).foodWellness).toBe(false);
    expect(mealPrefsFor(filled({ foodWellness: true, lifeStage: 'lactating' }), NOW).foodWellness).toBe(false);
    expect(mealPrefsFor(filled({ foodWellness: false, medications: ['anticoagulant'] }), NOW).foodWellness).toBe(false);
  });
});

describe('plans and the food log', () => {
  const planned = () => {
    const p = filled();
    const result = planDay({ targets: targetsFor(p, NOW)!, constraints: p.constraints, prefs: toMealPrefs(p), seed: 5 });
    if (result.status !== 'ok') throw new Error('expected a plan');
    return storeDay(result.day);
  };

  test('a saved plan comes back for its date; old plans are dropped', () => {
    const meals = planned();
    savePlan('2026-11-01', meals, 1, NOW);
    savePlan('2026-12-04', meals, 2, NOW);
    savePlan('2026-12-05', meals, 3, NOW);
    expect(plansStore.get().map((p) => p.date)).toEqual(['2026-12-04', '2026-12-05']);
    const today = planFor(plansStore.get(), '2026-12-05');
    expect(today?.stored.seed).toBe(3);
    expect(today?.day.meals.map((m) => m.recipe.id)).toEqual(meals.map((m) => m.recipe));
    expect(planFor(plansStore.get(), '2026-12-06')).toBeNull();
    expect(recentRecipes(plansStore.get(), '2026-12-05')).toEqual(meals.map((m) => m.recipe));
    removePlan('2026-12-05');
    expect(planFor(plansStore.get(), '2026-12-05')).toBeNull();
  });

  test('a plan whose dish no longer exists is treated as no plan', () => {
    expect(planFor([{ date: '2026-12-05', meals: [{ slot: 'lunch', recipe: 'retired-dish', scale: 1 }], seed: 1 }], '2026-12-05')).toBeNull();
  });

  test('log entries add up by day and can be removed', () => {
    const a = addLogEntry({ date: '2026-12-05', meal: 'lunch', kind: 'recipe', ref: 'laksa' }, NOW);
    const b = addLogEntry({ date: '2026-12-05', meal: 'snack', kind: 'food', ref: 'banana-raw', grams: 120 }, NOW);
    addLogEntry({ date: '2026-12-04', meal: 'dinner', kind: 'recipe', ref: 'dhal-rice' }, NOW);
    expect(a.id).not.toBe(b.id);
    expect(entriesOn(logStore.get(), '2026-12-05')).toHaveLength(2);
    const both = totalsOn(logStore.get(), '2026-12-05')!.values.energy_kcal;
    removeLogEntry(b.id);
    expect(totalsOn(logStore.get(), '2026-12-05')!.values.energy_kcal).toBeLessThan(both);
    expect(totalsOn(logStore.get(), '2026-12-01')).toBeNull();
    expect(intakeDays(logStore.get(), ['2026-12-04'])).toMatchObject([{ date: '2026-12-04', complete: true }, { date: '2026-12-05', complete: false }]);
  });

  test('"erase" removes everything Nourish stored', () => {
    profileStore.set(filled());
    markAnswered('allergies');
    savePlan('2026-12-05', planned(), 1, NOW);
    addLogEntry({ date: '2026-12-05', meal: 'lunch', kind: 'recipe', ref: 'laksa' }, NOW);
    expect([...mem.keys()].filter((k) => k.startsWith('ziwei.nourish.')).length).toBeGreaterThanOrEqual(4);
    eraseNourish();
    expect([...mem.keys()].filter((k) => k.startsWith('ziwei.nourish.'))).toEqual([]);
    expect(profileStore.get()).toBeNull();
    expect(plansStore.get()).toEqual([]);
    expect(logStore.get()).toEqual([]);
  });
});
