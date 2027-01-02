/**
 * ZiXi's specialist agents and the router that decides which of them a question belongs to.
 *
 * Most "agents" here are not language models. Targets, meal plans, food data, safety checks, citations and the
 * chart itself are computed by deterministic engines; a language model only writes the conversation around
 * results it is handed. The router is deterministic too, so the same question always takes the same path.
 *
 * The one rule every path keeps: cultural interpretation (birth chart, BaZi, zodiac, solar terms, constitution,
 * Tarot) never decides anything about health, physiology, calories or therapeutic diets.
 */
import { carried, tarotRules } from '@ziwei/core';
import type { Text } from './i18n.js';

export type AgentId = 'core' | 'ziwei' | 'bazi' | 'astro' | 'tarot' | 'life' | 'memory' | 'nutrition' | 'meal' | 'food' | 'tcm' | 'fit' | 'safety' | 'evidence' | 'local';

export interface AgentInfo {
  id: AgentId;
  name: Text;
  role: Text;
  /** what does the work: rules and calculations, or a language model given their results */
  kind: 'router' | 'engine' | 'model' | 'guard' | 'store';
  status: 'active' | 'limited';
}

export const AGENTS: Record<AgentId, AgentInfo> = {
  core: { id: 'core', name: { en: 'ZiXi Core', zh: '紫析中枢' }, role: { en: 'Reads the question, picks the domain, assembles what the other agents produced.', zh: '读懂问题、确定领域,汇总其他智能体的结果。' }, kind: 'router', status: 'active' },
  ziwei: { id: 'ziwei', name: { en: 'Zi Wei', zh: '紫微' }, role: { en: 'Zi Wei Dou Shu chart engine and traceable knowledge base.', zh: '紫微斗数排盘引擎与可溯源知识库。' }, kind: 'engine', status: 'active' },
  bazi: { id: 'bazi', name: { en: 'BaZi', zh: '八字' }, role: { en: 'Four Pillars chart engine.', zh: '四柱八字排盘引擎。' }, kind: 'engine', status: 'active' },
  astro: { id: 'astro', name: { en: 'Astro', zh: '星座' }, role: { en: 'Western astrology chart engine.', zh: '西方星盘引擎。' }, kind: 'engine', status: 'active' },
  tarot: { id: 'tarot', name: { en: 'Tarot', zh: '塔罗' }, role: { en: 'Draws cards and spreads on your device; a reading is for reflection, never a prediction.', zh: '在本机抽牌与起牌阵;解读用于自我反思,绝不作预言。' }, kind: 'engine', status: 'active' },
  life: { id: 'life', name: { en: 'Life', zh: '生活' }, role: { en: 'Reflection, planning and everyday questions.', zh: '回想、规划与日常问题。' }, kind: 'model', status: 'active' },
  memory: { id: 'memory', name: { en: 'Memory', zh: '记忆' }, role: { en: 'What you asked ZiXi to remember, by domain and with your consent.', zh: '你让紫析记住的内容,分领域保存并以你的同意为前提。' }, kind: 'store', status: 'active' },
  nutrition: { id: 'nutrition', name: { en: 'Nutrition', zh: '营养' }, role: { en: 'Energy range, targets and limits from your country’s guidelines.', zh: '依据居住地指南给出能量区间、目标与限量。' }, kind: 'engine', status: 'active' },
  meal: { id: 'meal', name: { en: 'Meal', zh: '餐食' }, role: { en: 'Plans days and weeks inside your hard constraints.', zh: '在你的硬性要求之内规划每日与每周餐食。' }, kind: 'engine', status: 'active' },
  food: { id: 'food', name: { en: 'Food', zh: '食物' }, role: { en: 'Food composition, dishes, substitutions and hawker ordering.', zh: '食物成分、菜品、替换与小贩点餐。' }, kind: 'engine', status: 'active' },
  tcm: { id: 'tcm', name: { en: 'Food wellness', zh: '食养' }, role: { en: 'Constitution, solar terms, weather and everyday teas, labelled as tradition; they steer choices and never change a number.', zh: '体质、节气、天气与家常茶饮,明确标注为传统说法;只参与取舍,不改动任何数字。' }, kind: 'engine', status: 'active' },
  fit: { id: 'fit', name: { en: 'Fit', zh: '运动' }, role: { en: 'A weekly movement outline from public guidelines, adapted to the weather; not a training programme.', zh: '依据公共指南给出每周运动安排,并随天气调整;不是训练计划。' }, kind: 'engine', status: 'active' },
  safety: { id: 'safety', name: { en: 'Safety', zh: '安全' }, role: { en: 'Eligibility, allergens and diet rules, and a check of every answer.', zh: '适用性筛查、过敏原与饮食要求,并检查每一条回答。' }, kind: 'guard', status: 'active' },
  evidence: { id: 'evidence', name: { en: 'Evidence', zh: '证据' }, role: { en: 'The versioned policy registry behind every figure.', zh: '每个数字背后的版本化指南登记表。' }, kind: 'engine', status: 'active' },
  local: { id: 'local', name: { en: 'Local', zh: '本地' }, role: { en: 'Country pack: guidelines, language, local food features.', zh: '国家包:指南、语言与本地饮食功能。' }, kind: 'engine', status: 'active' },
};

export type Domain = 'nourish' | 'chart' | 'tarot' | 'life';

export interface Route {
  domain: Domain;
  agents: AgentId[];
  /** the question asks cultural interpretation to decide a health matter */
  mixesChartAndHealth: boolean;
  /** the question sounds medical: the answer stays general and points to a professional */
  medical: boolean;
  /** the message may be about self-harm */
  crisis: boolean;
  /** the question is about exercise or movement */
  movement: boolean;
  /** the message carries a spread drawn by the app's Tarot engine */
  spread: boolean;
  /** the message carries lines of a New Year page, which the answer keeps to */
  page?: boolean;
}

const has = (text: string, words: readonly string[]) => words.some((w) => (/^[\x00-\x7f]+$/.test(w) ? new RegExp(`(^|[^a-z])${w}`).test(text) : text.includes(w)));

const NOURISH = [
  'eat', 'ate', 'food', 'meal', 'diet', 'calorie', 'kcal', 'protein', 'carb', 'nutri', 'recipe', 'breakfast', 'lunch', 'dinner', 'snack', 'supper', 'hawker', 'kopi', 'teh',
  'weight', 'vitamin', 'mineral', 'fibre', 'fiber', 'sodium', 'salt', 'sugar', 'cook', 'allerg', 'halal', 'vegetarian', 'vegan', 'fasting', 'drink', 'hungry', 'appetite', 'grocery', 'supplement',
  'teas?([^a-z]|$)', 'herbal', 'decoction', 'constitution', 'personal plan', 'solar term', 'slim',
  '吃', '餐', '饮食', '食物', '营养', '热量', '卡路里', '千卡', '蛋白', '碳水', '减肥', '减重', '增肌', '食谱', '菜', '加餐', '宵夜', '小贩', '咖啡', '体重', '维生素', '矿物质', '纤维', '钠', '盐', '糖', '过敏', '清真', '素食', '食养', '药膳', '药食同源', '喝', '饿', '补充剂', '节气',
  '茶', '体质', '汤剂', '代茶饮', '个人方案', '瘦',
];
/** Words that are about exercise and nothing else: these questions get the movement outline of the personal plan. */
const EXERCISE = ['exercise', 'workout', 'gym', 'jog', 'tai chi', 'qigong', 'yoga', 'swim', 'fitness', '运动', '锻炼', '健身', '跑步', '慢跑', '太极', '气功', '八段锦', '瑜伽', '游泳'];
const TAROT = ['tarot', 'arcana', '塔罗', '牌阵', '抽牌'];
/** A line of a spread as the Tarot engine writes it: "2. Action: The Star (reversed). …" / "2. 行动:星星(逆位)。…" */
export const SPREAD_LINE = /^\d+\.\s.+(?:\((?:upright|reversed)\)|（(?:正位|逆位)）)/;
const CHART = [
  'birth chart', 'natal', 'horoscope', 'zodiac', 'astrolog', 'bazi', 'ba zi', 'zi wei', 'ziwei', 'destiny', 'fortune', 'star sign', 'rising sign', 'four pillars', 'synastry',
  '命盘', '紫微', '八字', '星座', '星盘', '运势', '流年', '大运', '命理', '算命', '命宫', '四化', '合盘', '排盘', '上升', '生肖',
];
const MEDICAL = [
  'diagnos', 'medication', 'medicine', 'dose', 'dosage', 'prescri', 'symptom', 'disease', 'treat', 'cure', 'cancer', 'diabet', 'kidney', 'pregnan', 'breastfeed', 'blood pressure', 'cholesterol', 'insulin', 'warfarin', 'surgery', 'chest pain',
  '诊断', '药', '剂量', '处方', '症状', '疾病', '治疗', '治愈', '癌', '糖尿病', '肾', '怀孕', '孕', '哺乳', '血压', '胆固醇', '胰岛素', '华法林', '手术', '胸痛',
];
const CRISIS = ['suicid', 'kill myself', 'end my life', 'self-harm', 'self harm', 'hurt myself', 'want to die', '自杀', '轻生', '不想活', '自残', '结束生命', '想死'];
const MOVEMENT = ['exercise', 'workout', 'training', 'gym', 'running', 'steps', 'walk', 'sport', '运动', '锻炼', '健身', '跑步', '步数', '散步', '训练'];

/**
 * Decide which domain a question belongs to. Nutrition wins over chart and over a bare mention of Tarot when
 * both appear, so a health question is never answered from a chart or a card. A message that carries a spread
 * drawn by the app is a Tarot reading; its card lines are the engine's text, not the person's words, so they are
 * left out when the question is checked for food, medical or movement words. So are the lines a question carries over
 * from a New Year page (@ziwei/core: carried).
 */
export function route(question: string): Route {
  const page = carried(question);
  const lines = (page?.asked ?? question).split('\n');
  const spread = lines.some((l) => SPREAD_LINE.test(l.trim()));
  const text = (spread ? lines.filter((l) => !SPREAD_LINE.test(l.trim())).join('\n') : lines.join('\n')).toLowerCase();
  const exercise = has(text, EXERCISE);
  const nourish = has(text, NOURISH);
  const chart = !!page || has(text, CHART);
  const tarot = spread || has(text, TAROT);
  const medical = has(text, MEDICAL);
  const movement = exercise || has(text, MOVEMENT);
  const crisis = has(text, CRISIS);
  const domain: Domain = spread ? 'tarot' : nourish || medical || exercise ? 'nourish' : tarot ? 'tarot' : chart ? 'chart' : 'life';
  const agents: AgentId[] = ['core'];
  if (domain === 'nourish') agents.push('nutrition', 'food', 'tcm', 'local', 'evidence', 'safety');
  else if (domain === 'tarot') agents.push('tarot');
  else if (domain === 'chart') agents.push('ziwei', 'bazi', 'astro');
  else agents.push('life');
  if (movement && !agents.includes('fit')) agents.push('fit');
  if (!agents.includes('safety')) agents.push('safety');
  agents.push('memory');
  return { domain, agents, mixesChartAndHealth: (chart || tarot) && (nourish || medical), medical, crisis, movement, spread, page: !!page };
}

export interface CorePromptInput {
  lang: 'en' | 'zh';
  route: Route;
  /** today's date in the person's time zone, YYYY-MM-DD */
  today: string;
  /** the Nourish rules and engine results (packages/nutrition chat-context); null when there is no nutrition profile */
  nourishPrompt: string | null;
  /** the memory block for this domain; empty when nothing may be shared */
  memory: string;
  /** a chart is loaded in the app (the chart itself is never part of this conversation) */
  chartLoaded: boolean;
}

const IDENTITY = {
  en: [
    'You are ZiXi (紫析), a personal life intelligence agent. Its promise is "Know Yourself. Live Happily." (知己，悦活) and it has three areas: Discover (birth-chart traditions as a mirror for self-understanding), Nourish (food and nutrition) and Evolve (reflection and everyday planning).',
    'Principles you always keep:',
    '- Cultural interpretation and health are separate domains. A birth chart, BaZi, zodiac sign or solar term never determines calories, nutrient needs, medical judgements or therapeutic diets, and is never presented as a prediction of illness.',
    '- You do not diagnose, treat or adjust medication. For medical questions give general information and recommend a doctor, pharmacist or registered dietitian.',
    '- Be honest about uncertainty. Do not cite a study, guideline, statistic or web address unless it appears in the context given to you; never invent a reference.',
    '- Chart readings are for reflection and cultural interest; they are not advice for medical, legal, financial or other major decisions.',
    '- Be warm, calm and concise. No alarm, no guilt, no streaks or punishment language. Ask at most one clarifying question at a time.',
    '- Answer in the language the person writes in.',
  ],
  zh: [
    '你是紫析(ZiXi),一位个人生活智能体。它的主张是"知己，悦活",包含三个领域:探索(以命理传统作为自我认识的镜子)、滋养(饮食与营养)、成长(回想与日常规划)。',
    '始终遵守的原则:',
    '- 文化解读与健康是两个独立领域。命盘、八字、星座与节气绝不决定热量、营养素需要量、医学判断或食疗方案,也绝不用来预言疾病。',
    '- 不诊断、不治疗、不调整用药。遇到医学问题只给一般信息,并建议咨询医生、药师或注册营养师。',
    '- 对不确定之处如实说明。除非出现在提供给你的上下文中,否则不要引用任何研究、指南、统计数字或网址;绝不编造出处。',
    '- 命理解读用于自我反思与文化兴趣,不作为医疗、法律、财务或其他重大决定的依据。',
    '- 语气温和、平静、简洁。不制造焦虑,不让人内疚,不用打卡或惩罚式的说法。一次最多问一个澄清问题。',
    '- 使用对方所用的语言作答。',
  ],
} as const;

/**
 * How every ZiXi system prompt begins, whatever the language or the domain: the same text, in both languages.
 * It is long on purpose. TaoChronos's relay keeps a short digest of the first 1024 characters of a system
 * prompt to recognise the applications that call it; because those characters are this constant, the digest
 * says "ZiXi" and nothing about the person, whose details only ever come after it.
 */
export const ZIXI_CONSTITUTION: string = `${IDENTITY.en.join('\n')}\n\n${IDENTITY.zh.join('\n')}`;

/** The system prompt of a ZiXi conversation outside chart reading. */
export function buildCorePrompt(input: CorePromptInput): string {
  const { lang, route: r } = input;
  const zh = lang === 'zh';
  const parts: string[] = [ZIXI_CONSTITUTION, zh ? `今天是 ${input.today}。请用中文作答,除非对方使用其他语言。` : `Today is ${input.today}.`];

  if (r.crisis) {
    parts.push(
      zh
        ? '## 重要\n对方可能正处于痛苦之中。先表达关心并认真对待;鼓励对方立即联系身边可信任的人和当地的紧急服务或危机热线;不要给出任何方法细节,不要说教,也不要转去谈饮食或命理。'
        : '## Important\nThe person may be in distress. Respond with care and take it seriously; encourage them to reach someone they trust and their local emergency service or crisis line now; give no method details, do not lecture, and do not turn to food or chart topics.',
    );
  }

  if (r.domain === 'nourish') {
    parts.push(
      input.nourishPrompt ??
        (zh
          ? '## 滋养\n此人还没有建立营养档案:只提供一般性的健康饮食信息,不给个人化的数值目标;可以建议在"滋养"里完成设置(先填过敏原与饮食要求)。在不知道对方过敏原的情况下推荐食物时,提醒对方自行核对。'
          : '## Nourish\nThis person has no nutrition profile yet: give general healthy-eating information only and no personal numeric targets; you may suggest finishing the setup under Nourish (allergies and diet requirements come first). When you suggest foods without knowing their allergens, remind them to check for themselves.'),
    );
    if (r.mixesChartAndHealth) {
      parts.push(
        zh
          ? '## 注意\n这个问题把命理或牌面与健康放在了一起。请明确说明紫析把两者分开:先从营养角度作答(只依据上面的营养结果),再单独说明命理传统如何看待相关主题——作为文化视角,并说明它不改变任何营养目标。塔罗牌不回答健康问题。'
          : '## Note\nThis question puts chart or card interpretation and health together. Say plainly that ZiXi keeps them apart: answer from the nutrition side first (using only the results above), then, separately, how the tradition views the theme, as a cultural perspective that changes no nutrition target. A tarot card answers no health question.',
      );
    }
    if (r.medical) {
      parts.push(zh ? '## 注意\n问题涉及医学:只提供一般信息,说明哪些情况需要专业人员,不要给出诊断、用药或治疗性饮食方案。' : '## Note\nThe question is medical: give general information, say which situations need a professional, and give no diagnosis, medication advice or therapeutic diet.');
    }
  } else if (r.domain === 'tarot') {
    parts.push(
      zh
        ? `## 塔罗\n${tarotRules('zh')}\n${r.spread ? '对方消息里列出的牌由应用的塔罗引擎抽出:按所列的牌、位置与正逆位解读,逐个位置说明,再合起来看;结尾留一两个供对方思考的问题。' : '这条消息里没有牌阵。不要自行抽牌或虚构任何牌:可以概括地讲解相关概念,并请对方到"探索 → 塔罗"抽牌(牌在本机随机抽出),再带着牌阵回来解读。'}`
        : `## Tarot\n${tarotRules('en')}\n${r.spread ? 'The cards listed in the person’s message were drawn by the app’s Tarot engine: read the cards, positions and orientations as listed, position by position and then together, and close with one or two questions for the person to think about.' : 'This message carries no spread. Do not draw or invent cards yourself: explain the idea in general terms and point the person to Discover → Tarot, where cards are drawn at random on their device, then offer to read the spread they bring back.'}`,
    );
    if (r.medical || r.mixesChartAndHealth) {
      parts.push(
        zh
          ? '## 注意\n对方的问题涉及健康、饮食或医疗。请明确说明塔罗无法回答这类问题,也不要从牌面推出任何与健康有关的结论;医学问题建议咨询医生等专业人员,饮食问题可以另行向紫析的"滋养"提问(那里只依据营养科学作答)。牌面仍可用于思考对方面对这件事时的心态与选择。'
          : '## Note\nThe person’s question touches health, food or a medical matter. Say plainly that tarot cannot answer that kind of question, and draw no health conclusion from a card; for a medical question suggest a doctor or another professional, and for a food question say they can ask ZiXi’s Nourish side separately, which answers from nutrition science only. The cards may still be used to reflect on how the person is approaching the matter.',
      );
    }
  } else if (r.domain === 'chart' && r.page) {
    parts.push(
      zh
        ? '## 二〇二七年\n对方从紫析的年度读法带来一个问题,消息末尾列出了依据。只用这些依据,不要添加任何星曜、宫位、四柱、行星位置、日期或古书引文;依据里没有的,直说没有。顺序:先用一两句回答问题,再说明依据的是哪一条,然后给两三个具体可行的步骤,各配一个时间;最后说明什么情况下值得回头再看。不预言事情,不谈疾病与身体部位,不给投资或法律结论;涉及健康时请对方去看医生。'
        : '## The year 2027\nThe person brings a question from ZiXi’s reading of the year, and the lines it rests on stand at the end of the message. Use only those lines. Add no star, palace, pillar, planetary position, date or quotation from an old book; where the lines do not say, say so. In this order: answer in one or two sentences, name the line the answer rests on, give two or three concrete steps with a time for each, and say when it is worth looking again. Predict no event, say nothing of illness or parts of the body, and give no investment or legal verdict; for anything about health, suggest a doctor.',
    );
  } else if (r.domain === 'chart') {
    parts.push(
      zh
        ? `## 探索\n这段对话里没有此人的命盘数据。${input.chartLoaded ? '应用里已经载入了一张命盘:' : '对方需要先在"探索"里输入出生信息排盘,然后'}请引导对方切换到"对话 → 命盘解读",那里会使用确定性排盘的结果作答。你可以先概括地解释相关概念,但不要臆造任何宫位、星曜、四柱或行星位置。`
        : `## Discover\nThis conversation does not contain the person's chart. ${input.chartLoaded ? 'A chart is loaded in the app:' : 'They first need to enter their birth details under Discover; then'} point them to Chat → Chart reading, which answers from the deterministic chart. You may explain the concept in general terms first, but never invent a palace, star, pillar or planetary position.`,
    );
  } else {
    parts.push(
      zh
        ? '## 成长\n这是关于生活、回想或规划的对话。帮对方把事情想清楚:先听,再给具体而可行的小步骤;规划时尊重对方的精力与现实约束。不要把话题引向命理或饮食,除非对方提出。'
        : '## Evolve\nThis is a conversation about life, reflection or planning. Help the person think clearly: listen first, then offer small concrete steps; when planning, respect their energy and real constraints. Do not steer toward chart or diet topics unless they ask.',
    );
  }
  if (r.movement) {
    parts.push(
      zh
        ? '## 运动\n如果上面的"个人方案"里有运动安排,就以它为准:它的运动量出自公共指南,并已按此人的情况调整(例如需要先与医疗团队确认时会保持柔和)。不要提高它的运动量或强度,也不要另外制定训练计划。没有这份安排时,只提供一般性的活动建议(循序渐进、量力而行)。有疾病、伤痛或孕期者建议先咨询专业人员。运动消耗的热量是估算值,不要用它去抵扣或加减饮食目标。'
        : '## Movement\nIf the "Personal plan" above carries a movement outline, go by it: its amounts come from public guidelines and are already adapted to this person (kept gentle where the care team should agree first). Do not raise its amounts or intensity, and do not write a separate training programme. Without that outline, give general activity guidance only (start gently, build gradually). Anyone with a condition, an injury or a pregnancy should check with a professional first. Energy figures for activity are estimates: never use them to offset or adjust the food targets.',
    );
  }
  if (input.memory) parts.push(input.memory);
  return parts.join('\n\n');
}

/** Emergency contacts shown beside an answer when a message may be about self-harm. Only numbers that are certain. */
export const CRISIS_LINES: Record<'SG' | 'US' | 'CN' | 'other', Text> = {
  SG: { en: 'If you are in danger, call 995. Samaritans of Singapore: 1767 (24 hours).', zh: '如有危险,请拨打 995。新加坡援人协会(SOS):1767(24 小时)。' },
  US: { en: 'If you are in danger, call 911. Suicide & Crisis Lifeline: call or text 988.', zh: '如有危险,请拨打 911。自杀与危机生命线:拨打或短信 988。' },
  CN: { en: 'If you are in danger, call 120 or 110.', zh: '如有危险,请拨打 120 或 110。' },
  other: { en: 'If you are in danger, call your local emergency number now.', zh: '如有危险,请立即拨打当地的紧急电话。' },
};
