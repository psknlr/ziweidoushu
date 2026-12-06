/**
 * What the personal plan keeps on this device: the constitution the person picked (and their self-check answers),
 * which saved chart lends its symbols, which lenses are switched off, how the weather is supplied, and whether
 * the lenses may steer the meal planner. Nothing here is sent anywhere, with one exception the person opts into:
 * with live weather on, the name of the place they typed and its coordinates go to the weather service.
 */
import { CONSTITUTION_IDS, parseOpenMeteo, type ConstitutionId, type LensId, type Weather } from '@ziwei/nutrition';
import { localStore } from './local-store.js';

export interface WeatherPlace {
  /** the place as shown to the person: "Singapore", "Chengdu, Sichuan, China" */
  label: string;
  latitude: number;
  longitude: number;
}

export interface PersonalSettings {
  version: 1;
  constitution: { primary: ConstitutionId; secondary: ConstitutionId[] } | null;
  /** how the constitution was arrived at */
  constitutionSource: 'chosen' | 'self_check' | null;
  /** answers of the informal self-check, statement id → 1…5 */
  selfCheck: Record<string, number>;
  /** id of the saved chart whose symbols are used (profiles.ts); null: none */
  chartProfileId: string | null;
  /** lenses the person switched off */
  off: LensId[];
  weather: {
    mode: 'none' | 'manual' | 'live';
    presetId: string | null;
    place: WeatherPlace | null;
    /** the last live reading and when it was fetched (ISO) */
    live: { weather: Weather; fetchedAt: string } | null;
  };
  /** the lenses may steer the meal planner (15 of its 100 points) */
  steerMeals: boolean;
}

export const DEFAULT_PERSONAL: PersonalSettings = {
  version: 1,
  constitution: null,
  constitutionSource: null,
  selfCheck: {},
  chartProfileId: null,
  off: [],
  weather: { mode: 'none', presetId: null, place: null, live: null },
  steerMeals: true,
};

const LENSES: readonly LensId[] = ['engine', 'goal', 'constitution', 'season', 'weather', 'bazi', 'sun_sign', 'ziwei', 'tarot'];
const isConstitution = (v: unknown): v is ConstitutionId => typeof v === 'string' && (CONSTITUTION_IDS as readonly string[]).includes(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function parsePlace(v: unknown): WeatherPlace | null {
  if (!v || typeof v !== 'object') return null;
  const p = v as Partial<WeatherPlace>;
  if (typeof p.label !== 'string' || !finite(p.latitude) || !finite(p.longitude)) return null;
  if (Math.abs(p.latitude) > 90 || Math.abs(p.longitude) > 180) return null;
  return { label: p.label.slice(0, 80), latitude: p.latitude, longitude: p.longitude };
}

function parseLive(v: unknown): PersonalSettings['weather']['live'] {
  if (!v || typeof v !== 'object') return null;
  const l = v as { weather?: unknown; fetchedAt?: unknown };
  const w = l.weather as Partial<Weather> | undefined;
  if (!w || typeof l.fetchedAt !== 'string' || !finite(w.temperatureC)) return null;
  // go through the engine's own reader so a stored reading is held to the same bounds as a fresh one
  const again = parseOpenMeteo({ current: { temperature_2m: w.temperatureC, apparent_temperature: w.feelsLikeC, relative_humidity_2m: w.humidityPct, wind_speed_10m: w.windKmh, precipitation: w.precipitationMm, weather_code: w.code, time: w.observedAt } }, typeof w.place === 'string' ? w.place : null);
  return again ? { weather: again, fetchedAt: l.fetchedAt } : null;
}

export function parsePersonal(raw: string | null): PersonalSettings {
  if (!raw) return DEFAULT_PERSONAL;
  try {
    const data = JSON.parse(raw) as Partial<PersonalSettings> | null;
    if (!data || typeof data !== 'object') return DEFAULT_PERSONAL;
    const c = data.constitution;
    const constitution = c && isConstitution(c.primary) ? { primary: c.primary, secondary: (Array.isArray(c.secondary) ? c.secondary : []).filter((id) => isConstitution(id) && id !== c.primary && id !== 'balanced').slice(0, 2) } : null;
    const selfCheck: Record<string, number> = {};
    if (data.selfCheck && typeof data.selfCheck === 'object') for (const [k, v] of Object.entries(data.selfCheck)) if (finite(v) && v >= 1 && v <= 5) selfCheck[k.slice(0, 24)] = Math.round(v);
    const w = (data.weather ?? {}) as Partial<PersonalSettings['weather']>;
    const mode = w.mode === 'manual' || w.mode === 'live' ? w.mode : 'none';
    return {
      version: 1,
      constitution,
      constitutionSource: constitution ? (data.constitutionSource === 'self_check' ? 'self_check' : 'chosen') : null,
      selfCheck,
      chartProfileId: typeof data.chartProfileId === 'string' ? data.chartProfileId : null,
      off: (Array.isArray(data.off) ? data.off : []).filter((id): id is LensId => LENSES.includes(id as LensId)),
      weather: { mode, presetId: typeof w.presetId === 'string' ? w.presetId : null, place: parsePlace(w.place), live: parseLive(w.live) },
      steerMeals: data.steerMeals !== false,
    };
  } catch {
    return DEFAULT_PERSONAL;
  }
}

export const personalStore = localStore<PersonalSettings>('ziwei.personal.v1', parsePersonal);

export const updatePersonal = (patch: Partial<PersonalSettings>): void => personalStore.set((current) => ({ ...current, ...patch }));

export const setLens = (id: LensId, on: boolean): void => personalStore.set((current) => ({ ...current, off: on ? current.off.filter((x) => x !== id) : [...new Set([...current.off, id])] }));

/** Remove the personal-plan settings from this device. */
export function erasePersonal(): void {
  try {
    localStorage.removeItem(personalStore.key);
  } catch {
    // nothing stored
  }
  personalStore.reload();
}

/** A live reading older than this is fetched again when the plan is opened. */
export const WEATHER_FRESH_MS = 60 * 60 * 1000;
/** A live reading older than this is no longer used: the plan says the weather is unknown instead of guessing. */
export const WEATHER_STALE_MS = 6 * 60 * 60 * 1000;

/** The weather the plan should use right now, from the settings; null when none is known. */
export function currentWeather(settings: PersonalSettings, presets: readonly { id: string; weather: Weather }[], now = Date.now()): Weather | null {
  const w = settings.weather;
  if (w.mode === 'manual') return presets.find((p) => p.id === w.presetId)?.weather ?? null;
  if (w.mode === 'live' && w.live) {
    const age = now - Date.parse(w.live.fetchedAt);
    return Number.isFinite(age) && age >= 0 && age <= WEATHER_STALE_MS ? w.live.weather : null;
  }
  return null;
}
