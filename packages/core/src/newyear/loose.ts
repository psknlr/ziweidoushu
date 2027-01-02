/**
 * A model's answer read whatever shape it came in, so that what was written reaches its reader.
 *
 * An answer is asked for as one JSON object of a given shape. What comes back is sometimes wrapped in another object, cut
 * off in the middle, keyed by a month's name where a number was asked for, a paragraph where a list was, or no JSON at
 * all. None of that is a reason to throw a text away: everything here reads as much as is there, and the checks
 * (report.ts, group.ts) then say which parts are still to be written.
 */
import { AREAS, AREA_NAME, ALONG_NAME, HEALTH_NAME, LOVE_NAME, type AreaId } from './names.js';
import type { NewYearSystem } from './facts.js';

export type Data = Record<string, unknown>;
export const isData = (v: unknown): v is Data => !!v && typeof v === 'object' && !Array.isArray(v);

// ---------------------------------------------------------------- the object

/**
 * A JSON text with its strings put right: a line break or a quotation mark written as it is inside one, which a model
 * does the more often the longer it writes. A mark ends a string only where the JSON goes on after it.
 */
function mended(json: string): string {
  let out = '';
  let inside = false;
  for (let i = 0; i < json.length; i++) {
    const c = json[i]!;
    if (!inside) {
      inside = c === '"';
      out += c;
    } else if (c === '\\') out += c + (json[++i] ?? '');
    else if (c === '"') {
      inside = !/^\s*(?:[,}\]:]|$)/.test(json.slice(i + 1, i + 200));
      out += inside ? '\\"' : c;
    } else out += c === '\n' ? '\\n' : c === '\r' ? '' : c === '\t' ? '\\t' : c;
  }
  return out.replace(/,(\s*[}\]])/g, '$1');
}

function parsed(json: string): Data | null {
  for (const read of [() => json, () => mended(json)]) {
    try {
      const v: unknown = JSON.parse(read());
      return isData(v) ? v : null;
    } catch {
      // as it came, and then with its strings put right
    }
  }
  return null;
}

/** The JSON object of an answer, with or without a code fence or a word before it; null when there is none. */
export function jsonOf(answer: string): Data | null {
  const start = answer.indexOf('{');
  const end = answer.lastIndexOf('}');
  return start < 0 || end <= start ? null : parsed(answer.slice(start, end + 1));
}

/** An object that stops before its end, closed where it stops: the last sentence it was writing stays, marked as broken off. */
function closed(answer: string): Data | null {
  const start = answer.indexOf('{');
  if (start < 0) return null;
  const t = mended(answer.slice(start));
  const open: string[] = [];
  let inside = false;
  let safe: [number, string] | null = null;
  const ends = (): string => [...open].reverse().join('');
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (inside) {
      if (c === '\\') i++;
      else if (c === '"') inside = false;
    } else if (c === '"') inside = true;
    else if (c === '{' || c === '[') open.push(c === '{' ? '}' : ']');
    else if (c === '}' || c === ']') {
      open.pop();
      safe = [i + 1, ends()];
      if (!open.length) break;
    } else if (c === ',') safe = [i, ends()];
  }
  const tries = [inside ? `${t.replace(/\\$/, '')}…"${ends()}` : t + ends(), ...(safe ? [t.slice(0, safe[0]) + safe[1]] : [])];
  for (const json of tries) {
    const v = parsed(json);
    if (v && Object.keys(v).length) return v;
  }
  return null;
}

/** The object an answer holds, whole or not, out of whatever it was wrapped in; null when there is none to read. */
export function readLoose(answer: string, keys: readonly string[]): Data | null {
  let v = jsonOf(answer) ?? closed(answer);
  for (let deep = 0; v && deep < 3 && !keys.some((k) => k in v!); deep++) v = Object.values(v).find(isData) ?? null;
  return v && keys.some((k) => k in v!) ? v : null;
}

/** An answer that is no object, as paragraphs: the sentences inside a broken one, or the prose as it stands. */
export function paragraphsOf(answer: string): string[] {
  const broken = /^\s*(?:```\w*\s*)?[{[]/.test(answer) || /"\w+"\s*:/.test(answer);
  const parts = broken
    ? [...answer.matchAll(/"((?:[^"\\]|\\.)*)"(\s*:)?/g)].filter((m) => !m[2]).map((m) => m[1]!.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\(.)/g, '$1')).filter((t) => !/^[\w.:-]*$/.test(t))
    : answer.replace(/```\w*/g, '').split(/\n+/);
  return parts.map((t) => tidy(t.replace(/^\s*(?:#{1,6}|[-*•>])\s+/, '').replace(/\*\*/g, ''))).filter(Boolean);
}

// ---------------------------------------------------------------- what is in it

const ID = String.raw`(?:[A-F](?:-[A-F])?:)?(?:zw|bz|as)\.[A-Za-z0-9_-]+(?:[.:][A-Za-z0-9_-]+)*`;
const IDS = new RegExp(ID, 'g');
const BRACKETED = new RegExp(String.raw`\s*[[(（【]\s*(?:refs?\s*[:：]?\s*|依据\s*[:：]?\s*)?${ID}(?:[\s,，、;；[\]]+${ID})*\s*[\])）】]`, 'g');
/** A text without the evidence's ids, which belong beside it and not in it. */
export const tidy = (t: string): string => t.replace(BRACKETED, '').replace(IDS, '').replace(/[ \t]{2,}/g, ' ').trim();

/** One text: what a string says, or the strings of a list put together. */
export const text = (v: unknown): string => (typeof v === 'string' ? tidy(v) : Array.isArray(v) ? v.map(text).filter(Boolean).join('\n') : isData(v) && typeof v.text === 'string' ? tidy(v.text) : '');
/** Several: a list of them, or one with line breaks in it. */
export const texts = (v: unknown): string[] => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\n+/) : []).map(text).filter(Boolean);
/** The rows of a list; where they were written under names instead, each with its name as `key`. */
export const rows = (v: unknown, key = 'id'): Data[] =>
  Array.isArray(v) ? v.filter(isData) : isData(v) ? Object.entries(v).flatMap(([k, x]) => (isData(x) ? [{ [key]: k, ...x }] : [])) : [];

/** The ids named as evidence that there are. Anything else is left out: a slip in an id is no reason to lose the text beside it. */
export function idsOf(v: unknown, known: { has(id: string): boolean }, whose = ''): string[] {
  const all = (Array.isArray(v) ? v : [v]).flatMap((x) => (typeof x === 'string' ? (x.match(IDS) ?? []) : []));
  return [...new Set(all.flatMap((id) => (known.has(id) ? [id] : whose && known.has(`${whose}:${id}`) ? [`${whose}:${id}`] : [])))];
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const ZH = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
function monthIn(v: unknown): number {
  if (typeof v === 'number') return v;
  const t = String(v ?? '').trim().toLowerCase();
  const n = Number(/(?:^|\D)(\d{1,2})(?:\D|$)/.exec(t.replace(/\b20\d\d\b/, ''))?.[1]);
  if (n) return n;
  const en = MONTHS.indexOf(t.slice(0, 3));
  return en >= 0 ? en + 1 : ZH.indexOf(t.replace(/月.*$/, '')) + 1;
}
/** Twelve rows by their month; written in order without saying which, by their place. */
export function byMonth(v: unknown): (Data | undefined)[] {
  const all = rows(v, 'month');
  const said = all.some((r) => monthIn(r.month) > 0);
  return Array.from({ length: 12 }, (_, i) => (said ? all.find((r) => monthIn(r.month) === i + 1) : all[i]));
}
const called = (id: AreaId): string[] => [AREA_NAME[id], ...(id === 'relationships' ? [LOVE_NAME, ALONG_NAME] : id === 'routines' ? [HEALTH_NAME] : [])].flatMap((n) => [n.zh, n.en.toLowerCase()]);
export const areaIn = (v: unknown): AreaId | undefined => {
  const t = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return AREAS.find((id) => t === id || called(id).includes(t));
};
/** The row of each part of life that was asked for. */
export function byArea(v: unknown, ids: readonly AreaId[] = AREAS): Map<AreaId, Data> {
  const all = rows(v);
  const said = all.some((r) => areaIn(r.id));
  return new Map(ids.flatMap((id, i) => { const r = said ? all.find((x) => areaIn(x.id) === id) : all.length === ids.length ? all[i] : undefined; return r ? [[id, r] as const] : []; }));
}
const SYSTEM_IN: [NewYearSystem, RegExp][] = [['ziwei', /zi\s*-?wei|紫微/i], ['bazi', /ba\s*-?zi|four pillars|八字/i], ['astro', /astro|占星|星座/i]];
export const systemIn = (v: unknown): NewYearSystem | undefined => (typeof v === 'string' ? SYSTEM_IN.find(([, re]) => re.test(v))?.[0] : undefined);
