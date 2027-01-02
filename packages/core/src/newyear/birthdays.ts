/**
 * A group reading is often passed round, and the day on which a profection moves on is a birthday. While the chart details are
 * off, each such day is called by its name instead: “from Anning’s birthday”, “安宁生日起”. The saved reading stays as it was written.
 */
import type { GroupFacts } from './group.js';
import type { ReportLang } from './report.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DIGIT = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const han = (n: number): string => (n < 10 ? DIGIT[n]! : `${n < 20 ? '' : DIGIT[Math.floor(n / 10)]}十${DIGIT[n % 10]}`);
/** Days that are in everyone's reading. Called a birthday only where a birthday is what the sentence is about. */
const SHARED = new Set(['1-1', '2-4', '2-6', '12-31']);
const ABOUT = /birthday|profection|\bhouse \d|生日|小限|第 ?\d+ ?宫/i;

interface Day { key: string; month: number; day: number; eve: boolean }
function daysOf(facts: GroupFacts): Day[] {
  return facts.members.flatMap((m) => {
    const from = m.facts.facts.find((f) => f.id.replace(/^[A-Z]:/, '') === 'as.after')?.from;
    if (!from) return [];
    const at = new Date(`${from}T00:00:00Z`);
    const eve = new Date(at.getTime() - 86_400_000);
    return [{ key: m.key, month: at.getUTCMonth() + 1, day: at.getUTCDate(), eve: false }, { key: m.key, month: eve.getUTCMonth() + 1, day: eve.getUTCDate(), eve: true }];
  }).sort((a, b) => Number(a.eve) - Number(b.eve)); // a day that is one person's birthday and another's eve is the birthday
}

function written(d: Day, lang: ReportLang): string {
  if (lang === 'zh') return `(?<![\\d十])(?:(?:2027 ?年 ?)?${d.month} ?月 ?${d.day} ?[日号]|${han(d.month)}月(?:初)?${han(d.day)}[日号]?(?![一二三四五六七八九十]))`;
  const name = `(?:${MONTHS[d.month - 1]}|${MONTHS[d.month - 1]!.slice(0, 3)}\\.?)`;
  return `(?:\\b${name} ${d.day}(?:st|nd|rd|th)?(?:, 2027)?|\\b${d.day}(?:st|nd|rd|th)?(?: of)? ${name}(?: 2027)?)(?!\\d)`;
}

/** `text` with no birthday in it. Names are still `{A}`: put them in afterwards. */
export function withoutBirthdays(text: string, facts: GroupFacts, lang: ReportLang): string {
  let out = text;
  for (const d of daysOf(facts)) {
    const day = written(d, lang);
    if (!new RegExp(day).test(out)) continue;
    const who = `{${d.key}}`;
    const put = (s: string): string => lang === 'zh'
      ? s
        .replace(new RegExp(`(生日(?:那天|当天)?)\\s*(?:[（(]\\s*${day}\\s*[）)]|[，、]?\\s*${day})`, 'g'), '$1')
        .replace(new RegExp(`\\s*${day}\\s*(?:的|是|过)?\\s*生日`, 'g'), '生日')
        .replace(new RegExp(`\\s*${day}\\s*`, 'g'), d.eve ? `${who}生日前一天` : `${who}生日`)
        .replace(/生日前一天(之前|以前|为止)/g, '生日$1')
      : s
        .replace(new RegExp(`(birthday|\\}’s|\\}'s)(?:, ${day}(?=,)|,? \\(${day}\\)|,? (?:on )?${day}|, ${day})`, 'g'), '$1')
        .replace(new RegExp(`\\b([Uu]ntil|[Tt]hrough|[Uu]p to|[Bb]efore) ${day}`, 'g'), `$1 ${who}’s birthday`)
        .replace(new RegExp(day, 'g'), (_, at: number, all: string) => `${d.eve ? (/(^|[.!?]\s|\n)$/.test(all.slice(0, at)) ? 'The day before ' : 'the day before ') : ''}${who}’s birthday`);
    out = SHARED.has(`${d.month}-${d.day}`) ? out.split(/(?<=[。.!?！？])/).map((s) => (ABOUT.test(s) ? put(s) : s)).join('') : put(out);
  }
  return out;
}
