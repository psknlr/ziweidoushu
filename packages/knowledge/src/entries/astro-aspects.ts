/**
 * 星座相位条目:与 @ziwei/core astroSignals 的相位信号对齐。
 *
 * 信号实体:['astro','aspect',<conjunction|opposition|square|trine|sextile>,<conj|hard|soft>,<a>,<b>](a、b 按字母序);
 * 本文件按「性质」编写:['astro','aspect',<conj|hard|soft>,<a>,<b>] —— 硬相位(刑/冲)与柔相位(拱/六合)各合为一条,
 * 已有的日月五相位专条(astro-entries.ts)仍按具体相位命中。
 * 覆盖:32 组行星对 × 合/硬/柔、日水合、日金合、水金合/柔、十星合上升/合天顶;
 * 另有通用条目:慢行星对(世代相位,['astro','aspect',a,b])、行星冲/刑/拱四轴、行星合/冲北交点。
 * 依据:现代心理占星相位释义(参考 Sue Tompkins《Aspects in Astrology》等通行体系);一律以倾向与课题表述。
 */
import { entry } from './builder.js';
import type { KnowledgeEntry, Topic } from '../schema.js';

const PLANET_ZH: Record<string, string> = {
  sun: '太阳', moon: '月亮', mercury: '水星', venus: '金星', mars: '火星', jupiter: '木星', saturn: '土星',
  uranus: '天王星', neptune: '海王星', pluto: '冥王星', ascendant: '上升', midheaven: '天顶',
};
const CORE: Record<string, string> = {
  sun: '自我认同与意志', moon: '情绪需求与安全感', mercury: '思维与沟通', venus: '爱、审美与价值', mars: '行动与欲望',
  jupiter: '信念与扩张', saturn: '责任与结构', uranus: '革新与自由', neptune: '理想与灵感', pluto: '深层转化与力量',
};
type Nature = 'conj' | 'hard' | 'soft';
const NATURE_ZH: Record<Nature, string> = { conj: '合相', hard: '刑冲(四分/对分)', soft: '拱合(三分/六分)' };
const NATURE_DESC: Record<Nature, string> = {
  conj: '合相使两种能量融为一体、难以分开,表现集中而强烈',
  hard: '四分相与对分相带来张力与摩擦,是推动成长的动力,需要有意识地整合',
  soft: '三分相与六分相使两种能量顺畅合作,是易于取用的天赋(六分相需主动启用)',
};

type Pair = [a: string, b: string, theme: string, topics: Topic[], conj: string, hard: string, soft: string];
const PAIRS: Pair[] = [
  ['mars', 'sun', '意志与行动', ['overview', 'career'],
    '意志与行动合一,精力旺盛、果断好胜,天生的开拓者;课题是急躁与冲突。',
    '自我与冲动之间张力大,易与人正面冲突或用力过猛;把竞争心转化为目标感是成长关键。',
    '自信与行动协调,做事有魄力且能持续,领导与执行兼备。'],
  ['jupiter', 'sun', '自我与扩张', ['overview', 'career', 'fortune'],
    '乐观、慷慨、自信,易得机遇与贵人;课题是夸大与过度承诺。',
    '抱负大于实际,易过度扩张、高估自己;学习节制与聚焦。',
    '善意与好运自然流动,信念坚定、视野开阔,利教育、出版、法律与远行。'],
  ['saturn', 'sun', '自我与责任', ['overview', 'career'],
    '早熟、自律、责任感强,早年压力大而后劲足;课题是自我否定与过度严肃。',
    '自我与权威、父亲议题之间有压力,自信需靠长期成就建立;课题是怕失败与过度自责。',
    '稳重务实、耐力强,善于长期规划与管理,成就随年龄增长。'],
  ['sun', 'uranus', '自我与独立革新', ['overview', 'career'],
    '独立特行、追求自由与原创,身份认同不随大流;课题是叛逆与不稳定。',
    '渴望自由与现实约束冲突,生活多突变与转折;课题是在独立与承诺之间找到平衡。',
    '创新与个性被欣然接纳,思维前卫、适应变化,利科技与改革型事业。'],
  ['neptune', 'sun', '自我与理想', ['overview', 'health'],
    '富想象力、同理心与艺术灵性,自我边界柔软;课题是方向迷失与逃避。',
    '自我认同模糊、易理想化后失望,需警惕欺骗与自我欺骗;以创作与信念锚定自己。',
    '灵感与同理心是天赋,利艺术、疗愈、助人与灵性事业。'],
  ['pluto', 'sun', '自我与深层转化', ['overview', 'career'],
    '意志强烈、洞察深刻,人生常经历重大蜕变;课题是控制欲与极端。',
    '与权力、控制议题反复交锋,在危机后重生;课题是放下控制、建立内在力量。',
    '深度专注与再生力强,善于危机处理、研究与资源整合。'],
  ['mercury', 'moon', '情感与思维', ['overview'],
    '心思细腻,情绪与想法紧密相连,善于表达感受;课题是情绪化的思考。',
    '理性与感受常有冲突,想法随情绪摇摆,易焦虑多话;练习分辨事实与感受。',
    '情理兼顾、沟通富同理心,记忆力好,利写作、教学与咨询。'],
  ['moon', 'venus', '情感与爱', ['marriage', 'overview'],
    '温柔亲切、重视和谐与美感,情感表达自然;课题是依赖与讨好。',
    '情感需求与恋爱期待之间有落差,易为取悦他人委屈自己;学习表达真实需要。',
    '人缘好、懂得照顾与被照顾,审美与生活品味佳,感情和顺。'],
  ['mars', 'moon', '情感与行动', ['overview', 'health'],
    '情绪直接、反应快、保护欲强,有冲劲也易急躁;课题是情绪冲动。',
    '情绪易被激惹、与亲近之人起冲突,压力下易爆发;以运动与直接沟通疏导。',
    '情感有行动力,勇于为所爱之人付出,热情与执行力兼具。'],
  ['jupiter', 'moon', '情感与丰盛', ['overview', 'family'],
    '乐观慷慨、情感丰沛,善于照顾与给予;课题是情绪性的放纵(饮食、消费)。',
    '情感需求大、易过度承诺或放纵,期待过高;学习节制与务实。',
    '心胸宽广、得人缘与家庭福荫,情绪恢复力强。'],
  ['moon', 'saturn', '情感与责任', ['overview', 'family', 'health'],
    '情感内敛、早熟懂事,安全感需靠自己建立;课题是情感压抑与孤独感。',
    '情感表达受限、易感到不被支持,对自己苛刻;学习接纳脆弱、寻求支持。',
    '情绪稳定、可靠负责,能在困难中坚持,给人踏实的安全感。'],
  ['moon', 'uranus', '情感与自由', ['overview', 'marriage'],
    '情绪多变、需要空间与独立,直觉敏锐;课题是情感疏离与不安定。',
    '情感生活多突变,渴望亲密又害怕束缚;学习在关系中协商自由。',
    '情感开放、包容差异,适应力强,对新事物反应敏捷。'],
  ['moon', 'neptune', '情感与理想', ['overview', 'health'],
    '敏感、富同理心与想象力,情绪易被环境感染;课题是界限模糊与逃避。',
    '情绪易受他人影响、理想化后失望,需防依赖与混乱;建立健康界限。',
    '直觉与同理心强,适合艺术、疗愈与助人工作,心地柔软。'],
  ['moon', 'pluto', '情感与深层转化', ['overview', 'family'],
    '情感强烈深刻、洞察人心,情绪有极端倾向;课题是控制与执念。',
    '情感中常有权力拉扯与危机,早年情感经历深刻;学习放手与重建信任。',
    '情感有深度与再生力,善于陪伴他人度过危机,心理洞察佳。'],
  ['mars', 'mercury', '思维与行动', ['overview', 'career'],
    '思维敏捷、言辞犀利,善辩论与决断;课题是口舌之争与急于下结论。',
    '言语易带火气,争论多、思虑急躁;学习先听后说。',
    '想到就做、执行力强,说服力与行动力兼备。'],
  ['jupiter', 'mercury', '思维与视野', ['career', 'overview'],
    '视野开阔、乐于学习与分享,善讲故事与教学;课题是大而化之。',
    '想法多而难聚焦,易夸大或忽略细节;学习核对与精简。',
    '学习力强、表达有说服力,利教育、出版、法律与传播。'],
  ['mercury', 'saturn', '思维与结构', ['career', 'overview'],
    '思维严谨、深思熟虑,擅长系统化与专业钻研;课题是悲观与表达拘谨。',
    '自我怀疑与学习压力,早年沟通或学业受挫,后天以勤补拙;课题是消极思维。',
    '务实有条理、专注力强,利研究、工程、管理与写作。'],
  ['mercury', 'uranus', '思维与革新', ['career', 'overview'],
    '思维跳跃、原创、反应极快,常有灵光一现;课题是神经紧张与不耐烦。',
    '想法激进、易与常规冲突,注意力分散;学习把灵感落地。',
    '创新思维与科技天赋,善于发明与解决新问题。'],
  ['mercury', 'neptune', '思维与想象', ['career', 'overview'],
    '想象力丰富、富诗意与直觉,擅长艺术表达;课题是思路模糊、易被误解。',
    '思维易混乱或被误导,沟通中常有误会;重要事项务必书面确认。',
    '直觉与创意兼备,利文学、音乐、设计与心理工作。'],
  ['mercury', 'pluto', '思维与洞察', ['career', 'overview'],
    '思维深刻、善于研究与看穿本质,言辞有说服力;课题是多疑与执念。',
    '思想上较真、易陷入权力性争论,心思重;学习放下非黑即白。',
    '研究、调查与心理分析能力强,善于发现隐藏的信息。'],
  ['mars', 'venus', '爱与欲望', ['marriage', 'overview'],
    '热情有魅力、爱恨分明,吸引力强;课题是冲动与占有。',
    '情感与欲望之间拉扯,关系中激情与冲突并存;学习在热情中保持尊重。',
    '爱与行动协调,懂得追求也懂得享受,创造力与魅力兼具。'],
  ['jupiter', 'venus', '爱与丰盛', ['marriage', 'wealth'],
    '慷慨亲和、人缘与财缘俱佳,享受生活;课题是放纵与浪费。',
    '对爱与享受期待过高,易过度消费或过度承诺;学习节制。',
    '社交顺利、审美与品味佳,易得贵人与财富机遇。'],
  ['saturn', 'venus', '爱与责任', ['marriage', 'wealth'],
    '对感情认真谨慎、重承诺,常晚熟或与年长者结缘;课题是怕被拒绝、情感冷淡。',
    '情感中的匮乏感与压力,易因自我价值感低而退缩;学习自我肯定。',
    '感情稳定长久,审美古典、理财务实,重视忠诚与责任。'],
  ['uranus', 'venus', '爱与自由', ['marriage'],
    '恋爱观前卫、需要自由与新鲜感,易吸引非常规的关系;课题是不稳定。',
    '感情多突变、聚散快,渴望刺激又需要稳定;学习在关系中协商空间。',
    '审美独特、交友广泛,能在关系中保持友谊与自由。'],
  ['neptune', 'venus', '爱与理想', ['marriage'],
    '浪漫、富艺术感,追求灵魂伴侣式的爱;课题是理想化与失望。',
    '易在感情中迷失或受骗,为爱牺牲;建立清醒的界限。',
    '艺术与音乐天赋,同情心强,爱得温柔包容。'],
  ['pluto', 'venus', '爱与深层转化', ['marriage'],
    '爱得深刻强烈,吸引力具压倒性;课题是嫉妒与控制。',
    '感情中有权力拉扯与执念,经历深刻的关系转化;学习放手与信任。',
    '情感有深度与忠诚,能在关系中共同成长与转化。'],
  ['jupiter', 'mars', '行动与扩张', ['career', 'overview'],
    '精力充沛、敢于冒险,行动力与信心兼备;课题是过度冒进。',
    '行动过度、易冲动冒险或承诺过多;学习评估风险。',
    '行动有方向且多顺势,利体育、创业、开拓与倡导。'],
  ['mars', 'saturn', '行动与约束', ['career', 'health'],
    '耐力与纪律强,能长期坚持艰苦工作;课题是压抑的愤怒与挫败感。',
    '行动常受阻、时机不顺,易积压怒气或过度苛求;学习在规则中有序推进,留意运动与工作安全。',
    '执行力稳健、有策略,能在压力下持续工作,利工程、管理与专业技术。'],
  ['mars', 'uranus', '行动与突变', ['overview', 'health'],
    '行动突然、勇于冒险与创新,爆发力强;课题是鲁莽与意外。',
    '冲动与叛逆,易突发冲突或意外;学习在行动前停顿,注意安全。',
    '行动敏捷创新,善于在变化中把握机会。'],
  ['mars', 'neptune', '行动与理想', ['overview', 'health'],
    '为理想或信念而行动,富艺术与灵性动力;课题是方向不清与精力分散。',
    '行动目标模糊、易被误导或精力透支;明确目标、保护体力。',
    '行动带有同理心与灵感,利艺术表演、助人与公益。'],
  ['mars', 'pluto', '行动与力量', ['career', 'overview'],
    '意志极强、能量巨大,敢于面对危机;课题是控制与过度强硬。',
    '权力斗争与强烈对抗,压力下爆发力惊人;学习以建设性方式使用力量。',
    '坚韧专注、再生力强,适合高强度、需要毅力的事业。'],
  ['jupiter', 'saturn', '扩张与收缩', ['career', 'fortune'],
    '理想与现实结合,善于建立长期结构(约 20 年一合,带世代色彩);课题是在保守与扩张间取舍。',
    '机遇与限制交替,扩张与谨慎之间摇摆;学习在稳健中求成长。',
    '长远规划与务实成长兼顾,事业稳步上升。'],
];

const pairEntry = (a: string, b: string, nature: Nature, theme: string, topics: Topic[], text: string): KnowledgeEntry =>
  entry({
    id: `astro.aspect.${nature}.${a}.${b}`,
    domain: 'astro',
    entities: ['astro', 'aspect', nature, a, b],
    topics,
    summary: `${PLANET_ZH[a]}${PLANET_ZH[b]}${NATURE_ZH[nature]}:${text}`,
    detail: `${PLANET_ZH[a]}主${CORE[a]},${PLANET_ZH[b]}主${CORE[b]},二者相位关乎「${theme}」。${NATURE_DESC[nature]}。${text}容许度越小(越精确)作用越强;两星的星座、宫位与尊贵状态决定这一相位在何处、以何种质量表现。`,
    source: { level: 'modern', ref: '现代心理占星相位释义(参考 Sue Tompkins《Aspects in Astrology》等通行体系)' },
    confidence: 0.6,
    guidance: {
      focus: ['以容许度小者为重,说明两星所落宫位(事件领域)'],
      nuance: ['外行星参与的相位若为同龄人共有(如外行星彼此),个人化程度低'],
      avoid: ['硬相位不作凶断,表述为张力与成长动力', '禁止「注定」「必然」类断言'],
    },
  });

const PAIR_ENTRIES: KnowledgeEntry[] = PAIRS.flatMap(([a, b, theme, topics, conj, hard, soft]) => [
  pairEntry(a, b, 'conj', theme, topics, conj),
  pairEntry(a, b, 'hard', theme, topics, hard),
  pairEntry(a, b, 'soft', theme, topics, soft),
]);

/** 几何上只可能成合相(或合/六合)的内行星组合 */
const PARTIAL: KnowledgeEntry[] = [
  pairEntry('mercury', 'sun', 'conj', '思维与自我', ['overview', 'career'],
    '思维与自我认同紧密相连,学习、表达与沟通是核心;日水过近(燃烧)时宜借他人反馈看清自己的想法。'),
  pairEntry('sun', 'venus', 'conj', '自我与爱', ['overview', 'marriage'],
    '亲和有魅力、重视美感与和谐,自我价值与关系紧密相连;课题是过度在意他人评价。'),
  pairEntry('mercury', 'venus', 'conj', '思维与审美', ['overview', 'career'],
    '言辞优雅、善于以美感与协调表达,利艺术、设计、外交与文字工作。'),
  pairEntry('mercury', 'venus', 'soft', '思维与审美', ['overview', 'career'],
    '沟通圆融、品味佳,擅长以温和方式说服他人。'),
];

// ------------------------------------------------------------ 行星合上升 / 合天顶
const ASC: Record<string, string> = {
  sun: '存在感强、自信外放,自我表达直接成为外在形象。',
  moon: '情绪外显、亲和敏感,气质柔和,易受环境影响。',
  mercury: '机灵健谈、反应快,给人聪明活泼的印象。',
  venus: '外貌与气质有魅力,亲和优雅,人缘好。',
  mars: '精力充沛、直接果断,外表有冲劲;易急躁,留意头面部小伤。',
  jupiter: '乐观大方、气场宽厚,易得人缘与机遇;留意体重与过度承诺。',
  saturn: '稳重严肃、早熟内敛,随年龄增长更有威信。',
  uranus: '个性鲜明、特立独行,外在形象前卫,生活多变。',
  neptune: '气质朦胧、富艺术感与同理心,易被他人投射期待;留意界限。',
  pluto: '气场强、洞察深,有神秘感与威慑力;一生经历深刻转化。',
};
const MC: Record<string, string> = {
  sun: '渴望成就与公众认可,适合领导与公众角色。',
  moon: '事业与公众情感相连,适合照顾、服务大众或面对公众的职业;事业随时机与情绪起伏。',
  mercury: '以沟通、写作、教学与信息为事业核心。',
  venus: '以艺术、美学、外交、服务或人际为事业,公众形象讨喜。',
  mars: '事业上积极进取、竞争心强,适合开拓、竞技、工程与领导;留意与上级的冲突。',
  jupiter: '事业易得机遇与声望,适合教育、法律、出版与国际事务。',
  saturn: '事业心重、晚成而稳固,经由长期努力获得权威;课题是对失败的恐惧。',
  uranus: '事业多变、走非传统路径,适合科技、创新与改革型工作。',
  neptune: '事业带理想与艺术色彩,适合艺术、疗愈、公益;方向可能多变或模糊。',
  pluto: '追求影响力与掌控,适合研究、危机处理、金融与权力核心;经历事业的重大转化。',
};
const angleEntry = (angle: 'ascendant' | 'midheaven', planet: string, text: string): KnowledgeEntry => {
  const [a, b] = [angle, planet].sort() as [string, string];
  const asc = angle === 'ascendant';
  return entry({
    id: `astro.aspect.conj.${a}.${b}`,
    domain: 'astro',
    entities: ['astro', 'aspect', 'conj', a, b],
    topics: asc ? ['overview', 'health'] : ['career', 'overview'],
    summary: `${PLANET_ZH[planet]}合${asc ? '上升' : '天顶'}:${text}`,
    detail: `${asc ? '上升点为东方地平线,代表外在气质、身体与人生取径' : '天顶为子午线最高点,代表事业方向、社会地位与公众形象'};行星紧合${asc ? '上升' : '天顶'}即为「角宫强星」,其性质(${CORE[planet]})在${asc ? '个人形象与生活方式' : '事业与公众角色'}上格外显著。${text}`,
    source: { level: 'modern', ref: '传统占星「角宫行星」力量论与现代释义' },
    confidence: 0.62,
    guidance: {
      focus: ['容许度越小越显著;出生时间不准时上升/天顶相位须保守'],
      nuance: ['需准确出生时间与出生地'],
      avoid: ['外貌、健康只作倾向,不作诊断或定论'],
    },
  });
};
const ANGLE_ENTRIES: KnowledgeEntry[] = [
  ...Object.entries(ASC).map(([p, t]) => angleEntry('ascendant', p, t)),
  ...Object.entries(MC).map(([p, t]) => angleEntry('midheaven', p, t)),
];

// ------------------------------------------------------------ 慢行星对(世代/半世代相位,不分性质)
const SLOW_PAIRS: [a: string, b: string, cycle: string, text: string][] = [
  ['jupiter', 'uranus', '约 14 年一合', '信念与革新相连:突如其来的机会、追求思想自由,利创新、科技与改革;课题是好高骛远与不安定。'],
  ['jupiter', 'neptune', '约 13 年一合', '信念与理想相连:慈悲、宗教艺术与灵性追求,想象力宽广;课题是过度理想化、轻信与逃避现实。'],
  ['jupiter', 'pluto', '约 12–13 年一合', '扩张与权力相连:雄心、资源整合与影响力追求,善于做大;课题是对权力与财富的执念。'],
  ['saturn', 'uranus', '约 45 年一合', '传统与变革之间的张力:在旧结构中求新,或以纪律落实创新;课题是保守与反叛的摆荡。'],
  ['neptune', 'saturn', '约 36 年一合', '现实与理想之间的拉扯:把梦想落地的能力,或对现实结构的幻灭;课题是界限与信念的重建。'],
  ['pluto', 'saturn', '约 33–38 年一合', '结构与权力的深层重组:韧性强、能承受高压;课题是控制、恐惧与对权威的执着。'],
  ['neptune', 'uranus', '约 171 年一合(最近 1993 年)', '世代性的理想与科技革新相结合,带集体意识的色彩,个人化程度低。'],
  ['pluto', 'uranus', '约 127 年一合(1960 年代中期合相)', '世代性的革命与转化冲动,集体层面的剧变主题,个人化程度低。'],
  ['neptune', 'pluto', '约 492 年一合;20 世纪中叶以来长期维持六合', '几乎为同时代所有人共有的世代背景相位,个人解读意义很小。'],
];
const SLOW_ENTRIES: KnowledgeEntry[] = SLOW_PAIRS.map(([a, b, cycle, text]) =>
  entry({
    id: `astro.aspect.slow.${a}.${b}`,
    domain: 'astro',
    entities: ['astro', 'aspect', a, b],
    topics: ['overview', 'fortune'],
    summary: `${PLANET_ZH[a]}与${PLANET_ZH[b]}相位(${cycle}):${text}`,
    detail: `两颗慢行星之间的相位持续数月至数年,为同龄人共有的世代/半世代背景(${cycle})。${text}只有当其中一星紧邻个人点(日、月、上升、天顶)或为命主星时,才具个人意义。`,
    source: { level: 'modern', ref: '现代占星世代相位与行星循环释义(参考 Richard Tarnas《Cosmos and Psyche》2006)' },
    confidence: 0.45,
    guidance: {
      focus: ['仅在该相位触及个人点或命主星时展开'],
      nuance: ['世代相位个人化程度低'],
      avoid: ['不作个人吉凶判断'],
    },
  }),
);

// ------------------------------------------------------------ 行星与四轴的冲/刑/拱
const AXIS_ENTRIES: KnowledgeEntry[] = [
  entry({
    id: 'astro.aspect.opposition.ascendant', domain: 'astro',
    entities: ['astro', 'aspect', 'opposition', 'ascendant'], topics: ['marriage', 'overview'],
    summary: '行星冲上升(即合下降点):该行星的性质常经由伴侣、合作者或对手体现,关系是这股能量的主要舞台。',
    detail: '冲上升等于落在下降点(第七宫宫首)附近。下降点代表他人、伴侣、合作与公开对手:吉星在此多得贵人型伴侣与合作助力,凶星或外行星在此则关系课题更突出(如土星重承诺而晚成、天王星需要空间)。解读时以该行星的本质与尊贵状态为准。',
    source: { level: 'annotated', ref: '传统占星四轴(Angles)理论;William Lilly《Christian Astrology》(1647)第七宫论' },
    confidence: 0.6,
    guidance: { focus: ['说明是哪颗行星,以及它带入关系的特质'], nuance: ['需准确出生时间'], avoid: ['不据此断婚姻成败'] },
  }),
  entry({
    id: 'astro.aspect.square.ascendant', domain: 'astro',
    entities: ['astro', 'aspect', 'square', 'ascendant'], topics: ['overview', 'health'],
    summary: '行星刑上升:该行星的能量与个人取向、外在表现之间有摩擦,常落在天顶/天底轴附近,牵动事业与家庭的取舍。',
    detail: '刑上升的行星多位于天顶或天底一带,其议题(事业名望或家庭根基)会对个人的自我表现施加压力,也是推动个人成长的动力。需准确出生时间。',
    source: { level: 'modern', ref: '现代占星四轴相位释义' },
    confidence: 0.5,
    guidance: { focus: ['与天顶/天底议题合看'], nuance: ['需准确出生时间'], avoid: ['硬相位不作凶断'] },
  }),
  entry({
    id: 'astro.aspect.soft.ascendant', domain: 'astro',
    entities: ['astro', 'aspect', 'soft', 'ascendant'], topics: ['overview'],
    summary: '行星拱/六合上升:该行星的特质容易融入个人风格与外在表现,是自然可用的个人资源。',
    detail: '与上升成三分或六分的行星,其能量与个人取向协调流动,常被他人视为此人的自然特质。需准确出生时间。',
    source: { level: 'modern', ref: '现代占星四轴相位释义' },
    confidence: 0.5,
    guidance: { focus: ['说明可直接运用的个人资源'], nuance: ['需准确出生时间'], avoid: ['不夸大柔相位的作用'] },
  }),
  entry({
    id: 'astro.aspect.opposition.midheaven', domain: 'astro',
    entities: ['astro', 'aspect', 'opposition', 'midheaven'], topics: ['family', 'overview'],
    summary: '行星冲天顶(即合天底):该行星的性质深植于家庭、根源与内在生活,是安全感的基础,也影响晚年与居所。',
    detail: '天底(第四宫宫首)代表家庭、父母、家宅与心理根基。行星合天底时,其议题首先在原生家庭与私人生活中展开,再间接影响事业(天顶)方向。需准确出生时间。',
    source: { level: 'annotated', ref: '传统占星四轴(Angles)理论;第四宫论父母、田宅与晚境' },
    confidence: 0.58,
    guidance: { focus: ['与家庭、居所与内在安全感联系'], nuance: ['需准确出生时间'], avoid: ['不断言具体家庭事件'] },
  }),
  entry({
    id: 'astro.aspect.square.midheaven', domain: 'astro',
    entities: ['astro', 'aspect', 'square', 'midheaven'], topics: ['career'],
    summary: '行星刑天顶:该行星的议题与事业方向之间存在张力,常要求在个人需要/伴侣关系与社会角色之间取得平衡。',
    detail: '刑天顶的行星多位于上升或下降附近,个人形象或伴侣关系会对事业选择施加压力,也会成为推动事业调整的动力。需准确出生时间。',
    source: { level: 'modern', ref: '现代占星四轴相位释义' },
    confidence: 0.5,
    guidance: { focus: ['说明事业与个人/关系之间的平衡课题'], nuance: ['需准确出生时间'], avoid: ['硬相位不作凶断'] },
  }),
  entry({
    id: 'astro.aspect.soft.midheaven', domain: 'astro',
    entities: ['astro', 'aspect', 'soft', 'midheaven'], topics: ['career'],
    summary: '行星拱/六合天顶:该行星的特质能顺畅地转化为事业资源与公众形象。',
    detail: '与天顶成三分或六分的行星,其能力较易被社会认可并用于职业发展。需准确出生时间。',
    source: { level: 'modern', ref: '现代占星四轴相位释义' },
    confidence: 0.5,
    guidance: { focus: ['指出可用于事业的天赋'], nuance: ['需准确出生时间'], avoid: ['不夸大柔相位的作用'] },
  }),
];

// ------------------------------------------------------------ 行星合/冲北交点
const NODE_ENTRIES: KnowledgeEntry[] = [
  entry({
    id: 'astro.aspect.conjunction.northNode', domain: 'astro',
    entities: ['astro', 'aspect', 'conjunction', 'northNode'], topics: ['overview', 'fortune'],
    summary: '行星合北交点:该行星的性质与人生成长方向紧密相连,是需要主动开发、带来扩展的能力。',
    detail: '北交点(月亮升交点)在现代占星中常被视为成长方向与新课题所在。行星与之相合,表示这颗行星所代表的能力在人生中被突出,初时可能生疏,经练习后带来成长与机会。传统占星则视北交点有扩大作用(与吉星合则增吉,与凶星合则增其难)。',
    source: { level: 'modern', ref: '月交点现代释义;传统占星北交点「增益」之说' },
    confidence: 0.5,
    guidance: { focus: ['说明该行星代表的成长方向'], nuance: ['月交点的业力式解读属现代流派观点'], avoid: ['不作宿命或前世断言'] },
  }),
  entry({
    id: 'astro.aspect.opposition.northNode', domain: 'astro',
    entities: ['astro', 'aspect', 'opposition', 'northNode'], topics: ['overview'],
    summary: '行星冲北交点(即合南交点):该行星代表的能力已相当熟悉、容易依赖,课题是在舒适区与成长之间取得平衡。',
    detail: '冲北交点等于合南交点。现代释义视南交点为熟悉的模式与天赋,也是容易过度依赖之处;传统占星视南交点有消减作用。解读时以「善用旧有能力、同时向北交点方向成长」为主。',
    source: { level: 'modern', ref: '月交点现代释义;传统占星南交点「消减」之说' },
    confidence: 0.48,
    guidance: { focus: ['说明熟悉的能力与需要突破的惯性'], nuance: ['月交点的业力式解读属现代流派观点'], avoid: ['不作宿命或前世断言'] },
  }),
];

export const ASTRO_ASPECT_ENTRIES: KnowledgeEntry[] = [
  ...PAIR_ENTRIES, ...PARTIAL, ...ANGLE_ENTRIES, ...SLOW_ENTRIES, ...AXIS_ENTRIES, ...NODE_ENTRIES,
];
