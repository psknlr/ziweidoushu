/**
 * The last look at a text before it is shown: rules that need no model and no judgement.
 *
 * Two halves. `polished` puts right at once what can only be a slip: a prompt's own token in the prose ("q3"), a heading
 * written again under the heading that the page prints, a stuttered word, a word that only frightens (lexicon.ts).
 * `repeats` finds what needs writing again: a sentence that another part has already said, the same method handed out for
 * every part of life, one more paragraph that says what this text is not. Those go to the model for repair, and what it
 * leaves is settled by `settled`: nothing here ever holds a finished text back.
 */
import type { Fault, Field } from './claims.js';
import { sentencesOf } from './claims.js';
import { calmed, frightening } from './lexicon.js';
import type { ReportLang } from './report.js';

// ---------------------------------------------------------------- what is put right at once

/** The keys under which the old passages go into a prompt. An upper-case Q1 is a quarter and is let be. */
const TOKEN = String.raw`(?<![A-Za-z0-9])q[1-9]\d?(?![A-Za-z0-9])`;
const TOKENS_IN_BRACKETS = new RegExp(String.raw`\s*[（(［\[【]\s*(?:见|参见|see|cf\.?)?\s*${TOKEN}(?:\s*[,，、;；–~至到-]\s*${TOKEN})*\s*[）)］\]】]`, 'g');
const TOKENS = new RegExp(String.raw`${TOKEN}(?:\s*[,，、–~至到-]\s*${TOKEN})*`, 'g');
const PASSAGE = { zh: '这段古籍', en: 'the old passage' } as const;
/** Names of the parts of the JSON, and what a program prints by mistake. */
const MACHINE = /`?\b(?:areas|systems|together|months|classics|people|pairs|quarters|actions|questions|seasons)\.[A-Za-z0-9_.-]+`?|`?\b(?:tryThis|overlooked_?|refs?\s*[:：]\s*\[[^\]]*\])`?|\[object Object\]|\bundefined\b|\bNaN\b|%[A-Z]{4,}%|<\/?(?:reader|json|text)>/g;

const MONTH = 'January|February|March|April|May|June|July|August|September|October|November|December';
/** What the page prints over a place, by its path: a text that begins with it again says it twice. */
const HEADS: [RegExp, { zh: string; en: string }][] = [
  [/^months\.\d+\./, { zh: String.raw`(?:\d{1,2}|[一二三四五六七八九十]{1,2})\s*月(?:份)?`, en: `(?:${MONTH})` }],
  [/^seasons\.|^quarters\.\d+\.(?:theme|text)$/, { zh: String.raw`第?[一二三四1-4]\s*季度?|[春夏秋冬]季`, en: String.raw`Q[1-4]|(?:First|Second|Third|Fourth) quarter|Quarter [1-4]` }],
  [/^areas\./, { zh: '事业|财务|关系|感情|与人相处|家人与朋友|学习|日常节奏|健康|可以把握|需要留意|可以一试|举个例子|例如', en: 'Career|Finances|Relationships|Love|Getting along|Family and friends|Learning|Daily routines|Health|What’s open|What to mind|One thing to try|For example' }],
  [/^systems\./, { zh: '紫微斗数|八字|西方占星', en: 'Zi Wei Dou Shu|BaZi|Western astrology' }],
  [/^together\./, { zh: '事业|财务|关系|感情|与人相处|家人与朋友|学习|日常节奏|健康|可以这样分|各家何时换年', en: 'Career|Finances|Relationships|Love|Getting along|Family and friends|Learning|Daily routines|Health|How to share it|When each calendar turns' }],
  [/^(?:love|health)\./, { zh: '感情|健康|留意一下|可以这样开口|先试两个星期|可以记住的日子|留给自己的问题|怎样算歇下来了|什么养神，什么耗神|什么让你们靠近|这里轻一点说|可以试试的一个晚上', en: 'Love|Health|Worth noticing|One way to say it|To try for two weeks|Days to remember|A question to keep|How to tell you have rested|What gives energy and what takes it|What brings you closer|Say this more softly|An evening to try' }],
  [/^classics\.\w[\w-]*\.(?:year|you)$/, { zh: '今年用得上的|放到你(?:身上|们身上)|原文说的是', en: 'What applies this year|And for you|What the text says' }],
  [/^(?:title|letter\.0|overlooked|words|check|basis\.text|answer\.0|actions\.|people\.|pairs\.|agreements\.|talk\.|questions\.)/, { zh: '标题|主题|来信|容易忽略的一点|可以这样开口|怎么知道有没有用|为什么从这里谈起|别人可以问一句|对方可以问一句|这个月就能试|问题', en: 'Title|Theme|Letter|What may be easy to miss|One way to say it|How to tell if it helped|Why start here|The others could ask|The other could ask|Try this month|Question' }],
];
function withoutHead(text: string, path: string, lang: ReportLang): string {
  let out = text;
  for (const [at, head] of HEADS) {
    if (!at.test(path)) continue;
    // as often as it stands there: a heading may have been written two times over
    const re = new RegExp(String.raw`^\s*(?:[#*【\[]+\s*)?(?:${head[lang]})(?:\s*[*】\]]+)?\s*[：:]\s*`, lang === 'en' ? 'i' : '');
    for (let n = 0; n < 3 && re.test(out); n++) out = out.replace(re, '');
  }
  // any other label that is written twice in a row
  return out.replace(/^([^：:\n。.]{2,24}?)\s*[：:]\s*\1\s*[：:]\s*/, lang === 'zh' ? '$1：' : '$1: ') || text;
}

/** Characters that never stand doubled but by a slip. "慢慢" and "谢谢" are words, and so are the four set phrases that begin "的的", "是是", "了了". */
const TWICE_ZH = /(?<!\p{Script=Han}是)(的|是|在|把|被|你|我|他|她|它|这|那|和|与|及|就|也|都|而|但|或|于|从|向|让|使|很|更|最|并|且|因|所|以|了)\1(?!确确|非非|分明)/gu;
const WORDS_ZH = '可以|如果|因为|所以|但是|而且|或者|以及|自己|今年|这一年|这个|那个|什么|怎么|一个月|没有|不要|不是|需要|可能|已经|还是|就是|我们|你们|他们|传统|流年|命宫|紫微斗数|八字|占星';
const PAIR_ZH = new RegExp(`(${WORDS_ZH})\\1+`, 'g');
const TRIPLE = /(\p{Script=Han})\1{2,}/gu;
const TWICE_EN = /\b(the|an?|to|of|and|or|in|is|are|for|with|your?|it|its|on|at|by|we|they|this|from|as|be|but|not|if|into|can|will|may)(\s+)\1\b/gi;
const STOPS = /([。，、；：！？])\1+|([,;:])\2+/g;
const LAUGH = /[哈呵嘿啊哦嗯]/;

/** A text without the slips that a rule can put right. The words of the person who asked are never touched: only what a model wrote comes here. */
export function polished(text: string, path: string, lang: ReportLang): string {
  let t = text.replace(TOKENS_IN_BRACKETS, '').replace(TOKENS, (_, at: number) => (lang === 'en' && !/[\p{L}\d,;]\s*$/u.test(text.slice(0, typeof at === 'number' ? at : 0)) ? 'The old passage' : PASSAGE[lang])).replace(MACHINE, '');
  t = withoutHead(t, path, lang);
  t = lang === 'zh'
    ? t.replace(TRIPLE, (w, c: string) => (LAUGH.test(c) ? w : c)).replace(PAIR_ZH, '$1').replace(TWICE_ZH, '$1')
    : t.replace(TWICE_EN, '$1');
  t = calmed(t.replace(STOPS, '$1$2'), lang).replace(/[ \t]{2,}/g, ' ').replace(/ +([,.;:!?，。；：！？])/g, '$1').trim();
  return t || text.trim();
}

// ---------------------------------------------------------------- what is to be written again

/** Only what makes two sentences different in substance. */
const bare = (t: string): string => t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const LONG: Record<ReportLang, number> = { zh: 14, en: 36 };
/** Places whose words are the page's or the chart's as much as the text's: the line of evidence under an old book above all. */
const LEFT_ALONE = /^classics\.|^title$/;

interface Said { path: string; sentence: string; key: string }
/** The part a place belongs to: a letter may come back to its own line, a month to its own. */
const partOf = (path: string): string => path.split('.').slice(0, /^(?:letter|answer|love|health|talk)\./.test(path) ? 1 : 2).join('.');
/** How many sentences are held against each other for likeness; beyond them, a very long text is looked through for the same words only. */
const COMPARED = 1200;
const mix = (t: string): number => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return h >>> 0; };
/** Sentences of some length that stand in two parts, or nearly so, the later one first told. */
export function saidAgain(fields: Field[], lang: ReportLang): { later: Said; first: Said; same: boolean }[] {
  const out: { later: Said; first: Said; same: boolean }[] = [];
  const size = lang === 'zh' ? 3 : 7;
  const runs = (k: string): number[] => Array.from({ length: Math.max(1, k.length - size + 1) }, (_, i) => mix(k.slice(i, i + size)));
  // one run of letters in three is enough to find what may be alike, in a text of any length; whether it is, all of them say
  const few = (all: number[]): Set<number> => new Set(all.filter((h) => h % 3 === 0 || all.length < 4));
  const alike = (a: string, b: string): boolean => { const [x, y] = [new Set(runs(a)), new Set(runs(b))]; return (2 * [...x].filter((h) => y.has(h)).length) / (x.size + y.size) >= 0.82; };
  const exact = new Map<string, Said>();
  const at = new Map<number, number[]>();
  const all: (Said & { size: number })[] = [];
  for (const f of fields) {
    if (LEFT_ALONE.test(f.path)) continue;
    for (const s of sentencesOf(f.text)) {
      const key = bare(s);
      if (key.length < LONG[lang]) continue;
      const one = { path: f.path, sentence: s.trim(), key };
      const first = exact.get(key);
      if (first) { if (partOf(first.path) !== partOf(f.path)) out.push({ later: one, first, same: true }); continue; }
      exact.set(key, one);
      if (all.length >= COMPARED) continue;
      const g = few(runs(key));
      const shared = new Map<number, number>();
      for (const x of g) for (const i of at.get(x) ?? []) shared.set(i, (shared.get(i) ?? 0) + 1);
      const near = [...shared].find(([i, n]) => partOf(all[i]!.path) !== partOf(f.path) && (2 * n) / (g.size + all[i]!.size) >= 0.7 && alike(key, all[i]!.key));
      if (near) out.push({ later: one, first: all[near[0]]!, same: false });
      all.push({ ...one, size: g.size });
      for (const x of g) { const list = at.get(x); if (!list) at.set(x, [all.length - 1]); else if (list.length < 24) list.push(all.length - 1); }
    }
  }
  return out;
}

/** What this text is not, which the page says once at its head, beside the part on health and at its foot. */
const CAVEAT: Record<ReportLang, RegExp> = {
  zh: /(?:不是|并非|不作|不算|不等于|不代表|不说明|不预言|不能断定|不能说明|无法断定|断定不了|证明不了)[^，。；！？]{0,14}(?:预言|预测|命中注定|定论|断定|更可能|会发生|发生什么|诊断|医疗建议|投资建议|一年怎样|一年会|好坏|吉日|凶日)|仅供(?:参考|娱乐)|(?:一个|单凭|只凭)[^，。；]{0,6}符号[^，。；]{0,10}(?:不能|断不了|说明不了)/,
  en: /\b(?:not|never|no|cannot|can['’]t|doesn['’]t|does not|isn['’]t|neither|none)\b[^.;!?]{0,60}\b(?:predict\w*|forecast\w*|prophec\w*|fated?|destin\w*|diagnos\w*|medical advice|proof|prove\w*|likelier|more likely|how (?:a|your|the) year will go|what will (?:happen|come)|lucky|unlucky|good sign|bad sign)\b|\bfor (?:reference|entertainment) only\b/i,
};
/** How often a text may say so itself before it is one time too many. */
const MOST_CAVEATS = 2;
export const caveatsIn = (fields: Field[], lang: ReportLang): { path: string; sentence: string }[] =>
  fields.flatMap((f) => (LEFT_ALONE.test(f.path) ? [] : sentencesOf(f.text).filter((s) => CAVEAT[lang].test(s)).map((s) => ({ path: f.path, sentence: s.trim() }))));

/** Methods that fit everyone, and so say nothing to anyone once they are handed out for every part of life. */
const METHOD: [string, Record<ReportLang, RegExp>][] = [
  ['columns', { zh: /[三两四]\s*(?:栏|列)|分成[三两四](?:栏|列)|表格/, en: /\b(?:two|three|four)[- ]column\w*|\b(?:two|three|four) columns\b/i }],
  ['minutes', { zh: /(?:十五|二十|三十|15|20|30)\s*分钟/, en: /\b(?:fifteen|twenty|thirty|15|20|30)[- ]minutes?\b/i }],
  ['list', { zh: /列(?:一|出)?[^，。]{0,4}清单|写下三(?:件|条|个)/, en: /\b(?:make|write) a (?:check)?list\b|\bwrite down three\b/i }],
];
const DOING = /^(?:areas\.\w+\.(?:action|example)|together\.\w+\.(?:ask|plan)|(?:love|health)\.(?:tryThis|say|evening)|months\.\d+\.action|actions\.|pairs\..+\.tryThis|quarters\.\d+\.plan|agreements\.)/;
const MOST_METHOD = 2;

/** Ways of speaking that are fine once and wear a text out by the tenth time, with how many of each it takes. */
const STOCK: Record<ReportLang, [RegExp, number][]> = {
  zh: [[/说的(?:就)?是/, 8], [/问的(?:就)?是/, 6], [/传统上/, 6], [/联系到/, 5]],
  // only where a chart does the asking: “ask whoever set the date” is good advice, however often
  en: [[/\basks (?:what|who|whose|where|which|how|when|whether|if|for)\b/i, 6], [/\btradition(?:ally)? (?:links?|reads?|ties|associates|names|linked)\b|\ba name (?:linked|for)\b/i, 6], [/\bpoints? (?:to|the other way)\b/, 5]],
};
/** How many of them the model is asked to word differently at once. */
const MOST_STOCK = 8;
const STALE: Record<ReportLang, (w: string) => string> = { zh: (w) => `“${w}”这种句式用得太多：换成直接说这件事对读者意味着什么`, en: (w) => `“${w}” is worn out by now: say directly what it comes to for the reader` };
/** The sentences in which a stock phrase comes once too often; a longer text has room for a few more. */
export const staleIn = (fields: Field[], lang: ReportLang): { path: string; sentence: string; word: string }[] => {
  const all = fields.flatMap((f) => (LEFT_ALONE.test(f.path) ? [] : sentencesOf(f.text).map((s) => ({ path: f.path, sentence: s.trim() }))));
  return STOCK[lang].flatMap(([re, most]) => all.flatMap((s) => { const w = re.exec(s.sentence)?.[0]; return w ? [{ ...s, word: w }] : []; }).slice(Math.max(most, Math.round(all.length / 30))));
};

const AGAIN: Record<ReportLang, (where: string) => string> = { zh: (w) => `“${w}”里已经说过，这里换一件新的事来说`, en: (w) => `“${w}” says this already: say something new here` };
const CAVEATS: Record<ReportLang, string> = { zh: '页面已经统一说明这不是预言，也不是诊断；这一句删去，改说具体的事', en: 'the page already says that this is no prediction and no diagnosis: leave this sentence out and say something concrete' };
const METHODS: Record<ReportLang, string> = { zh: '同一种做法已经用在别的方面，请换成只适合这一处的做法', en: 'the same method is given for other parts of life already: give one that fits this place only' };
const FEAR: Record<ReportLang, (w: string) => string> = { zh: (w) => `民间叫法不与吓人的话连用：“${w}”`, en: (w) => `a folk name is never put beside a threat: “${w}”` };

/** How many repeats the model is asked to put right at once: the first ones, which the reader meets first. */
const MOST_AGAIN = 24;
/** Everything that the last look finds and a rule cannot put right by itself. */
export function repeats(fields: Field[], lang: ReportLang): Fault[] {
  const out: Fault[] = saidAgain(fields, lang).slice(0, MOST_AGAIN).map(({ later, first }) => ({ path: later.path, sentence: later.sentence, why: AGAIN[lang](first.path), kind: 'shape' as const }));
  for (const c of caveatsIn(fields, lang).slice(MOST_CAVEATS)) out.push({ ...c, why: CAVEATS[lang], kind: 'shape' });
  for (const { word, ...s } of staleIn(fields, lang).slice(0, MOST_STOCK)) out.push({ ...s, why: STALE[lang](word), kind: 'shape' });
  for (const [, re] of METHOD) {
    const used = fields.filter((f) => DOING.test(f.path) && re[lang].test(f.text));
    for (const f of used.slice(MOST_METHOD)) out.push({ path: f.path, sentence: '', why: METHODS[lang], kind: 'shape' });
  }
  for (const f of fields) for (const s of sentencesOf(f.text)) { const w = frightening(s, lang); if (w) out.push({ path: f.path, sentence: s.trim(), why: FEAR[lang](w), kind: 'never' }); }
  return out;
}

/**
 * The same, for a text that is delivered as it is: a sentence said word for word elsewhere, and a caveat beyond the second,
 * go where other sentences stand around them. A place is never emptied, and what is only alike stays.
 */
export function settled(fields: Field[], lang: ReportLang): { path: string; text: string }[] {
  const gone = new Map<string, Set<string>>();
  const drop = (path: string, sentence: string): void => void (gone.get(path) ?? gone.set(path, new Set()).get(path)!).add(sentence);
  for (const { later, same } of saidAgain(fields, lang)) if (same) drop(later.path, later.sentence);
  for (const c of caveatsIn(fields, lang).slice(MOST_CAVEATS)) drop(c.path, c.sentence);
  return fields.flatMap((f) => {
    const own = gone.get(f.path);
    if (!own) return [];
    const text = sentencesOf(f.text).filter((s) => !own.has(s.trim())).join('').trim();
    return text && text !== f.text ? [{ path: f.path, text }] : [];
  });
}
