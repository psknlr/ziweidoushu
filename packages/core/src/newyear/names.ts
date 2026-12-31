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
