/**
 * What the personal plan and the Tarot section keep on the device, the weather lookup's reading of the service's
 * answers, and how the screens assemble the plan from stores and a saved chart.
 */
import { beforeEach, describe, expect, test } from 'vitest';
import { cardOfTheDay, dailySeed, restoreDraw, tarotTable } from '@ziwei/core';
import { WEATHER_PRESETS, emptyProfile, type NourishProfile } from '@ziwei/nutrition';
import { createBackup } from '../src/lib/backup.js';
import { reloadLocalStores } from '../src/lib/local-store.js';
import { targetsFor } from '../src/lib/nourish-store.js';
import { chosenChart, personalFor, personalForDate, symbolsOf, tarotTheme } from '../src/lib/personal.js';
import { DEFAULT_PERSONAL, WEATHER_STALE_MS, currentWeather, erasePersonal, parsePersonal, personalStore, setLens, updatePersonal, type PersonalSettings } from '../src/lib/personal-store.js';
import type { Profile } from '../src/lib/profiles.js';
import { KEEP_READINGS, dailyCard, drawDailyCard, eraseTarot, newSeed, parseReadings, parseTarot, readingsStore, removeReading, saveReading, tarotSettings, tarotStore } from '../src/lib/tarot-store.js';
import { placesFrom } from '../src/lib/weather.js';

const mem = new Map<string, string>();
const NOW = new Date(2026, 11, 6, 9);
const TODAY = '2026-12-06';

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

const filled = (patch: Partial<NourishProfile> = {}): NourishProfile => ({ ...emptyProfile('CN', NOW), sex: 'female', birthYear: 1990, heightCm: 165, weightKg: 72, activity: 'low_active', screeningAnswered: true, goal: 'maintain', ...patch });
const CHART: Profile = { id: 'p_test', name: 'Test chart', input: { year: 1990, month: 5, day: 17, hour: 10, minute: 30, gender: 'female', city: '北京' }, createdAt: '2026-12-01' };
const LIVE = { temperatureC: 33, feelsLikeC: 37, humidityPct: 80, windKmh: 6, precipitationMm: 0, code: 1, source: 'live' as const, place: 'Singapore', observedAt: '2026-12-06T09:00' };

describe('personal-plan settings', () => {
  test('start empty: no constitution, no chart, no weather, lenses allowed to steer meals', () => {
    expect(personalStore.get()).toEqual(DEFAULT_PERSONAL);
    expect(parsePersonal(null)).toEqual(DEFAULT_PERSONAL);
    expect(parsePersonal('not json')).toEqual(DEFAULT_PERSONAL);
    expect(parsePersonal('[1,2]').constitution).toBeNull();
  });

  test('a stored value is held to what the app could have written', () => {
    const parsed = parsePersonal(
      JSON.stringify({
        constitution: { primary: 'yang_deficient', secondary: ['yang_deficient', 'balanced', 'phlegm_damp', 'qi_deficient', 'damp_heat', 'made_up'] },
        constitutionSource: 'self_check',
        selfCheck: { q1: 3, q2: 9, q3: 'x', q4: 1.4 },
        chartProfileId: 42,
        off: ['bazi', 'engine', 'nonsense'],
        weather: { mode: 'satellite', presetId: 7, place: { label: 'X'.repeat(200), latitude: 1.29, longitude: 103.85 }, live: { weather: LIVE, fetchedAt: '2026-12-06T01:00:00.000Z' } },
        steerMeals: false,
      }),
    );
    // the leading tendency is not repeated, "balanced" is not a further tendency, unknown ids go, and two is the most
    expect(parsed.constitution).toEqual({ primary: 'yang_deficient', secondary: ['phlegm_damp', 'qi_deficient'] });
    expect(parsed.constitutionSource).toBe('self_check');
    expect(parsed.selfCheck).toEqual({ q1: 3, q4: 1 });
    expect(parsed.chartProfileId).toBeNull();
    expect(parsed.off).toEqual(['bazi', 'engine']);
    expect(parsed.weather.mode).toBe('none');
    expect(parsed.weather.presetId).toBeNull();
    expect(parsed.weather.place?.label).toHaveLength(80);
    expect(parsed.weather.live?.weather).toMatchObject({ temperatureC: 33, humidityPct: 80, source: 'live', place: 'Singapore' });
    expect(parsed.steerMeals).toBe(false);
  });

  test('a place outside the globe or a reading that is not a reading is dropped', () => {
    const bad = parsePersonal(JSON.stringify({ weather: { mode: 'live', place: { label: 'Nowhere', latitude: 123, longitude: 0 }, live: { weather: { temperatureC: 'hot' }, fetchedAt: 'yesterday' } } }));
    expect(bad.weather).toEqual({ mode: 'live', presetId: null, place: null, live: null });
    expect(parsePersonal(JSON.stringify({ constitution: { primary: 'made_up' } })).constitution).toBeNull();
  });

  test('switching a lens off and on, and erasing, write through to the device', () => {
    setLens('bazi', false);
    setLens('bazi', false);
    setLens('tarot', false);
    expect(personalStore.get().off).toEqual(['bazi', 'tarot']);
    setLens('bazi', true);
    expect(personalStore.get().off).toEqual(['tarot']);
    updatePersonal({ constitution: { primary: 'qi_deficient', secondary: [] }, constitutionSource: 'chosen' });
    expect(JSON.parse(mem.get('ziwei.personal.v1') ?? '{}')).toMatchObject({ constitution: { primary: 'qi_deficient' }, off: ['tarot'] });
    // the backup file takes every key of the app's own: the personal plan and the Tarot section included
    tarotSettings();
    expect(Object.keys(createBackup(localStorage, '0.6.0', NOW).data)).toEqual(expect.arrayContaining(['ziwei.personal.v1', 'ziwei.tarot.v1']));
    erasePersonal();
    expect(mem.has('ziwei.personal.v1')).toBe(false);
    expect(personalStore.get()).toEqual(DEFAULT_PERSONAL);
  });
});

describe('the weather the plan uses', () => {
  const base: PersonalSettings = DEFAULT_PERSONAL;
  const at = Date.parse('2026-12-06T02:00:00.000Z');

  test('none by default; a hand-described day is one of the presets', () => {
    expect(currentWeather(base, WEATHER_PRESETS, at)).toBeNull();
    const manual = { ...base, weather: { ...base.weather, mode: 'manual' as const, presetId: 'cold-dry' } };
    expect(currentWeather(manual, WEATHER_PRESETS, at)).toMatchObject({ temperatureC: 0, source: 'manual' });
    expect(currentWeather({ ...manual, weather: { ...manual.weather, presetId: 'tornado' } }, WEATHER_PRESETS, at)).toBeNull();
  });

  test('a live reading is used while it is recent, and dropped rather than guessed from once it is stale', () => {
    const live = (fetchedAt: string): PersonalSettings => ({ ...base, weather: { mode: 'live', presetId: null, place: { label: 'Singapore', latitude: 1.29, longitude: 103.85 }, live: { weather: LIVE, fetchedAt } } });
    expect(currentWeather(live('2026-12-06T01:30:00.000Z'), WEATHER_PRESETS, at)).toMatchObject({ temperatureC: 33 });
    expect(currentWeather(live(new Date(at - WEATHER_STALE_MS - 1000).toISOString()), WEATHER_PRESETS, at)).toBeNull();
    // a reading "from the future" (a wrong clock) is not trusted either
    expect(currentWeather(live('2026-12-06T05:00:00.000Z'), WEATHER_PRESETS, at)).toBeNull();
    expect(currentWeather(live('nonsense'), WEATHER_PRESETS, at)).toBeNull();
    // live mode with no reading yet
    expect(currentWeather({ ...base, weather: { ...base.weather, mode: 'live' } }, WEATHER_PRESETS, at)).toBeNull();
  });

  test('place search results are rounded to about a kilometre and malformed ones are skipped', () => {
    const places = placesFrom({
      results: [
        { name: 'Chengdu', admin1: 'Sichuan', country: 'China', latitude: 30.66667, longitude: 104.06667 },
        { name: 'Singapore', admin1: 'Singapore', country: 'Singapore', latitude: 1.28967, longitude: 103.85007 },
        { name: 'Broken', latitude: 'north', longitude: 3 },
        { name: 'Off the map', latitude: 95, longitude: 10 },
        null,
        { latitude: 1, longitude: 1 },
      ],
    });
    expect(places).toEqual([
      { label: 'Chengdu, Sichuan, China', latitude: 30.67, longitude: 104.07 },
      { label: 'Singapore, Singapore', latitude: 1.29, longitude: 103.85 },
    ]);
    expect(placesFrom({})).toEqual([]);
    expect(placesFrom(null)).toEqual([]);
    expect(placesFrom({ results: 'no' })).toEqual([]);
    expect(placesFrom({ results: Array.from({ length: 9 }, (_, i) => ({ name: `P${i}`, latitude: i, longitude: i })) })).toHaveLength(5);
  });
});

describe('Tarot on the device', () => {
  test('the salt is made once and stays; settings that are damaged fall back', () => {
    expect(parseTarot(null)).toEqual({ version: 1, salt: '', reversals: true, dailyDrawnOn: null, dailyPick: 0, mode: 'pick' });
    expect(parseTarot(JSON.stringify({ salt: 'NOT HEX', reversals: false, dailyDrawnOn: 'today', dailyPick: 35, mode: 'fast' }))).toEqual({ version: 1, salt: '', reversals: false, dailyDrawnOn: null, dailyPick: 0, mode: 'pick' });
    // what an earlier version stored (no pick, no mode) reads as the first card and picking by hand
    expect(parseTarot(JSON.stringify({ version: 1, salt: 'abc123', reversals: true, dailyDrawnOn: TODAY }))).toEqual({ version: 1, salt: 'abc123', reversals: true, dailyDrawnOn: TODAY, dailyPick: 0, mode: 'pick' });
    expect(parseTarot(JSON.stringify({ salt: 'abc123', dailyDrawnOn: TODAY, dailyPick: 34, mode: 'quick' }))).toMatchObject({ dailyPick: 34, mode: 'quick' });
    for (const bad of [-1, 1.5, '3', null, 35]) expect(parseTarot(JSON.stringify({ dailyPick: bad })).dailyPick, String(bad)).toBe(0);
    const first = tarotSettings();
    expect(first.salt).toMatch(/^[0-9a-f]{16}$/);
    expect(tarotSettings().salt).toBe(first.salt);
    expect(JSON.parse(mem.get('ziwei.tarot.v1') ?? '{}').salt).toBe(first.salt);
  });

  test('the card of the day is hidden until turned over, the same all day, and the person’s own', () => {
    expect(dailyCard(tarotStore.get(), TODAY)).toBeNull();
    const drawn = drawDailyCard(TODAY);
    const settings = tarotStore.get();
    expect(settings.dailyDrawnOn).toBe(TODAY);
    expect(dailyCard(settings, TODAY)).toEqual(drawn);
    expect(drawn).toEqual(cardOfTheDay(TODAY, settings.salt, { reversals: true }));
    // tomorrow it has to be turned over again
    expect(dailyCard(settings, '2026-12-07')).toBeNull();
    // without reversed cards the same card comes up, upright
    const upright = dailyCard({ ...settings, reversals: false }, TODAY);
    expect(upright?.card.id).toBe(drawn.card.id);
    expect(upright?.reversed).toBe(false);
  });

  test('a card picked by hand from the day’s table is the card of the day, and it stays for the day', () => {
    const drawn = drawDailyCard(TODAY, 17);
    const settings = tarotStore.get();
    expect(settings).toMatchObject({ dailyDrawnOn: TODAY, dailyPick: 17 });
    expect(drawn).toEqual(cardOfTheDay(TODAY, settings.salt, { reversals: true, pick: 17 }));
    expect(drawn.card).toBe(tarotTable(dailySeed(TODAY, settings.salt))[17]!.card);
    expect(dailyCard(settings, TODAY)).toEqual(drawn);
    // a second turn on the same day changes nothing
    expect(drawDailyCard(TODAY, 3)).toEqual(drawn);
    expect(drawDailyCard(TODAY)).toEqual(drawn);
    expect(tarotStore.get().dailyPick).toBe(17);
    // the next day another card can be taken; a pick that is no place on the table falls back to the first card
    const next = drawDailyCard('2026-12-07', 99);
    expect(tarotStore.get()).toMatchObject({ dailyDrawnOn: '2026-12-07', dailyPick: 0 });
    expect(next).toEqual(cardOfTheDay('2026-12-07', settings.salt, { reversals: true }));
    // it survives a reload of what was stored
    expect(dailyCard(parseTarot(mem.get('ziwei.tarot.v1') ?? null), '2026-12-07')).toEqual(next);
  });

  test('a hand-picked spread is kept with its picks and comes back exactly', () => {
    saveReading({ spread: 'three', seed: 42, reversals: true, picks: [34, 7, 20], at: '2026-12-06T08:00:00.000Z', question: '' });
    const [stored] = parseReadings(mem.get('ziwei.tarot.readings.v1') ?? null);
    expect(stored).toEqual({ spread: 'three', seed: 42, reversals: true, picks: [34, 7, 20], at: '2026-12-06T08:00:00.000Z', question: '' });
    expect(restoreDraw(stored!).cards.map((c) => c.card.id)).toEqual(['major-10-wheel-of-fortune', 'major-15-devil', 'pentacles-six']);
    // a quick draw carries no picks
    saveReading({ spread: 'three', seed: 42, reversals: true, at: '2026-12-06T08:01:00.000Z', question: '' });
    expect('picks' in readingsStore.get()[1]!).toBe(false);
    expect(restoreDraw(readingsStore.get()[1]!).cards.map((c) => c.card.id)).toEqual(['pentacles-queen', 'wands-nine', 'major-13-death']);
  });

  test('a stored spread whose picks do not fit is dropped, never dealt another way', () => {
    const at = '2026-12-06T08:00:00.000Z';
    const kept = parseReadings(
      JSON.stringify([
        { spread: 'three', seed: 1, at, picks: [0, 1, 2] },
        { spread: 'three', seed: 2, at, picks: [0, 1] },
        { spread: 'three', seed: 3, at, picks: [0, 0, 1] },
        { spread: 'three', seed: 4, at, picks: [0, 1, 35] },
        { spread: 'three', seed: 5, at, picks: 'x' },
        { spread: 'three', seed: 6, at, picks: null },
        { spread: 'horseshoe', seed: 7, at, picks: [6, 5, 4, 3, 2, 1, 0] },
        { spread: 'relationship', seed: 8, at },
      ]),
    );
    expect(kept.map((r) => r.seed)).toEqual([1, 6, 7, 8]);
    expect(kept.map((r) => r.picks)).toEqual([[0, 1, 2], undefined, [6, 5, 4, 3, 2, 1, 0], undefined]);
    for (const r of kept) expect(() => restoreDraw(r)).not.toThrow();
  });

  test('a spread is kept as its seed and comes back exactly; only the last twenty are kept', () => {
    const seed = newSeed();
    expect(Number.isInteger(seed)).toBe(true);
    expect(seed).toBeGreaterThanOrEqual(0);
    expect(seed).toBeLessThanOrEqual(0xffffffff);
    saveReading({ spread: 'three', seed: 12345, reversals: true, at: '2026-12-06T08:00:00.000Z', question: 'What should I keep in mind?' });
    const [stored] = readingsStore.get();
    expect(stored).toBeDefined();
    const again = restoreDraw(stored!);
    expect(again.cards).toHaveLength(3);
    expect(restoreDraw(stored!).cards.map((c) => `${c.card.id}${c.reversed}`)).toEqual(again.cards.map((c) => `${c.card.id}${c.reversed}`));
    for (let i = 0; i < KEEP_READINGS + 5; i++) saveReading({ spread: 'cross', seed: i, reversals: false, at: `2026-12-06T09:${String(i).padStart(2, '0')}:00.000Z`, question: '' });
    expect(readingsStore.get()).toHaveLength(KEEP_READINGS);
    expect(readingsStore.get().some((r) => r.seed === 12345)).toBe(false);
    removeReading('2026-12-06T09:24:00.000Z');
    expect(readingsStore.get()).toHaveLength(KEEP_READINGS - 1);
  });

  test('stored spreads that are damaged are dropped, and a long question is cut', () => {
    expect(parseReadings(null)).toEqual([]);
    expect(parseReadings('{}')).toEqual([]);
    const kept = parseReadings(JSON.stringify([{ spread: 'three', seed: 7, at: 'x', question: 'q'.repeat(500) }, { spread: 'pyramid', seed: 1, at: 'x' }, { spread: 'three', seed: 'seven', at: 'x' }, null, { spread: 'celtic', seed: -1, at: 'y' }]));
    expect(kept).toHaveLength(2);
    expect(kept[0]).toMatchObject({ spread: 'three', seed: 7, reversals: true });
    expect(kept[0]?.question).toHaveLength(300);
    expect(kept[1]).toMatchObject({ spread: 'celtic', seed: 0xffffffff, question: '' });
  });

  test('erasing removes the salt, the daily card and every spread', () => {
    drawDailyCard(TODAY);
    saveReading({ spread: 'three', seed: 1, reversals: true, at: '2026-12-06T08:00:00.000Z', question: '' });
    eraseTarot();
    expect(mem.has('ziwei.tarot.v1')).toBe(false);
    expect(mem.has('ziwei.tarot.readings.v1')).toBe(false);
    expect(readingsStore.get()).toEqual([]);
    expect(tarotStore.get().salt).toBe('');
  });
});

describe('assembling the personal plan', () => {
  test('a saved chart lends three symbols and nothing else', () => {
    const symbols = symbolsOf(CHART, 'wenmo-zhongzhou');
    expect(symbols?.name).toBe('Test chart');
    expect(symbols?.symbolic.sunSign).toEqual({ name: { en: 'Taurus', zh: '金牛座' }, element: 'earth' });
    expect(symbols?.symbolic.ziwei?.bureau).toMatch(/^(wood|fire|earth|metal|water)$/);
    expect(symbols?.symbolic.ziwei?.name.en).toMatch(/bureau$/);
    for (const e of symbols?.symbolic.bazi?.favourable ?? []) expect(e).toMatch(/^(wood|fire|earth|metal|water)$/);
    expect(Object.keys(symbols?.symbolic ?? {}).sort()).toEqual(['bazi', 'sunSign', 'ziwei']);
    // a chart that cannot be built gives nothing, and does not throw
    expect(symbolsOf({ ...CHART, id: 'p_bad', input: { ...CHART.input, hour: 99 } }, 'wenmo-zhongzhou')).toBeNull();
    expect(symbolsOf({ ...CHART, id: 'p_preset' }, 'no-such-preset')).toBeNull();
    expect(chosenChart({ chartProfileId: 'p_test' }, [CHART])?.name).toBe('Test chart');
    expect(chosenChart({ chartProfileId: 'p_gone' }, [CHART])).toBeNull();
    expect(chosenChart({ chartProfileId: null }, [CHART])).toBeNull();
  });

  test('a card becomes a theme: its name, its keywords and the question it invites', () => {
    const card = cardOfTheDay(TODAY, 'abc', { reversals: false });
    const theme = tarotTheme(card);
    expect(theme.card.en).toBe(card.card.name.en);
    expect(theme.theme.en).toContain(card.card.upright.en[0]);
    expect(theme.theme.en).toContain(card.card.prompt.en);
    expect(tarotTheme({ ...card, reversed: true }).card.zh).toMatch(/逆位/);
  });

  test('lenses reach the meal planner only as food scores, and only when the person lets them', () => {
    const profile = filled();
    const targets = targetsFor(profile, NOW);
    const settings: PersonalSettings = { ...DEFAULT_PERSONAL, constitution: { primary: 'yang_deficient', secondary: [] }, constitutionSource: 'chosen', weather: { mode: 'manual', presetId: 'cold-dry', place: null, live: null } };
    const view = personalFor(profile, targets, settings, TODAY, null, NOW);
    expect(view.plan.lenses.find((l) => l.id === 'constitution')?.active).toBe(true);
    expect(view.plan.lenses.find((l) => l.id === 'weather')?.active).toBe(true);
    expect(view.tradition).not.toBeNull();
    for (const score of Object.values(view.tradition?.scores ?? {})) {
      expect(score).toBeGreaterThanOrEqual(-1);
      expect(score).toBeLessThanOrEqual(1);
    }
    expect(view.chart).toBeNull();
    // switched off by the person: the plan is still shown, the planner gets nothing
    expect(personalFor(profile, targets, { ...settings, steerMeals: false }, TODAY, null, NOW).tradition).toBeNull();
    // the engine's numbers are the same object going in and coming out: no lens rewrites a target
    expect(targetsFor(profile, NOW)).toEqual(targets);
  });

  test('only today has weather and a card: another day goes by constitution, its own season and the chart', () => {
    const profile = filled();
    const targets = targetsFor(profile, NOW);
    const settings: PersonalSettings = { ...DEFAULT_PERSONAL, constitution: { primary: 'yin_deficient', secondary: [] }, constitutionSource: 'chosen', weather: { mode: 'manual', presetId: 'hot-humid', place: null, live: null } };
    const card = cardOfTheDay(TODAY, 'abc');
    const today = personalForDate(profile, targets, settings, TODAY, TODAY, card);
    const later = personalForDate(profile, targets, settings, '2026-12-09', TODAY, card);
    expect(today.plan.lenses.find((l) => l.id === 'weather')?.active).toBe(true);
    expect(today.plan.lenses.find((l) => l.id === 'tarot')?.active).toBe(true);
    expect(later.plan.date).toBe('2026-12-09');
    expect(later.plan.lenses.find((l) => l.id === 'weather')?.active).toBe(false);
    expect(later.plan.lenses.find((l) => l.id === 'tarot')?.active).toBe(false);
    expect(later.plan.lenses.find((l) => l.id === 'constitution')?.active).toBe(true);
    // the card is a theme only: it scores no food, today or any day
    const without = personalForDate(profile, targets, settings, TODAY, TODAY, null);
    expect(today.plan.foodScores).toEqual(without.plan.foodScores);
  });
});
