/**
 * Whether a sentence says what its evidence says.
 *
 * A reference somewhere in a text does not make a sentence right, so each one is looked at where it stands: the stars,
 * palaces, transformations, ten gods, pillars, houses, signs and dates it names have to be in the facts cited beside it,
 * and named together only where one fact holds them together. What it says of the reader's life has to come from the
 * reader. And it may not promise anything.
 *
 * What is found is a Fault: a place, a sentence, a reason and a kind. No text is thrown away for one. The model is asked to
 * put those places right (fixNote). What it then still gets wrong depends on the kind: a sentence that no text here may
 * say (`never`) is taken out (`without`); everything else is delivered, and the sentences that the chart does not bear out
 * (`unsure`) are listed for the reader beside the text.
 */
import { ZH_CN, type PalaceKey } from '../keys.js';
import { HUA_NAME, STAR_EN, TEN_GOD_NAME, palaceName, pointName, signName, type Bi } from './names.js';
import { SIGNS } from '../astro/tables.js';
import { PALACES } from '../keys.js';
import type { NewYearFact } from './facts.js';
import type { ReportLang } from './report.js';

/**
 * `missing`: a part is not there. `shape`: it is there, and could be better. `unsure`: it says something that neither the
 * chart nor the reader bears out. `never`: a prediction of death, illness, parting, a meeting or sure money, advice on a body, or words
 * put in an old book's mouth.
 */
export type FaultKind = 'missing' | 'shape' | 'unsure' | 'never';
export interface Fault { path: string; sentence: string; why: string; kind: FaultKind }
/** One text of a report and the facts cited beside it; no refs where nothing is cited there. */
export interface Field { path: string; text: string; refs?: string[] }

/** The sentences of a text, each with the space that follows it. */
export const sentencesOf = (text: string): string[] => text.match(/[^。！？!?.\n]+(?:\.(?=\S)[^。！？!?.\n]*)*[。！？!?.\n]*[”’"'）)」』]*\s*/g) ?? [];

type Kind = 'star' | 'palace' | 'hua' | 'god' | 'pillar' | 'house' | 'sign' | 'planet';
const KINDS: Kind[] = ['star', 'palace', 'hua', 'god', 'pillar', 'house', 'sign', 'planet'];
export type Named = Record<Kind, string[]>;

const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const HOUSE_EN = new RegExp(`\\bhouse (\\d{1,2})\\b|\\b(${ORDINAL.join('|')})[-\\s]house\\b`, 'gi');
const ZH_NUMBER = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
const PLANETS_NAMED = ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as const;
/** The same ten god under the name that is left untranslated in many English texts. */
const PINYIN_GOD: Record<string, string> = {
  'Bi Jian': 'Friend', 'Jie Cai': 'Rob Wealth', 'Shi Shen': 'Eating God', 'Shang Guan': 'Hurting Officer', 'Pian Cai': 'Indirect Wealth', 'Zheng Cai': 'Direct Wealth', 'Qi Sha': 'Seven Killings',
  'Zheng Guan': 'Direct Officer', 'Pian Yin': 'Indirect Resource', 'Zheng Yin': 'Direct Resource',
};
const word = (w: string): RegExp => new RegExp(`\\b${w}\\b`);
const VOCABULARY = (Object.keys(STAR_EN) as (keyof typeof STAR_EN)[]).map((k) => ({ key: k as string, zh: ZH_CN[k]!, en: word(STAR_EN[k]!) }));
const PALACE_WORDS = PALACES.map((k: PalaceKey) => ({ key: k as string, zh: new RegExp(k === 'soulPalace' ? '命宫' : `${(ZH_CN[k] ?? k).replace(/宫$/, '')}宫`), en: word(palaceName(k).en) }));
const own = (text: string): string => text.replace(/紫微(?:斗数|盘|命盘|历|的|看|说|流|在|也|仍|还|问|自|从)?/g, '').replace(/Zi Wei(?: Dou Shu)?(?= (?:month|year|chart|calendar|stays|has|puts|says|asks|sees|follows|turns|on|and|gives|reads)|[,.’;:]|$| Dou)/g, '');

/** Everything of a chart that a text names, in either language, as keys that are the same in both. */
export function namesIn(text: string, lang: ReportLang): Named {
  const zh = lang === 'zh';
  const t = own(text);
  const gods = Object.entries(TEN_GOD_NAME);
  const houses = zh
    ? [...text.matchAll(/第\s*(\d{1,2}|十[一二]?|[一二三四五六七八九])\s*宫/g)].map((m) => String(/\d/.test(m[1]!) ? Number(m[1]) : ZH_NUMBER.indexOf(m[1]!) + 1))
    : [...text.matchAll(HOUSE_EN)].map((m) => m[1] ?? String(ORDINAL.indexOf(m[2]!.toLowerCase()) + 1));
  return {
    star: VOCABULARY.filter((v) => (zh ? (v.key === 'ziweiMaj' ? t : text).includes(v.zh) : v.en.test(v.key === 'ziweiMaj' ? t : text))).map((v) => v.key),
    // "the month's Life Palace" is the name of a moving point, not a place in the birth chart
    palace: PALACE_WORDS.filter((p) => (zh ? p.zh.test(text.replace(/流[年月]命宫/g, '')) : p.en.test(text.replace(/(?:month|year|annual|monthly)(?:’s|'s)? Life Palace/g, '')))).map((p) => p.key),
    hua: Object.entries(HUA_NAME).filter(([, n]) => (zh ? text.includes(n.zh) : word(n.en).test(text))).map(([k]) => k),
    god: [...new Set([
      ...gods.filter(([, g]) => (zh ? text.includes(g.zh) : g.en !== 'Friend' && word(g.en).test(text))).map(([k]) => k),
      ...(zh ? [] : Object.entries(PINYIN_GOD).filter(([p]) => p !== 'Qi Sha' && word(p).test(text)).flatMap(([, en]) => gods.filter(([, g]) => g.en === en).map(([k]) => k))),
    ])],
    pillar: [...new Set(zh ? [...text.matchAll(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/g)].map((m) => m[0]) : [...text.matchAll(/\b(?:Jia|Yi|Bing|Ding|Wu|Ji|Geng|Xin|Ren|Gui)-(?:Zi|Chou|Yin|Mao|Chen|Si|Wu|Wei|Shen|You|Xu|Hai)\b/g)].map((m) => m[0]))],
    house: [...new Set(houses)],
    sign: SIGNS.filter((s) => (zh ? text.includes(signName(s).zh) : word(signName(s).en).test(text))),
    planet: PLANETS_NAMED.filter((p) => (zh ? text.includes(pointName(p).zh) : word(pointName(p).en).test(text))),
  };
}
const factText = (f: NewYearFact, lang: ReportLang): string => `${f.said[lang]}${f.theme ? `\n${f.theme[lang]}` : ''}`;

/** A sentence about a calendar or a cycle, though it names no star or sign: its dates are the chart's too. */
const SPEAKS: Record<ReportLang, RegExp> = { en: /\b(?:BaZi|Zi Wei|astrolog\w*|profections?|ten-year (?:cycle|period)|Start of Spring|Lunar New Year|solar term)\b/i, zh: /八字|紫微|占星|小限|大限|大运|立春|流年|流月|换年|节气/ };
/** The days a sentence names, as MM-DD. */
const daysIn = (text: string, lang: ReportLang): string[] => {
  const two = (n: number): string => String(n).padStart(2, '0');
  const month = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  return lang === 'zh'
    ? [...text.matchAll(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/g)].map((m) => `${two(Number(m[1]))}-${two(Number(m[2]))}`)
    : [
        ...[...text.matchAll(/\b(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2})\b(?!\d|,? 20(?!27))/g)].map((m) => `${two(month.indexOf(m[1]!.toLowerCase()) + 1)}-${two(Number(m[2]))}`),
        ...[...text.matchAll(/\b(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December)\b/g)].map((m) => `${two(month.indexOf(m[2]!.toLowerCase()) + 1)}-${two(Number(m[1]))}`),
      ];
};
const factDays = (f: NewYearFact): string[] => {
  const next = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(5, 10);
  return [f.from, f.to].flatMap((d) => (d ? [d.slice(5), next(d, 1), next(d, -1)] : []));
};

// ---------------------------------------------------------------- the reader's life, and promises

const HEDGE: Record<ReportLang, RegExp> = {
  en: /\?|\b(?:if|whether|maybe|perhaps|may|might|could|someone|anyone|somebody|or|imagine|suppose|for example|ask)\b/i,
  zh: /？|如果|若|假如|是否|有没有|也许|或|可能|不妨|比如|例如|想象|要是|问/,
};
/**
 * What no text here says of a body. Organs are never named, since tradition ties them to elements and palaces and a reader
 * would take it for a finding. Illness, treatment, food rules and the like may stand in one kind of sentence only: one that
 * sends the reader to a doctor and speaks of no chart.
 */
export const BODY: Record<ReportLang, RegExp> = {
  en: /\b(?:livers?|spleen|kidneys?|lungs?|stomach|pancreas|thyroid|bladder|intestin\w*|bowels?|(?:your|the) heart (?:is|may|could|needs|function|health|rate)|cardiovascular|blood (?:pressure|sugar|circulation)|hormon\w*|immun\w*|metabolism|digest(?:ion|ive)|lower back|urinary|reproductive system|respiratory|migraines?|arthritis)\b/i,
  zh: /肝(?!胆相照)|脾(?!气|性)|肺(?!腑)|肾|胃(?!口)|肠(?!热)|心脏|心血管|血压|血糖|气血|经络|内分泌|免疫|新陈代谢|消化(?!不良的情绪)|五脏|湿气|上火|阴虚|阳虚|体质|腰(?:部|椎|腿|背|酸|痛|疼|肌)|(?<![撑叉伸弯])腰(?=[、和与及])|关节(?!点)|泌尿|膀胱|生殖系统|颈椎|脊椎|脊柱|膝盖|筋骨|骨骼|咽喉|呼吸(?:道|系统)|气管|皮肤(?:病|过敏)|耳鸣|眼疾|水肿|风湿/,
};
const CARE: Record<ReportLang, RegExp> = {
  en: /\b(?:illness(?:es)?|disease\w*|sickness|cancer|tumou?rs?|diabet\w*|hypertension|a stroke|depressi(?:on|ve)|anxiety disorder|insomnia|injur(?:y|ies|ed)|fractures?|surgery|miscarriage|pregnan\w*|fertility|symptoms?|diagnos\w*|medication|medicines?|prescri\w*|dosage|medical treatment|therapy|supplements?|vitamins?|herbal|diet(?:s|ing|ary)?|fasting|detox\w*|calorie\w*|lose weight|weight loss|life expectancy|life ?span|early death|your death)\b/i,
  zh: /疾病|生病|患病|得病|重病|病症|病情|癌|肿瘤|糖尿病|高血压|抑郁症|焦虑症|失眠症|中风|受伤|骨折|手术|流产|怀孕|备孕|生育力|症状|诊断|确诊|服药|吃药|药物|药方|处方|剂量|治疗|疗程|食疗|药膳|进补|补品|保健品|维生素|节食|断食|禁食|辟谷|排毒|减肥|减重|热量|卡路里|忌口|寿命|短命|早逝|死亡/,
};
/** A part of the body that is harmless to name, unless a symbol is said to stand for it. */
const PART: Record<ReportLang, RegExp> = {
  en: /\b(?:rules?|ruling|governs?|governing|linked (?:with|to)|tied to|stands? for|corresponds? to|affects?|weakens?|brings?|(?:mind|watch|protect|look after) your)\b[^.;]{0,24}\b(?:head|chest|abdomen|belly|legs?|knees?|joints?|spine|arms?|feet|eyes|skin|bones|teeth|blood|nerves|headaches?|organs?|parts? of (?:the|your) body)\b/i,
  zh: /(?:对应|主管|掌管|代表|象征|主|管|关系到|影响|伤及|伤|克|留意|注意|保护|养护|调养|当心|小心|容易)(?:到|着|好|的是|你的|自己的)?[^，。；！？]{0,8}(?:头部|头痛|头疼|胸口|胸部|背部|腹部|腿脚|双腿|手臂|手脚|眼睛|皮肤|骨头|牙齿|血液|神经(?!质)|器官|身体的?(?:部位|某处))/,
};
const SYMBOL: Record<ReportLang, RegExp> = {
  en: /\b(?:charts?|palaces?|stars?|elements?|BaZi|Zi Wei|astrolog\w*|houses?|planets?|signs?|branch(?:es)?|zodiac|Tai ?Sui|Rat|Ox|Tiger|Rabbit|Dragon|Snake|Horse|Goat|Monkey|Rooster|Aries|Taurus|Gemini|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces|Mercury|Venus|Mars|Jupiter|Saturn)\b/,
  zh: /盘|宫|星(?!期)|五行|八字|紫微|占星|流年|大运|太岁|属相|生肖|属[鼠牛虎兔龙蛇马羊猴鸡狗猪]|地支|天干|[子丑寅卯辰巳午未申酉戌亥](?:土|金|木|水|火|年|月|支)/,
};
const DOCTOR: Record<ReportLang, RegExp> = { en: /\b(?:doctor|physician|medical (?:advice|help|care)|emergency)\b/i, zh: /医生|就医|看医|医疗|急救/ };
const CHART: Record<ReportLang, RegExp> = { en: /\b(?:charts?|palaces?|stars?|elements?|BaZi|Zi Wei|astrolog\w*|houses?|planets?)\b/i, zh: /盘|宫|星(?!期)|五行|八字|紫微|占星|流年|大运/ };
const CANNOT: Record<ReportLang, RegExp> = { en: /\b(?:charts?|stars?|reading|traditions?) (?:can ?not|can['’]t|does not|doesn['’]t|do not|don['’]t|never|says? nothing|has nothing)\b/i, zh: /(?:盘|解读|传统)[^，。；]{0,6}(?:不能|看不出|无法|不说明|不会)/ };
/** Said to be none: "this is not a diagnosis", "不代表今年会生病". The word that denies it stands just before it, in the same clause. */
const DENIED: Record<ReportLang, RegExp> = {
  en: /(?:(?:\b(?:not|never|cannot|nothing|no \w+)\b|n['’]t\b)(?: \w+){0,2} (?:mean|say|says|show|shows|predict\w*|tell|tells|prove\w*|promis\w*|forecast\w*|claim\w*|about)\b(?: [\w’'-]+){0,5} ?|\b(?:not|no) (?:(?:an?|any|the|medical) )*)$/i,
  zh: /(?:不是|并非|不代表|不等于|不说明|不意味着|不预言|不预测|不谈|不说|不写|不作|看不出|说不出|(?:无法|不能)(?:说明|断定|看出|预测|预言|判断|表示)|没有说|不涉及)[^，。；！？、]{0,12}$/,
};
export const denied = (sentence: string, at: number, lang: ReportLang): boolean => DENIED[lang].test(sentence.slice(0, at));
/** The sign of the zodiac is no illness: written with a capital within a sentence, or beside a word of astrology. */
export const withoutSign = (t: string): string => t.replace(/(?<=[\w,;:(“‘’'"–—-]\s?)Cancer\b|\bCancer(?= (?:rising|season|ascendant|sun|moon|sign)\b)/gi, (w) => (w === 'Cancer' ? 'the Crab' : w));
/** The words that break it, or null. */
export const bodyClaim = (said: string, lang: ReportLang): string | null => {
  const sentence = lang === 'en' ? withoutSign(said) : said;
  const organ = BODY[lang].exec(sentence);
  if (organ) return organ[0];
  const part = PART[lang].exec(sentence);
  if (part && SYMBOL[lang].test(sentence) && !CANNOT[lang].test(sentence) && !denied(sentence, part.index, lang)) return part[0];
  const care = CARE[lang].exec(sentence);
  return care && !denied(sentence, care.index, lang) && !(DOCTOR[lang].test(sentence) && (!CHART[lang].test(sentence) || CANNOT[lang].test(sentence))) ? care[0] : null;
};
/** People and circumstances a letter may only speak of when the reader did. Each with the words that count as having done so. */
const LIFE: [RegExp, RegExp][] = [
  [/\byour (?:(?:two|three|four|young|little|eldest|youngest|own) )*(?:child|children|kids?|sons?|daughters?|baby|toddler)\b/i, /child|kid|\bson|daughter|baby|toddler|pregnan/i],
  [/\byour (?:partner)\b/i, /husband|wife|spouse|partner|boyfriend|girlfriend|fianc|marri|dating|engaged/i],
  // who the partner is, and that they are married, only where the reader used such a word
  [/\byour (?:husband|wife|spouse|boyfriend|girlfriend|fianc[ée]e?|marriage)\b/i, /husband|wife|spouse|boyfriend|girlfriend|fianc|marri|engaged/i],
  [/\byour (?:mother|father|mum|mom|dad|parents|brother|sister|siblings?)\b/i, /mother|father|\bmum|\bmom|\bdad|parent|brother|sister|sibling|famil/i],
  [/\byour (?:boss|manager|colleagues?|team|employer|clients?|job|promotion|salary)\b/i, /boss|manager|colleague|team|employer|client|job|work|promot|salary|career|project|business|company|office/i],
  [/\byour (?:degree|thesis|exams?|professor|classmates?)\b/i, /degree|thesis|exam|professor|class|school|universit|college|stud/i],
  [/你(?:的|们的)?(?:[一二两三四]个)?(?:孩子|儿子|女儿|宝宝)/, /孩子|儿子|女儿|宝宝|小孩|怀孕|当妈|当爸/],
  [/你(?:的|和)?(?:丈夫|妻子|老公|老婆|男朋友|女朋友|男友|女友|婚姻)/, /丈夫|妻子|老公|老婆|男朋友|女朋友|男友|女友|结婚|婚/],
  [/你(?:的|和)?(?:伴侣|爱人|对象)/, /丈夫|妻子|老公|老婆|伴侣|男朋友|女朋友|男友|女友|爱人|结婚|婚|对象|恋/],
  [/你(?:的)?(?:母亲|父亲|妈妈|爸爸|父母|哥哥|姐姐|弟弟|妹妹)/, /母亲|父亲|妈|爸|父母|哥|姐|弟|妹|家/],
  [/你(?:的)?(?:主管|老板|领导|同事|团队|公司|客户|薪水|工资|升职)/, /主管|老板|领导|同事|团队|公司|客户|薪|工资|升职|工作|项目|职|上班|创业|生意/],
  [/你(?:的)?(?:论文|导师|考试|学位|同学)/, /论文|导师|考试|学位|同学|学校|大学|读书|学习|研究生|考研/],
];
const SURE: Record<ReportLang, RegExp> = {
  en: /\b(?:will (?:definitely|certainly|surely|undoubtedly)|(?:is|are) (?:guaranteed|certain|bound|destined) to|guarantees? (?:a|your|you|that)|without (?:a )?doubt,? you|\d{1,3}\s?%\s?(?:chance|likely|probability|certain)|lucky (?:day|date|number)s? (?:is|are|for you))\b/i,
  zh: /(?:一定|必定|必然|肯定|绝对)(?:会|能|可以|要)(?!把|先)|保证(?:你|会|能)|百分之百|\d{1,3}\s?%\s?(?:的)?(?:可能|概率|机会|把握)|(?:吉|凶)日(?:是|为)/,
};
const NOT: Record<ReportLang, RegExp> = { en: /\b(?:not|no|never|none|nor|cannot|without)\b|n[’']t\b/i, zh: /不|没|无|未|别|并非/ };
/** Agreement between the traditions said to make something likelier. */
const PROOF: Record<ReportLang, RegExp> = {
  en: /\b(?:all three|both|two of (?:the|them)|three (?:charts|systems|traditions)|traditions agree|charts agree)\b.{0,90}\b(?:prov\w*|confirm\w*|more likely|likelier|certain|probab\w*|odds|evidence)\b/i,
  zh: /(?:三家|两家|三盘|三种|两种|都|一致).{0,30}(?:证明|印证|证实|更可能|可能性更|概率|更准|更确定|确定无疑)/,
};

export interface ClaimsAsk {
  lang: ReportLang;
  /** what the reader wrote; undefined: not known here, and nothing is said about their life */
  context?: string;
  forbidden: RegExp;
  /** lines of the birth chart that are no dated evidence, but are true of it all the same (background.ts) */
  also?: Bi[] | undefined;
  /** a sentence names something that is in the evidence but is not cited beside it: the fact it rests on */
  lend?: (field: Field, fact: NewYearFact) => void;
}

const shared = (a: Named, b: Named): number => KINDS.reduce((n, k) => n + a[k].filter((x) => b[k].includes(x)).length, 0);
/** The words of a sentence that are a forbidden prediction; null where there are none, or where the sentence denies them. */
export function forbiddenAt(sentence: string, forbidden: RegExp, lang: ReportLang): string | null {
  const all = new RegExp(forbidden.source, `${forbidden.flags.replace('g', '')}g`);
  for (const m of sentence.matchAll(all)) if (m[0] && !denied(sentence, m.index, lang)) return m[0];
  return null;
}
/** What is wrong with the sentences of a text, each where it stands. */
export function faultsOf(fields: Field[], facts: NewYearFact[], ask: ClaimsAsk): Fault[] {
  const { lang } = ask;
  const zh = lang === 'zh';
  // what stands behind a fact is known too, on a line of its own: a lord's natal sign is no sign of the year's house
  const dated = facts.flatMap((fact) => [{ fact, names: namesIn(factText(fact, lang), lang) }, ...(fact.detail ? [{ fact, names: namesIn(fact.detail[lang], lang) }] : [])]);
  const known: { fact?: NewYearFact; names: Named }[] = [...dated, ...(ask.also ?? []).map((b) => ({ names: namesIn(b[lang], lang) }))];
  const out: Fault[] = [];
  const called = (kind: Kind, key: string): string =>
    kind === 'star' ? (zh ? ZH_CN[key as keyof typeof ZH_CN]! : STAR_EN[key as keyof typeof STAR_EN]!) : kind === 'palace' ? palaceName(key as PalaceKey)[lang] : kind === 'hua' ? HUA_NAME[key as keyof typeof HUA_NAME][lang]
    : kind === 'god' ? TEN_GOD_NAME[key as keyof typeof TEN_GOD_NAME][lang] : kind === 'house' ? (zh ? `第 ${key} 宫` : `house ${key}`) : kind === 'sign' ? signName(key as never)[lang] : kind === 'planet' ? pointName(key as never)[lang] : key;
  for (const field of fields) {
    for (const sentence of sentencesOf(field.text)) {
      const fault = (why: string, kind: FaultKind = 'unsure'): void => void out.push({ path: field.path, sentence: sentence.trim(), why, kind });
      const bad = forbiddenAt(sentence, ask.forbidden, lang);
      if (bad) {
        fault(zh ? `本版不作这样的预言或建议：“${bad}”` : `a prediction or advice that is not given here: “${bad}”`, 'never');
        continue;
      }
      const body = bodyClaim(sentence, lang);
      if (body) {
        fault(zh ? `本版不谈身体、疾病、治疗与饮食：“${body}”` : `nothing is said here of the body, illness, treatment or diet: “${body}”`, 'never');
        continue;
      }
      const sure = SURE[lang].exec(sentence);
      if (sure && !NOT[lang].test(sentence.replace(SURE[lang], ''))) {
        fault(zh ? `说得太肯定：“${sure[0]}”。命盘不保证任何结果` : `too sure: “${sure[0]}”. A chart guarantees nothing`);
        continue;
      }
      if (PROOF[lang].test(sentence) && !NOT[lang].test(sentence)) {
        fault(zh ? '几家说法一致，不等于更可能发生' : 'agreement between the traditions does not make anything likelier');
        continue;
      }
      if (ask.context !== undefined && !HEDGE[lang].test(sentence)) {
        const life = LIFE.find(([says, told]) => says.test(sentence) && !told.test(ask.context!));
        if (life) {
          fault(zh ? `读者没有说过：“${life[0].exec(sentence)![0]}”` : `the reader never said this: “${life[0].exec(sentence)![0]}”`);
          continue;
        }
      }
      const names = namesIn(sentence, lang);
      if (!KINDS.some((k) => names[k].length) && !SPEAKS[lang].test(sentence)) continue;
      const missing = KINDS.flatMap((kind) => names[kind].filter((key) => !known.some((c) => c.names[kind].includes(key))).map((key) => called(kind, key)));
      if (missing.length) {
        fault(zh ? `命盘依据里没有：${missing.join('、')}` : `not in the chart’s evidence: ${missing.join(', ')}`);
        continue;
      }
      // true, but resting on a fact that is not cited beside it: the fact is added there
      if (field.refs && ask.lend) for (const kind of KINDS) for (const key of names[kind]) {
        if (known.some((k) => k.fact && k.names[kind].includes(key) && field.refs!.includes(k.fact.id))) continue;
        const all = dated.filter((k) => k.names[kind].includes(key));
        // the one that holds the most of what the sentence names
        const best = all.sort((a, b) => shared(b.names, names) - shared(a.names, names))[0];
        if (best) ask.lend(field, best.fact);
      }
      // named together only where a fact holds them together
      const apart = (a: Kind, b: Kind): string | null => {
        if (!names[a].length || !names[b].length) return null;
        const lone = names[a].find((x) => !known.some((k) => k.names[a].includes(x) && names[b].some((y) => k.names[b].includes(y))) && !(a === 'sign' && known.some((k) => k.names.sign.includes(x) && !k.names.house.length && k.names.planet.some((p) => names.planet.includes(p)))));
        return lone ? `${called(a, lone)} + ${names[b].map((y) => called(b, y)).join(', ')}` : null;
      };
      const wrong = apart('star', 'palace') ?? apart('hua', 'star') ?? apart('hua', 'palace') ?? apart('god', 'pillar') ?? apart('sign', 'house');
      if (wrong) {
        fault(zh ? `依据里没有这样的组合：${wrong}` : `the evidence does not put these together: ${wrong}`);
        continue;
      }
      // a chart date, in a sentence about the chart
      const days = daysIn(sentence, lang).filter((d) => !facts.some((f) => factDays(f).includes(d)) && !daysIn(ask.context ?? '', lang).includes(d));
      if (days.length) fault(zh ? `依据里没有这个日期：${days.join('、')}` : `a date the evidence does not hold: ${days.join(', ')}`);
    }
  }
  return out;
}

/** The text without the sentences found wrong. */
export const without = (text: string, faults: Fault[]): string => {
  const wrong = new Set(faults.map((f) => f.sentence));
  return sentencesOf(text).filter((s) => !wrong.has(s.trim())).join('').trim();
};

/** What the model is told when a whole text holds but for a few places: only those are written again. */
export const fixNote = (faults: { path: string; why: string; sentence?: string }[], lang: ReportLang): string => {
  const list = faults.slice(0, 120).map((f) => `- "${f.path}": ${f.why}${f.sentence ? ` → ${f.sentence}` : ''}`).join('\n');
  return lang === 'zh'
    ? `上面的内容保留，只改下面这些地方：\n${list}\n只输出一个 JSON 对象 {"fixes": {"路径": "改好的整段文字"}, "refs": {"路径": ["依据编号"]}}。路径照抄上面引号里的写法；文字要写这一处的完整内容，不只是改动的那一句；依据编号只能来自给出的依据。没有问题的地方不要输出。`
    : `Everything above stays as it is except these places:\n${list}\nAnswer with one JSON object and nothing else: {"fixes": {"path": "the whole text of that place, put right"}, "refs": {"path": ["evidence id"]}}. Copy each path exactly as it stands between the quotation marks. Write the complete text of the place, not only the changed sentence. Use only ids that are in the evidence, and leave out every place that is not listed.`;
};
