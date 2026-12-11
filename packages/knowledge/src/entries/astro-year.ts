/**
 * 星座流年条目:与 @ziwei/core astroYearSignals 对齐。
 *
 * 信号实体:
 * - ['astro','profection',<1-12>]                                   年度小限宫位
 * - ['astro','timeLord',<古典七星>]                                  年主星(小限宫星座的传统守护星)
 * - ['astro','transit',<木土天海冥>,<相位>,<conj|hard|soft>,'natal-<本命点>']   慢行星过境
 * 条目按组合粒度编写:通用(过境星×性质)、对象(natal-X)、人生周期(土星回归等)与关键过境(土木触日月上升天顶)。
 *
 * 依据:年度小限法与年主星为希腊化占星技法(Vettius Valens《Anthology》卷四;Chris Brennan《Hellenistic Astrology》2017 转述);
 * 过境释义参考 Robert Hand《Planets in Transit》(1976)、Liz Greene《Saturn: A New Look at an Old Devil》(1976)。
 * 引擎以当年生日时刻的过境快照计算(容许度收紧为本命一半),实际影响期通常跨越前后数月,慢行星还可能因逆行三度触及。
 */
import { entry } from './builder.js';
import type { KnowledgeEntry, Topic } from '../schema.js';

const PLANET_ZH: Record<string, string> = {
  sun: '太阳', moon: '月亮', mercury: '水星', venus: '金星', mars: '火星', jupiter: '木星', saturn: '土星',
  uranus: '天王星', neptune: '海王星', pluto: '冥王星', ascendant: '上升', midheaven: '天顶',
};

const YEAR_GUIDE = {
  nuance: ['小限与过境须与本命盘合看:本命承诺了什么,流年才能引动什么', '过境影响期跨越前后数月,不宜精确到某日'],
  avoid: ['禁止「必然发生」「注定」类断言', '不断言死亡、重病、离婚等具体凶事,以「课题」与「宜/忌」表述'],
};

// ------------------------------------------------------------ 年度小限(每岁推进一宫)
/** 宫位名与 @ziwei/core HOUSE_ZH 一致(西洋宫位,勿与紫微十二宫混用) */
const PROFECTION: [title: string, themes: string, topics: Topic[]][] = [
  ['自我与外貌', '自我、身体、外在形象与人生方向成为焦点,常是新一轮十二年周期的起点;宜确立个人目标、照顾身体', ['overview', 'health']],
  ['财务与价值', '收入、资源、财务安全与自我价值成为焦点;宜理财、开源、梳理价值观', ['wealth']],
  ['沟通与手足', '沟通、学习、短途往来、兄弟姐妹与邻里事务增多;宜进修、写作与处理文书', ['family', 'overview']],
  ['家庭与根基', '家庭、父母、居所与内在根基成为焦点,常见搬迁、置业、家务事或照顾长辈;宜稳定后方', ['family']],
  ['创造与恋爱', '恋爱、子女、创作、娱乐与自我表达活跃(金星喜乐宫);宜投入兴趣与创作', ['marriage', 'family']],
  ['工作与健康', '日常工作、劳务、健康与生活习惯成为焦点(火星喜乐宫);宜调整作息、处理积压事务', ['health', 'career']],
  ['伴侣与合作', '婚姻、伴侣、合作与契约关系成为焦点,也可能面对公开的竞争者;宜经营关系、慎签合约', ['marriage']],
  ['共享资源与转化', '共同财务、债务、保险、遗产与他人资源事务凸显,常伴随心理层面的深度转化;宜审慎处理借贷与合约', ['wealth', 'health']],
  ['远行与信念', '远行、异地、高等教育、信仰与出版等视野拓展之事增多(太阳喜乐宫);宜学习、旅行与传播', ['overview', 'career']],
  ['事业与声望', '事业、名声、社会角色与重要成就成为焦点;宜主动争取、承担公众责任', ['career']],
  ['朋友与愿景', '朋友、团体、贵人与人生愿景活跃(木星喜乐宫,「好精灵」);宜拓展人脉、寻求支持', ['overview', 'career']],
  ['潜意识与隐退', '退隐、休整、幕后之事与内在功课成为焦点(土星喜乐宫,「坏精灵」);宜休养、灵修、处理未竟之事,为下一轮周期蓄力', ['health', 'overview']],
];
const PROFECTION_ENTRIES: KnowledgeEntry[] = PROFECTION.map(([title, themes, topics], i) => {
  const n = i + 1;
  const ages = [0, 1, 2, 3, 4, 5, 6].map((k) => n - 1 + 12 * k).join('、');
  return entry({
    id: `astro.profection.${n}`,
    domain: 'astro',
    entities: ['astro', 'profection', String(n)],
    topics: ['fortune', ...topics],
    summary: `小限第${n}宫年(${title}):${themes}。`,
    detail: `年度小限法以出生时上升星座为一宫,每过一岁推进一宫,周岁 ${ages}… 岁落第${n}宫。这一年第${n}宫的事务被「激活」:${themes}。小限宫星座的守护星即「年主星」,其本命状态(尊贵、宗派、宫位、相位)与当年所受过境,决定这一年的质量与节奏;落在本宫的本命行星也会被一并引动。`,
    source: { level: 'annotated', ref: '希腊化占星年度小限法(Vettius Valens《Anthology》卷四;Chris Brennan《Hellenistic Astrology》2017 转述)' },
    confidence: 0.68,
    guidance: {
      focus: ['先说本年被激活的宫位事务,再看年主星的本命状态', '本宫内有本命行星时,一并说明'],
      ...YEAR_GUIDE,
    },
  });
});

// ------------------------------------------------------------ 年主星
const TIME_LORD: Record<string, [string, Topic[]]> = {
  sun: ['声望、地位、权威与生命力的议题突出:适合争取认可、承担领导,也需留意与上级、父亲的关系及精力透支。', ['career', 'overview']],
  moon: ['情绪、家庭、居所、身体节律与公众缘的议题突出:生活变动较多,适合照顾家庭与身心,也利面向大众的事务。', ['family', 'health']],
  mercury: ['学习、沟通、文书、合约、交易与出行的议题突出:适合进修、写作、谈判与商务,需留意信息与细节。', ['career', 'overview']],
  venus: ['感情、人际、审美、享受与财务的议题突出:利恋爱、社交、艺术与合作,也需留意花费与过度安逸。', ['marriage', 'wealth']],
  mars: ['行动、竞争、冲突与体能的议题突出:适合开拓与攻坚,也需留意急躁、争执、意外与手术类风险(只作提醒)。', ['career', 'health']],
  jupiter: ['成长、机会、教育、远行与贵人的议题突出:利扩张、学习与人脉,需留意过度乐观与承诺过多。', ['fortune', 'career']],
  saturn: ['责任、结构、考验与长期规划的议题突出:进展较慢但扎实,适合打基础与收尾,需留意压力与自我苛责。', ['career', 'health']],
};
const TIME_LORD_ENTRIES: KnowledgeEntry[] = Object.entries(TIME_LORD).map(([p, [text, topics]]) =>
  entry({
    id: `astro.timeLord.${p}`,
    domain: 'astro',
    entities: ['astro', 'timeLord', p],
    topics: ['fortune', ...topics],
    summary: `年主星${PLANET_ZH[p]}:${text}`,
    detail: `年主星(Lord of the Year)为当年小限宫星座的传统守护星,统摄全年。${PLANET_ZH[p]}主事之年,${text}${PLANET_ZH[p]}在本命盘中的尊贵(入庙/擢升则得力,落陷/落弱则需更多努力)、宗派是否得时、所在宫位与相位,决定这些议题以顺势还是考验的方式展开;当年过境对本命${PLANET_ZH[p]}的相位,以及${PLANET_ZH[p]}自身的过境位置,都会被加倍重视。`,
    source: { level: 'annotated', ref: '希腊化占星年主星(Lord of the Year)技法(Vettius Valens《Anthology》卷四;Chris Brennan《Hellenistic Astrology》2017 转述)' },
    confidence: 0.66,
    guidance: {
      focus: ['结合年主星的本命尊贵、宗派与宫位说明全年基调'],
      ...YEAR_GUIDE,
    },
  }),
);

// ------------------------------------------------------------ 过境:过境星 × 性质(通用)
type Nature = 'conj' | 'hard' | 'soft';
const NATURE_ZH: Record<Nature, string> = { conj: '合', hard: '刑/冲', soft: '拱/六合' };
const TRANSIT: Record<string, Record<Nature, string>> = {
  jupiter: {
    conj: '扩张、机会与信心增长,所合本命点的议题获得成长与支持;需留意过度乐观与承诺过多',
    hard: '机会伴随「过度」:扩张过快、花费或承诺过多;在节制中把握成长',
    soft: '顺势的机会与助力,需主动把握,否则容易平淡流过',
  },
  saturn: {
    conj: '责任加重、结构重整、考验与成熟;需持续努力,成果往往在后',
    hard: '压力、阻力与现实考验,是检验并调整结构的时期;宜务实、减负、立规矩,不宜硬碰硬',
    soft: '稳定巩固,努力获得回报;适合长期规划、承担责任与建立制度',
  },
  uranus: {
    conj: '突破、觉醒与突变,所合议题要求自由与更新;宜预留弹性',
    hard: '意外、动荡与旧结构被打破;宜拥抱改变,避免冲动决策',
    soft: '新机会与新视角,较平顺的创新与改变',
  },
  neptune: {
    conj: '理想化、灵感与界限消融,也伴随迷惑;宜艺术与灵性,重大决定须核实信息',
    hard: '迷惘、失落、幻灭或受骗风险;宜澄清事实、守住界限、照顾身心',
    soft: '灵感、同理心与直觉增强,适合艺术、疗愈与灵性探索',
  },
  pluto: {
    conj: '深层转化、权力与控制议题、结束与重生;变化深刻且往往不可逆',
    hard: '权力拉扯、危机与被迫放手;在压力中重建更深的力量',
    soft: '稳步而深刻的转化,利资源整合、深度研究与自我更新',
  },
};
const TRANSIT_ENTRIES: KnowledgeEntry[] = Object.entries(TRANSIT).flatMap(([p, byNature]) =>
  (Object.entries(byNature) as [Nature, string][]).map(([nature, text]) =>
    entry({
      id: `astro.transit.${p}.${nature}`,
      domain: 'astro',
      entities: ['astro', 'transit', p, nature],
      topics: ['fortune', 'overview'],
      summary: `过境${PLANET_ZH[p]}${NATURE_ZH[nature]}本命星:${text}。`,
      detail: `过境${PLANET_ZH[p]}以${NATURE_ZH[nature]}触动本命行星或四轴时,${text}。具体落在哪个生活领域,由被触动的本命点及其所在宫位决定;${p === 'jupiter' ? '木星过境约持续数周至数月' : p === 'saturn' ? '土星过境(含逆行)常持续数月至一年' : '外行星过境因逆行往往三度触及,持续一至两年'}。`,
      source: { level: 'modern', ref: '现代过境释义(参考 Robert Hand《Planets in Transit》1976)' },
      confidence: 0.58,
      guidance: {
        focus: ['与被触动的本命点(natal-…)条目合看,说明领域与课题'],
        ...YEAR_GUIDE,
      },
    }),
  ),
);

// ------------------------------------------------------------ 过境对象:被触动的本命点
const TARGET: Record<string, [string, Topic[]]> = {
  sun: ['自我认同、生命力、事业方向,以及与父亲、上级与权威的关系', ['career', 'overview']],
  moon: ['情绪、家庭、居所、母亲与女性长辈、身体节律与安全感', ['family', 'health']],
  ascendant: ['身体、外在形象、个人方向与新的开始', ['overview', 'health']],
  midheaven: ['事业、地位、名声与公众角色', ['career']],
  mercury: ['思维、学习、沟通、合约与出行', ['career', 'overview']],
  venus: ['感情、人际、审美、享受与财务', ['marriage', 'wealth']],
  mars: ['行动力、竞争、冲突、体能与欲望', ['career', 'health']],
  jupiter: ['信念、机会、教育、远行与贵人', ['fortune', 'career']],
  saturn: ['责任、承诺、结构与长期目标', ['career']],
};
const TARGET_ENTRIES: KnowledgeEntry[] = Object.entries(TARGET).map(([p, [themes, topics]]) =>
  entry({
    id: `astro.transit.natal.${p}`,
    domain: 'astro',
    entities: ['astro', 'transit', `natal-${p}`],
    topics: ['fortune', ...topics],
    summary: `过境触动本命${PLANET_ZH[p]}:当年${themes}的议题被激活。`,
    detail: `慢行星过境触动本命${PLANET_ZH[p]}时,${themes}成为当年的焦点;过境星的性质(木星扩张、土星考验、天王突变、海王消融、冥王转化)与相位性质(合、刑冲、拱合)决定其展开方式。若本命${PLANET_ZH[p]}同时是年主星或命主星,影响加倍。`,
    source: { level: 'modern', ref: '现代过境释义(参考 Robert Hand《Planets in Transit》1976)' },
    confidence: 0.56,
    guidance: {
      focus: ['与过境星×性质条目合看'],
      ...YEAR_GUIDE,
    },
  }),
);

// ------------------------------------------------------------ 人生周期(行星回归与自身相位)
const cycle = (
  id: string, transit: string, type: string, title: string, ages: string, text: string, topics: Topic[], confidence = 0.66,
): KnowledgeEntry =>
  entry({
    id: `astro.cycle.${id}`,
    domain: 'astro',
    entities: ['astro', 'transit', transit, type, `natal-${transit}`],
    topics: ['fortune', ...topics],
    summary: `${title}(${ages}):${text}`,
    detail: `${title}是过境${PLANET_ZH[transit]}与本命${PLANET_ZH[transit]}形成的周期相位,同龄人大致在相近年龄经历,属人生阶段性的发展节点(${ages})。${text}具体在哪些领域展开,看本命${PLANET_ZH[transit]}所在与所守护的宫位。`,
    source: { level: 'modern', ref: '行星周期释义(参考 Liz Greene《Saturn: A New Look at an Old Devil》1976;Robert Hand《Planets in Transit》1976)' },
    confidence,
    guidance: {
      focus: ['点明所处人生阶段与本命该星所在宫位'],
      ...YEAR_GUIDE,
    },
  });
const CYCLE_ENTRIES: KnowledgeEntry[] = [
  cycle('saturnReturn', 'saturn', 'conjunction', '土星回归', '约 29–30 岁、58–59 岁', '人生结构的总检验与「成年礼」:不再适合的工作、关系与生活方式被迫调整,承担更成熟的责任;踏实建立的事物将长期稳固。', ['career', 'overview'], 0.7),
  cycle('saturnOpposition', 'saturn', 'opposition', '土星对冲本命土星', '约 14–15 岁、44 岁前后', '外部要求与内在结构的平衡点,检视上一个土星回归以来的成果,调整方向与责任分配。', ['career', 'overview']),
  cycle('saturnSquare', 'saturn', 'square', '土星刑本命土星', '约 7、21–22、36–37、51–52 岁', '阶段性的压力与调整:原有规划遭遇现实检验,需要修正结构、重新承诺。', ['career', 'overview'], 0.62),
  cycle('jupiterReturn', 'jupiter', 'conjunction', '木星回归', '约每 12 年:12、24、36、48、60 岁…', '新一轮成长周期开启,信念、学习与机会更新,适合规划未来十二年的扩张方向。', ['fortune', 'career'], 0.64),
  cycle('uranusOpposition', 'uranus', 'opposition', '天王星对冲本命天王星', '约 38–44 岁', '中年觉醒:对自由与真实自我的强烈渴望,可能突然转换工作、关系或生活方式;宜在保留根基的前提下有意识地更新。', ['overview', 'career']),
  cycle('neptuneSquare', 'neptune', 'square', '海王星刑本命海王星', '约 39–42 岁', '理想的重估:旧有梦想褪色、方向感模糊,是重新寻找意义与灵性追求的时期;宜放慢决策、照顾身心。', ['overview', 'health'], 0.6),
  cycle('plutoSquare', 'pluto', 'square', '冥王星刑本命冥王星', '因冥王星轨道偏心,年龄依世代而异;20 世纪中后期出生者多在 36–45 岁前后', '权力、控制与深层转化的中年课题:旧模式瓦解、被迫面对内在恐惧,在危机中重建力量。', ['overview', 'career'], 0.6),
];

// ------------------------------------------------------------ 关键过境:土星/木星触日月上升天顶
const KEY_TARGET_ZH: Record<string, string> = { sun: '本命太阳', moon: '本命月亮', ascendant: '上升', midheaven: '天顶' };
const KEY: [transit: 'saturn' | 'jupiter', type: 'conjunction' | 'hard', target: string, text: string, topics: Topic[]][] = [
  ['saturn', 'conjunction', 'sun', '自我与事业结构重整的关键年:责任与压力加重,也是确立方向、建立权威的时机;留意精力与健康。', ['career', 'health']],
  ['saturn', 'conjunction', 'moon', '情绪与家庭承担加重,可能面对家庭责任、居所变动或长辈照护;需要情感上的自我支持。', ['family', 'health']],
  ['saturn', 'conjunction', 'ascendant', '个人新阶段的起点:身体与形象趋于成熟稳重,承担更多个人责任,常伴随疲惫感与自律需求。', ['overview', 'health']],
  ['saturn', 'conjunction', 'midheaven', '事业顶点或转折:多年努力迎来检验,成者获得地位与认可,方向不合者需重新定位。', ['career']],
  ['saturn', 'hard', 'sun', '自我与外部要求冲突,工作或权威关系中压力增大,进展受阻;宜减负、调整目标,避免硬碰硬。', ['career', 'health']],
  ['saturn', 'hard', 'moon', '情绪低落、家庭或居所事务带来压力,安全感受到考验;宜照顾情绪、寻求支持。', ['family', 'health']],
  ['saturn', 'hard', 'ascendant', '个人方向与关系(冲上升即合下降)受考验,合作与婚恋中的承诺被检验。', ['marriage', 'overview']],
  ['saturn', 'hard', 'midheaven', '事业与家庭两端承压(冲天顶即合天底),需在工作责任与家庭根基之间重新分配精力。', ['career', 'family']],
  ['jupiter', 'conjunction', 'sun', '自信与机会增长的年份,易得认可、贵人与发展空间;留意过度扩张。', ['career', 'fortune']],
  ['jupiter', 'conjunction', 'moon', '情绪与家庭生活丰盈,利置业、添丁、家庭团聚与情感支持。', ['family', 'fortune']],
  ['jupiter', 'conjunction', 'ascendant', '新的十二年成长周期在个人层面开启:心态开阔、形象提升、机会增多;留意体重与过度承诺。', ['overview', 'fortune']],
  ['jupiter', 'conjunction', 'midheaven', '事业机遇与公众声望上升的年份,利升迁、扩展与对外发展。', ['career', 'fortune']],
];
const KEY_ENTRIES: KnowledgeEntry[] = KEY.map(([t, type, target, text, topics]) =>
  entry({
    id: `astro.transit.${t}.${type}.${target}`,
    domain: 'astro',
    entities: ['astro', 'transit', t, type, `natal-${target}`],
    topics: ['fortune', ...topics],
    summary: `过境${PLANET_ZH[t]}${type === 'conjunction' ? '合' : '刑/冲'}${KEY_TARGET_ZH[target]}:${text}`,
    detail: `${PLANET_ZH[t]}是${t === 'saturn' ? '约 29 年一周的「结构与考验」之星,其触动个人点是人生节奏最明显的标记之一' : '约 12 年一周的「扩张与机会」之星,其合个人点常标志成长周期的起点'}。${text}具体影响取决于${KEY_TARGET_ZH[target]}在本命盘中的状态与所守护的宫位。`,
    source: { level: 'modern', ref: '现代过境释义(参考 Robert Hand《Planets in Transit》1976)' },
    confidence: 0.64,
    guidance: {
      focus: ['点明时间段与可采取的具体策略'],
      ...YEAR_GUIDE,
    },
  }),
);

export const ASTRO_YEAR_ENTRIES: KnowledgeEntry[] = [
  ...PROFECTION_ENTRIES, ...TIME_LORD_ENTRIES, ...TRANSIT_ENTRIES, ...TARGET_ENTRIES, ...CYCLE_ENTRIES, ...KEY_ENTRIES,
];
