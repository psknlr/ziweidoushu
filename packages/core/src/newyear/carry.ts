/**
 * A question that goes from a New Year page to the chat, with the lines of that page it rests on. The chat knows such lines
 * again by their head (apps/web: agents.ts), takes them as given, and adds no chart facts of its own to them.
 */
import type { Bi } from './names.js';

export const FROM_PAGE: Bi = { zh: '（以下依据来自《2027 通行读法》）', en: '(From ZiXi’s general reading of 2027)' };
export const FROM_REPORT: Bi = { zh: '（以下依据来自我的 2027 年度命书）', en: '(From my ZiXi 2027 reading)' };
const HEADS = [FROM_PAGE, FROM_REPORT].flatMap((h) => [h.zh, h.en]);
export const askWith = (ask: { text: string; facts: readonly string[] }, lang: 'zh' | 'en', head: Bi = FROM_PAGE): string => [ask.text, '', head[lang], ...ask.facts.map((f) => `· ${f.replace(/\s*\n\s*/g, ' ')}`)].join('\n');
/** A message in two: what its writer asks, and the lines it carries; null where it carries none. */
export function carried(message: string): { asked: string; lines: string[] } | null {
  const all = message.split('\n');
  const at = all.findIndex((l) => HEADS.includes(l.trim()));
  if (at < 0) return null;
  let end = at + 1;
  while (end < all.length && all[end]!.startsWith('· ')) end++;
  return end === at + 1 ? null : { asked: [...all.slice(0, at), ...all.slice(end)].join('\n').trim(), lines: all.slice(at + 1, end).map((l) => l.slice(2)) };
}
