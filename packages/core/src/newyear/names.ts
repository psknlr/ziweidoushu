/**
 * Names and themes for the New Year edition, in both languages.
 *
 * The chart boards speak Chinese only; a New Year report is written in the reader's language, so the few names it
 * needs are given here in English as well. The themes are the traditional associations of each tradition put as
 * something to think about, never as a prediction: none of them speaks of illness, returns, marriage dates or what
 * another person will do. They have not been reviewed by an expert, and the page says so where it shows them.
 */
import { ZH_CN, type BranchKey, type MutagenKey, type PalaceKey, type StarKey, type StemKey } from '../keys.js';
import { TEN_GOD_ZH, type TenGodKey } from '../bazi/tables.js';
import { HOUSE_ZH, POINT_ZH, SIGN_ZH, type AspectKey, type PlanetKey, type PointKey, type SignKey } from '../astro/tables.js';

export interface Bi {
  zh: string;
  en: string;
}

export const AREAS = ['career', 'finances', 'relationships', 'family', 'learning', 'routines'] as const;
export type AreaId = (typeof AREAS)[number];
export const AREA_NAME: Record<AreaId, Bi> = {
  career: { zh: '事业', en: 'Career' },
  finances: { zh: '财务', en: 'Finances' },
  relationships: { zh: '关系', en: 'Relationships' },
  family: { zh: '家人与朋友', en: 'Family and friends' },
  learning: { zh: '学习', en: 'Learning' },
  routines: { zh: '日常节奏', en: 'Daily routines' },
};
/**
 * The same part of life under the name that fits who reads it. It is called love, or health, only where the reader asked
 * for that section; with someone under eighteen, or among people who are not a couple, `relationships` is getting along.
 */
export type Called = Partial<Record<AreaId, Bi>>;
export const LOVE_NAME: Bi = { zh: '感情', en: 'Love' };
export const HEALTH_NAME: Bi = { zh: '健康', en: 'Health' };
export const ALONG_NAME: Bi = { zh: '与人相处', en: 'Getting along' };
export const areaName = (id: AreaId, called?: Called): Bi => called?.[id] ?? AREA_NAME[id];

const STEM_EN: Record<StemKey, string> = {
  jiaHeavenly: 'Jia', yiHeavenly: 'Yi', bingHeavenly: 'Bing', dingHeavenly: 'Ding', wuHeavenly: 'Wu',
  jiHeavenly: 'Ji', gengHeavenly: 'Geng', xinHeavenly: 'Xin', renHeavenly: 'Ren', guiHeavenly: 'Gui',
};
const BRANCH_EN: Record<BranchKey, string> = {
  ziEarthly: 'Zi', chouEarthly: 'Chou', yinEarthly: 'Yin', maoEarthly: 'Mao', chenEarthly: 'Chen', siEarthly: 'Si',
  wuEarthly: 'Wu', weiEarthly: 'Wei', shenEarthly: 'Shen', youEarthly: 'You', xuEarthly: 'Xu', haiEarthly: 'Hai',
};
export const stemName = (s: StemKey): Bi => ({ zh: ZH_CN[s] ?? s, en: STEM_EN[s] });
export const ganzhiName = (s: StemKey, b: BranchKey): Bi => ({ zh: `${ZH_CN[s]}${ZH_CN[b]}`, en: `${STEM_EN[s]}-${BRANCH_EN[b]}` });

/** The stars a year's Four Transformations can fall on, and the fourteen major stars. */
export const STAR_EN: Partial<Record<StarKey, string>> = {
  ziweiMaj: 'Zi Wei', tianjiMaj: 'Tian Ji', taiyangMaj: 'Tai Yang', wuquMaj: 'Wu Qu', tiantongMaj: 'Tian Tong', lianzhenMaj: 'Lian Zhen',
  tianfuMaj: 'Tian Fu', taiyinMaj: 'Tai Yin', tanlangMaj: 'Tan Lang', jumenMaj: 'Ju Men', tianxiangMaj: 'Tian Xiang', tianliangMaj: 'Tian Liang',
  qishaMaj: 'Qi Sha', pojunMaj: 'Po Jun', zuofuMin: 'Zuo Fu', youbiMin: 'You Bi', wenchangMin: 'Wen Chang', wenquMin: 'Wen Qu',
};
export const starName = (k: StarKey): Bi => ({ zh: ZH_CN[k] ?? k, en: STAR_EN[k] ?? ZH_CN[k] ?? k });

const PALACE_EN: Record<PalaceKey, string> = {
  soulPalace: 'Life', siblingsPalace: 'Siblings', spousePalace: 'Partner', childrenPalace: 'Children', wealthPalace: 'Wealth', healthPalace: 'Health',
  surfacePalace: 'Travel', friendsPalace: 'Friends', careerPalace: 'Career', propertyPalace: 'Home', spiritPalace: 'Inner Life', parentsPalace: 'Parents',
};
export const palaceName = (p: PalaceKey): Bi => {
  const zh = ZH_CN[p] ?? p;
  return { zh: zh.endsWith('宫') ? zh : `${zh}宫`, en: `${PALACE_EN[p]} Palace` };
};
/** Which parts of a report a palace speaks to. The health palace is read as daily rhythm only, never as health. */
export const PALACE_AREAS: Record<PalaceKey, AreaId[]> = {
  soulPalace: ['career', 'learning', 'routines'], siblingsPalace: ['family'], spousePalace: ['relationships'], childrenPalace: ['family'],
  wealthPalace: ['finances'], healthPalace: ['routines'], surfacePalace: ['routines', 'career'], friendsPalace: ['family', 'career'],
  careerPalace: ['career'], propertyPalace: ['finances', 'family'], spiritPalace: ['learning', 'routines'], parentsPalace: ['family'],
};
export const AREA_PALACE: Record<AreaId, PalaceKey> = {
  career: 'careerPalace', finances: 'wealthPalace', relationships: 'spousePalace', family: 'friendsPalace', learning: 'spiritPalace', routines: 'surfacePalace',
};

export const HUA_NAME: Record<MutagenKey, Bi> = {
  sihuaLu: { zh: '化禄', en: 'Hua Lu' }, sihuaQuan: { zh: '化权', en: 'Hua Quan' }, sihuaKe: { zh: '化科', en: 'Hua Ke' }, sihuaJi: { zh: '化忌', en: 'Hua Ji' },
};
export const HUA_THEME: Record<MutagenKey, Bi> = {
  sihuaLu: { zh: '传统上联系到“顺手、有来有往”：想一想这里已经有什么资源可以先用起来', en: 'Traditionally linked with ease and give and take: ask which resources are already here to be used' },
  sihuaQuan: { zh: '传统上联系到“主导与承担”：想一想哪些决定该由自己来做，哪些可以交出去', en: 'Traditionally linked with taking charge: ask which decisions are yours and which can be handed over' },
  sihuaKe: { zh: '传统上联系到“名声与援手”：想一想谁能给出有用的意见，成果怎样让人看见', en: 'Traditionally linked with recognition and helpful advice: ask whose view would help and how the work can be seen' },
  sihuaJi: { zh: '传统上联系到“牵挂与卡住的地方”：想一想哪里容易误会，话要说得更清楚', en: 'Traditionally linked with snags and what stays on your mind: ask where misunderstandings start and what needs saying more clearly' },
};

const STAR_THEME: Partial<Record<StarKey, Bi>> = {
  ziweiMaj: { zh: '统筹与分寸', en: 'coordination and restraint' }, tianjiMaj: { zh: '谋划与应变', en: 'planning and changing course' }, taiyangMaj: { zh: '付出与照应他人', en: 'giving and looking out for others' },
  wuquMaj: { zh: '执行与账目', en: 'follow-through and accounts' }, tiantongMaj: { zh: '放松与知足', en: 'ease and contentment' }, lianzhenMaj: { zh: '界限与原则', en: 'boundaries and principles' },
  tianfuMaj: { zh: '积累与守成', en: 'saving and keeping' }, taiyinMaj: { zh: '细致与慢功', en: 'care and slow work' }, tanlangMaj: { zh: '兴趣与选择', en: 'interests and choices' },
  jumenMaj: { zh: '言语与说清楚', en: 'words and being clear' }, tianxiangMaj: { zh: '协调与信用', en: 'mediation and keeping promises' }, tianliangMaj: { zh: '照护与经验', en: 'mentoring and experience' },
  qishaMaj: { zh: '决断与独当一面', en: 'decisiveness and working alone' }, pojunMaj: { zh: '更新与重来', en: 'renewal and starting over' }, zuofuMin: { zh: '帮手', en: 'helpers' }, youbiMin: { zh: '合作', en: 'collaboration' },
  wenchangMin: { zh: '文书与条理', en: 'documents and order' }, wenquMin: { zh: '表达与才艺', en: 'expression and craft' },
};
export const starTheme = (k: StarKey): Bi => STAR_THEME[k] ?? { zh: '此星的传统含义未收录', en: 'its traditional meaning is not in this edition' };

export const TEN_GOD_NAME: Record<TenGodKey, Bi> = {
  biJian: { zh: TEN_GOD_ZH.biJian, en: 'Friend' }, jieCai: { zh: TEN_GOD_ZH.jieCai, en: 'Rob Wealth' }, shiShen: { zh: TEN_GOD_ZH.shiShen, en: 'Eating God' },
  shangGuan: { zh: TEN_GOD_ZH.shangGuan, en: 'Hurting Officer' }, pianCai: { zh: TEN_GOD_ZH.pianCai, en: 'Indirect Wealth' }, zhengCai: { zh: TEN_GOD_ZH.zhengCai, en: 'Direct Wealth' },
  qiSha: { zh: TEN_GOD_ZH.qiSha, en: 'Seven Killings' }, zhengGuan: { zh: TEN_GOD_ZH.zhengGuan, en: 'Direct Officer' }, pianYin: { zh: TEN_GOD_ZH.pianYin, en: 'Indirect Resource' },
  zhengYin: { zh: TEN_GOD_ZH.zhengYin, en: 'Direct Resource' },
};
export const TEN_GOD_THEME: Record<TenGodKey, Bi> = {
  biJian: { zh: '同伴与并肩：谁和你站在同一处', en: 'peers and standing side by side: who shares the load' },
  jieCai: { zh: '分享与分担：资源怎样分才公平', en: 'sharing and splitting: what a fair division looks like' },
  shiShen: { zh: '表达与教人：把会的东西讲给别人', en: 'expression and teaching: explaining what you already do well' },
  shangGuan: { zh: '质疑与改进：哪个做法该换一换', en: 'questioning and improving: which habit is due for a change' },
  pianCai: { zh: '机会与人情往来：答应之前先看清日程', en: 'openings and favours: look at the calendar before saying yes' },
  zhengCai: { zh: '踏实经营：时间与付出对得上吗', en: 'steady work: whether the hours match what was promised' },
  qiSha: { zh: '压力与紧迫：急事从哪里来', en: 'pressure and urgency: where the urgent things come from' },
  zhengGuan: { zh: '职责与规则：怎样算做得好', en: 'duty and rules: how good work is judged' },
  pianYin: { zh: '另一种学法：换个角度再看', en: 'learning another way: looking from a different side' },
  zhengYin: { zh: '请教与积累：向走过的人问一问', en: 'asking and absorbing: talking to someone who has been there' },
};

const SIGN_EN: Record<SignKey, string> = {
  aries: 'Aries', taurus: 'Taurus', gemini: 'Gemini', cancer: 'Cancer', leo: 'Leo', virgo: 'Virgo', libra: 'Libra', scorpio: 'Scorpio',
  sagittarius: 'Sagittarius', capricorn: 'Capricorn', aquarius: 'Aquarius', pisces: 'Pisces',
};
export const signName = (s: SignKey): Bi => ({ zh: SIGN_ZH[s], en: SIGN_EN[s] });
/** Venus by sign, as a question about how closeness is shown. */
export const VENUS_THEME: Record<SignKey, Bi> = {
  aries: { zh: '喜欢直接开口：想一想哪句话可以先说', en: 'being direct: ask which sentence could go first' },
  taurus: { zh: '看重安稳与踏实的陪伴：想一想什么让你安心', en: 'calm and steady company: ask what puts you at ease' },
  gemini: { zh: '看重说话与好奇：想一想最近有没有真的聊过', en: 'talk and curiosity: ask when you last really talked' },
  cancer: { zh: '看重照应：想一想你希望怎样被照顾', en: 'looking after each other: ask how you like to be cared for' },
  leo: { zh: '看重被看见：想一想哪句欣赏的话还没说出口', en: 'being seen: ask which kind word has not been said yet' },
  virgo: { zh: '把心意放在小事里：想一想哪件小事其实是在表达', en: 'care shown in small things: ask which small thing is really a way of saying it' },
  libra: { zh: '看重有来有往：想一想你们怎样做决定', en: 'give and take: ask how decisions are made between you' },
  scorpio: { zh: '看重坦诚与信任：想一想哪些事要慢慢说', en: 'honesty and trust: ask what needs time to be said' },
  sagittarius: { zh: '看重空间与一起见识：想一想哪里需要自由', en: 'room and seeing things together: ask where you need freedom' },
  capricorn: { zh: '看重说到做到：想一想哪个约定最要紧', en: 'keeping one’s word: ask which promise matters most' },
  aquarius: { zh: '看重各自的样子：想一想什么不必一样', en: 'being oneself: ask what need not be the same' },
  pisces: { zh: '看重体贴与想象：想一想哪里要把话说明白', en: 'tenderness and imagination: ask what should be said plainly' },
};
const POINT_EN: Record<PointKey, string> = {
  sun: 'Sun', moon: 'Moon', mercury: 'Mercury', venus: 'Venus', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus', neptune: 'Neptune', pluto: 'Pluto',
  ascendant: 'Ascendant', midheaven: 'Midheaven', northNode: 'North Node',
};
export const pointName = (p: PointKey | PlanetKey): Bi => ({ zh: POINT_ZH[p], en: POINT_EN[p] });
export const ASPECT_EN: Record<AspectKey, string> = { conjunction: 'conjunct', opposition: 'opposite', trine: 'trine', square: 'square', sextile: 'sextile' };

const HOUSE_EN: Record<number, string> = {
  1: 'self and how you begin', 2: 'money and what you value', 3: 'talking, siblings and short trips', 4: 'home and roots', 5: 'making things and play', 6: 'daily work and routines',
  7: 'partners and agreements', 8: 'shared resources', 9: 'learning, travel and beliefs', 10: 'career and standing', 11: 'friends and hopes', 12: 'rest and stepping back',
};
/** The page's own words for a house: the sixth is daily work here, never health. */
const HOUSE_OVERRIDE: Record<number, string> = { 1: '自我与开始', 6: '日常工作与作息', 12: '休息与退一步' };
export const houseTheme = (h: number): Bi => ({ zh: HOUSE_OVERRIDE[h] ?? HOUSE_ZH[h] ?? '', en: HOUSE_EN[h] ?? '' });
/** The fifth house is making and play wherever a reader of any age may see it. */
export const houseSaid = (h: number): Bi => (h === 5 ? { ...houseTheme(5), zh: '创作与玩乐' } : houseTheme(h));
export const HOUSE_AREAS: Record<number, AreaId[]> = {
  1: ['routines', 'learning'], 2: ['finances'], 3: ['learning', 'family'], 4: ['family'], 5: ['learning', 'relationships'], 6: ['routines', 'career'],
  7: ['relationships'], 8: ['finances'], 9: ['learning'], 10: ['career'], 11: ['family'], 12: ['routines'],
};

/** The twelve solar terms that open a BaZi month, by the Gregorian month they fall in. */
export const JIE: Bi[] = [
  { zh: '小寒', en: 'Minor Cold' }, { zh: '立春', en: 'Start of Spring' }, { zh: '惊蛰', en: 'Awakening of Insects' }, { zh: '清明', en: 'Clear and Bright' },
  { zh: '立夏', en: 'Start of Summer' }, { zh: '芒种', en: 'Grain in Ear' }, { zh: '小暑', en: 'Minor Heat' }, { zh: '立秋', en: 'Start of Autumn' },
  { zh: '白露', en: 'White Dew' }, { zh: '寒露', en: 'Cold Dew' }, { zh: '立冬', en: 'Start of Winter' }, { zh: '大雪', en: 'Major Snow' },
];

// ---------------------------------------------------------------- what the three traditions are compared by

/**
 * Eight plain directions a symbol can point in. No tradition uses this list: it is ZiXi's own, made so that three
 * vocabularies can be laid side by side. The page says so where it compares them, and a comparison is never a score.
 */
export const LEANINGS = ['open', 'lead', 'show', 'care', 'share', 'build', 'learn', 'change'] as const;
export type Leaning = (typeof LEANINGS)[number];
export const LEANING: Record<Leaning, Bi> = {
  open: { zh: '顺势', en: 'an opening to use' }, lead: { zh: '担当', en: 'taking charge' }, show: { zh: '表达', en: 'putting it into words' }, care: { zh: '放慢、说清', en: 'slowing down and being clear' },
  share: { zh: '协力', en: 'doing it with others' }, build: { zh: '积累', en: 'steady building' }, learn: { zh: '请教', en: 'learning from someone' }, change: { zh: '重新安排', en: 'rearranging' },
};
/** Four of them move things along, four hold them steady: the one question every tradition can be asked about a part of life. */
export type Pace = 'forward' | 'steady';
export const PACE: Record<Leaning, Pace> = { open: 'forward', lead: 'forward', show: 'forward', change: 'forward', care: 'steady', share: 'steady', build: 'steady', learn: 'steady' };
export const PACE_NAME: Record<Pace, Bi> = { forward: { zh: '往前走', en: 'move things along' }, steady: { zh: '稳一稳', en: 'hold steady' } };

export const HUA_LEAN: Record<MutagenKey, Leaning> = { sihuaLu: 'open', sihuaQuan: 'lead', sihuaKe: 'show', sihuaJi: 'care' };
export const TEN_GOD_LEAN: Record<TenGodKey, Leaning> = {
  biJian: 'share', jieCai: 'share', shiShen: 'show', shangGuan: 'change', pianCai: 'open', zhengCai: 'build', qiSha: 'care', zhengGuan: 'lead', pianYin: 'learn', zhengYin: 'learn',
};
/** The part of life a ten god is first read for. Who a partner or a child is, is never read from one here. */
export const TEN_GOD_AREAS: Record<TenGodKey, AreaId[]> = {
  biJian: ['family', 'relationships'], jieCai: ['family', 'finances'], shiShen: ['learning', 'routines'], shangGuan: ['career', 'learning'], pianCai: ['finances'], zhengCai: ['finances', 'routines'],
  qiSha: ['career'], zhengGuan: ['career'], pianYin: ['learning'], zhengYin: ['learning', 'family'],
};
export const PLANET_LEAN: Partial<Record<PlanetKey, Leaning>> = { sun: 'lead', moon: 'care', mercury: 'show', venus: 'share', mars: 'change', jupiter: 'open', saturn: 'build' };
export const PASS_LEAN: Partial<Record<PlanetKey, Leaning>> = { jupiter: 'open', saturn: 'care', uranus: 'change', neptune: 'care', pluto: 'change' };
export const PASS_THEME: Partial<Record<PlanetKey, Bi>> = {
  jupiter: { zh: '传统上联系到“放宽与展开”：想一想哪里可以多给一点空间', en: 'Traditionally linked with room and growth: ask where a little more space would help' },
  saturn: { zh: '传统上联系到“界限与耐心”：想一想哪件事需要更长的时间', en: 'Traditionally linked with limits and patience: ask what needs longer than you had planned' },
  uranus: { zh: '传统上联系到“打破惯例”：想一想哪个习惯可以换一种做法', en: 'Traditionally linked with breaking a habit: ask which routine could be done another way' },
  neptune: { zh: '传统上联系到“朦胧与想象”：想一想哪里需要先核实再答应', en: 'Traditionally linked with haze and imagination: ask what should be checked before you agree' },
  pluto: { zh: '传统上联系到“放下与重来”：想一想什么已经不必再留', en: 'Traditionally linked with letting go: ask what no longer needs to be kept' },
};
export const POINT_AREAS: Partial<Record<PointKey, AreaId[]>> = { sun: ['career'], midheaven: ['career'], ascendant: ['routines'], moon: ['family', 'routines'], venus: ['relationships'], mercury: ['learning'] };
