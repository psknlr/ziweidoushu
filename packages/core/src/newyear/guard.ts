/**
 * The last look at what is said in a conversation: no symbol is tied to a part of the body.
 *
 * A written report goes through claims.ts as a whole. A chat answer is read while it is still being written, so this takes
 * the text as it comes and leaves out a sentence at the moment it makes such a tie ("Wood governs the liver", "疾厄宫化忌，
 * 胃要当心"). It looks for nothing else: an illness a person speaks of, a doctor, food and sleep may all be talked about,
 * and a sentence that says a chart cannot tell is exactly what should stay.
 */
import { BODY, withoutSign } from './claims.js';

const SYMBOL = {
  en: /\b(?:(?:birth|natal) charts?|BaZi|Ba Zi|Zi ?Wei|astrolog\w*|horoscopes?|zodiac|Tai ?Sui|palaces?|day master|(?:heavenly )?stems?|(?:earthly )?branch(?:es)?|five (?:elements|phases)|(?:wood|fire|earth|metal|water) (?:element|phase|sign|year|energy|day)|the (?:elements?|phases?)|(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|\d{1,2}(?:st|nd|rd|th)) house|retrograde|transits?|Hua (?:Lu|Quan|Ke|Ji)|Aries|Taurus|Gemini|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|(?:the |your )(?:tarot )?cards?)\b/i,
  /** the five as names, which are written large; small ones are wood and water */
  five: /\b(?:Wood|Fire|Earth|Metal|Water)\b(?= (?:governs?|rules?|corresponds?|controls?|feeds?|is|and|overacts?|weakens?))/,
  zh: /命盘|星盘|本命|紫微|八字|四柱|五行|[木火土金水](?:行|星|气|旺|弱|多|过旺|过弱|不足|属|主|对应|→)|属[木火土金水]|克[木火土金水]|[命财官迁田福父兄夫子疾奴仆].{0,2}宫|第[一二三四五六七八九十]+宫|化[禄权科忌]|日主|日干|流年|大运|太岁|属相|生肖|属[鼠牛虎兔龙蛇马羊猴鸡狗猪]|地支|天干|[甲乙丙丁戊己庚辛壬癸][木火土金水]|[子丑寅卯辰巳午未申酉戌亥](?:土|金|木|水|火|月|年)|[白双金巨狮处天射摩水]\S座|牌面|这张牌/,
} as const;
/** Parts that are harmless to name, until a symbol is said to stand for them. */
const PART = {
  en: /\b(?:head|chest|abdomen|belly|legs?|knees?|joints?|spine|arms?|feet|eyes|skin|bones|teeth|blood|nerves|nervous system|heart health|organs?|parts? of (?:the|your) body)\b/i,
  zh: /头部|胸口|胸部|背部|腹部|腿脚|双腿|手臂|手脚|眼睛|皮肤|骨头|牙齿|血液|神经系统|器官|脏腑|身体(?:的)?(?:部位|某处)|(?<![一二三四五六七八九十两])心脏/,
} as const;
const TIE = {
  en: /\b(?:rul(?:es?|ing)|govern(?:s|ing)?|linked (?:with|to)|tied to|connected (?:with|to)|associated with|stands? for|correspond(?:s|ing)? to|represents?|points? to|affects?|weakens?|strains?|(?:mind|watch|protect|look after|take care of) your)\b/i,
  zh: /对应|主管|掌管|代表|象征|主|管|关系到|影响|伤|克|留意|注意|保护|养护|调养|当心|小心|容易|→|属/,
} as const;
/** Said to be none: what a chart cannot show, or what is kept apart from it. */
const NONE = {
  en: /\b(?:not|never|no|none|nothing|cannot|nor|without|rather than|instead of|separate|apart from|neither)\b|n['’]t\b/i,
  zh: /不(?![足好稳佳利通畅顺])|没|无法|无关|并非|而非|别把|分开/,
} as const;

/** Whether one sentence ties a symbol to the body. */
export function bodyLink(said: string): boolean {
  const lang = /[\u3400-\u9fff]/.test(said) ? 'zh' : 'en';
  const sentence = lang === 'en' ? withoutSign(said) : said;
  if (!SYMBOL[lang].test(sentence) && !(lang === 'en' && SYMBOL.five.test(sentence))) return false;
  const at = BODY[lang].exec(sentence) ?? (TIE[lang].test(sentence) ? PART[lang].exec(sentence) : null);
  return !!at && !NONE[lang].test(sentence.slice(0, at.index)) && !/看不出|cannot tell|can['’]t tell|说明不了/.test(sentence);
}

const PIECES = /(?<=[。！？；!?;]["”’」』）)*]*)|(?<=[.]["”’)*]*)\s+(?=\S)/;
const MARK = /^\s*(?:(?:[-*•+]|\d+[.)、]|#+|>)\s+)*/;
/** One line without such sentences; null where nothing of it is left. */
function cleaned(line: string): { text: string; cut: number } {
  const mark = MARK.exec(line)![0];
  const pieces = line.slice(mark.length).split(PIECES).filter((p): p is string => p !== undefined && p !== '');
  const kept = pieces.filter((p) => !bodyLink(p));
  if (kept.length === pieces.length) return { text: line, cut: 0 };
  const zh = /[\u3400-\u9fff]/.test(line);
  return { text: kept.join('').trim() ? mark + kept.map((p) => p.trim()).join(zh ? '' : ' ') : '', cut: pieces.length - kept.length };
}

/** A text as it grows. `add` takes what has come and gives the whole of what may be shown. */
export class BodyGuard {
  private shown = '';
  private line = '';
  private out = 0;
  constructor(begun = '') { if (begun) this.add(begun); }
  /** sentences left out so far */
  get cut(): number { return this.out + cleaned(this.line).cut; }
  add(text: string): string {
    const parts = (this.line + text).split('\n');
    this.line = parts.pop()!;
    for (const p of parts) {
      const c = cleaned(p);
      this.out += c.cut;
      if (!c.cut || c.text) this.shown += `${c.text}\n`;
    }
    return this.shown + cleaned(this.line).text;
  }
}
/** Said once under an answer that something was left out of. */
export const cutNote = (answer: string, n: number): string =>
  /[\u3400-\u9fff]/.test(answer) || !answer.trim()
    ? `（这里略去了 ${n} 句把命理符号和身体部位连在一起的话。身体方面的事，请问医生。）`
    : `(${n === 1 ? 'One sentence' : `${n} sentences`} that tied a symbol to a part of the body ${n === 1 ? 'was' : 'were'} left out here. For anything about your body, please ask a doctor.)`;
