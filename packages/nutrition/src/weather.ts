/**
 * The weather as the personal plan sees it: a handful of plain facts (how warm it feels, how humid, wet or windy)
 * read into bands, so the plan can say "it is hot and humid today" and explain what follows from that.
 *
 * The engine does no networking. The app either lets the person pick a preset by hand, or, when they opt in,
 * fetches the current conditions for a place they name and hands the result to `parseOpenMeteo`.
 *
 * Weather never changes a nutrition target. It shapes three things, each labelled where it is shown: the cited
 * hot-weather advice on drinking and exertion, practical choices about where and when to move, and the
 * traditional idea of eating with the weather (因时制宜).
 */

type Text = { en: string; zh: string };

export interface Weather {
  /** air temperature, °C */
  temperatureC: number;
  /** how warm it feels, °C; the air temperature when the source gives no such figure */
  feelsLikeC: number;
  /** relative humidity, % */
  humidityPct: number | null;
  windKmh: number | null;
  /** precipitation in the current hour, mm */
  precipitationMm: number | null;
  /** WMO weather interpretation code, where the source gives one */
  code: number | null;
  source: 'live' | 'manual';
  /** the place as the person named it; null for a preset */
  place: string | null;
  /** ISO time of the observation; null for a preset */
  observedAt: string | null;
}

export type Thermal = 'hot' | 'warm' | 'mild' | 'cool' | 'cold';

/** The bands ZiXi reads the weather into. Product conventions for wording a plan, not meteorological standards. */
export const WEATHER_BANDS = {
  /** feels-like temperature at or above which the day counts as hot, warm, mild, cool; below `cool`, cold */
  hotC: 30,
  warmC: 24,
  mildC: 15,
  coolC: 5,
  /** relative humidity from which warm air counts as humid, and the temperature that goes with it */
  humidPct: 75,
  humidFromC: 20,
  /** relative humidity up to which the air counts as dry */
  dryPct: 35,
  windyKmh: 30,
  /** precipitation from which the hour counts as wet, mm */
  wetMm: 0.2,
} as const;

export interface WeatherReading {
  thermal: Thermal;
  humid: boolean;
  dry: boolean;
  wet: boolean;
  windy: boolean;
  /** one line, e.g. "Hot and humid, 33 °C (feels like 38 °C), 82% humidity" */
  summary: Text;
}

const THERMAL_NAMES: Record<Thermal, Text> = {
  hot: { en: 'Hot', zh: '炎热' },
  warm: { en: 'Warm', zh: '温暖' },
  mild: { en: 'Mild', zh: '温和' },
  cool: { en: 'Cool', zh: '偏凉' },
  cold: { en: 'Cold', zh: '寒冷' },
};

/** WMO weather codes that mean rain, drizzle, snow, showers or a thunderstorm. */
const isWetCode = (code: number | null): boolean => code !== null && ((code >= 51 && code <= 67) || (code >= 71 && code <= 77) || (code >= 80 && code <= 86) || code >= 95);

const one = (n: number) => String(Math.round(n));

export function readWeather(w: Weather): WeatherReading {
  const f = w.feelsLikeC;
  const thermal: Thermal = f >= WEATHER_BANDS.hotC ? 'hot' : f >= WEATHER_BANDS.warmC ? 'warm' : f >= WEATHER_BANDS.mildC ? 'mild' : f >= WEATHER_BANDS.coolC ? 'cool' : 'cold';
  const humid = w.humidityPct !== null && w.humidityPct >= WEATHER_BANDS.humidPct && w.temperatureC >= WEATHER_BANDS.humidFromC;
  const dry = w.humidityPct !== null && w.humidityPct <= WEATHER_BANDS.dryPct;
  const wet = (w.precipitationMm !== null && w.precipitationMm >= WEATHER_BANDS.wetMm) || isWetCode(w.code);
  const windy = w.windKmh !== null && w.windKmh >= WEATHER_BANDS.windyKmh;
  const extrasEn = [humid ? 'humid' : null, dry ? 'dry' : null, wet ? 'wet' : null, windy ? 'windy' : null].filter(Boolean);
  const extrasZh = [humid ? '潮湿' : null, dry ? '干燥' : null, wet ? '有雨雪' : null, windy ? '风大' : null].filter(Boolean);
  const feels = Math.abs(w.feelsLikeC - w.temperatureC) >= 1.5;
  return {
    thermal,
    humid,
    dry,
    wet,
    windy,
    summary: {
      en: `${THERMAL_NAMES[thermal].en}${extrasEn.length ? ` and ${extrasEn.join(', ')}` : ''}: ${one(w.temperatureC)} °C${feels ? ` (feels like ${one(w.feelsLikeC)} °C)` : ''}${w.humidityPct !== null ? `, ${one(w.humidityPct)}% humidity` : ''}`,
      zh: `${THERMAL_NAMES[thermal].zh}${extrasZh.length ? `、${extrasZh.join('、')}` : ''}:${one(w.temperatureC)} °C${feels ? `(体感 ${one(w.feelsLikeC)} °C)` : ''}${w.humidityPct !== null ? `,湿度 ${one(w.humidityPct)}%` : ''}`,
    },
  };
}

export interface WeatherPreset {
  id: string;
  label: Text;
  weather: Weather;
}

const preset = (id: string, en: string, zh: string, temperatureC: number, humidityPct: number, precipitationMm = 0, windKmh = 8): WeatherPreset => ({
  id,
  label: { en, zh },
  weather: { temperatureC, feelsLikeC: temperatureC, humidityPct, windKmh, precipitationMm, code: null, source: 'manual', place: null, observedAt: null },
});

/** Choices for describing the weather by hand: nothing leaves the device. */
export const WEATHER_PRESETS: readonly WeatherPreset[] = [
  preset('hot-humid', 'Hot and humid', '湿热', 33, 82),
  preset('hot-dry', 'Hot and dry', '干热', 34, 25),
  preset('warm', 'Warm', '温暖', 26, 55),
  preset('mild', 'Mild', '温和', 20, 55),
  preset('cool-damp', 'Cool and rainy', '阴冷有雨', 10, 88, 1.5),
  preset('cold-dry', 'Cold and dry', '干冷', 0, 30),
  preset('cold-windy', 'Cold and windy', '寒冷风大', -3, 55, 0, 35),
];

export const getWeatherPreset = (id: string): WeatherPreset | undefined => WEATHER_PRESETS.find((p) => p.id === id);

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * Read the `current` block of an Open-Meteo forecast response
 * (current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m).
 * Returns null when the answer has no usable temperature, so a malformed reply can never reach the plan.
 */
export function parseOpenMeteo(json: unknown, place: string | null = null): Weather | null {
  if (!json || typeof json !== 'object') return null;
  const current = (json as { current?: unknown }).current;
  if (!current || typeof current !== 'object') return null;
  const c = current as Record<string, unknown>;
  const temperatureC = num(c.temperature_2m);
  if (temperatureC === null || temperatureC < -90 || temperatureC > 60) return null;
  const feels = num(c.apparent_temperature);
  const humidity = num(c.relative_humidity_2m);
  const wind = num(c.wind_speed_10m);
  const rain = num(c.precipitation);
  const code = num(c.weather_code);
  return {
    temperatureC,
    feelsLikeC: feels !== null && feels >= -100 && feels <= 70 ? feels : temperatureC,
    humidityPct: humidity !== null && humidity >= 0 && humidity <= 100 ? humidity : null,
    windKmh: wind !== null && wind >= 0 ? wind : null,
    precipitationMm: rain !== null && rain >= 0 ? rain : null,
    code: code !== null && code >= 0 && code <= 99 ? Math.round(code) : null,
    source: 'live',
    place: place ? place.slice(0, 80) : null,
    observedAt: typeof c.time === 'string' ? c.time.slice(0, 32) : null,
  };
}

export interface CitedLine {
  text: Text;
  /** the sentence as it stands on the cited page */
  quote: string;
  source: { title: string; url: string };
}

const WHO_HEAT = { title: 'World Health Organization: Heat and health (fact sheet) and "Heatwaves: how to stay cool" (Q&A)', url: 'https://www.who.int/news-room/questions-and-answers/item/heatwaves-how-to-stay-cool' };

/** What the World Health Organization advises in hot weather. Each sentence was read on the cited pages on 2026-12-06. */
export const HOT_WEATHER_ADVICE: readonly CitedLine[] = [
  {
    text: { en: 'Drink water regularly: about a cup an hour, and at least 2–3 litres across the day.', zh: '规律喝水:大约每小时一杯,全天至少 2–3 升。' },
    quote: 'Drink water regularly (1 cup of water per hour and at least 2–3 litres per day).',
    source: WHO_HEAT,
  },
  {
    text: { en: 'Stay out of the hottest part of the day for anything strenuous.', zh: '一天中最热的时段不要外出做剧烈活动。' },
    quote: 'Avoid going outside and doing strenuous activity during the hottest time of day.',
    source: WHO_HEAT,
  },
  {
    text: { en: 'Go easy on alcohol and on caffeine.', zh: '少喝酒,咖啡因也不要过量。' },
    quote: 'Avoid alcohol and too much caffeine.',
    source: WHO_HEAT,
  },
];

/** Shown with the drinking advice: some people are told to limit fluids, and their own instruction comes first. */
export const FLUID_CAVEAT: Text = {
  en: 'If a doctor has told you to limit how much you drink (for a heart or kidney condition, for example), follow that instead.',
  zh: '如果医生要求你限制饮水量(例如因心脏或肾脏疾病),请以医嘱为准。',
};
