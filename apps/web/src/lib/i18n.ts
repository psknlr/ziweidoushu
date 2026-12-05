/**
 * Interface language. English and Simplified Chinese are available; the choice is stored on the device and
 * otherwise follows the browser. The chart views (palaces, stars, BaZi, astrology boards) are Chinese-only for
 * now, whatever the choice here.
 */
import { useSyncExternalStore } from 'react';

export type Lang = 'en' | 'zh';
export interface Text {
  en: string;
  zh: string;
}

const KEY = 'ziwei.lang.v1';

export function detectLang(stored: string | null, browser: readonly string[]): Lang {
  if (stored === 'en' || stored === 'zh') return stored;
  for (const tag of browser) {
    const lower = tag.toLowerCase();
    if (lower.startsWith('zh')) return 'zh';
    if (lower.startsWith('en')) return 'en';
  }
  return 'en';
}

function read(): Lang {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(KEY);
  } catch {
    // storage unavailable: follow the browser
  }
  const browser = typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language];
  return detectLang(stored, browser);
}

let current: Lang | null = null;
const listeners = new Set<() => void>();

export function getLang(): Lang {
  current ??= read();
  return current;
}

export function setLang(lang: Lang): void {
  current = lang;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // kept for this session only
  }
  if (typeof document !== 'undefined') document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  for (const fn of listeners) fn();
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const useLang = (): Lang => useSyncExternalStore(subscribe, getLang, getLang);

/** Pick the text for a language; any object with `en` and optionally `zh` works. */
export const tr = (lang: Lang, text: { en: string; zh?: string | undefined }): string => (lang === 'zh' ? (text.zh ?? text.en) : text.en);
