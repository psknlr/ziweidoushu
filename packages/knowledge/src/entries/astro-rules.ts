/**
 * 星座(西洋占星)专业规则条目:与 @ziwei/core astroSignals / astroRuleSignals 扩展维度对齐。
 *
 * 实体约定(subset 匹配:条目实体 ⊆ 信号实体即命中):
 * - ['astro','jupiter'|'saturn',<星座>]             社会行星落座
 * - ['astro','moonHouse',<1-12>]                     月亮宫位(整宫制)
 * - ['astro','ruler',<古典行星>]                     命主星(上升守护)
 * - ['astro','stellium']                             星群(通用)
 * - ['astro','dignity',<行星>,<domicile|exaltation|detriment|fall>]  庙旺陷弱
 * - ['astro','sect',<day|night>]                     宗派
 * - ['astro','peregrine'] / ['astro','joy',<行星>] / ['astro','cazimi'|'combust'|'underBeams']
 * - ['astro','oob'] / ['astro','retrograde',<行星>] / ['astro','reception'] / ['astro','lot','fortune'|'spirit']
 *
 * 依据:托勒密《四书》(Tetrabiblos)庙旺表;William Lilly《Christian Astrology》(1647)偶然尊贵与
 * 燃烧(日核心 17′、燃烧 8°30′、日光下 17°)、互容;希腊化占星宗派、喜乐宫与希腊点(Vettius Valens《Anthology》,
 * Chris Brennan《Hellenistic Astrology》2017 转述);出界为现代赤纬研究(Kt Boehrer《Declination: The Other Dimension》)。
 * 一律以「倾向与课题」表述,陷弱、燃烧、逆行皆不作凶断。
 */
import { entry } from './builder.js';
import type { KnowledgeEntry, Topic } from '../schema.js';

const classic = (ref: string) => ({ level: 'classic' as const, ref });
const annotated = (ref: string) => ({ level: 'annotated' as const, ref });
const modern = (ref: string) => ({ level: 'modern' as const, ref });

const SIGN_ZH: Record<string, string> = {
  aries: '白羊座', taurus: '金牛座', gemini: '双子座', cancer: '巨蟹座', leo: '狮子座', virgo: '处女座',
  libra: '天秤座', scorpio: '天蝎座', sagittarius: '射手座', capricorn: '摩羯座', aquarius: '水瓶座', pisces: '双鱼座',
};
const SIGNS = Object.keys(SIGN_ZH);

const ASTRO_GUIDE = {
  nuance: ['星座与宫位是倾向与舞台,须与相位、尊贵和宫主星合看'],
  avoid: ['禁止「注定」「必然」「不适合」类断言', '陷弱、刑冲、逆行不作凶断,表述为功课与成长方向'],
};

// ------------------------------------------------------------ 木星 / 土星落座
const JUPITER: Record<string, string> = {
  aries: '以开创与勇气获得成长,机会多来自主动出击与率先尝试;课题是过度自信与冒进。',
  taurus: '在稳健积累中扩张,重视物质安全与享受,信念务实;课题是安于舒适、以占有衡量富足。',
  gemini: '多学多问,信息、语言与人脉带来机会(木星落陷:智慧重广度而非深度);课题是浅尝辄止、信念分散。',
  cancer: '慈悲护持、家庭与情感滋养是福分来源(木星擢升:善意被放大);课题是过度保护与溺爱。',
  leo: '慷慨大方,以创造、表演与领导赢得机会;课题是好大喜功、需要被仰望。',
  virgo: '在技艺、细节与服务中成长,通过精益求精获得认可(木星落陷:扩张受精细所限);课题是因小失大、过度挑剔。',
  libra: '合作、公平与人际网络带来机遇,善于斡旋;课题是为维持和谐而失去原则。',
  scorpio: '在深度研究、资源整合与心理洞察中扩张,善于危中取机;课题是控制欲与非黑即白。',
  sagittarius: '信念、远行、教育与哲思是福源(木星入庙:扩张最为自然);课题是说教、过度乐观与承诺过多。',
  capricorn: '在责任、结构与长期规划中稳步成长,机会需靠实绩换取(木星落弱:乐观受现实约束);课题是功利与悲观。',
  aquarius: '理想主义、社群与创新带来机会,重视平等与未来;课题是理念空泛、情感疏离。',
  pisces: '慈悲、灵性与想象力是福源(木星入庙:宽厚包容);课题是界限模糊、逃避现实。',
};
const SATURN: Record<string, string> = {
  aries: '行动与独立性的功课:急与慢之间反复拉扯,需学耐心与有序开创(土星落弱)。',
  taurus: '物质安全与自我价值的功课:对匮乏的焦虑促成稳健积累,需学会在拥有中放松。',
  gemini: '沟通与学习的功课:思维严谨、表达谨慎甚至自我审查,通过系统学习建立自信。',
  cancer: '情感安全与家庭的功课:早年情感表达受限或家庭责任重,需学会表达与接受照顾(土星落陷)。',
  leo: '自我表现与被认可的功课:渴望被看见又怕犯错,需在长期创作与领导中建立真实自信(土星落陷)。',
  virgo: '工作、健康与完美主义的功课:严谨务实,易过度焦虑与自责,需在标准与弹性间平衡。',
  libra: '关系与公平的功课:重承诺与契约,关系中的成熟与责任感是力量(土星擢升)。',
  scorpio: '亲密、信任与共享资源的功课:面对控制与恐惧,在深度关系中学会托付与放手。',
  sagittarius: '信念与意义的功课:从教条走向自己验证过的智慧,学业与远行常伴随长期责任。',
  capricorn: '事业结构与责任的功课:自律、抱负与耐力强(土星入庙),需防过度严苛与只问成果。',
  aquarius: '群体与理念的功课:系统思维与原则感强(土星入庙),需防理性过度、情感疏离。',
  pisces: '界限与信仰的功课:把灵感与同理心落地成结构,处理模糊、无力感与牺牲倾向。',
};
const SOCIAL_SIGN_ENTRIES: KnowledgeEntry[] = [
  ...SIGNS.map((s) =>
    entry({
      id: `astro.jupiter.${s}`, domain: 'astro', entities: ['astro', 'jupiter', s], topics: ['overview', 'career', 'fortune'],
      summary: `木星${SIGN_ZH[s]}:${JUPITER[s]}`,
      detail: `木星主信念、扩张、机遇与慷慨,其星座显示「以什么方式成长、在哪类经验中得福」。${SIGN_ZH[s]}木星:${JUPITER[s]}木星约 12 年绕行一周,同龄人多同星座,个人化程度须看其宫位与相位。`,
      source: annotated('托勒密《四书》木星性质与庙旺表;现代心理占星通行释义'), confidence: 0.62,
      guidance: { focus: ['结合木星所在宫位说明机遇领域'], ...ASTRO_GUIDE },
    }),
  ),
  ...SIGNS.map((s) =>
    entry({
      id: `astro.saturn.${s}`, domain: 'astro', entities: ['astro', 'saturn', s], topics: ['overview', 'career', 'health'],
      summary: `土星${SIGN_ZH[s]}:${SATURN[s]}`,
      detail: `土星主责任、结构、界限与时间的考验,其星座显示「在哪种品质上需要长期修炼、并最终成为专业与权威」。${SIGN_ZH[s]}土星:${SATURN[s]}土星约 29.5 年绕行一周,土星回归(约 29、58 岁)是检验这一课题的节点。`,
      source: annotated('托勒密《四书》土星性质与庙旺表;现代心理占星通行释义'), confidence: 0.62,
      guidance: { focus: ['结合土星所在宫位说明长期功课的领域'], ...ASTRO_GUIDE },
    }),
  ),
];

// ------------------------------------------------------------ 月亮宫位
const MOON_HOUSE: [string, string, Topic[]][] = [
  ['情绪外显、感受直接写在脸上,自我形象随心情起伏;需要被看见与被照顾。', '月亮在命宫(1 宫)的人敏感而有亲和力,情绪即行动的起点;宜觉察情绪对决策的影响。', ['overview', 'health']],
  ['安全感来自物质与资源的稳定,情绪与金钱、饮食相连;储蓄与收藏有安抚作用。', '月亮在 2 宫:财务状况直接影响情绪,花钱与囤积都可能是情绪调节;宜建立稳定的储备与价值感。', ['wealth', 'overview']],
  ['情绪通过交流、书写与学习疏解,与兄弟姐妹、邻里关系亲近;好奇而易分心。(3 宫为月亮喜乐宫)', '月亮在 3 宫为其喜乐之位:日常沟通、短途往来与学习是情绪的出口;宜写作、对话、保持轻松的学习节奏。', ['overview', 'family']],
  ['情感深植于家庭与根源,恋家念旧,私人空间是充电所在;与母亲或主要照顾者联系深。', '月亮在 4 宫:家与归属感是情绪的核心,居所变动对情绪影响大;宜经营稳定舒适的生活空间。', ['family', 'overview']],
  ['情感通过创造、娱乐、恋爱与子女表达,需要乐趣与被欣赏;童心未泯。', '月亮在 5 宫:玩乐、艺术与恋爱滋养情绪,与子女情感连接强;宜保留创造与娱乐的时间。', ['marriage', 'family']],
  ['情绪与身体、工作习惯紧密相连,照顾他人与服务带来安全感;易因琐事焦虑。', '月亮在 6 宫:日常作息、饮食与工作秩序直接影响身心,情绪压力易体现为身体症状;宜规律作息、劳逸结合。', ['health', 'career']],
  ['情感需求投射在伴侣与合作者身上,需要陪伴与回应;关系是情绪的镜子。', '月亮在 7 宫:一对一关系带来安全感,也易随伴侣情绪起伏;宜在关系中清楚表达需要、保持自我。', ['marriage']],
  ['情绪深沉、敏感于他人未说出口的部分,亲密、信任与共享资源是情绪课题;具心理洞察力。', '月亮在 8 宫:情感强烈而私密,经历危机后的重建是成长方式;宜在安全关系中逐步敞开,关注财务共享的边界。', ['marriage', 'wealth', 'health']],
  ['情感寄托于信念、远方与学习,需要意义感与开阔的视野;旅行与哲思能疗愈。', '月亮在 9 宫:异地、留学、宗教哲学与高等教育牵动情绪;宜给生活留出探索与远行的空间。', ['overview', 'career']],
  ['公众形象与事业中投入大量情感,事业起伏影响情绪;常从事照顾型或面向大众的工作。', '月亮在 10 宫:声誉与社会角色是安全感来源,易受公众关注与评价影响;宜分清职业角色与私人情绪。', ['career']],
  ['朋友与社群是情绪港湾,在团体中找到归属;理想与人际网络滋养内心。', '月亮在 11 宫:友谊与共同愿景带来安全感;宜经营可依靠的圈子,防因群体情绪而摇摆。', ['overview', 'family']],
  ['情绪内隐,需要独处、睡眠与灵性滋养;同理心强,易吸收他人情绪。', '月亮在 12 宫:内在情感丰富却不易表达,独处与冥想是充电方式;宜建立健康的情绪出口与界限。', ['health', 'overview']],
];
const MOON_HOUSE_ENTRIES = MOON_HOUSE.map(([summary, detail, topics], i) =>
  entry({
    id: `astro.moonHouse.${i + 1}`, domain: 'astro', entities: ['astro', 'moonHouse', String(i + 1)], topics,
    summary: `月亮 ${i + 1} 宫:${summary}`,
    detail: `月亮主情绪需求、安全感与日常习惯,所在宫位显示「在哪个生活领域寻求安全感」。${detail}无出生地时为太阳整宫制,宫位断语降一档。`,
    source: modern('现代心理占星月亮宫位通行释义;喜乐宫依希腊化占星传统'), confidence: 0.62,
    guidance: { focus: ['与月亮星座、月相合看'], ...ASTRO_GUIDE },
  }),
);

// ------------------------------------------------------------ 命主星(上升守护)
const RULER: Record<string, [string, string]> = {
  sun: ['太阳', '上升狮子,命主太阳:人生取径以自我实现、创造与领导为纲;太阳所落宫位即主要舞台,其状态决定自信从何而来。'],
  moon: ['月亮', '上升巨蟹,命主月亮:人生取径随情绪、家庭与归属感而定;月亮所落宫位与月相显示一生最需经营的安全感来源。'],
  mercury: ['水星', '上升双子或处女,命主水星:以信息、学习、技能与沟通为取径;水星的星座、宫位与相位决定思维风格与职业方向。'],
  venus: ['金星', '上升金牛或天秤,命主金星:以关系、审美、价值与舒适为取径;金星状态影响人际、财务与感情的顺逆。'],
  mars: ['火星', '上升白羊或天蝎,命主火星:以行动、竞争、突破与掌控为取径;火星的宫位显示主要战场,其状态决定冲劲与耐力。'],
  jupiter: ['木星', '上升射手或双鱼,命主木星:以信念、扩张、教育与意义为取径;木星所落宫位是最容易得到帮助与机会的领域。'],
  saturn: ['土星', '上升摩羯或水瓶,命主土星:以责任、结构、耐力与长期目标为取径;早年多压力,随年龄增长而成熟有成。'],
};
const RULER_ENTRIES = Object.entries(RULER).map(([p, [name, text]]) =>
  entry({
    id: `astro.ruler.${p}`, domain: 'astro', entities: ['astro', 'ruler', p], topics: ['overview', 'career'],
    summary: `命主星${name}:${text}`,
    detail: `传统占星以上升星座的守护星为「命主星」(Lord of the Ascendant),它是全盘的掌舵者:其所落宫位指出人生主要发力领域,其本质尊贵(庙旺陷弱、三分、界、面)与偶然状态(角宫、燃烧、逆行)显示掌舵是否得力。${text}事实块「年主星/命主星本命状态」已列出其尊贵与偶然状态,宜据此说明「取径是否顺手、需要补什么」。`,
    source: classic('William Lilly《Christian Astrology》(1647)论命主星;希腊化占星上升守护'), confidence: 0.66,
    guidance: { focus: ['命主星宫位 = 人生舞台;尊贵与偶然状态 = 执行力'], ...ASTRO_GUIDE },
  }),
);

const STELLIUM_ENTRY = entry({
  id: 'astro.stellium', domain: 'astro', entities: ['astro', 'stellium'], topics: ['overview', 'career'],
  summary: '星群:三颗以上行星聚于同一星座,该星座的特质与所在宫位的领域成为人生焦点,能量集中而有偏重。',
  detail: '星群使某一星座的元素与模式被放大,往往构成性格的显著标签与天赋的集中处;同时也意味着其他领域相对被忽略。解读时:先说该星座特质,再看所在宫位(舞台)、星群中个人行星与外行星的组合(外行星多则带世代色彩),以及星座守护星(星群的「出口」)的状态。',
  source: modern('现代占星星群(Stellium)通行释义'), confidence: 0.62,
  guidance: { focus: ['星群所在宫位与星座守护星的状态'], ...ASTRO_GUIDE },
});

// ------------------------------------------------------------ 庙旺陷弱(32)
type Dig = 'domicile' | 'exaltation' | 'detriment' | 'fall';
const DIG_ZH: Record<Dig, string> = { domicile: '入庙', exaltation: '擢升(旺)', detriment: '落陷', fall: '落弱' };
const DIG_MEANING: Record<Dig, string> = {
  domicile: '入庙为「在自己家」:星性与星座一致,能力最稳定、最自主,资源可自给',
  exaltation: '擢升为「贵宾」:星性被高举与放大,表现突出而带理想化色彩',
  detriment: '落陷为「在对立之家」:星性与环境不合,需绕道表达,后天磨练后往往更具弹性',
  fall: '落弱为「被压低」:星性的自然表达受抑,需要刻意培养与外部支持',
};
const DIGNITIES: [planet: string, dig: Dig, signs: string, text: string][] = [
  ['sun', 'domicile', '狮子座', '自我表达自然有力,存在感与创造力是天赋;课题是傲气与需要被肯定。'],
  ['sun', 'exaltation', '白羊座', '开创与勇气被放大,行动本身就是自我证明;课题是急躁与独断。'],
  ['sun', 'detriment', '水瓶座', '自我认同融入群体与理念,个人光芒需透过原则与集体来表达;课题是疏离与固执己见。'],
  ['sun', 'fall', '天秤座', '自我常以他人回应为参照,擅长协调;课题是在关系中保持自己的中心与决断。'],
  ['moon', 'domicile', '巨蟹座', '情感细腻、滋养力强,安全感来自家与归属;课题是情绪化与过度保护。'],
  ['moon', 'exaltation', '金牛座', '情绪稳定、重感官与物质安全,能给人踏实的照顾;课题是固守与抗拒变化。'],
  ['moon', 'detriment', '摩羯座', '情感收敛,以责任与成就代替表达;课题是允许自己脆弱、接受照顾。'],
  ['moon', 'fall', '天蝎座', '情感浓烈而防御深,感受力强;课题是信任、放下与情绪的安全出口。'],
  ['mercury', 'domicile', '双子座或处女座(处女座兼擢升)', '思维敏捷、善于分析与沟通;双子重广度与信息,处女重精确与条理;课题是焦虑与过度思虑。'],
  ['mercury', 'detriment', '射手座或双鱼座(双鱼座兼落弱)', '思维宏观或直觉化,善讲道理或富联想,细节与精确表达需刻意训练;课题是粗疏或含糊。'],
  ['venus', 'domicile', '金牛座或天秤座', '审美、关系与价值感自然顺畅;金牛重感官与稳定,天秤重和谐与公平;课题是贪图舒适或回避冲突。'],
  ['venus', 'exaltation', '双鱼座', '爱与美被理想化,深具同理与包容;课题是界限模糊与为爱牺牲。'],
  ['venus', 'detriment', '天蝎座或白羊座', '爱的表达强烈直接(白羊)或深沉占有(天蝎),不走温和路线;课题是在激情中保持体贴与平衡。'],
  ['venus', 'fall', '处女座', '以实际服务与细节表达爱,对关系挑剔;课题是放下完美标准、接纳不完美。'],
  ['mars', 'domicile', '白羊座或天蝎座', '行动力与意志力纯粹有力;白羊直接迅猛,天蝎深沉持久;课题是冲动或执念。'],
  ['mars', 'exaltation', '摩羯座', '行动力被纪律与目标放大,耐力强、执行到位;课题是过度工作与功利。'],
  ['mars', 'detriment', '天秤座或金牛座', '行动需顾及关系与平衡(天秤)或节奏缓慢而坚持(金牛);课题是犹豫、被动攻击或固执。'],
  ['mars', 'fall', '巨蟹座', '行动受情绪驱动,保护欲强,怒气易压抑后爆发;课题是直接而健康地表达不满。'],
  ['jupiter', 'domicile', '射手座或双鱼座', '信念、慷慨与成长自然开展;射手重知识与远见,双鱼重慈悲与灵性;课题是过度乐观或放任。'],
  ['jupiter', 'exaltation', '巨蟹座', '善意、护持与家庭福分被放大;课题是溺爱与过度保护。'],
  ['jupiter', 'detriment', '双子座或处女座', '扩张力被细节与信息分散,智慧在广度与技艺;课题是只见树木不见森林。'],
  ['jupiter', 'fall', '摩羯座', '乐观受现实约束,机会需靠实绩换取,成长稳健而慢;课题是悲观与功利。'],
  ['saturn', 'domicile', '摩羯座或水瓶座', '责任感、结构力与耐力纯粹有力;摩羯重成就,水瓶重原则与系统;课题是严苛与冷漠。'],
  ['saturn', 'exaltation', '天秤座', '公正、契约与关系中的责任感被高举,长期关系中显成熟;课题是在规则中保留温度。'],
  ['saturn', 'detriment', '巨蟹座或狮子座', '在情感(巨蟹)或自我表现(狮子)领域承受压力与限制,需长期修炼成为力量;课题是情感封闭或怕被评价。'],
  ['saturn', 'fall', '白羊座', '主动与开创受限,急躁与迟疑交替;课题是耐心、有序地开拓。'],
  ['uranus', 'domicile', '水瓶座', '(现代守护)革新、独立与群体理想的能量顺畅,属世代特征;个人化须看宫位与相位。'],
  ['uranus', 'detriment', '狮子座', '(现代守护)革新与个人表现之间拉扯,属世代特征;个人化须看宫位与相位。'],
  ['neptune', 'domicile', '双鱼座', '(现代守护)灵感、慈悲与超越的能量顺畅,属世代特征;个人化须看宫位与相位。'],
  ['neptune', 'detriment', '处女座', '(现代守护)理想与务实之间拉扯,属世代特征;个人化须看宫位与相位。'],
  ['pluto', 'domicile', '天蝎座', '(现代守护)深层转化与权力议题突出,属世代特征;个人化须看宫位与相位。'],
  ['pluto', 'detriment', '金牛座', '(现代守护)转化力量作用于物质与价值领域,属世代特征;个人化须看宫位与相位。'],
];
const PLANET_ZH: Record<string, string> = {
  sun: '太阳', moon: '月亮', mercury: '水星', venus: '金星', mars: '火星', jupiter: '木星', saturn: '土星',
  uranus: '天王星', neptune: '海王星', pluto: '冥王星',
};
const PLANET_CORE: Record<string, string> = {
  sun: '自我认同、意志与生命力', moon: '情绪需求、安全感与习惯', mercury: '思维、沟通与学习', venus: '爱、审美与价值',
  mars: '行动、欲望与竞争', jupiter: '信念、扩张与机遇', saturn: '责任、结构与时间考验', uranus: '革新、独立与突变',
  neptune: '理想、灵感与界限消融', pluto: '深层转化、权力与重生',
};
const DIGNITY_ENTRIES = DIGNITIES.map(([planet, dig, signs, text]) => {
  const outer = planet === 'uranus' || planet === 'neptune' || planet === 'pluto';
  return entry({
    id: `astro.dignity.${planet}.${dig}`, domain: 'astro', entities: ['astro', 'dignity', planet, dig],
    topics: ['overview', 'career'],
    summary: `${PLANET_ZH[planet]}${DIG_ZH[dig]}(${signs}):${text}`,
    detail: `${PLANET_ZH[planet]}主${PLANET_CORE[planet]}。${DIG_MEANING[dig]}。${PLANET_ZH[planet]}在${signs}:${text}` +
      (outer ? '外行星庙陷为现代守护体系的延伸,传统五级尊贵不计,解读权重应低于七颗古典行星。' : '本质尊贵只说明「星性能否顺畅表达」,不等于吉凶;还须看三分性、界、面(事实块已列)与宫位、相位等偶然状态。'),
    source: outer ? modern('现代守护体系(天王守水瓶、海王守双鱼、冥王守天蝎)') : classic('托勒密《四书》I.17-19 庙旺表;Lilly《Christian Astrology》本质尊贵'),
    confidence: outer ? 0.55 : 0.68,
    guidance: { focus: ['先说星性,再说尊贵对表达方式的影响'], ...ASTRO_GUIDE },
  });
});

// ------------------------------------------------------------ 宗派
const SECT_ENTRIES: KnowledgeEntry[] = [
  entry({
    id: 'astro.sect.day', domain: 'astro', entities: ['astro', 'sect', 'day'], topics: ['overview', 'fortune'],
    summary: '日盘(太阳在地平线上):宗派光体为太阳;木星为本宗派吉星(最能给予助力),土星为本宗派凶星(压力较可驾驭),火星为逆宗派凶星(最需管理的课题)。',
    detail: '希腊化占星以出生时太阳在地平线上下分日盘与夜盘(宗派,Sect)。日盘中,同属日间宗派的木星、土星表现较「建设性」:木星的助益最可靠,土星的限制带来结构与成就;逆宗派的火星则较难驾驭,其所在宫位与所主事项(冲突、急躁、伤病、竞争)是需要主动管理的领域;金星为逆宗派吉星,助益较弱或较不稳定。太阳本身作为宗派光体,其状态对整体评估更重要。',
    source: annotated('Vettius Valens《Anthology》宗派论;Chris Brennan《Hellenistic Astrology》(2017)'), confidence: 0.66,
    guidance: { focus: ['点名逆宗派凶星火星的宫位与相位,给出管理建议'], ...ASTRO_GUIDE },
  }),
  entry({
    id: 'astro.sect.night', domain: 'astro', entities: ['astro', 'sect', 'night'], topics: ['overview', 'fortune'],
    summary: '夜盘(太阳在地平线下):宗派光体为月亮;金星为本宗派吉星(最能给予助力),火星为本宗派凶星(冲劲较可驾驭),土星为逆宗派凶星(最需管理的课题)。',
    detail: '夜盘中,同属夜间宗派的金星、火星表现较「建设性」:金星的助益最可靠,火星的冲劲较易转为勇气与行动;逆宗派的土星则较沉重,其所在宫位与所主事项(限制、延迟、孤立、恐惧)是需要长期面对的功课;木星为逆宗派吉星,助益较弱或较迟。月亮作为宗派光体,其星座、宫位与相位对全盘评估更重要。',
    source: annotated('Vettius Valens《Anthology》宗派论;Chris Brennan《Hellenistic Astrology》(2017)'), confidence: 0.66,
    guidance: { focus: ['点名逆宗派凶星土星的宫位与相位,给出长期功课建议'], ...ASTRO_GUIDE },
  }),
];

// ------------------------------------------------------------ 偶然状态
const JOY: Record<string, [number, string]> = {
  mercury: [1, '水星喜乐于 1 宫:思维与表达直接体现在个人形象上,机智善言、学习力强。'],
  moon: [3, '月亮喜乐于 3 宫(古称「女神之宫」):日常交流、短途往来与学习中情绪舒展。'],
  venus: [5, '金星喜乐于 5 宫(古称「好运之宫」):恋爱、创造与娱乐中魅力与快乐自然流露。'],
  mars: [6, '火星喜乐于 6 宫(古称「坏运之宫」):冲劲用于工作、技艺与解决问题,在劳作中最得其所。'],
  sun: [9, '太阳喜乐于 9 宫(古称「神之宫」):信念、远行、学问与精神追求使人发光。'],
  jupiter: [11, '木星喜乐于 11 宫(古称「好精灵之宫」):朋友、社群与愿景带来机遇与贵人。'],
  saturn: [12, '土星喜乐于 12 宫(古称「坏精灵之宫」):在幕后、独处与长期修炼中发挥耐力与深度。'],
};
const JOY_ENTRIES = Object.entries(JOY).map(([p, [h, text]]) =>
  entry({
    id: `astro.joy.${p}`, domain: 'astro', entities: ['astro', 'joy', p], topics: ['overview'],
    summary: text,
    detail: `希腊化占星的「喜乐宫」(Joys)为七颗古典行星各自最能自在发挥的宫位:水星 1、月亮 3、金星 5、火星 6、太阳 9、木星 11、土星 12;日间行星(太阳、木星、土星)喜于地平线上方,夜间行星(月亮、金星、火星)喜于下方。${PLANET_ZH[p]}落 ${h} 宫即得其喜乐,属偶然尊贵,该星所主之事在此领域较为顺手。`,
    source: annotated('希腊化占星喜乐宫(Valens、Firmicus 传统);Brennan《Hellenistic Astrology》转述'), confidence: 0.62,
    guidance: { focus: ['作为加分项点出,不单独定论'], ...ASTRO_GUIDE },
  }),
);

const SOLAR_ENTRIES: KnowledgeEntry[] = [
  entry({
    id: 'astro.cazimi', domain: 'astro', entities: ['astro', 'cazimi'], topics: ['overview'],
    summary: '日核心(Cazimi):行星与太阳相距 0°17′ 以内,如「坐在国王心中」,该星之事被太阳赋权、格外突出。',
    detail: 'Lilly 以行星距太阳 17′ 以内为 Cazimi,视为最强的偶然尊贵之一:行星不但不被燃烧,反而与太阳(意志、核心身份)合一,其所主之事成为人生核心能力。解读时把该行星的功能与太阳星座、宫位结合,视为天赋焦点。',
    source: classic('William Lilly《Christian Astrology》(1647)偶然尊贵表'), confidence: 0.66,
    guidance: { focus: ['说明该行星功能被核心身份「加持」'], ...ASTRO_GUIDE },
  }),
  entry({
    id: 'astro.combust', domain: 'astro', entities: ['astro', 'combust'], topics: ['overview', 'health'],
    summary: '燃烧(Combust):行星距太阳 8°30′ 以内,其功能被太阳的光芒遮蔽或同化,难以独立、客观地表达。',
    detail: '传统占星视燃烧为较重的偶然无力:行星如在烈日下看不见,所主之事(水星的思维沟通、金星的关系审美、火星的行动、木星的信念、土星的责任)与自我意志纠缠在一起,当事人对该领域缺少客观视角,或该领域被「自我」主导。现代解读:该功能需要退一步、借他人反馈来看清;燃烧并非凶,且太阳星座本身的力量因此更集中。',
    source: classic('William Lilly《Christian Astrology》(1647)燃烧 8°30′'), confidence: 0.64,
    guidance: { focus: ['点出该行星功能缺乏客观性,给出借助外部视角的建议'], ...ASTRO_GUIDE },
  }),
  entry({
    id: 'astro.underBeams', domain: 'astro', entities: ['astro', 'underBeams'], topics: ['overview'],
    summary: '在日光下(Under the Beams):行星距太阳 17° 以内,能见度降低,其功能较内敛、私密,需时间显现。',
    detail: '在日光下为较轻的偶然无力:行星接近太阳而不可见,所主之事倾向于在幕后进行、不易被他人看见,或需要较长时间才显露成果。出于日光(东出)与入于日光(西入)意义不同,前者渐显、后者渐隐,可作参考。',
    source: classic('William Lilly《Christian Astrology》(1647);希腊化占星「日光下」概念'), confidence: 0.6,
    guidance: { focus: ['作为轻度提示,不宜过度解读'], ...ASTRO_GUIDE },
  }),
  entry({
    id: 'astro.oob', domain: 'astro', entities: ['astro', 'oob'], topics: ['overview', 'career'],
    summary: '出界(Out of Bounds):行星赤纬超出太阳所能到达的最大赤纬(黄赤交角),其能量不受常规约束,表现独特、极端或非主流。',
    detail: '太阳的赤纬最多到达黄赤交角(约 23°26′),行星超出此界线即「出界」,如在国王的疆域之外行事。现代赤纬研究认为出界行星表现出原创性、天赋异禀或难以驾驭的特质:月亮出界情感强烈独特、水星出界思维跳脱、金星出界审美与恋爱观非常规、火星出界行动力爆发。宜把它视为「非标准的才能」,为其找到合适的出口。',
    source: modern('现代赤纬研究:Kt Boehrer《Declination: The Other Dimension》'), confidence: 0.58,
    guidance: { focus: ['点名出界行星,描述其「非常规」的表现'], ...ASTRO_GUIDE },
  }),
];

const RETRO: Record<string, string> = {
  mercury: '水星逆行:思维内省、反复推敲,擅长复盘、研究与修订;表达可能较慢或较迂回,重要沟通宜书面确认。',
  venus: '金星逆行:对爱与价值有独特而内在的标准,感情与审美不随大流;早年情感表达较含蓄,成熟后更清楚自己要什么。',
  mars: '火星逆行:行动力向内,先思后行,怒气易内化;擅长策略与持久战,宜学习直接而健康地表达需求。',
  jupiter: '木星逆行:信念与成长更多来自内在探索而非外界给予,重视个人哲学与内在意义。',
  saturn: '土星逆行:责任感与标准多源于内在,自我要求高、对权威有自己的定义,需防过度自责。',
};
const RETRO_ENTRIES = Object.entries(RETRO).map(([p, text]) =>
  entry({
    id: `astro.retrograde.${p}`, domain: 'astro', entities: ['astro', 'retrograde', p], topics: ['overview'],
    summary: text,
    detail: `逆行为地球视角下行星看似倒行的现象。传统占星将逆行列为偶然无力之一(行事迟缓、反复);现代心理占星则视为该行星功能「向内」运作:需要更多反思、更个人化的方式。${text}本命逆行不作凶断。`,
    source: annotated('Lilly《Christian Astrology》偶然无力表;现代心理占星逆行释义'), confidence: 0.6,
    guidance: { focus: ['强调「向内、反思、个人化」,不作凶断'], ...ASTRO_GUIDE },
  }),
);

const MISC_ENTRIES: KnowledgeEntry[] = [
  entry({
    id: 'astro.peregrine', domain: 'astro', entities: ['astro', 'peregrine'], topics: ['overview'],
    summary: '游走(Peregrine):行星在所在位置没有任何五级本质尊贵(庙、旺、三分、界、面),如「异乡人」,表现依赖环境与相位。',
    detail: 'Lilly 以无任何本质尊贵的行星为游走星:它不是坏,而是「没有自己的资源」,其表现很大程度取决于所在星座的主人(庙主,即寄宿主)状态、相位与宫位。解读时:看庙主星在哪里、状态如何(事实块已列「庙主」),说明该行星的功能需要借助哪个领域的资源来发挥;游走星也常带来适应力强、灵活多变的特质。',
    source: classic('William Lilly《Christian Astrology》(1647)论 Peregrine'), confidence: 0.62,
    guidance: { focus: ['引出庙主星(寄宿主)的状态'], ...ASTRO_GUIDE },
  }),
  entry({
    id: 'astro.reception', domain: 'astro', entities: ['astro', 'reception'], topics: ['overview', 'marriage'],
    summary: '互容(Mutual Reception):两颗行星各在对方守护(或擢升)的星座,彼此「接待」,可互相支援、交换资源,弱势一方得以借力。',
    detail: 'Lilly 以庙宫互容为最强,擢升互容次之,一庙一旺(混合)再次。互容的两颗行星即使各自陷弱,也能借对方之力改善表现,所主之事形成互助回路(如金星与火星互容:关系与行动互相成就)。解读时说明两星各自所主领域如何互通。',
    source: classic('William Lilly《Christian Astrology》(1647)论 Reception'), confidence: 0.62,
    guidance: { focus: ['说明两星领域的互助回路'], ...ASTRO_GUIDE },
  }),
  entry({
    id: 'astro.lot.fortune', domain: 'astro', entities: ['astro', 'lot', 'fortune'], topics: ['wealth', 'health', 'fortune'],
    summary: '福点(Lot of Fortune):日盘 上升 + 月 − 日、夜盘 上升 + 日 − 月;代表身体、物质与际遇之「福」,所落宫位为福分与机遇所系的领域。',
    detail: '福点为希腊点中最重要者,与月亮同类,主身体、物质条件与外在际遇(命运之「所遇」)。其所落宫位显示福分与资源最常从哪个领域到来,福点所在星座的守护星状态则显示这份福气是否稳定。希腊化占星还以福点为起点推「福点小限」等技法。',
    source: classic('Vettius Valens《Anthology》、Paulus Alexandrinus 福点算法(日夜盘互换)'), confidence: 0.6,
    guidance: { focus: ['宫位 = 福分领域;守护星状态 = 稳定性'], ...ASTRO_GUIDE },
  }),
  entry({
    id: 'astro.lot.spirit', domain: 'astro', entities: ['astro', 'lot', 'spirit'], topics: ['career', 'overview'],
    summary: '精神点(Lot of Spirit):福点之反向算法;代表心智、意志与主动作为,所落宫位为志向与职业心力所投注的领域。',
    detail: '精神点与太阳同类,主心智、意图与「所为」(人主动去做的事),常用于事业与志向的判断。其所落宫位显示心力最想投入的领域,守护星状态显示意志能否落实。',
    source: classic('Vettius Valens《Anthology》精神点算法'), confidence: 0.58,
    guidance: { focus: ['与福点对照:福点为所遇,精神点为所为'], ...ASTRO_GUIDE },
  }),
];

export const ASTRO_RULE_ENTRIES: KnowledgeEntry[] = [
  ...SOCIAL_SIGN_ENTRIES,
  ...MOON_HOUSE_ENTRIES,
  ...RULER_ENTRIES,
  STELLIUM_ENTRY,
  ...DIGNITY_ENTRIES,
  ...SECT_ENTRIES,
  ...JOY_ENTRIES,
  ...SOLAR_ENTRIES,
  ...RETRO_ENTRIES,
  ...MISC_ENTRIES,
];
