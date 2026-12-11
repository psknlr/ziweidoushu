/**
 * 八字专业规则层(确定性;只产出事实与古法依据,不作吉凶断语):
 * 1.《穷通宝鉴》调候用神表(十干 × 十二月令)及其在原局的透藏
 * 2. 十神组合(伤官见官、杀印相生、食神制杀、财多身弱、比劫夺财、枭神夺食……)
 * 3.《子平真诠·论用神成败救应》透干简判:成格 / 成中带忌 / 败中有救 / 败格 / 未定
 * 4. 日支(夫妻宫)坐下十神
 *
 * 依据与校勘:
 * - 调候表依通行《穷通宝鉴·用神提要》;其中六格依维基文库本《穷通宝鉴》原文校正次第(见 QIONG_TONG_NOTES)。
 * - 成败救应规则逐句依《子平真诠》第九章「论用神成败救应」原文(已与公开原文逐句核对);
 *   伤官诸条另据同书「论伤官」原文(用官「金水独宜……不可伤官并透」、佩印「反要伤官旺,身稍弱」、
 *   「伤轻身重而印绶多见,贫穷之格也」、用煞印「只要无财,便为贵格」)。
 * - 判定以「透干」(年月时三干)为主、地支本气计数为辅,位置远近、合化真假、力量轻重等须命理师复核;
 *   结果附命中的原文规则,供模型引用而非自行推算。
 */
import { ZH_CN, type BranchKey, type StemKey } from '../keys.js';
import {
  ELEMENT_ZH, PILLAR_POSITIONS, PILLAR_ZH, STEM_ELEMENT, TEN_GOD_GROUP, TEN_GOD_ZH, stemFromZh, tenGodOf,
  type ElementKey, type PillarPos, type TenGodGroup, type TenGodKey,
} from './tables.js';
import type { BaZiChart } from './types.js';

const zh = (k: string) => ZH_CN[k] ?? k;

// ---------------------------------------------------------------- 1. 《穷通宝鉴》调候用神
/** 月令次序:寅卯辰(春)巳午未(夏)申酉戌(秋)亥子丑(冬) */
export const MONTH_BRANCH_ORDER: readonly BranchKey[] = [
  'yinEarthly', 'maoEarthly', 'chenEarthly', 'siEarthly', 'wuEarthly', 'weiEarthly',
  'shenEarthly', 'youEarthly', 'xuEarthly', 'haiEarthly', 'ziEarthly', 'chouEarthly',
];

/** 日干 → 寅月…丑月 十二格,每格为依次为先的用神天干 */
const QT_SPEC: Record<string, string> = {
  甲: '丙癸|庚丙丁戊己|庚丁壬|癸丁庚|癸丁庚|丁庚癸|庚丁壬|庚丁丙|庚甲丁壬癸|庚丁丙戊|丁庚丙|丁庚丙',
  乙: '丙癸|丙癸|癸丙戊|癸|癸丙|癸丙|丙癸己|癸丙丁|癸辛|丙戊|丙|丙',
  丙: '壬庚|壬己|壬甲|壬癸庚|壬庚|壬庚|壬戊|壬癸|甲壬|甲戊庚壬|壬戊己|壬甲',
  丁: '甲庚|庚甲|甲庚|甲庚|壬庚癸|甲壬庚|甲庚丙戊|甲庚丙戊|甲庚戊|甲庚|甲庚|甲庚',
  戊: '丙甲癸|丙甲癸|甲丙癸|甲丙癸|壬甲丙|癸丙甲|丙癸甲|丙癸|甲丙癸|甲丙|丙甲|丙甲',
  己: '丙庚甲|甲癸丙|丙癸甲|癸丙|癸丙|癸丙|丙癸|丙癸|甲丙癸|丙甲戊|丙甲戊|丙甲戊',
  庚: '戊甲壬丙丁|丁甲庚丙|甲丁壬癸|壬戊丙丁|壬癸|丁甲|丁甲|丁甲丙|甲壬|丁丙|丁甲丙|丙丁甲',
  辛: '己壬庚|壬甲|壬甲|壬甲癸|壬己癸|壬庚甲|壬甲戊|壬甲|壬甲|壬丙|丙戊壬甲|丙壬戊己',
  壬: '庚丙戊|戊辛庚|甲庚|壬辛庚癸|癸庚辛|辛甲|戊丁|甲庚|甲丙|戊丙庚|戊丙|丙丁甲',
  癸: '辛丙|庚辛|丙辛甲|辛|庚辛壬癸|庚辛壬癸|丁|辛丙|辛甲壬癸|庚辛戊丁|丙辛|丙丁',
};

/** 校勘:依《穷通宝鉴》原文(维基文库本)确定次第之格 */
export const QIONG_TONG_NOTES: Record<string, string> = {
  甲巳: '原文「四月甲木退气,丙火司权,先癸后丁」;庚金太多则甲反受病,得壬水方配中和',
  甲午: '原文「五月先癸后丁,庚金次之」',
  甲未: '原文「六月三伏生寒,丁火退气,先丁后庚,无癸亦可」(通行提要本作癸丁庚)',
  庚丑: '原文「十二月庚金,寒气太重……先取丙火解冻,次取丁火炼金,甲亦不可少」(部分提要本作丁甲丙)',
  辛子: '原文「冬月辛金,须丙温暖方妙」;壬丙两透、不见戊癸为上',
  辛丑: '原文「十二月辛金,丙先壬后,戊己次之」',
};

export const QIONG_TONG: Record<StemKey, Record<BranchKey, StemKey[]>> = (() => {
  const out = {} as Record<StemKey, Record<BranchKey, StemKey[]>>;
  for (const [dm, spec] of Object.entries(QT_SPEC)) {
    const cells = spec.split('|');
    if (cells.length !== 12) throw new Error(`[@ziwei/core/bazi] 穷通宝鉴表 ${dm} 应为 12 格`);
    const row = {} as Record<BranchKey, StemKey[]>;
    cells.forEach((cell, i) => {
      row[MONTH_BRANCH_ORDER[i]!] = [...cell].map(stemFromZh);
    });
    out[stemFromZh(dm)] = row;
  }
  return out;
})();

export interface QiongTongStem {
  stem: StemKey;
  /** 相对日主的十神 */
  tenGod: TenGodKey;
  /** 透出于年/月/时干 */
  visible: PillarPos[];
  /** 藏于地支(本/中/余气) */
  hidden: PillarPos[];
}

export interface QiongTongAdvice {
  dayMaster: StemKey;
  monthBranch: BranchKey;
  /** 依次为先 */
  stems: QiongTongStem[];
  note?: string;
}

export function qiongTongAdvice(bazi: BaZiChart): QiongTongAdvice {
  const dm = bazi.dayMaster.stem;
  const mb = bazi.pillars.month.branch;
  const note = QIONG_TONG_NOTES[`${zh(dm)}${zh(mb)}`];
  return {
    dayMaster: dm,
    monthBranch: mb,
    stems: QIONG_TONG[dm][mb].map((stem) => ({
      stem,
      tenGod: tenGodOf(dm, stem),
      visible: (['year', 'month', 'hour'] as const).filter((p) => bazi.pillars[p].stem === stem),
      hidden: PILLAR_POSITIONS.filter((p) => bazi.pillars[p].hidden.some((h) => h.stem === stem)),
    })),
    ...(note ? { note } : {}),
  };
}

/**
 * 寒暖调候(冬火夏水)取自调候表:冬月取表中第一个丙/丁,夏月取第一个壬/癸;
 * 表中无该类天干(如壬水未月取辛甲)则不立寒暖调候,以免与原书相悖。
 */
export function climateTiaoHou(dayMaster: StemKey, monthBranch: BranchKey): { element: ElementKey; note: string } | undefined {
  const winter = ['haiEarthly', 'ziEarthly', 'chouEarthly'].includes(monthBranch);
  const summer = ['siEarthly', 'wuEarthly', 'weiEarthly'].includes(monthBranch);
  if (!winter && !summer) return undefined;
  const list = QIONG_TONG[dayMaster][monthBranch];
  const want: ElementKey = winter ? 'fire' : 'water';
  const idx = list.findIndex((s) => STEM_ELEMENT[s] === want);
  if (idx < 0) return undefined;
  const stem = list[idx]!;
  const rank = idx === 0 ? '为先' : idx === 1 ? '居次' : '为辅';
  const note =
    `生于${zh(monthBranch)}月${winter ? '寒冬' : '盛夏'};《穷通宝鉴》${zh(dayMaster)}${ELEMENT_ZH[STEM_ELEMENT[dayMaster]]}` +
    `${zh(monthBranch)}月取${list.map(zh).join('、')},${zh(stem)}${winter ? '火暖局' : '水润局'}${rank}`;
  return { element: want, note };
}

// ---------------------------------------------------------------- 共用:透干与计数
const GROUP_GODS: Record<TenGodGroup, TenGodKey[]> = {
  self: ['biJian', 'jieCai'],
  output: ['shiShen', 'shangGuan'],
  wealth: ['pianCai', 'zhengCai'],
  officer: ['qiSha', 'zhengGuan'],
  resource: ['pianYin', 'zhengYin'],
};
const STEM_POSITIONS = ['year', 'month', 'hour'] as const;
const STEM_POS_ZH: Record<PillarPos, string> = { year: '年干', month: '月干', day: '日干', hour: '时干' };

interface Ctx {
  bazi: BaZiChart;
  /** 透干位置(年/月/时) */
  vis: (g: TenGodKey) => PillarPos[];
  visG: (group: TenGodGroup) => number;
  /** 天干 + 地支本气计数 */
  cnt: (g: TenGodKey) => number;
  cntG: (group: TenGodGroup) => number;
  strong: boolean;
  weak: boolean;
  /** 该十神的透干是否与另一非日干五合(合去/合绊) */
  combined: (g: TenGodKey) => boolean;
  /** 地支藏干中是否有某十神组之气(有根) */
  rooted: (group: TenGodGroup) => boolean;
  where: (g: TenGodKey) => string;
}

function context(bazi: BaZiChart): Ctx {
  const vis = (g: TenGodKey) => STEM_POSITIONS.filter((p) => bazi.pillars[p].stemTenGod === g);
  const cnt = (g: TenGodKey) => bazi.tenGodCounts[g];
  const combined = (g: TenGodKey) =>
    vis(g).some((pos) =>
      bazi.relations.some(
        (r) => r.kind === 'stemHe' && r.members.some((m) => m.position === pos) && r.members.every((m) => m.position !== 'day'),
      ),
    );
  return {
    bazi,
    vis,
    visG: (group) => GROUP_GODS[group].reduce((n, g) => n + vis(g).length, 0),
    cnt,
    cntG: (group) => GROUP_GODS[group].reduce((n, g) => n + cnt(g), 0),
    strong: bazi.strength.level === 'strong' || bazi.strength.level === 'veryStrong',
    weak: bazi.strength.level === 'weak' || bazi.strength.level === 'veryWeak',
    combined,
    rooted: (group) => PILLAR_POSITIONS.some((p) => bazi.pillars[p].hidden.some((h) => TEN_GOD_GROUP[h.tenGod] === group)),
    where: (g) => vis(g).map((p) => STEM_POS_ZH[p]).join('、'),
  };
}

// ---------------------------------------------------------------- 2. 十神组合
export type ComboKey =
  | 'shangGuanJianGuan' | 'shangGuanPeiYin' | 'shiShangShengCai' | 'shiShenZhiSha' | 'shaYinXiangSheng'
  | 'guanYinXiangSheng' | 'guanShaHunZa' | 'caiGuanXiangSheng' | 'caiZiSha' | 'caiDuoShenRuo' | 'biJieDuoCai'
  | 'xiaoShenDuoShi' | 'caiHuaiYin' | 'yangRenJiaSha' | 'guanShaGongShen' | 'shiShangXieShen' | 'yinZhongShenQiang'
  | 'shiShangXieXiu';

export const COMBO_ZH: Record<ComboKey, string> = {
  shangGuanJianGuan: '伤官见官', shangGuanPeiYin: '伤官佩印', shiShangShengCai: '食伤生财', shiShenZhiSha: '食神制杀',
  shaYinXiangSheng: '杀印相生', guanYinXiangSheng: '官印相生', guanShaHunZa: '官杀混杂', caiGuanXiangSheng: '财官相生',
  caiZiSha: '财滋七杀', caiDuoShenRuo: '财多身弱', biJieDuoCai: '比劫夺财', xiaoShenDuoShi: '枭神夺食', caiHuaiYin: '财星坏印',
  yangRenJiaSha: '羊刃驾杀', guanShaGongShen: '官杀攻身', shiShangXieShen: '食伤泄身', yinZhongShenQiang: '印重身强',
  shiShangXieXiu: '身强泄秀',
};

export type ComboTone = 'favorable' | 'unfavorable' | 'mixed';
export const COMBO_TONE_ZH: Record<ComboTone, string> = { favorable: '有利', unfavorable: '不利', mixed: '利弊互见' };

export interface ComboHit {
  key: ComboKey;
  name: string;
  /** 成立依据(透干位置或计数) */
  evidence: string;
  tone: ComboTone;
  /** 喜忌与救应说明(随身强弱与有无救神变化) */
  note: string;
}

type ComboRule = (c: Ctx) => { evidence: string; tone: ComboTone; note: string } | undefined;

const COMBO_RULES: Record<ComboKey, ComboRule> = {
  shangGuanJianGuan: (c) => {
    if (!c.vis('shangGuan').length || !c.vis('zhengGuan').length) return undefined;
    const evidence = `${c.where('shangGuan')}伤官、${c.where('zhengGuan')}正官同透`;
    if (c.bazi.dayMaster.element === 'metal') {
      return {
        evidence,
        tone: 'mixed',
        note: '金水伤官(庚辛日见壬癸)可以用官:「有伤官用官者,他格不用,金水独宜,然要财印为辅,不可伤官并透」;本盘伤官与正官并透,仍须财印为辅,冬月火官兼作调候',
      };
    }
    if (c.visG('resource')) return { evidence, tone: 'mixed', note: '印星透出制伤护官,其害可解(「官逢伤而透印以解之」)' };
    if (c.visG('wealth')) return { evidence, tone: 'mixed', note: '财星透出,伤官生财、财生官,配置合宜反可解(「伤官见官,为格之忌,透财而地位配置合宜……反可以解」)' };
    return { evidence, tone: 'unfavorable', note: '无印无财救护,伤官克官:规则、上级与名誉之间的张力' };
  },
  shangGuanPeiYin: (c) => {
    if (!c.vis('shangGuan').length || !c.visG('resource')) return undefined;
    const evidence = `${c.where('shangGuan')}伤官,印星透出`;
    if (c.strong && c.cntG('output') <= 1) return { evidence, tone: 'unfavorable', note: '「伤轻身重而印绶多见,贫穷之格也」(论伤官);成败章亦列「佩印而伤轻身旺」为败:才华受压' };
    if (c.strong) return { evidence, tone: 'mixed', note: '佩印「反要伤官旺,身稍弱,始为秀气」;日主已旺再见印,印反助身,宜以财耗印、以伤泄秀' };
    return { evidence, tone: 'favorable', note: '「有伤官佩印者,印能制伤,所以为贵」:才华得约束而成器' };
  },
  shiShangShengCai: (c) => {
    if (!c.visG('output') || !c.visG('wealth')) return undefined;
    const evidence = '食伤与财星同透';
    if (c.vis('qiSha').length) return { evidence, tone: 'mixed', note: '「生财露煞/生财而带煞」:财又生七杀,须有合煞或制煞方佳' };
    if (c.weak) return { evidence, tone: 'mixed', note: '食伤生财为富格,但身弱难任财,宜印比之运承载' };
    return { evidence, tone: 'favorable', note: '以才艺技术生财(「食神生财」「伤官生财」皆为成格之象)' };
  },
  shiShenZhiSha: (c) => {
    if (!c.vis('shiShen').length || !c.vis('qiSha').length) return undefined;
    const evidence = `${c.where('shiShen')}食神制${c.where('qiSha')}七杀`;
    if (c.visG('resource')) {
      return c.visG('wealth')
        ? { evidence, tone: 'mixed', note: '印来护煞夺食,幸有财星去印存食(「煞逢食制,印来护煞,而逢财以去印存食」)' }
        : { evidence, tone: 'mixed', note: '印星同透:印来护煞夺食,制煞之功受损' };
    }
    if (c.weak) return { evidence, tone: 'mixed', note: '以食制煞为权,但身弱克泄交加,宜印比之运' };
    return { evidence, tone: 'favorable', note: '「身强七煞逢制,煞格成也」:以才能驾驭压力与竞争' };
  },
  shaYinXiangSheng: (c) => {
    if (!c.vis('qiSha').length || !c.visG('resource')) return undefined;
    const evidence = `${c.where('qiSha')}七杀与印星同透`;
    if (c.strong && c.cntG('resource') >= 3) return { evidence, tone: 'unfavorable', note: '「身强印重而透煞,印格败也」:印已过旺,再引七杀反增其偏' };
    return { evidence, tone: 'favorable', note: '以印化杀:压力经学习与资历转为权威(「印轻逢煞」为印格之成)' };
  },
  guanYinXiangSheng: (c) => {
    if (!c.vis('zhengGuan').length || !c.visG('resource')) return undefined;
    return { evidence: `${c.where('zhengGuan')}正官与印星同透`, tone: 'favorable', note: '官生印、印生身,「官印双全」:名位与学识相辅' };
  },
  guanShaHunZa: (c) => {
    if (!c.vis('zhengGuan').length || !c.vis('qiSha').length) return undefined;
    const evidence = `${c.where('zhengGuan')}正官、${c.where('qiSha')}七杀同透`;
    if (c.combined('qiSha')) return { evidence, tone: 'mixed', note: '七杀被合,合杀留官,混杂得清(「杂煞而合煞以清之」)' };
    if (c.combined('zhengGuan')) return { evidence, tone: 'mixed', note: '正官被合,合官留杀,混杂得清' };
    return { evidence, tone: 'unfavorable', note: '官杀混杂:标准与方向多头,须去一留一方清' };
  },
  caiGuanXiangSheng: (c) => {
    if (!c.visG('wealth') || !c.vis('zhengGuan').length) return undefined;
    const evidence = `财星与${c.where('zhengGuan')}正官同透`;
    if (c.weak) return { evidence, tone: 'unfavorable', note: '「如财旺生官,美格也,身弱透官,即为破格」:身弱难以承担财官' };
    return { evidence, tone: 'favorable', note: '「财生官旺」:以财养名、以名护财' };
  },
  caiZiSha: (c) => {
    if (!c.visG('wealth') || !c.vis('qiSha').length) return undefined;
    const evidence = `财星与${c.where('qiSha')}七杀同透`;
    if (c.visG('output')) return { evidence, tone: 'mixed', note: '有食伤制煞,财反为用(「逢煞而食神制煞以生财」)' };
    if (c.combined('qiSha')) return { evidence, tone: 'mixed', note: '七杀被合,存财合煞(「或存财而合煞」)' };
    if (c.strong && c.cntG('officer') <= 1) return { evidence, tone: 'favorable', note: '身强煞浅,以财滋弱煞为用' };
    return { evidence, tone: 'unfavorable', note: '「七煞逢财无制,七煞格败也」:财党七杀,压力与风险叠加' };
  },
  caiDuoShenRuo: (c) => {
    if (c.cntG('wealth') < 3 || !c.weak) return undefined;
    const evidence = `财星 ${c.cntG('wealth')} 见(天干+地支本气),日主偏弱`;
    if (c.visG('self') || c.visG('resource')) return { evidence, tone: 'mixed', note: '有比劫或印星透出分担,行印比之运可任财' };
    return { evidence, tone: 'unfavorable', note: '财多身弱:机会多而承载不足,宜先充实能力、少担风险' };
  },
  biJieDuoCai: (c) => {
    if (c.cntG('self') < 3 || c.cntG('wealth') < 1 || c.weak) return undefined;
    const evidence = `比劫 ${c.cntG('self')} 见、财星 ${c.cntG('wealth')} 见`;
    if (c.visG('output')) return { evidence, tone: 'mixed', note: '食伤通关:比劫生食伤、食伤生财,化争为生(「财逢劫而透食以化之」)' };
    if (c.vis('zhengGuan').length || c.vis('qiSha').length) return { evidence, tone: 'mixed', note: '官杀透出制劫护财(「生官以制之」)' };
    return { evidence, tone: 'unfavorable', note: '「财轻比重」:群劫争财,合伙、担保与人情开支须立规矩' };
  },
  xiaoShenDuoShi: (c) => {
    if (!c.vis('pianYin').length || !c.vis('shiShen').length) return undefined;
    const evidence = `${c.where('pianYin')}偏印、${c.where('shiShen')}食神同透`;
    if (c.vis('pianCai').length) return { evidence, tone: 'mixed', note: '偏财透出制枭护食(「生财以护食」)' };
    if (c.vis('qiSha').length) return { evidence, tone: 'mixed', note: '弃食就煞以成格(「食逢枭而就煞以成格」)' };
    return { evidence, tone: 'unfavorable', note: '「食神逢枭」:才华与享受被多虑与偏执所夺,宜把独特思路落到产出' };
  },
  caiHuaiYin: (c) => {
    const resourcePattern = c.bazi.pattern.key === 'zhengYin' || c.bazi.pattern.key === 'pianYin';
    if (!c.visG('wealth') || !c.visG('resource') || !(c.weak || resourcePattern)) return undefined;
    const evidence = '财星与印星同透';
    if (resourcePattern && c.strong && c.cntG('resource') >= 3) return { evidence, tone: 'favorable', note: '「印多逢财而财透根轻」反成印格:以财损过旺之印' };
    if (c.vis('jieCai').length || c.vis('biJian').length) return { evidence, tone: 'mixed', note: '比劫透出护印(「印逢财而劫财以解之」)' };
    if (c.combined('zhengCai') || c.combined('pianCai')) return { evidence, tone: 'mixed', note: '财星被合,合财存印' };
    return { evidence, tone: 'unfavorable', note: '「印轻逢财」:重利轻学、为财所累之课题' };
  },
  yangRenJiaSha: (c) => {
    const hasRen = c.bazi.pattern.key === 'yangRen' || c.bazi.shenSha.some((s) => s.key === 'yangRen');
    if (!hasRen || !c.vis('qiSha').length) return undefined;
    return { evidence: `羊刃与${c.where('qiSha')}七杀并见`, tone: 'favorable', note: '刃煞相济,威权之象;煞刃两停为贵,一方独重则偏' };
  },
  guanShaGongShen: (c) => {
    if (c.cntG('officer') < 3 || !c.weak) return undefined;
    const evidence = `官杀 ${c.cntG('officer')} 见,日主偏弱`;
    if (c.visG('resource')) return { evidence, tone: 'mixed', note: '有印化官杀,压力可转为权责' };
    if (c.visG('output')) return { evidence, tone: 'mixed', note: '有食伤制杀,但身弱克泄交加' };
    return { evidence, tone: 'unfavorable', note: '官杀重而无制无化:压力超过承载,宜借学习、贵人与纪律化解' };
  },
  shiShangXieShen: (c) => {
    if (c.cntG('output') < 3 || !c.weak) return undefined;
    const evidence = `食伤 ${c.cntG('output')} 见,日主偏弱`;
    if (c.visG('resource')) return { evidence, tone: 'mixed', note: '印星透出制食伤生身(伤官佩印)' };
    return { evidence, tone: 'unfavorable', note: '泄气太过:输出多于积累,宜节制、充电' };
  },
  yinZhongShenQiang: (c) => {
    if (c.cntG('resource') < 3 || !c.strong) return undefined;
    const evidence = `印星 ${c.cntG('resource')} 见,日主偏旺`;
    if (c.visG('wealth')) return { evidence, tone: 'mixed', note: '财星透出损印为用(「印多逢财」)' };
    return { evidence, tone: 'unfavorable', note: '印重身强:依赖与惰性之课题,宜行财运、主动输出' };
  },
  shiShangXieXiu: (c) => {
    if (!c.strong || !c.visG('output')) return undefined;
    const evidence = `日主偏旺,${[...c.vis('shiShen'), ...c.vis('shangGuan')].map((p) => STEM_POS_ZH[p]).join('、')}食伤透出`;
    if (c.vis('pianYin').length && c.vis('shiShen').length) return { evidence, tone: 'mixed', note: '秀气外泄为用,但偏印同透须防夺食' };
    return { evidence, tone: 'favorable', note: '身强泄秀:才华与表达是能量的出口' };
  },
};

export function detectCombos(bazi: BaZiChart): ComboHit[] {
  const c = context(bazi);
  const out: ComboHit[] = [];
  for (const [key, rule] of Object.entries(COMBO_RULES) as [ComboKey, ComboRule][]) {
    const hit = rule(c);
    if (hit) out.push({ key, name: COMBO_ZH[key], ...hit });
  }
  return out;
}

// ---------------------------------------------------------------- 3. 成败救应
export type VerdictStatus = 'formed' | 'flawed' | 'rescued' | 'broken' | 'pending';
export const VERDICT_ZH: Record<VerdictStatus, string> = {
  formed: '成格', flawed: '成中带忌', rescued: '败中有救', broken: '败格', pending: '成败未显',
};

export interface VerdictReason {
  kind: 'cheng' | 'bai' | 'jiu';
  /** 《子平真诠》原文规则 */
  rule: string;
  /** 本盘依据 */
  detail: string;
}

export interface PatternVerdict {
  status: VerdictStatus;
  reasons: VerdictReason[];
  notes: string[];
  method: string;
}

const RULE = {
  guanCheng: '官逢财印,又无刑冲破害,官格成也',
  guanBai: '官逢伤克刑冲,官格败也',
  guanJiu: '官逢伤而透印以解之,杂煞而合煞以清之,刑冲而会合以解之',
  caiCheng: '财生官旺,或财逢食生而身强带比,或财格透印而位置妥贴,两不相克,财格成也',
  caiBai: '财轻比重,财透七煞,财格败也',
  caiJiu: '财逢劫而透食以化之,生官以制之,逢煞而食神制煞以生财,或存财而合煞',
  caiRuoGuan: '如财旺生官,美格也,身弱透官,即为破格',
  yinCheng: '印轻逢煞,或官印双全,或身印两旺而用食伤泄气,或印多逢财而财透根轻,印格成也',
  yinBai: '印轻逢财,或身强印重而透煞,印格败也',
  yinJiu: '印逢财而劫财以解之,或合财而存印',
  shiCheng: '食神生财,或食带煞而无财,弃食就煞而透印,食格成也',
  shiBai: '食神逢枭,或生财露煞,食神格败也',
  shiJiu: '食逢枭而就煞以成格,或生财以护食',
  shaCheng: '身强七煞逢制,煞格成也',
  shaBai: '七煞逢财无制,七煞格败也',
  shaJiu: '煞逢食制,印来护煞,而逢财以去印存食',
  shangCheng: '伤官生财,或伤官佩印而伤官旺,印有根,或伤官旺、身主弱而透煞印,或伤官带煞而无财,伤官格成也',
  shangBai: '伤官非金水而见官,或生财而带煞,或佩印而伤轻身旺,伤官格败也',
  shangJiu: '伤官生财透煞而煞逢合',
  shangJianGuan: '伤官见官,为格之忌,透财而地位配置合宜,则伤官生财来生官,反可以解',
  // 以下出自同书「论伤官」
  shangYongGuan: '有伤官用官者,他格不用,金水独宜,然要财印为辅,不可伤官并透',
  shangShaYin: '有伤官用煞印者,伤多身弱,赖煞生印以帮身而制伤……只要无财,便为贵格',
  renCheng: '阳刃透官煞而露财印,不见伤官,阳刃格成也',
  renBai: '阳刃无官煞,刃格败也',
  renJiu: '阳刃用官煞带伤食,而重印以护之',
  luCheng: '建禄月劫,透官而逢财印,透财而逢食伤,透煞而遇制伏,建禄月劫之格成也',
  luBai: '建禄月劫,无财官,透煞印,建禄月劫之格败也',
  luJiu: '建禄月劫用官,遇伤而伤被合,用财带煞而煞被合',
} as const;

interface Judged {
  cheng: VerdictReason[];
  bai: { bai: VerdictReason; jiu?: VerdictReason }[];
  /** 不足以判成败、但须提示的条件(如身弱逢制) */
  notes: string[];
}

const cheng = (rule: string, detail: string): VerdictReason => ({ kind: 'cheng', rule, detail });
const bai = (rule: string, detail: string): VerdictReason => ({ kind: 'bai', rule, detail });
const jiu = (rule: string, detail: string): VerdictReason => ({ kind: 'jiu', rule, detail });

function monthClash(c: Ctx): { clash?: string; relief?: string } {
  const touches = (kinds: string[]) =>
    c.bazi.relations.filter((r) => kinds.includes(r.kind) && r.members.some((m) => m.position === 'month' && m.branch));
  const clash = touches(['liuChong', 'xing', 'ziXing'])[0];
  if (!clash) return {};
  const relief = touches(['liuHe', 'sanHe', 'banHe', 'sanHui'])[0];
  return { clash: clash.note ?? clash.name, ...(relief ? { relief: relief.note ?? relief.name } : {}) };
}

function judgeOfficer(c: Ctx, j: Judged) {
  const supports = c.visG('wealth') || c.visG('resource');
  const shang = c.vis('shangGuan').length > 0;
  const sha = c.vis('qiSha').length > 0;
  const { clash, relief } = monthClash(c);
  if (supports && !shang && !clash) j.cheng.push(cheng(RULE.guanCheng, '正官得令,财或印透出相辅,无伤官、月令无刑冲'));
  if (shang) {
    j.bai.push({
      bai: bai(RULE.guanBai, `${c.where('shangGuan')}伤官透出克官`),
      ...(c.visG('resource') ? { jiu: jiu(RULE.guanJiu, '印星透出制伤护官') } : {}),
    });
  }
  if (sha) {
    j.bai.push({
      bai: bai(RULE.guanBai, `${c.where('qiSha')}七杀透出,官杀混杂`),
      ...(c.combined('qiSha') ? { jiu: jiu(RULE.guanJiu, '七杀被合,杂煞得清') } : {}),
    });
  }
  if (clash) {
    j.bai.push({ bai: bai(RULE.guanBai, `月令官星逢${clash}`), ...(relief ? { jiu: jiu(RULE.guanJiu, `${relief},会合解冲`) } : {}) });
  }
}

function judgeWealth(c: Ctx, j: Judged) {
  const guan = c.vis('zhengGuan').length > 0;
  if (guan && !c.weak) j.cheng.push(cheng(RULE.caiCheng, `财星得令,${c.where('zhengGuan')}正官透出,财生官旺`));
  if (c.visG('output') && !c.weak && c.cntG('self') > 0) j.cheng.push(cheng(RULE.caiCheng, '食伤透出生财,身不弱且带比劫'));
  if (c.visG('resource')) j.cheng.push(cheng(RULE.caiCheng, '财格透印(位置是否妥贴、财印是否相碍须复核)'));
  if (guan && c.weak) j.bai.push({ bai: bai(RULE.caiRuoGuan, '身弱而官星透出,财官过重难任') });
  if (c.cntG('self') >= 3 && c.cntG('self') > c.cntG('wealth') + 1) {
    const rescue = c.visG('output') ? '食伤透出通关' : guan || c.vis('qiSha').length ? '官杀透出制劫' : undefined;
    j.bai.push({ bai: bai(RULE.caiBai, `比劫 ${c.cntG('self')} 见而财星 ${c.cntG('wealth')} 见,财轻比重`), ...(rescue ? { jiu: jiu(RULE.caiJiu, rescue) } : {}) });
  }
  if (c.vis('qiSha').length) {
    const rescue = c.vis('shiShen').length ? '食神透出制煞' : c.combined('qiSha') ? '七杀被合,存财合煞' : undefined;
    j.bai.push({ bai: bai(RULE.caiBai, `${c.where('qiSha')}七杀透出,财生七杀`), ...(rescue ? { jiu: jiu(RULE.caiJiu, rescue) } : {}) });
  }
}

function judgeResource(c: Ctx, j: Judged) {
  const yinLight = c.cntG('resource') <= 2;
  if (yinLight && c.vis('qiSha').length) j.cheng.push(cheng(RULE.yinCheng, `印轻而${c.where('qiSha')}七杀透出,杀印相生`));
  if (c.vis('zhengGuan').length) j.cheng.push(cheng(RULE.yinCheng, `${c.where('zhengGuan')}正官透出,官印双全`));
  if (c.strong && c.visG('output')) j.cheng.push(cheng(RULE.yinCheng, '身印两旺,食伤透出泄秀'));
  const wealthRootLight = !PILLAR_POSITIONS.some((p) => TEN_GOD_GROUP[c.bazi.pillars[p].hidden[0]!.tenGod] === 'wealth');
  if (!yinLight && c.visG('wealth') && wealthRootLight) j.cheng.push(cheng(RULE.yinCheng, '印多而财透,财在地支无本气之根(根轻)'));
  if (yinLight && c.visG('wealth')) {
    const rescue = c.visG('self') ? '比劫透出护印' : c.combined('zhengCai') || c.combined('pianCai') ? '财星被合,合财存印' : undefined;
    j.bai.push({ bai: bai(RULE.yinBai, '印轻而财星透出'), ...(rescue ? { jiu: jiu(RULE.yinJiu, rescue) } : {}) });
  }
  if (c.strong && !yinLight && c.vis('qiSha').length) j.bai.push({ bai: bai(RULE.yinBai, `身强印重而${c.where('qiSha')}七杀透出`) });
}

function judgeEating(c: Ctx, j: Judged) {
  const wealth = c.visG('wealth') > 0;
  const sha = c.vis('qiSha').length > 0;
  if (wealth) j.cheng.push(cheng(RULE.shiCheng, '食神透财,食神生财'));
  if (sha && !wealth && c.visG('resource')) j.cheng.push(cheng(RULE.shiCheng, '食带七杀而无财,透印化杀(弃食就煞)'));
  if (c.vis('pianYin').length) {
    const rescue = sha ? '七杀透出,就煞成格' : c.vis('pianCai').length || c.vis('zhengCai').length ? '财星透出,生财护食' : undefined;
    j.bai.push({ bai: bai(RULE.shiBai, `${c.where('pianYin')}偏印(枭)透出夺食`), ...(rescue ? { jiu: jiu(RULE.shiJiu, rescue) } : {}) });
  }
  if (wealth && sha) j.bai.push({ bai: bai(RULE.shiBai, '食神生财而七杀又透,生财露煞') });
}

function judgeKilling(c: Ctx, j: Judged) {
  const control = c.visG('output') > 0;
  if (control && !c.weak) j.cheng.push(cheng(RULE.shaCheng, '身不弱而食伤透出制杀'));
  if (control && c.weak) j.notes.push('食伤透出制杀,但日主偏弱:原文以「身强七煞逢制」为成,身弱者成败系于印比之运');
  if (!control && c.visG('resource')) j.cheng.push(cheng('印轻逢煞……印格成也(以印化煞,见同章印格条)', '无食伤而印星透出化杀'));
  if (control && c.visG('resource')) {
    j.bai.push({
      bai: bai('煞逢食制,印来护煞(见同章救应条)', '食伤制杀,而印星透出护煞夺食'),
      ...(c.visG('wealth') ? { jiu: jiu(RULE.shaJiu, '财星透出,去印存食') } : {}),
    });
  }
  if (c.visG('wealth') && !control) j.bai.push({ bai: bai(RULE.shaBai, '财星透出生杀而无食伤制') });
}

function judgeHurting(c: Ctx, j: Judged) {
  const wealth = c.visG('wealth') > 0;
  const yin = c.visG('resource') > 0;
  const sha = c.vis('qiSha').length > 0;
  const shangWang = c.cntG('output') >= 2;
  const metal = c.bazi.dayMaster.element === 'metal';
  const guan = c.vis('zhengGuan').length > 0;
  if (wealth) j.cheng.push(cheng(RULE.shangCheng, '伤官透财,伤官生财'));
  if (yin && shangWang && c.rooted('resource')) j.cheng.push(cheng(RULE.shangCheng, '伤官旺而佩印,印有根'));
  if (shangWang && c.weak && sha && yin && !wealth) j.cheng.push(cheng(RULE.shangShaYin, '伤官旺、身主弱而杀印并透,无财'));
  if (sha && !wealth) j.cheng.push(cheng(RULE.shangCheng, '伤官带杀而无财'));
  if (guan && metal && !c.vis('shangGuan').length && (wealth || yin)) j.cheng.push(cheng(RULE.shangYongGuan, '金水伤官用官,财或印透出为辅'));
  if (guan && metal && c.vis('shangGuan').length) j.bai.push({ bai: bai(RULE.shangYongGuan, `金水伤官用官,而${c.where('shangGuan')}伤官与正官并透`) });
  if (guan && !metal) {
    j.bai.push({
      bai: bai(RULE.shangBai, `日主非金,${c.where('zhengGuan')}正官透出,伤官见官`),
      ...(wealth ? { jiu: jiu(RULE.shangJianGuan, '财星透出,伤官生财来生官(位置配置须复核)') } : {}),
    });
  }
  if (wealth && sha) {
    j.bai.push({ bai: bai(RULE.shangBai, '伤官生财而七杀又透'), ...(c.combined('qiSha') ? { jiu: jiu(RULE.shangJiu, '七杀逢合') } : {}) });
  }
  if (yin && !shangWang && c.strong) j.bai.push({ bai: bai(RULE.shangBai, '佩印而伤官轻、日主旺') });
}

function judgeBlade(c: Ctx, j: Judged) {
  const officer = c.visG('officer') > 0;
  const shang = c.vis('shangGuan').length > 0;
  if (!officer) {
    j.bai.push({ bai: bai(RULE.renBai, '阳刃当令而官杀皆不透') });
    return;
  }
  if ((c.visG('wealth') || c.visG('resource')) && !shang) j.cheng.push(cheng(RULE.renCheng, '官杀透出制刃,财或印相辅,不见伤官'));
  if (c.visG('output')) {
    j.bai.push({
      bai: bai('阳刃透官煞而露财印,不见伤官(成格条件)', '用官杀制刃而食伤透出克之'),
      ...(c.cntG('resource') >= 2 && c.visG('resource') ? { jiu: jiu(RULE.renJiu, '印重透出,制食伤护官杀') } : {}),
    });
  }
}

function judgeLu(c: Ctx, j: Judged) {
  const guan = c.vis('zhengGuan').length > 0;
  const sha = c.vis('qiSha').length > 0;
  const wealth = c.visG('wealth') > 0;
  const output = c.visG('output') > 0;
  if (guan && (wealth || c.visG('resource'))) j.cheng.push(cheng(RULE.luCheng, '透官而逢财印'));
  if (wealth && output) j.cheng.push(cheng(RULE.luCheng, '透财而逢食伤'));
  if (sha && output) j.cheng.push(cheng(RULE.luCheng, '透杀而遇食伤制伏'));
  if (!wealth && !guan && sha && c.visG('resource')) j.bai.push({ bai: bai(RULE.luBai, '无财官,而七杀与印透出') });
  if (guan && c.vis('shangGuan').length) {
    j.bai.push({ bai: bai(RULE.guanBai, '用官而伤官透出'), ...(c.combined('shangGuan') ? { jiu: jiu(RULE.luJiu, '伤官被合') } : {}) });
  }
  if (wealth && sha && !output) {
    j.bai.push({ bai: bai(RULE.caiBai, '用财而七杀透出'), ...(c.combined('qiSha') ? { jiu: jiu(RULE.luJiu, '七杀被合') } : {}) });
  }
}

export function assessPatternVerdict(bazi: BaZiChart): PatternVerdict {
  const c = context(bazi);
  const j: Judged = { cheng: [], bai: [], notes: [] };
  switch (bazi.pattern.key) {
    case 'zhengGuan': judgeOfficer(c, j); break;
    case 'zhengCai': case 'pianCai': judgeWealth(c, j); break;
    case 'zhengYin': case 'pianYin': judgeResource(c, j); break;
    case 'shiShen': judgeEating(c, j); break;
    case 'qiSha': judgeKilling(c, j); break;
    case 'shangGuan': judgeHurting(c, j); break;
    case 'yangRen': judgeBlade(c, j); break;
    case 'jianLu': case 'yueJie': case 'biJian': case 'jieCai': judgeLu(c, j); break;
  }
  const unrescued = j.bai.filter((b) => !b.jiu);
  const status: VerdictStatus = unrescued.length
    ? (j.cheng.length ? 'flawed' : 'broken')
    : j.bai.length
      ? 'rescued'
      : j.cheng.length
        ? 'formed'
        : 'pending';
  const notes: string[] = [...j.notes];
  if (bazi.pattern.special.length) notes.push('另有从格/专旺候选:若从格成立,成败须按从格另论');
  if (status === 'pending' && !j.notes.length) notes.push('透干未见成败要素,以扶抑、调候与行运论');
  return {
    status,
    reasons: [...j.cheng, ...j.bai.flatMap((b) => (b.jiu ? [b.bai, b.jiu] : [b.bai]))],
    notes,
    method: '依《子平真诠·论用神成败救应》,以年月时三干透出之十神判断成格、败格与救应(地支只计本气);位置远近、合化真假与力量轻重须命理师复核',
  };
}

// ---------------------------------------------------------------- 4. 日支(夫妻宫)坐下
export function daySitOf(bazi: BaZiChart): { stem: StemKey; tenGod: TenGodKey } {
  const main = bazi.pillars.day.hidden[0]!;
  return { stem: main.stem, tenGod: main.tenGod };
}

// ---------------------------------------------------------------- 汇总与文字
export interface BaZiRules {
  qiongTong: QiongTongAdvice;
  combos: ComboHit[];
  verdict: PatternVerdict;
  daySit: { stem: StemKey; tenGod: TenGodKey };
}

export function baziRules(bazi: BaZiChart): BaZiRules {
  return { qiongTong: qiongTongAdvice(bazi), combos: detectCombos(bazi), verdict: assessPatternVerdict(bazi), daySit: daySitOf(bazi) };
}

const posList = (ps: PillarPos[], suffix: string) => ps.map((p) => `${PILLAR_ZH[p].slice(0, 1)}${suffix}`).join('、');

/** 规则事实 → 文字行(describeBaZi 使用) */
export function describeRules(bazi: BaZiChart, rules: BaZiRules = baziRules(bazi)): string[] {
  const lines: string[] = [];
  const qt = rules.qiongTong;
  const presence = qt.stems
    .map((s) => {
      const at = [s.visible.length ? `透${posList(s.visible, '干')}` : '', s.hidden.length ? `藏${posList(s.hidden, '支')}` : ''].filter(Boolean).join('、');
      return `${zh(s.stem)}${at ? `(${at})` : '(原局未见)'}`;
    })
    .join(' ');
  lines.push(
    `调候(《穷通宝鉴》${zh(qt.dayMaster)}生${zh(qt.monthBranch)}月,依次为先):${qt.stems.map((s) => `${zh(s.stem)}[${TEN_GOD_ZH[s.tenGod]}]`).join('→')};` +
      `原局:${presence}${qt.note ? `。校勘:${qt.note}` : ''}`,
  );
  if (rules.combos.length) {
    lines.push(`十神组合:${rules.combos.map((x) => `${x.name}[${x.evidence};${COMBO_TONE_ZH[x.tone]}:${x.note}]`).join(';')}`);
  }
  const v = rules.verdict;
  const tag: Record<VerdictReason['kind'], string> = { cheng: '成', bai: '败', jiu: '救' };
  lines.push(
    `格局成败(《子平真诠·论用神成败救应》透干简判):${VERDICT_ZH[v.status]}` +
      (v.reasons.length ? `——${v.reasons.map((r) => `${tag[r.kind]}:${r.detail}(「${r.rule}」)`).join(';')}` : '') +
      (v.notes.length ? `;${v.notes.join(';')}` : ''),
  );
  lines.push(`日支(夫妻宫)${zh(bazi.pillars.day.branch)}坐${zh(rules.daySit.stem)}${TEN_GOD_ZH[rules.daySit.tenGod]}(本气)`);
  return lines;
}

/** 规则事实 → 检索信号 */
export function ruleSignals(bazi: BaZiChart, rules: BaZiRules = baziRules(bazi)) {
  const out: { entities: string[]; weight: number; kind: 'bazi'; note: string }[] = [];
  // 隆冬(亥子丑)、盛夏(巳午未)调候为急,权重上调
  const extreme = ['haiEarthly', 'ziEarthly', 'chouEarthly', 'siEarthly', 'wuEarthly', 'weiEarthly'].includes(bazi.pillars.month.branch);
  out.push({ entities: ['bazi', 'qiongtong', bazi.dayMaster.stem], weight: extreme ? 74 : 64, kind: 'bazi', note: '穷通宝鉴调候' });
  for (const x of rules.combos) {
    out.push({ entities: ['bazi', 'combo', x.key], weight: x.tone === 'mixed' ? 76 : 80, kind: 'bazi', note: `${x.name}(${COMBO_TONE_ZH[x.tone]})` });
  }
  out.push({ entities: ['bazi', 'verdict', rules.verdict.status], weight: 78, kind: 'bazi', note: VERDICT_ZH[rules.verdict.status] });
  out.push({ entities: ['bazi', 'daySit', rules.daySit.tenGod], weight: 64, kind: 'bazi', note: `日坐${TEN_GOD_ZH[rules.daySit.tenGod]}` });
  return out;
}

