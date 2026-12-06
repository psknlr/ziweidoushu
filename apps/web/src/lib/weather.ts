/**
 * Live weather, only when the person asks for it: look a place up by name, then read its current conditions.
 *
 * The service is Open-Meteo (open-meteo.com). Two requests leave the device, both without any account or
 * identifier of ZiXi's: the place name the person typed (to find its coordinates) and those coordinates (to read
 * the weather). The device's own location is never used. Open-Meteo's data is licensed CC BY 4.0, so the screen
 * that shows a reading credits it; its free service is for non-commercial use (see docs/zixi-product.md).
 */
import { parseOpenMeteo, type Weather } from '@ziwei/nutrition';
import type { WeatherPlace } from './personal-store.js';

export const WEATHER_CREDIT = { name: 'Open-Meteo', url: 'https://open-meteo.com/' } as const;

const GEOCODE = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const TIMEOUT_MS = 8000;

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const timer = new AbortController();
  const timeout = setTimeout(() => timer.abort(), TIMEOUT_MS);
  const forward = () => timer.abort();
  signal?.addEventListener('abort', forward);
  try {
    // no credentials and no referrer: the request carries nothing about the person beyond the query itself
    const response = await fetch(url, { signal: timer.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
    if (!response.ok) throw new Error(`weather service answered ${response.status}`);
    return (await response.json()) as unknown;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', forward);
  }
}

/** Places matching a name, best first. An empty list means none was found. */
export async function searchPlaces(name: string, lang: 'en' | 'zh', signal?: AbortSignal): Promise<WeatherPlace[]> {
  const query = name.trim().slice(0, 60);
  if (query.length < 2) return [];
  const json = await getJson(`${GEOCODE}?name=${encodeURIComponent(query)}&count=5&language=${lang}&format=json`, signal);
  return placesFrom(json);
}

/** Read the place list of a geocoding answer; anything malformed is skipped. */
export function placesFrom(json: unknown): WeatherPlace[] {
  const results = (json as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return [];
  const out: WeatherPlace[] = [];
  for (const r of results as Record<string, unknown>[]) {
    if (!r || typeof r.name !== 'string' || typeof r.latitude !== 'number' || typeof r.longitude !== 'number') continue;
    if (!Number.isFinite(r.latitude) || !Number.isFinite(r.longitude) || Math.abs(r.latitude) > 90 || Math.abs(r.longitude) > 180) continue;
    const parts = [r.name, typeof r.admin1 === 'string' && r.admin1 !== r.name ? r.admin1 : null, typeof r.country === 'string' ? r.country : null].filter((p): p is string => Boolean(p));
    out.push({ label: parts.join(', ').slice(0, 80), latitude: Math.round(r.latitude * 100) / 100, longitude: Math.round(r.longitude * 100) / 100 });
  }
  return out.slice(0, 5);
}

/** The current conditions at a place. Throws when the service cannot be reached or answers with nothing usable. */
export async function fetchWeather(place: WeatherPlace, signal?: AbortSignal): Promise<Weather> {
  const url = `${FORECAST}?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&timezone=auto`;
  const weather = parseOpenMeteo(await getJson(url, signal), place.label);
  if (!weather) throw new Error('weather service gave no usable reading');
  return weather;
}
