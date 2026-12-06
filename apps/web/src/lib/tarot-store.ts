/**
 * What the Tarot section keeps on this device: a private salt so that the card of the day is the person's own,
 * whether reversed cards are used, how cards are drawn (picked by hand from the table, or dealt at once), the day
 * the daily card was turned over and the place it was taken from, and the last few spreads. A spread is stored as
 * its seed, with the places picked when it was picked by hand, so the cards come back exactly as drawn.
 */
import { cardOfTheDay, getSpread, isTarotPicks, type DrawnCard, type StoredDraw } from '@ziwei/core';
import { localStore } from './local-store.js';

/** 'pick': 35 cards are laid face down and the person takes their own; 'quick': the cards are dealt at once. */
export type DrawMode = 'pick' | 'quick';

export interface TarotSettings {
  version: 1;
  /** mixed into the daily seed; random, made on this device, never sent anywhere */
  salt: string;
  reversals: boolean;
  /** local date (YYYY-MM-DD) on which the card of the day was last turned over */
  dailyDrawnOn: string | null;
  /** the place on that day's table the card was taken from; 0 is the first card, which a quick draw turns over */
  dailyPick: number;
  mode: DrawMode;
}

const randomHex = (): string => {
  const bytes = new Uint32Array(2);
  try {
    crypto.getRandomValues(bytes);
  } catch {
    bytes[0] = Math.floor(Math.random() * 0xffffffff);
    bytes[1] = Math.floor(Math.random() * 0xffffffff);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(8, '0')).join('');
};

/** A fresh seed for a spread the person asks for. */
export const newSeed = (): number => {
  const one = new Uint32Array(1);
  try {
    crypto.getRandomValues(one);
    return one[0] as number;
  } catch {
    return Math.floor(Math.random() * 0xffffffff) >>> 0;
  }
};

export function parseTarot(raw: string | null): TarotSettings {
  const fresh = (): TarotSettings => ({ version: 1, salt: '', reversals: true, dailyDrawnOn: null, dailyPick: 0, mode: 'pick' });
  if (!raw) return fresh();
  try {
    const data = JSON.parse(raw) as Partial<TarotSettings> | null;
    if (!data || typeof data !== 'object') return fresh();
    return {
      version: 1,
      salt: typeof data.salt === 'string' && /^[0-9a-f]{1,32}$/.test(data.salt) ? data.salt : '',
      reversals: data.reversals !== false,
      dailyDrawnOn: typeof data.dailyDrawnOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.dailyDrawnOn) ? data.dailyDrawnOn : null,
      dailyPick: typeof data.dailyPick === 'number' && isTarotPicks([data.dailyPick], 1) ? data.dailyPick : 0,
      mode: data.mode === 'quick' ? 'quick' : 'pick',
    };
  } catch {
    return fresh();
  }
}

export const tarotStore = localStore<TarotSettings>('ziwei.tarot.v1', parseTarot);

/** The settings with a salt in place: made and saved the first time it is needed. */
export function tarotSettings(): TarotSettings {
  const current = tarotStore.get();
  if (current.salt) return current;
  const next = { ...current, salt: randomHex() };
  tarotStore.set(next);
  return next;
}

export const KEEP_READINGS = 20;

/**
 * The stored spreads that can still be dealt: a known spread, a numeric seed, a time, and, when the cards were
 * picked by hand, picks that fit the spread. A record whose picks do not fit is dropped: dealing it any other
 * way would show cards the person never drew.
 */
export function parseReadings(raw: string | null): StoredDraw[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) return [];
    return (data as Partial<StoredDraw>[])
      .filter((d): d is StoredDraw => {
        if (!d || typeof d.spread !== 'string' || typeof d.seed !== 'number' || !Number.isFinite(d.seed) || typeof d.at !== 'string') return false;
        const spread = getSpread(d.spread);
        return Boolean(spread) && (d.picks === undefined || d.picks === null || isTarotPicks(d.picks, spread!.positions.length));
      })
      .map((d) => ({ spread: d.spread, seed: d.seed >>> 0, reversals: d.reversals !== false, ...(d.picks ? { picks: [...d.picks] } : {}), at: d.at, question: typeof d.question === 'string' ? d.question.slice(0, 300) : '' }))
      .slice(-KEEP_READINGS);
  } catch {
    return [];
  }
}

export const readingsStore = localStore<StoredDraw[]>('ziwei.tarot.readings.v1', parseReadings);

export const saveReading = (draw: StoredDraw): void => readingsStore.set((list) => [...list.filter((d) => !(d.seed === draw.seed && d.spread === draw.spread && d.at === draw.at)), draw].slice(-KEEP_READINGS));

export const removeReading = (at: string): void => readingsStore.set((list) => list.filter((d) => d.at !== at));

/** Today's card for this device; null until the person has turned it over today. */
export function dailyCard(settings: TarotSettings, today: string): DrawnCard | null {
  if (settings.dailyDrawnOn !== today || !settings.salt) return null;
  return cardOfTheDay(today, settings.salt, { reversals: settings.reversals, pick: settings.dailyPick });
}

/**
 * Turn over today's card and remember that it was done. `pick` is the place on today's table the person took the
 * card from (0 to 34); without it the first card is turned over. Once a card is turned over it stays for the day.
 */
export function drawDailyCard(today: string, pick = 0): DrawnCard {
  const settings = tarotSettings();
  const already = dailyCard(settings, today);
  if (already) return already;
  const place = isTarotPicks([pick], 1) ? pick : 0;
  tarotStore.set({ ...settings, dailyDrawnOn: today, dailyPick: place });
  return cardOfTheDay(today, settings.salt, { reversals: settings.reversals, pick: place });
}

/** Remove everything the Tarot section stored on this device. */
export function eraseTarot(): void {
  for (const store of [tarotStore, readingsStore]) {
    try {
      localStorage.removeItem(store.key);
    } catch {
      // nothing stored
    }
    store.reload();
  }
}
