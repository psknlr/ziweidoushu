/**
 * What the old books say, for the New Year edition: short passages from works long out of copyright, each compared
 * character by character with a readable copy of the work, and chosen for a person by a fact of their own chart.
 *
 *  - The page prints a passage from this file. A language model never writes one: it is given the passages that were
 *    chosen, and writes only what applies this year and what that could mean for the reader. `misquoted` finds a
 *    sentence that quotes an old book in any other words, which is then taken out.
 *  - `quote` is the original. `plain` is ZiXi's own rendering, in both languages, and the page says that it is.
 *  - `seen` is the day the quotation was last found on the page at `url`. That is a comparison of wording by machine, not
 *    a review by a person who knows the tradition, and the page does not call it one.
 *  - Lines on death, illness, punishment, poverty or women are not in this file, and where nothing fits, nothing is shown:
 *    the outer planets were unknown to these books, and no passage for Hua Quan could be quoted without its promise.
 */
import type { AreaId, Bi } from './names.js';
import type { NewYearFact, NewYearFacts, NewYearSystem } from './facts.js';
import type { Fault, FaultKind, Field } from './claims.js';
import { sentencesOf } from './claims.js';
import { rows, text } from './loose.js';
import type { ReadingAsk, ReportLang } from './report.js';
import type { GroupFacts, MemberKey } from './group.js';

export type BookId = 'quanshu' | 'ditiansui' | 'sanming' | 'yuanhai' | 'shenfeng' | 'zhenquan' | 'wuxing' | 'xingxue' | 'suyuan' | 'tetrabiblos' | 'valens' | 'firmicus' | 'lilly';
export interface Book { title: Bi; by: Bi; copy: Bi; /** how a text may name it */ named: RegExp }
const SOURCE: Bi = { zh: '维基文库', en: 'Chinese Wikisource' };
export const BOOKS: Record<BookId, Book> = {
  quanshu: { title: { zh: '《紫微斗数全书》', en: 'Zi Wei Dou Shu Quan Shu' }, by: { zh: '明刊本，旧题陈抟撰', en: 'Ming dynasty, traditionally ascribed to Chen Tuan' }, copy: SOURCE, named: /紫微斗数全书|(?<!紫微斗数)全书[》云曰说]|骨髓赋|太微赋|形性赋|Quan ?Shu/i },
  ditiansui: { title: { zh: '《滴天髓》', en: 'Di Tian Sui' }, by: { zh: '旧题刘基撰，清陈之遴辑', en: 'ascribed to Liu Ji; Qing dynasty edition by Chen Zhilin' }, copy: SOURCE, named: /滴天髓|Di ?Tian ?Sui/i },
  sanming: { title: { zh: '《三命通会》', en: 'San Ming Tong Hui' }, by: { zh: '明，万民英', en: 'Wan Minying, Ming dynasty' }, copy: SOURCE, named: /三命通会|San ?Ming ?Tong ?Hui/i },
  yuanhai: { title: { zh: '《渊海子平》', en: 'Yuan Hai Zi Ping' }, by: { zh: '旧题宋徐升编', en: 'ascribed to Xu Sheng, Song dynasty' }, copy: { zh: '维基文库（该页注明底本来源未经查证）', en: 'Chinese Wikisource, which notes that its copy-text is unverified' }, named: /渊海子平|Yuan ?Hai ?Zi ?Ping/i },
  shenfeng: { title: { zh: '《神峰通考》', en: 'Shen Feng Tong Kao' }, by: { zh: '明，张楠', en: 'Zhang Nan, Ming dynasty' }, copy: SOURCE, named: /神峰通考|Shen ?Feng/i },
  zhenquan: { title: { zh: '《子平真诠》', en: 'Zi Ping Zhen Quan' }, by: { zh: '清，沈孝瞻', en: 'Shen Xiaozhan, Qing dynasty' }, copy: { zh: 'deeporacle.ai 所录全文', en: 'the full text at deeporacle.ai' }, named: /子平真诠|Zi ?Ping ?Zhen ?Quan/i },
  wuxing: { title: { zh: '《五行精纪》', en: 'Wu Xing Jing Ji' }, by: { zh: '宋，廖中辑', en: 'compiled by Liao Zhong, Song dynasty' }, copy: { zh: '维基文库（该页未注明底本）', en: 'Chinese Wikisource, which names no copy-text' }, named: /五行精纪|珞琭子|Wu ?Xing ?Jing ?Ji/i },
  xingxue: { title: { zh: '《星学大成》', en: 'Xing Xue Da Cheng' }, by: { zh: '明，万民英', en: 'Wan Minying, Ming dynasty' }, copy: { zh: '维基文库，四库全书本', en: 'Chinese Wikisource, from the Siku Quanshu copy' }, named: /星学大成|Xing ?Xue ?Da ?Cheng/i },
  suyuan: { title: { zh: '《星命溯源》', en: 'Xing Ming Su Yuan' }, by: { zh: '撰者不详，清收入四库全书', en: 'author unknown; in the Siku Quanshu, Qing dynasty' }, copy: { zh: '维基文库，四库全书本', en: 'Chinese Wikisource, from the Siku Quanshu copy' }, named: /星命溯源|Xing ?Ming ?Su ?Yuan/i },
  valens: { title: { zh: '瓦伦斯《选集》', en: 'Vettius Valens, Anthologies' }, by: { zh: '公元二世纪；克罗尔校订希腊文本，1908 年', en: 'second century; Greek text edited by W. Kroll, 1908' }, copy: { zh: '维基共享资源所藏扫描本', en: 'the scan at Wikimedia Commons' }, named: /瓦伦斯|Valens/i },
  firmicus: { title: { zh: '菲尔米库斯《数学》', en: 'Firmicus Maternus, Mathesis' }, by: { zh: '公元四世纪；克罗尔、斯库奇校订拉丁文本，1897 年', en: 'fourth century; Latin text edited by Kroll and Skutsch, 1897' }, copy: { zh: '互联网档案馆所藏扫描本', en: 'the scan at the Internet Archive' }, named: /菲尔米库斯|Firmicus|Mathesis/i },
  lilly: { title: { zh: '利利《基督教占星学》', en: 'William Lilly, Christian Astrology' }, by: { zh: '1647 年，伦敦', en: 'London, 1647' }, copy: { zh: '惠康收藏馆所藏扫描本', en: 'the Wellcome Collection’s scan' }, named: /利利|Lilly|Christian Astrology/i },
  tetrabiblos: { title: { zh: '托勒密《占星四书》', en: 'Ptolemy, Tetrabiblos' }, by: { zh: '公元二世纪；阿什曼德英译，1822 年', en: 'second century; translated by J. M. Ashmand, 1822' }, copy: { zh: '古腾堡计划', en: 'Project Gutenberg' }, named: /占星四书|托勒密|Tetrabiblos|Ptolemy/i },
};
/** Books that nothing here is taken from, but that a model may be tempted to name. */
const OTHERS = /《[^》]{2,16}》|易经|周易|穷通宝鉴|千里命稿|骨髓歌|I ?Ching|Book of Changes|Dorotheus|Abu Ma|Qiong ?Tong/i;

export interface Passage {
  id: string;
  system: NewYearSystem;
  book: BookId;
  chapter: Bi;
  quote: string;
  /** the language of the original */
  in: 'zh' | 'en' | 'la' | 'el';
  plain: Bi;
  /** the keys of a chart it answers to (keysOf) */
  on: string[];
  url: string;
  seen: string;
  /** it speaks of money, rank or marriage: not for someone under eighteen */
  adult?: true;
  /** said beside it, where its own time shows */
  note?: Bi;
}

const WS = 'https://zh.wikisource.org/zh-hans/';
const URLS = {
  qs: `${WS}%E7%B4%AB%E5%BE%AE%E6%96%97%E6%95%B8%E5%85%A8%E6%9B%B8/%E5%85%A8%E8%A6%BD`, dts: `${WS}%E6%BB%B4%E5%A4%A9%E9%AB%93`,
  sm: (v: string) => `${WS}%E4%B8%89%E5%91%BD%E9%80%9A%E6%9C%83/%E5%8D%B7${v}`, yh: `${WS}%E6%B7%B5%E6%B5%B7%E5%AD%90%E5%B9%B3`, sf: `${WS}%E7%A5%9E%E5%B3%B0%E9%80%9A%E8%80%83`,
  zp: (s: string) => `https://www.deeporacle.ai/dianji/ziping-zhenquan/${s}`, pt: 'https://www.gutenberg.org/files/70850/70850-h/70850-h.htm',
};
const WUXING = '%E4%BA%94%E8%A1%8C%E7%B2%BE%E7%B4%80';
const COUNT: Bi = { zh: '紫析从上升星座算起，每过一次生日走一宫，与这条规则相同。', en: 'ZiXi counts in the same way: from the rising sign, one house at each birthday.' };
const LILLY = (n: number): string => `https://archive.org/download/b30338724/page/n${n}.jpg`;
const SEEN = '2027-01-01';
type Row = Omit<Passage, 'system' | 'in' | 'seen'>;
const zw = (r: Omit<Row, 'book' | 'url'>): Passage => ({ system: 'ziwei', in: 'zh', seen: SEEN, book: 'quanshu', url: URLS.qs, ...r });
const bz = (r: Row): Passage => ({ system: 'bazi', in: 'zh', seen: SEEN, ...r });
const pt = (r: Omit<Row, 'book' | 'url'>): Passage => ({ system: 'astro', in: 'en', seen: SEEN, book: 'tetrabiblos', url: URLS.pt, ...r });

const STARS: Bi = { zh: '卷一 · 诸星问答论', en: 'book 1, on the stars' };
const MIND: Bi = { zh: '卷三第十八章，论心性', en: 'book III, chapter XVIII' };
const star = (id: string, quote: string, plain: Bi, more: Partial<Row> = {}): Passage => zw({ id: `zw.${id}`, chapter: STARS, quote, plain, on: [`star:${id}`], ...more });

export const PASSAGES: Passage[] = [
  // ------------------------------------------------ Zi Wei Dou Shu: the star of the palace the year runs through
  star('ziweiMaj', '二限若遇帝，喜气自然新。', { zh: '大限或小限走到紫微这颗“帝星”，气象自然一新。', en: 'When a period of life meets the emperor star, there is naturally something fresh and glad in the air.' }),
  star('tianjiMaj', '二限临此宿，事必有变更。', { zh: '大限或小限走到天机，事情会有变动。', en: 'When a period of life comes to this star, things will see some change.' }),
  star('taiyangMaj', '太阳星属火，日之精也。乃造化之表仪，', { zh: '太阳属火，是日的精华，是天地造化显在外面的样子。', en: 'Tai Yang belongs to fire; it is the essence of the sun, the outward face of all that is made.' }),
  star('wuquMaj', '主于人，性刚果决，有喜有怒，可福可灾。', { zh: '在人身上，它主刚强果断，有喜有怒；可以成事，也可以添麻烦。', en: 'In a person it stands for firmness and quick decisions, for gladness and for anger; it can turn out well or badly.' }),
  star('tiantongMaj', '主为人谦逊，禀性温和。', { zh: '主为人谦逊，性情温和。', en: 'It stands for modesty and a gentle temper.' }),
  star('lianzhenMaj', '若在他宫，祸福宜详。', { zh: '若在别的宫位，是好是坏要细细分辨。', en: 'If it stands in the other palaces, whether it brings good or ill has to be worked out with care.' }, { on: ['star:lianzhenMaj:elsewhere'], note: { zh: '“他宫”指命宫、官禄宫以外的宫位，前文刚说完这两宫。', en: '“The other palaces” are those apart from Life and Career, which the lines before this one have just dealt with.' } }),
  star('tianfuMaj', '在数则职掌财帛、田宅、衣禄之神。', { zh: '在命数里，它掌管钱财、房产和衣食。', en: 'In the chart it is the keeper of money, of house and land, and of food and clothing.' }, { adult: true }),
  star('taiyinMaj', '太阴乃水之精，为田宅主，化富，与日为配。', { zh: '太阴是水的精华，主管家宅，主富足，与太阳相配。', en: 'Tai Yin is the essence of water, keeper of house and home; it stands for plenty, and is the partner of the sun.' }, { adult: true }),
  star('tanlangMaj', '入庙乐之宫，可为祥可为祸。', { zh: '落在它入庙、得乐的宫位，可以是好事，也可以是麻烦。', en: 'In the palaces where it is at its best, it can bring good and it can bring trouble.' }),
  star('jumenMaj', '巨门乃是非之曜，在庙敦厚温良。', { zh: '巨门是主口舌是非的星；落在得力的位置，就敦厚温和。', en: 'Ju Men is the star of disputes; well placed, it is honest, kind and gentle.' }, { chapter: { zh: '卷一 · 形性赋', en: 'book 1, the rhapsody on form and nature' } }),
  star('tianxiangMaj', '言语诚实，事不虚伪。', { zh: '说话诚实，做事不作假。', en: 'Honest in speech, and nothing false in what is done.' }),
  star('tianliangMaj', '于人命则性情磊落，于相貌则厚重温谦，循直无私。', { zh: '在人身上，主性情坦荡，举止稳重谦和，正直无私。', en: 'In a person it stands for openness, for a steady and modest bearing, and for being straight and without self-interest.' }),
  star('qishaMaj', '二限虽然逢七杀，从容和缓家道发，', { zh: '大限或小限虽然遇到七杀，从容和缓地来，家业也能兴旺。', en: 'Though a period of life meets Qi Sha, go calmly and without haste, and the household will still do well.' }, { chapter: { zh: '卷二 · 七杀入限吉凶诀', en: 'book 2, verses on Qi Sha entering a period' }, adult: true, note: { zh: '“家道发”是歌诀自己的许诺，紫析不作这样的许诺；可以留下的是“从容和缓”四个字。', en: 'That the household will do well is the verse’s own promise, not ZiXi’s. What can be kept of it is “calmly and without haste”.' } }),
  star('pojunMaj', '破军入限要推详，', { zh: '破军走到限上，要仔细推敲。', en: 'When Po Jun enters a period of life, weigh things with care.' }, { chapter: { zh: '卷二 · 破军入限吉凶诀', en: 'book 2, verses on Po Jun entering a period' } }),
  // the year's transformations
  zw({ id: 'zw.lu', chapter: STARS, quote: '禄为福德之神。', plain: { zh: '化禄是主福气与恩惠的星。', en: 'Lu is the spirit of blessing and kindness.' }, on: ['hua:sihuaLu'] }),
  zw({ id: 'zw.ke', chapter: STARS, quote: '科星上界应试，主掌文墨之星。', plain: { zh: '化科是主考试、掌管文章笔墨的星。', en: 'Ke is the star of examinations, keeper of writing and ink.' }, on: ['hua:sihuaKe'] }),
  zw({ id: 'zw.ji', chapter: STARS, quote: '处事只求七分。', plain: { zh: '做事只求七分。', en: 'In what you do, aim for only seven parts in ten.' }, on: ['hua:sihuaJi'], note: { zh: '这一句出自原书论化忌的一段。同一段里还有更重的话，是那个时代的说法，这里不引。', en: 'The line stands where the book speaks of Ji. The same paragraph also holds harsher lines, which belong to their time and are not quoted here.' } }),
  // how a year is read, and how far
  zw({ id: 'zw.each', chapter: { zh: '卷三 · 论二限太岁吉凶', en: 'book 3, on the periods and the year' }, quote: '须详大限独守吉凶何如，小限独守吉凶何如，太岁独守吉凶何如。', plain: { zh: '要分别看：十年大限自己怎样，小限自己怎样，这一年的太岁自己又怎样。', en: 'Look at each on its own: how the ten-year period stands, how the small period stands, and how the year itself stands.' }, on: ['zw:year'] }),
  zw({ id: 'zw.limit', chapter: { zh: '卷一 · 斗数骨髓赋', en: 'book 1, the Marrow Rhapsody' }, quote: '祸福不可一途而惟，吉凶不可一例而断。', plain: { zh: '祸福不能只从一条路去推，吉凶不能照一个例子去断。', en: 'Good and ill fortune cannot be worked out along one road alone, nor settled by a single precedent.' }, on: ['limit:ziwei'] }),

  // ------------------------------------------------ BaZi: the year, and what its stem is to the Day Master
  bz({ id: 'bz.ding', book: 'ditiansui', chapter: { zh: '天干论 · 丁火', en: 'on the stems: Ding Fire' }, quote: '旺而不烈，衰而不穷，', plain: { zh: '旺的时候不猛烈，弱的时候也不断绝。', en: 'Strong, yet it does not blaze; weak, yet it does not go out.' }, on: ['stem:丁'], url: URLS.dts }),
  bz({ id: 'bz.dingwei', book: 'sanming', chapter: { zh: '卷一 · 释六十甲子性质吉凶，丙午丁未天河水', en: 'book 1, on the sixty pairs: Bing-Wu and Ding-Wei' }, quote: '此乃天上雨露，发生万物，无不赖之。', plain: { zh: '这是天上的雨露，万物生长，没有一样不靠它。', en: 'This is the rain and dew of heaven; it brings the ten thousand things to life, and there is none that does not depend on it.' }, on: ['pillar:丁未'], url: URLS.sm('%E4%B8%80') }),
  bz({ id: 'bz.biJian', book: 'yuanhai', chapter: { zh: '论兄弟姊妹', en: 'on brothers and sisters' }, quote: '比肩者，兄弟也。', plain: { zh: '比肩，说的是兄弟手足。', en: 'The Friend star is a brother.' }, on: ['god:biJian'], url: URLS.yh }),
  bz({ id: 'bz.jieCai', book: 'yuanhai', chapter: { zh: '论劫财', en: 'on Rob Wealth' }, quote: '财者，人之所欲，方令弟兄见之，多有争竞，如夷、齐能几人。', plain: { zh: '钱财人人想要，兄弟见了也常会相争；像伯夷、叔齐那样互相推让的，能有几个？', en: 'Wealth is what people want. Let brothers see it and there is often a contest; how many are like Boyi and Shuqi, who each gave way to the other?' }, on: ['god:jieCai'], url: URLS.yh, adult: true }),
  bz({ id: 'bz.shiShen', book: 'zhenquan', chapter: { zh: '论食神', en: 'on the Eating God' }, quote: '食神本属泄气，以其能生正财，所以喜之。', plain: { zh: '食神本是把力气用出去；因为它能生出正财，所以受人喜欢。', en: 'The Eating God is at root a giving out of strength; because it can bring forth honest earnings, it is welcome.' }, on: ['god:shiShen'], url: URLS.zp('27-lun-yin-shou-qu-yun'), note: { zh: '链接的那一页先是另一章，这一章在同一页往下。', en: 'The linked page opens with another chapter; this one begins further down the same page.' } }),
  bz({ id: 'bz.shangGuan', book: 'zhenquan', chapter: { zh: '论伤官', en: 'on the Hurting Officer' }, quote: '伤官虽非吉神，实为秀气，故文人学士，多于伤官格内得之。', plain: { zh: '伤官虽然不算吉神，其实是一股灵秀之气，所以读书人、写文章的人，多有这种格局。', en: 'The Hurting Officer is no lucky spirit, yet it is in truth a fineness of mind; so writers and scholars are often found with it.' }, on: ['god:shangGuan'], url: URLS.zp('29-lun-pian-guan'), note: { zh: '链接的那一页先是另一章，这一章在同一页往下。', en: 'The linked page opens with another chapter; this one begins further down the same page.' } }),
  bz({ id: 'bz.pianCai', book: 'yuanhai', chapter: { zh: '论偏财', en: 'on Indirect Wealth' }, quote: '偏财主人慷慨、不甚吝财，', plain: { zh: '偏财主人慷慨，不太吝惜钱。', en: 'Indirect Wealth makes a person open-handed, and not very careful of money.' }, on: ['god:pianCai'], url: URLS.yh, adult: true }),
  bz({ id: 'bz.zhengCai', book: 'zhenquan', chapter: { zh: '论财', en: 'on Wealth' }, quote: '财为我克，使用之物也，以能生官，所以为美。', plain: { zh: '财是归我管、给我用的东西；因为它能撑起职责，所以是好的。', en: 'Wealth is what I govern, a thing to be used; it is good because it can support one’s duties.' }, on: ['god:zhengCai'], url: URLS.zp('25-lun-zheng-guan-qu-yun'), adult: true, note: { zh: '链接的那一页先是另一章，这一章在同一页往下。', en: 'The linked page opens with another chapter; this one begins further down the same page.' } }),
  bz({ id: 'bz.qiSha', book: 'yuanhai', chapter: { zh: '论偏官', en: 'on the Indirect Officer' }, quote: '有制伏则为偏官，无制伏则为七杀；', plain: { zh: '管得住，它叫偏官；管不住，它才叫七杀。', en: 'Kept in hand, it is called the Indirect Officer; left unchecked, it is called Seven Killings.' }, on: ['god:qiSha'], url: URLS.yh }),
  bz({ id: 'bz.zhengGuan', book: 'zhenquan', chapter: { zh: '论正官', en: 'on the Direct Officer' }, quote: '正官者分所当尊，如在国有君，在家有亲，', plain: { zh: '正官是按本分该敬重的，好比国有国君，家有父母。', en: 'The Direct Officer is what one rightly owes respect, as a country has its ruler and a home its parents.' }, on: ['god:zhengGuan'], url: URLS.zp('24-lun-zheng-guan') }),
  bz({ id: 'bz.pianYin', book: 'zhenquan', chapter: { zh: '论印绶', en: 'on the Resource stars' }, quote: '印绶喜其生身，正偏同为美格，', plain: { zh: '印星的好处在于滋养自己，正印、偏印同样是好格局。', en: 'The Resource stars are valued because they nourish the self; direct or indirect, both make a good pattern.' }, on: ['god:pianYin'], url: URLS.zp('26-lun-cai-qu-yun'), note: { zh: '链接的那一页先是另一章，这一章在同一页往下。', en: 'The linked page opens with another chapter; this one begins further down the same page.' } }),
  bz({ id: 'bz.zhengYin', book: 'sanming', chapter: { zh: '卷五 · 论古人立印食官财名义', en: 'book 5, on how the stars were named' }, quote: '生我者，有父母之义，故立名印绶。', plain: { zh: '生我、养我的，有父母的意思，所以叫作印绶。', en: 'What gives me life has the sense of a parent, and so it was named the Seal.' }, on: ['god:zhengYin'], url: URLS.sm('%E4%BA%94') }),
  // the year and the ten years
  bz({ id: 'bz.road', book: 'ditiansui', chapter: { zh: '岁运论 · 原注', en: 'on the year and the cycles, the note' }, quote: '大运譬如所历之地，故重地支，未尝无天干，太岁譬如所遇之人，故重天干，未尝无地支。', plain: { zh: '大运好比走过的地方，所以重地支；流年好比路上遇见的人，所以重天干。', en: 'The ten-year cycle is like the country one passes through, so its branch weighs more; the year is like a person one meets there, so its stem weighs more.' }, on: ['bz:decade'], url: URLS.dts }),
  bz({ id: 'bz.turn', book: 'wuxing', chapter: { zh: '卷三十四 · 论晦数，引《李虚中书》', en: 'book 34, quoting the book of Li Xuzhong' }, quote: '久困而遇通，未必通；久通而运困，未必困。', plain: { zh: '困久了遇到顺境，未必就全通；顺久了遇到逆境，也未必就困住。', en: 'After long hardship, one open spell may not mean that all is open; after long ease, one tight spell may not mean that you are stuck.' }, on: ['bz:turn'], url: `${WS}${WUXING}` }),
  bz({ id: 'bz.boat', book: 'wuxing', chapter: { zh: '卷三十三 · 论大运', en: 'book 33, on the ten-year cycles' }, quote: '运气譬之船也，命譬之水，随其水之广狭深浅，发得船之力也。', plain: { zh: '运好比船，命好比水；水有多宽多深，船才使得出多少力。', en: 'Luck is like a boat and the birth chart like water: how much the boat can do depends on how wide and how deep the water is.' }, on: ['boat:bazi'], url: `${WS}${WUXING}` }),
  bz({ id: 'bz.time', book: 'wuxing', chapter: { zh: '卷三十三 · 论大运，莹和尚注', en: 'book 33, a note by the monk Ying' }, quote: '身须逐运，必假运而资身，势须及时，亦假时而成势。', plain: { zh: '人要顺着运走，借它来养自己；势要赶上时候，借时候来成势。', en: 'A person moves with the cycle and draws on it; momentum has to meet its moment, and takes its strength from it.' }, on: ['bz:month'], url: `${WS}${WUXING}` }),
  bz({ id: 'bz.both', book: 'wuxing', chapter: { zh: '卷三十三 · 论大运，壶中子注', en: 'book 33, a note on Hu Zhongzi' }, quote: '生旺虽吉，而未必吉，衰灭虽凶，而未必凶，达此者始可论运。', plain: { zh: '旺未必好，衰未必坏，明白这一点，才可以谈运。', en: 'A strong phase is called good and may not be; a weak one is called bad and may not be. Whoever sees this may begin to speak of luck.' }, on: ['limit:bazi'], url: `${WS}${WUXING}` }),
  // what the year's pillar does to one of the person's own, or two people's to each other
  bz({ id: 'bz.stemHe', book: 'sanming', chapter: { zh: '卷二 · 论十干合', en: 'book 2, on the stems combining' }, quote: '夫合者，乃和谐之义，', plain: { zh: '合，就是和谐的意思。', en: 'To combine has the sense of harmony.' }, on: ['meet:stemHe'], url: URLS.sm('%E4%BA%8C') }),
  bz({ id: 'bz.liuHe', book: 'sanming', chapter: { zh: '卷二 · 论支元六合', en: 'book 2, on the branches combining' }, quote: '夫合者，和也，乃阴阳相和，其气自合。', plain: { zh: '合就是和：阴阳相和，气自然合在一起。', en: 'To combine is to be in harmony: yin and yang agree, and of themselves they come together.' }, on: ['meet:liuHe'], url: URLS.sm('%E4%BA%8C') }),
  bz({ id: 'bz.stemChong', book: 'ditiansui', chapter: { zh: '战合论', en: 'on opposing and combining' }, quote: '天战犹自可，地战急如火。', plain: { zh: '天干相冲还过得去，地支相冲才急得像火。', en: 'Stems opposing can still be borne; it is branches opposing that are as urgent as fire.' }, on: ['meet:stemChong'], url: URLS.dts }),
  bz({ id: 'bz.liuChong', book: 'sanming', chapter: { zh: '卷二 · 论冲击', en: 'book 2, on opposing' }, quote: '可见冲破有吉有凶，不可概论。', plain: { zh: '可见冲和破，有好有坏，不能一概而论。', en: 'So opposing and breaking can be for good or for ill; they cannot all be judged alike.' }, on: ['meet:liuChong', 'meet:po'], url: URLS.sm('%E4%BA%8C') }),
  bz({ id: 'bz.xing', book: 'sanming', chapter: { zh: '卷二 · 论三刑', en: 'book 2, on the three frictions' }, quote: '凡见刑不可便以凶论，', plain: { zh: '见到相刑，不可以马上就当成坏事。', en: 'Whenever this friction is seen, it must not at once be called bad.' }, on: ['meet:xing'], url: URLS.sm('%E4%BA%8C') }),
  bz({ id: 'bz.hai', book: 'ditiansui', chapter: { zh: '地支论 · 原注', en: 'on the branches, the note' }, quote: '至于刑害之间，又有相生相合者存，所以有动不动之异。', plain: { zh: '至于刑和害，其中也有相生、相合的成分，所以有的会动，有的不动。', en: 'As for friction and harm, there is also some feeding and joining within them, and so some stir things up and some do not.' }, on: ['meet:hai'], url: URLS.dts }),
  bz({ id: 'bz.fuyin', book: 'shenfeng', chapter: { zh: '伏吟', en: 'on the repeated year' }, quote: '其法如子年生人，遇流年岁君是子，即为伏吟。', plain: { zh: '算法是：比如子年出生的人，又遇到子年，就叫伏吟。', en: 'The rule: someone born in a Zi year who comes to another Zi year has what is called the repeated year.' }, on: ['meet:fuyin:year', 'meet:zhiFuyin:year'], url: URLS.sf }),
  bz({ id: 'bz.calm', book: 'wuxing', chapter: { zh: '卷三十四 · 论太岁，引《珞琭子》', en: 'book 34, on the year, quoting Luoluzi' }, quote: '掩冲岁临，尚不为灾，', plain: { zh: '流年与自己的柱相同（伏吟）或相冲（反吟），也还算不上灾。', en: 'A year that repeats one of your pillars, or opposes it, is still no disaster in itself.' }, on: ['meet:fuyin', 'meet:zhiFuyin', 'meet:fanyin'], url: `${WS}${WUXING}` }),

  // ------------------------------------------------ Western astrology: how the year is counted, in four books
  { ...pt({ id: 'as.count', chapter: { zh: '卷二第二十七章', en: 'book II, chapter 27' }, quote: 'ab horoscopo semper sumit exordium, et primus annus erit, in quo est horoscopus constitutus, secundus in secundo signo, tertius in tertio, et sic ceteri per ordinem.', plain: { zh: '总是从上升点起算：第一年在上升所在的星座，第二年在第二个星座，第三年在第三个，其余依次类推。', en: 'It always begins from the Ascendant: the first year is the sign in which the Ascendant stands, the second is in the second sign, the third in the third, and so on in order.' }, on: ['count:0'], note: COUNT }), in: 'la', book: 'firmicus', url: 'https://archive.org/details/matheseoslibrivi01firmuoft/page/76/mode/1up' },
  { ...pt({ id: 'as.twelves', chapter: { zh: '卷四第十一章', en: 'book IV, chapter 11' }, quote: 'τὰ καταγόμενα ἔτη τῆς γενέσεως σκοπήσαντες ἐκκρούομεν ὁσάκις δυνάμεθα δωδεκάδας', plain: { zh: '先看已经过了多少年，再把十二一轮一轮地减去，能减几轮就减几轮。', en: 'Having looked at how many years have been reached, we cast out twelves as many times as we can.' }, on: ['count:1'], note: { zh: '瓦伦斯从好几个起点分别计数；紫析只从上升星座算起，每过一次生日走一宫，十二年一轮。', en: 'Valens counts from several starting points. ZiXi counts from the rising sign only, one house at each birthday, twelve years to a round.' } }), in: 'el', book: 'valens', url: 'https://commons.wikimedia.org/w/index.php?title=File:Vettii_Valentis_Anthologiarum_libri.pdf&page=193' },
  { ...pt({ id: 'as.east', chapter: { zh: '卷七 · 西天聿斯经', en: 'book 7, the “Yusi Scripture of the Western Heaven”' }, quote: '行年初起从东起，还将一岁一宫移', plain: { zh: '行年从东方（上升之处）起算，也是一岁移一宫。', en: 'The running year first starts from the east, where signs rise, and moves one house for each year of age.' }, on: ['count:2'], note: { zh: '原页没有标点，逗号是紫析加的。紫析同样从上升星座算起，每过一次生日走一宫。', en: 'The page has no punctuation; the comma is ZiXi’s. ZiXi too counts from the rising sign, one house at each birthday.' } }), in: 'zh', book: 'xingxue', url: `${WS}%E6%98%9F%E5%AD%B8%E5%A4%A7%E6%88%90_(%E5%9B%9B%E5%BA%AB%E5%85%A8%E6%9B%B8%E6%9C%AC)/%E5%8D%B707` },
  { ...pt({ id: 'as.round', chapter: { zh: '卷三第一百六十六章', en: 'book III, chapter CLXVI' }, quote: 'untill all the twelve Signes are ended, and then you must begin againe, for every twelft yeer the annuall Profections are the same', plain: { zh: '十二个星座都走完，就重新开始；每隔十二年，小限回到同一处。', en: 'Go on until all twelve signs are done, and then begin again: every twelfth year the annual profections are the same.' }, on: ['count:first'] }), book: 'lilly', url: LILLY(749) },
  { ...pt({ id: 'as.birthday', chapter: { zh: '卷三第一百六十六章', en: 'book III, chapter CLXVI' }, quote: 'you must begin the yeer of Profection, at what time the ☉ returnes to the degree and minute he was in at the Radix', plain: { zh: '小限的一年，要从太阳回到出生时的那一度那一分开始算。', en: 'Begin the year of the profection when the Sun comes back to the degree and minute it had at birth.' }, on: ['birthday:sun'], note: { zh: '紫析按生日当天换宫，与这一刻相差不过一天左右。', en: 'ZiXi changes the house on the birthday itself, which is within a day or so of that moment.' } }), book: 'lilly', url: LILLY(749) },
  { ...pt({ id: 'as.transit', chapter: { zh: '卷三第一百七十四章', en: 'book III, chapter CLXXIIII' }, quote: 'you must also observe when they behold any of those cusps, or the degrees wherein the Planets were,', plain: { zh: '还要留意：行运的行星什么时候照到出生时各宫的起点，或各行星当时所在的度数。', en: 'Watch also for when the moving planets look towards the house cusps of the birth chart, or the degrees at which its planets stood.' }, on: ['pass:jupiter:aspect', 'pass:saturn:aspect'], note: { zh: '紫析只看行星所在的度数，以及上升与天顶。', en: 'ZiXi looks at the planets’ degrees, the Ascendant and the Midheaven only.' } }), book: 'lilly', url: LILLY(774) },

  // ------------------------------------------------ and on reading by more than one book
  { ...pt({ id: 'all.method', chapter: { zh: '卷四 · 郑希诚观星要诀', en: 'book 4, Zheng Xicheng on reading the stars' }, quote: '观命者不可执一经，泥一途，当权通变化', plain: { zh: '看命的人不可固守一部书、拘泥一条路，要懂得权衡变通。', en: 'Whoever reads a chart must not cling to one book or keep to one road, but weigh things and adapt.' }, on: ['method'], note: { zh: '原页没有标点，逗号是紫析加的。', en: 'The page has no punctuation; the commas are ZiXi’s.' } }), in: 'zh', book: 'suyuan', url: `${WS}%E6%98%9F%E5%91%BD%E6%BA%AF%E6%BA%90_(%E5%9B%9B%E5%BA%AB%E5%85%A8%E6%9B%B8%E6%9C%AC)/%E5%8D%B74` },

  // ------------------------------------------------ Western astrology: the lord of the year, and the slow planets
  pt({ id: 'as.sun', chapter: MIND, quote: 'The Sun likewise co-operates, when conciliated with the lord of the mental temperament; contributing, if he be in a glorious position, to increase probity, industry, honour, and all laudable qualities;', plain: { zh: '太阳若在得力的位置，能增长正直、勤勉、荣誉和一切值得称许的品质。', en: 'Well placed, the Sun adds to honesty, hard work, honour and everything else that deserves praise.' }, on: ['lord:sun'] }),
  pt({ id: 'as.moon', chapter: { zh: '卷一第二章', en: 'book I, chapter II' }, quote: 'The Moon, being of all the heavenly bodies the nearest to the Earth, also dispenses much influence; and things animate and inanimate sympathize and vary with her.', plain: { zh: '月亮离地最近，影响也多；有生命和没有生命的东西，都随着她变化。', en: 'The Moon is nearest to us of all, and what lives and what does not both change along with her.' }, on: ['lord:moon'] }),
  pt({ id: 'as.mercury', chapter: MIND, quote: 'Mercury, alone, having dominion of the mind, and being in a glorious position, renders it prudent, clever, sensible, capable of great learning, inventive, expert, logical, studious of nature,', plain: { zh: '（水星得力时）使心思谨慎、聪明、通情达理，能学很多东西，有巧思，熟练，讲条理，爱研究自然。', en: 'Well placed, Mercury makes the mind careful, quick and reasonable, able to learn much, inventive, skilled and orderly.' }, on: ['lord:mercury'] }),
  pt({ id: 'as.venus', chapter: { zh: '卷二第九章', en: 'book II, chapter IX' }, quote: 'Venus, alone in domination, generally produces the same effects as Jupiter, yet with greater suavity and more agreeably.', plain: { zh: '金星的作用大体与木星相同，只是更温婉，更讨人喜欢。', en: 'Venus works much as Jupiter does, only more gently and more pleasantly.' }, on: ['lord:venus'] }),
  pt({ id: 'as.mars', chapter: { zh: '卷一第四章', en: 'book I, chapter IV' }, quote: 'Mars chiefly causes dryness, and is also strongly heating, by means of his own fiery nature, which is indicated by his colour', plain: { zh: '火星主要使万物干燥，也使之发热，因为它本性如火，从颜色就看得出来。', en: 'Mars mostly dries, and heats strongly too, from a fiery nature that shows in his colour.' }, on: ['lord:mars'] }),
  pt({ id: 'as.jupiter', chapter: MIND, quote: 'When Jupiter alone has dominion of the mind, and is gloriously situated, he renders it generous, gracious, pious, reverent, joyous, courteous,', plain: { zh: '（木星得力时）使心地慷慨、和善、虔敬、快乐、有礼。', en: 'Well placed, Jupiter makes the mind generous, kind, reverent, glad and courteous.' }, on: ['lord:jupiter'] }),
  pt({ id: 'as.saturn', chapter: MIND, quote: 'strong and profound in opinion, austere, singular in their modes of thinking, laborious,', plain: { zh: '见解坚定而深，严肃，想法独特，肯下苦功。', en: 'Firm and deep in their views, strict, unusual in how they think, and hard-working.' }, on: ['lord:saturn'] }),
  pt({ id: 'as.ingress', chapter: { zh: '卷四第十章', en: 'book IV, chapter X' }, quote: 'the ingresses made by Saturn, on places of general periods, require special observation; those made by Jupiter, on places of annual periods;', plain: { zh: '土星走到主管长期的位置，要特别留意；木星则看它走到主管一年的位置。', en: 'Watch Saturn where it reaches a place that rules a long stretch of life, and Jupiter where it reaches one that rules a single year.' }, on: ['pass:jupiter', 'pass:saturn'] }),
  pt({ id: 'as.soft', chapter: { zh: '卷一第十六章', en: 'book I, chapter XVI' }, quote: 'the trine and the sextile are each called harmonious, because they are constituted between signs of the same kind;', plain: { zh: '三合与六合都叫和谐，因为成角的两个星座是同一类。', en: 'The trine and the sextile are called harmonious because they join signs of one kind.' }, on: ['aspect:trine', 'aspect:sextile'] }),
  pt({ id: 'as.hard', chapter: { zh: '卷一第十六章', en: 'book I, chapter XVI' }, quote: 'The opposition and quartile are considered to be discordant, because they are configurations made between signs not of the same kind,', plain: { zh: '对分与四分被看作不和谐，因为成角的两个星座不是同一类。', en: 'The opposition and the square were held to be discordant because they join signs of different kinds.' }, on: ['aspect:opposition', 'aspect:square'] }),
  pt({ id: 'as.limit', chapter: { zh: '卷一第三章', en: 'book I, chapter III' }, quote: 'it must not be imagined that all things happen to mankind, as though every individual circumstance were ordained by divine decree and some indissoluble supernal cause;', plain: { zh: '不可以为人间的每一件事，都是由天命注定、由解不开的天上缘由决定的。', en: 'Do not imagine that everything happens to people as if each detail had been decreed in heaven and could not be undone.' }, on: ['limit:astro'] }),
];
const BY_ID = new Map(PASSAGES.map((p) => [p.id, p]));
const BY_KEY = new Map(PASSAGES.flatMap((p) => p.on.map((k) => [k, p] as const)));
/** A passage by its id; undefined for one that was taken out since, which a saved text then no longer shows. */
export const passageOf = (id: string): Passage | undefined => BY_ID.get(id);

// ---------------------------------------------------------------- which of them answer to a chart

const local = (id: string): string => id.split(':').pop()!;
/** What a fact of a chart can be looked up by. */
export function keysOf(f: NewYearFact): string[] {
  const id = local(f.id);
  const v = f.fields;
  if (id.endsWith('.stars') && id.startsWith('zw.')) return String(v.stars).split(',').filter(Boolean).map((s) => (s === 'lianzhenMaj' ? (v.palace === 'soulPalace' || v.palace === 'careerPalace' ? '' : `star:${s}:elsewhere`) : `star:${s}`)).filter(Boolean);
  if (id.startsWith('zw.hua.')) return v.palace === 'unknown' ? [] : [`hua:${v.transformation}`];
  if (id === 'zw.year') return ['zw:year'];
  if (id === 'bz.year') return [`god:${v.tenGod}`, `stem:${String(v.yearly)[0]}`, `pillar:${v.yearly}`];
  if (id.startsWith('bz.month.')) return [`god:${v.tenGod}`, 'bz:month'];
  if (id === 'bz.decade.after') return ['bz:turn', `god:${v.tenGod}`];
  if (id.startsWith('bz.decade')) return ['bz:decade', 'boat:bazi', `god:${v.tenGod}`];
  if (id.startsWith('bz.meet.')) return [`meet:${v.relation}:${v.pillar}`, `meet:${v.relation}`];
  if (id === 'bz.days') return [v.stems, v.branches].filter(Boolean).map((r) => `meet:${r}`);
  if (id === 'as.before' || id === 'as.after') return [`lord:${v.lord}`, Number(v.house) === 1 ? 'count:first' : `count:${Number(v.house) % 3}`, ...(id === 'as.after' && f.from && !f.from.endsWith('-01-01') ? ['birthday:sun'] : [])];
  if (id.startsWith('as.pass.')) return [...(v.aspect === 'conjunction' ? [] : [`pass:${v.transit}:aspect`]), `pass:${v.transit}`];
  if (/^as\.\d$/.test(id)) return [`aspect:${v.aspect}`];
  return [];
}

/**
 * Some lines hold only where something stands as the book asks: "in its temple", "if he be in a glorious position", "kept in
 * hand". Whether this chart meets that is worked out here from the structure behind the fact (structure.ts), and printed
 * beside the line. Undefined: the chart does not say, as with a birth time that leaves it open.
 */
export interface Condition { asks: Bi; met(f: NewYearFact): boolean | undefined }
const lit = (star: string, ...levels: string[]) => (f: NewYearFact): boolean | undefined => {
  const at = String(f.fields.stars ?? '').split(',').indexOf(star);
  const bright = String(f.fields.bright ?? '').split(',')[at];
  return bright ? levels.includes(bright) : undefined;
};
const dignified = (f: NewYearFact): boolean | undefined => (f.fields.lordDignity === undefined ? undefined : f.fields.lordDignity === 'domicile' || f.fields.lordDignity === 'exaltation');
const WELL_PLACED = (planet: Bi): Condition => ({ asks: { zh: `这句话说的是得力的${planet.zh}（入庙或旺）`, en: `The line speaks of ${planet.en} well placed (in its own sign or exalted)` }, met: dignified });
export const CONDITION: Partial<Record<string, Condition>> = {
  'zw.tanlangMaj': { asks: { zh: '这句话说的是入庙、得乐的贪狼', en: 'The line speaks of Tan Lang in the palaces where it is at its best' }, met: lit('tanlangMaj', 'miao', 'wang') },
  'zw.jumenMaj': { asks: { zh: '后半句说的是在庙的巨门', en: 'Its second half speaks of Ju Men at its brightest' }, met: lit('jumenMaj', 'miao') },
  'bz.qiSha': { asks: { zh: '“有制伏”说的是盘里有食神接得住它', en: '“Kept in hand” means that an Eating God in the chart can take it on' }, met: (f) => (f.fields.held === undefined ? undefined : f.fields.held === 'yes') },
  'as.sun': WELL_PLACED({ zh: '太阳', en: 'the Sun' }), 'as.mercury': WELL_PLACED({ zh: '水星', en: 'Mercury' }), 'as.jupiter': WELL_PLACED({ zh: '木星', en: 'Jupiter' }),
  'as.saturn': { ...WELL_PLACED({ zh: '土星', en: 'Saturn' }), asks: { zh: '原书这一段说的是得力的土星（入庙或旺）', en: 'In the book this passage speaks of Saturn well placed (in its own sign or exalted)' } },
};

/** A passage chosen for a text: where it goes, the facts it answers to, and in a group whose they are. */
export interface Chosen { key: string; passage: string; refs: string[]; who?: MemberKey[]; /** whether this chart meets the condition the line itself sets; absent where it sets none, or the chart leaves it open */ met?: boolean }
/** And with what was written beside it. */
export interface OldBook extends Chosen { /** what applies this year */ year: string; /** what it could mean for the reader */ you: string }

const only = (minor: boolean) => (p: Passage | undefined): p is Passage => !!p && !(minor && p.adult);
/** The passage a fact answers to, by the kind of key asked for. */
function found(f: NewYearFact | undefined, kind: string, minor: boolean): { p: Passage; refs: string[]; met?: boolean } | null {
  for (const k of f ? keysOf(f) : []) {
    if (!k.startsWith(`${kind}:`)) continue;
    const p = BY_KEY.get(k);
    if (!only(minor)(p)) continue;
    const met = CONDITION[p.id]?.met(f!);
    return { p, refs: [f!.id], ...(met === undefined ? {} : { met }) };
  }
  return null;
}
type Found = ReturnType<typeof found>;
const numbered = (all: Found[]): Chosen[] => {
  const out: Chosen[] = [];
  for (const x of all) if (x && !out.some((o) => o.passage === x.p.id)) out.push({ key: `q${out.length + 1}`, passage: x.p.id, refs: x.refs, ...(x.met === undefined ? {} : { met: x.met }) });
  return out;
};
const days = (f: NewYearFact): number => (f.from && f.to ? Date.parse(f.to) - Date.parse(f.from) : 0);

/**
 * The passages a person's year calls for, in the order they are read: the year itself, what it is to them, how it meets
 * their own pillars or their ten years, the star it runs through, a transformation in the part of life they asked about,
 * how Western astrology counts their year and which planet rules it, and last what the books say of their own limits.
 */
export function classicsFor(facts: NewYearFacts, focus: AreaId): Chosen[] {
  const minor = !!facts.minor;
  const get = (id: string): NewYearFact | undefined => facts.facts.find((f) => local(f.id) === id);
  const all = (start: string): NewYearFact[] => facts.facts.filter((f) => local(f.id).startsWith(start));
  const first = (list: NewYearFact[], kind: string): Found => list.reduce<Found>((hit, f) => hit ?? found(f, kind, minor), null);
  const year = get('bz.year');
  const decade = found(get('bz.decade'), 'bz', minor);
  const turned = all('zw.hua.').sort((a, b) => Number(b.areas.includes(focus)) - Number(a.areas.includes(focus)) || Number(local(b.id) === 'zw.hua.ji') - Number(local(a.id) === 'zw.hua.ji'));
  const lord = [get('as.before'), get('as.after')].filter((f): f is NewYearFact => !!f).sort((a, b) => days(b) - days(a));
  return numbered([
    found(year, 'stem', minor),
    found(year, 'god', minor),
    found(get('bz.decade.after'), 'bz', minor) ?? first(all('bz.meet.'), 'meet') ?? (decade && year ? { p: decade.p, refs: [...decade.refs, year.id] } : null),
    found(get('zw.year.stars'), 'star', minor) ?? found(get('zw.year'), 'zw', minor),
    first(turned, 'hua'),
    first(lord, 'count'),
    first(lord, 'lord'),
    limit(facts.facts),
  ]);
}
const limit = (facts: NewYearFact[]): Found => {
  const f = facts.find((x) => local(x.id) === 'zw.year') ?? facts.find((x) => local(x.id) === 'bz.decade') ?? facts.find((x) => x.system === 'astro');
  return f ? { p: BY_KEY.get(`limit:${f.system}`)!, refs: [f.id] } : null;
};

/** For an in-depth reading: three at most, on the month or the part of life that was asked about. */
export function classicsForReading(facts: NewYearFacts, ask: Pick<ReadingAsk, 'kind' | 'area' | 'month'>): Chosen[] {
  const minor = !!facts.minor;
  if (ask.kind === 'month' && ask.month) {
    const inside = facts.facts.filter((f) => f.months?.includes(ask.month!));
    const month = inside.find((f) => local(f.id) === `bz.month.${ask.month}`);
    const birthday = inside.find((f) => local(f.id) === 'as.after' && Number(f.from?.slice(5, 7)) === ask.month);
    return numbered([found(month, 'god', minor), found(birthday, 'birthday', minor) ?? inside.filter((f) => local(f.id).startsWith('as.pass.')).reduce<Found>((hit, f) => hit ?? found(f, 'pass', minor), null) ?? found(month, 'bz', minor)]);
  }
  const { area } = ask;
  if (!area) return classicsFor(facts, 'career').slice(1, 3);
  // what speaks of this part of life before what speaks of all of them, and each tradition once
  const hits = facts.facts
    .filter((f) => f.areas.includes(area) && !/\.month\.|\.meet\.|^zw\.decade|^bz\.decade/.test(local(f.id)))
    .flatMap((f) => { const x = ['hua', 'star', 'god', 'lord'].reduce<Found>((hit, k) => hit ?? found(f, k, minor), null); return x ? [{ ...x, wide: f.areas.length, system: f.system }] : []; })
    .sort((a, b) => a.wide - b.wide);
  const boat = facts.facts.find((f) => local(f.id) === 'bz.decade' && (f.speaks ?? f.areas).includes(area));
  return numbered([...hits.filter((h, i) => hits.findIndex((x) => x.system === h.system) === i).slice(0, 2), found(boat, 'boat', minor)]);
}

/** Passages beside the chosen ones that this chart also answers to: for the model to know of, not for the page to print. */
export function classicsNear(facts: NewYearFact[], chosen: Chosen[], minor: boolean, most: number): Passage[] {
  const out: Passage[] = [];
  for (const f of facts) for (const k of keysOf(f)) {
    const p = BY_KEY.get(k);
    if (only(minor)(p) && !chosen.some((c) => c.passage === p.id) && !out.includes(p)) out.push(p);
  }
  return out.slice(0, most);
}

/** For several people: one for the year they share, one for each of them, and one for a pair where the two charts meet. */
export function classicsForGroup(g: GroupFacts): Chosen[] {
  const out: Chosen[] = [];
  const first = g.members[0];
  const shared = first && found(first.facts.facts.find((f) => local(f.id) === 'bz.year'), 'pillar', false);
  if (shared) out.push({ key: 'all', passage: shared.p.id, refs: shared.refs });
  for (const m of g.members) {
    const get = (id: string): NewYearFact | undefined => m.facts.facts.find((f) => local(f.id) === id);
    const hit = found(get('bz.year'), 'god', m.minor) ?? found(get('zw.year.stars'), 'star', m.minor) ?? found(get('as.after'), 'lord', m.minor);
    const same = hit && out.find((o) => o.who && o.passage === hit.p.id);
    // two people share a line, and its condition only where both charts answer it alike
    if (same) { if (same.met !== hit!.met) delete same.met; same.who!.push(m.key); same.refs.push(...hit!.refs); } else if (hit) out.push({ key: m.key, passage: hit.p.id, refs: hit.refs, who: [m.key], ...(hit.met === undefined ? {} : { met: hit.met }) });
  }
  for (const p of g.pairs) {
    const hit = p.facts.reduce<Found>((h, f) => h ?? found(f, 'meet', false), null) ?? p.facts.reduce<Found>((h, f) => h ?? found(f, 'aspect', false), null);
    if (hit) out.push({ key: p.id, passage: hit.p.id, refs: hit.refs, who: [...p.between] });
  }
  // and last, for people read by three traditions at once, what an old book says of keeping to only one
  const method = BY_KEY.get('method');
  if (method && shared) out.push({ key: 'end', passage: method.id, refs: shared.refs });
  return out;
}

// ---------------------------------------------------------------- what the model is told, and what is accepted

/** The condition a line sets and whether the chart meets it, as the model is told it. */
const conditionSaid = (c: Chosen, lang: ReportLang): string => {
  const asks = c.met === undefined ? undefined : CONDITION[c.passage]?.asks[lang];
  return asks === undefined ? '' : lang === 'zh' ? ` (条件:${asks}。这张盘${c.met ? '符合' : '不符合:只能写成对照,不得当作说中了'})` : ` (Condition: ${asks}. This chart ${c.met ? 'meets it' : 'does not meet it: use the line as a contrast, never as if it applied'}.)`;
};
/** The passages as the model reads them. */
export function describeClassics(chosen: Chosen[], lang: ReportLang): string {
  const zh = lang === 'zh';
  return [
    zh ? '## 古籍选段(已与原书核对,由页面原样印出,不由你来写)' : '## Passages from the old books (checked against the originals and printed by the page; they are not yours to write)',
    ...chosen.map((c) => {
      const p = passageOf(c.passage)!;
      const book = BOOKS[p.book];
      return `${c.key}${c.who ? ` (${c.who.map((k) => `{${k}}`).join(', ')})` : ''} · ${book.title[lang]}, ${p.chapter[lang]}: ${zh && p.in === 'zh' ? `“${p.quote}” 大意:${p.plain.zh}` : p.plain[lang]}${conditionSaid(c, lang)} ${zh ? '对应依据' : 'Answers to'}: [${c.refs.join('] [')}]`;
    }),
  ].join('\n');
}
export const CLASSICS_SHAPE = `  "classics": [{ "key": string, "year": string, "you": string }],\n`;
export const CLASSICS_RULE: Bi = {
  zh: '古籍只有页面能引。你在任何地方都不得引用古籍原文,不得写"古人云""古诀说"之类的引语,也不得提到依据中没有列出的书名或作者。',
  en: 'Only the page quotes the old books. Nowhere in your text may you quote one, write "as the ancients said" with words of your own after it, or name a book or an author that is not listed in the evidence.',
};
export const classicsWish = (chosen: Chosen[], lang: ReportLang, group = false): string => (lang === 'zh'
  ? `- classics:依次写 ${chosen.map((c) => c.key).join('、')}。古籍原文和大意由页面印在上方,你不要重复,只写下面两层。year:照 refs 所列的依据,说明今年盘上是什么让这句话用得上,从哪天到哪天。you:${group ? '联系补充里说的情况,说明这句话可以让他们一起留意什么' : '联系读者自己说的情况,说明这句话可以帮他看清什么;读者没有说的,写成有条件的例子或问句'}。古人的许诺和恐吓都不照搬:只取可以用来想事情的那一点,说清楚这是传统的看法,不是会发生的事。每层写到把话说完整为止。`
  : `- classics: ${chosen.map((c) => c.key).join(', ')}, in that order. The page prints the old text and its meaning above yours, so do not repeat them; write only the two layers below it. year: from the evidence it answers to, what in the chart makes this passage fit this year, and from which day to which. you: ${group ? 'from what the added note says, what it could help these people notice together' : 'from what the reader told you, what it could help them see; what they did not tell you becomes a conditional example or a question'}. Carry over neither the promises nor the threats of an old book: take only the one thing worth thinking about, and say that it is a traditional view, not something that will happen. Write each layer out in full.`);

const NO_LAYER: Bi = { zh: '这里还没有写', en: 'this is not written yet' };
/** What the model wrote beside each passage that was chosen. One that it left out is asked for again, and is no reason to refuse the rest. */
export function readClassics(raw: unknown, chosen: Chosen[], lang: ReportLang, path = 'classics'): { books: OldBook[]; faults: Fault[] } {
  const all = rows(raw, 'key');
  const bare = (v: unknown): string => text(v).replace(/[{}\s]/g, '').toLowerCase();
  const said = all.some((x) => chosen.some((c) => bare(x.key) === c.key.toLowerCase()));
  const books = chosen.map((c, i): OldBook => {
    const row = said ? all.find((x) => bare(x.key) === c.key.toLowerCase()) : all[i];
    return { ...c, year: text(row?.year), you: text(row?.you) };
  });
  const faults = books.flatMap((b) => (['year', 'you'] as const).filter((k) => !b[k]).map((k): Fault => ({ path: `${path}.${b.key}.${k}`, sentence: '', why: NO_LAYER[lang], kind: 'missing' })));
  return { books, faults };
}
const PLAINLY: Bi = { zh: '放到你自己这一年里，这句话让你想起什么？', en: 'Held against your own year, what does this line bring to mind?' };
/** A layer that the model never wrote, for a text that is delivered all the same: the engine’s own facts, and a question. */
export const filledClassics = (books: OldBook[] | undefined, chosen: Chosen[], facts: NewYearFact[], lang: ReportLang): OldBook[] =>
  chosen.map((c) => {
    const b = books?.find((x) => x.key === c.key);
    const said = c.refs.flatMap((r) => facts.find((f) => f.id === r)?.said[lang] ?? []);
    return { ...c, year: b?.year || said.map((x) => `${x}${lang === 'zh' ? '。' : '.'}`).join(lang === 'zh' ? '' : ' '), you: b?.you || PLAINLY[lang] };
  });
export const classicFields = (books: OldBook[] | undefined, path = 'classics'): Field[] =>
  (books ?? []).flatMap((b) => (['year', 'you'] as const).filter((k) => b[k]).map((k) => ({ path: `${path}.${b.key}.${k}`, text: b[k], refs: b.refs })));
export function putClassic(books: OldBook[] | undefined, key: string | undefined, field: string | undefined, value: string): boolean {
  const b = books?.find((x) => x.key === key);
  if (!b || (field !== 'year' && field !== 'you')) return false;
  b[field] = value;
  return true;
}

/** Only what makes two copies of one text look different: spaces, marks of punctuation, capitals. */
export const bare = (t: string): string => t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const SAYS: Record<ReportLang, RegExp> = {
  zh: /古人|古语|古话|古书|古籍|古诀|口诀|歌诀|经文|经云|诗云|诗曰|书上说|有云|老话/,
  en: /\b(?:ancients?|old (?:book|text|verse|saying|line)s?|classic(?:al)? (?:text|book|work|line)s?|classics|the verse|proverb|as the saying goes)\b/i,
};
const QUOTED: Record<ReportLang, RegExp> = { zh: /[“「『"]([^”」』"]{4,})[”」』"]/g, en: /[“"]([^”"]{8,})[”"]/g };
let WORDS: string[] | undefined;
/**
 * The places where a text puts words in an old book's mouth (they are taken out), or names a book that was not chosen for
 * it. What stands in quotation marks beside such a name has to be in a passage that was, word for word; a thing the reader could say aloud
 * is in quotation marks too, and is let be.
 */
export function misquoted(fields: Field[], chosen: Chosen[], lang: ReportLang, context = ''): Fault[] {
  const cited = chosen.flatMap((c) => passageOf(c.passage) ?? []);
  const books = new Set(cited.map((p) => p.book));
  // the words of any passage in the library have been checked, whether or not it was the one chosen here
  const words = (WORDS ??= PASSAGES.flatMap((p) => [p.quote, p.plain.zh, p.plain.en].map(bare)));
  const own = bare(context);
  const zh = lang === 'zh';
  return fields.flatMap((field) => sentencesOf(field.text).flatMap((sentence): Fault[] => {
    const fault = (why: string, kind: FaultKind): Fault[] => [{ path: field.path, sentence: sentence.trim(), why, kind }];
    const named = (Object.keys(BOOKS) as BookId[]).filter((b) => BOOKS[b].named.test(sentence));
    const other = OTHERS.exec(sentence);
    const foreign = other && !named.length && !own.includes(bare(other[0])) ? other[0] : null;
    if (named.length || foreign || SAYS[lang].test(sentence)) {
      const invented = [...sentence.matchAll(QUOTED[lang])].map((m) => m[1]!).find((q) => !words.some((w) => w.includes(bare(q))) && !own.includes(bare(q)));
      if (invented) return fault(zh ? `古籍里没有核对到这句话：“${invented}”` : `no checked passage holds these words: “${invented}”`, 'never');
    }
    // named, and nothing put in its mouth: said to be unconfirmed, and left
    const stranger = named.find((b) => !books.has(b));
    if (stranger) return fault(zh ? `这份解读没有引用这本书：${BOOKS[stranger].title.zh}` : `this book was not cited for this reading: ${BOOKS[stranger].title.en}`, 'unsure');
    return foreign ? fault(zh ? `依据里没有这本书：${foreign}` : `a book the evidence does not hold: ${foreign}`, 'unsure') : [];
  }));
}

/** The same list with one person's own gone, and every pair they were in. */
export const classicsWithout = (books: OldBook[] | undefined, key: MemberKey): OldBook[] | undefined =>
  books?.flatMap((b) => {
    if (b.key.split('-').includes(key) && b.key.includes('-')) return [];
    const who = b.who?.filter((k) => k !== key);
    if (who && !who.length) return [];
    return [{ ...b, ...(who ? { who, key: b.key.includes('-') ? b.key : who[0]! } : {}), refs: b.refs.filter((r) => !r.startsWith(`${key}:`)) }];
  });
