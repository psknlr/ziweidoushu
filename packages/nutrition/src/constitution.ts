/**
 * Body constitution (体质) as Chinese food tradition uses it: nine named tendencies, and what the tradition
 * suggests for each at the table, in the cup and in movement.
 *
 * What this is and is not:
 *  - The nine names follow the classification that is in general use in China (平和、气虚、阳虚、阴虚、痰湿、
 *    湿热、血瘀、气郁、特禀). The descriptions and the self-check below are written for ZiXi in its own words.
 *  - The self-check is an informal aid to pick a starting point. It is NOT the published questionnaire of that
 *    classification (which is copyrighted and needs a licence), it has not been validated, and it is not a
 *    diagnosis: a registered TCM practitioner determines constitution by examination. The interface says so.
 *  - A constitution is a TRADITION lens. It never changes an energy figure, a nutrient target, an allergen rule
 *    or any other safety decision; it only tips the choice between foods, teas and kinds of movement that are
 *    already acceptable, and every suggestion it makes is labelled as tradition.
 */

export const CONSTITUTION_IDS = ['balanced', 'qi_deficient', 'yang_deficient', 'yin_deficient', 'phlegm_damp', 'damp_heat', 'blood_stasis', 'qi_stagnation', 'special'] as const;
export type ConstitutionId = (typeof CONSTITUTION_IDS)[number];

type Text = { en: string; zh: string };

export interface Constitution {
  id: ConstitutionId;
  name: Text;
  /** how the tradition describes the tendency, in plain words; no disease is named */
  picture: Text;
  /** what the tradition suggests at the table */
  diet: Text;
  /** what the tradition suggests for movement */
  movement: Text;
}

export const CONSTITUTIONS: Record<ConstitutionId, Constitution> = {
  balanced: {
    id: 'balanced',
    name: { en: 'Balanced', zh: '平和质' },
    picture: { en: 'Steady energy, sound sleep, a good appetite and easy adjustment to the seasons.', zh: '精力平稳,睡眠安稳,胃口好,对季节变化适应自如。' },
    diet: { en: 'No special leaning: varied meals, neither very hot nor very cold in character, following the season.', zh: '不需特别偏向:饮食多样,寒热适中,顺应时令。' },
    movement: { en: 'Any regular activity you enjoy.', zh: '任何你喜欢并能坚持的运动。' },
  },
  qi_deficient: {
    id: 'qi_deficient',
    name: { en: 'Qi-deficient', zh: '气虚质' },
    picture: { en: 'Tires easily, gets short of breath on mild effort, a soft voice, sweats readily, catches colds often.', zh: '容易疲乏,稍一活动就气短,说话声音偏低,容易出汗,常感冒。' },
    diet: { en: 'Tradition favours gentle, cooked, strengthening foods (Chinese yam, jujube, millet, rice, chicken, shiitake) and goes easy on raw and cold-natured food.', zh: '传统上宜性平偏温、熟软的益气食物(山药、大枣、小米、粳米、鸡肉、香菇),少吃生冷寒凉。' },
    movement: { en: 'Gentle and regular: walking, tai chi, baduanjin. Stop before you are exhausted and avoid heavy sweating.', zh: '柔和而规律:散步、太极拳、八段锦。不要练到筋疲力尽,避免大汗淋漓。' },
  },
  yang_deficient: {
    id: 'yang_deficient',
    name: { en: 'Yang-deficient', zh: '阳虚质' },
    picture: { en: 'Feels the cold, cold hands and feet, prefers hot food and drink, low in energy in winter.', zh: '怕冷,手脚发凉,喜欢热饮热食,冬天精神较差。' },
    diet: { en: 'Tradition favours warming foods (ginger, lamb, walnut, longan, cinnamon) and goes easy on cold-natured ones (watermelon, bitter melon, mung bean, iced drinks).', zh: '传统上宜温热食物(生姜、羊肉、核桃、桂圆、肉桂),少吃寒凉之物(西瓜、苦瓜、绿豆、冰饮)。' },
    movement: { en: 'Daytime and in the sun where you can; keep warm, and do not sweat heavily in cold weather.', zh: '尽量在白天、有阳光时活动;注意保暖,寒冷时不宜大量出汗。' },
  },
  yin_deficient: {
    id: 'yin_deficient',
    name: { en: 'Yin-deficient', zh: '阴虚质' },
    picture: { en: 'Warm palms and soles, a dry mouth and throat, prefers cold drinks, feels the heat, dry skin.', zh: '手脚心发热,口干咽燥,喜冷饮,怕热,皮肤偏干。' },
    diet: { en: 'Tradition favours moistening foods (pear, sesame, tofu, lotus root, duck, soy milk) and goes easy on pungent, hot and dry ones (chilli, pepper, lamb, roasted snacks).', zh: '传统上宜滋润之品(梨、芝麻、豆腐、莲藕、鸭肉、豆浆),少吃辛辣温燥(辣椒、胡椒、羊肉、炒货)。' },
    movement: { en: 'Moderate effort: swimming, tai chi, walking. Avoid long sessions in the heat and heavy sweating.', zh: '中等强度为宜:游泳、太极拳、散步。避免在高温下久练和大量出汗。' },
  },
  phlegm_damp: {
    id: 'phlegm_damp',
    name: { en: 'Phlegm-damp', zh: '痰湿质' },
    picture: { en: 'A heavy, sluggish feeling, an oily face, a sticky mouth, a soft and full abdomen, likes rich and sweet food.', zh: '身体沉重困倦,面部多油,口中黏腻,腹部松软肥满,偏爱肥甘厚味。' },
    diet: { en: 'Tradition favours light meals and foods said to drain dampness (adzuki bean, winter melon, daikon, kelp, corn) and goes easy on rich, fried and sweet food.', zh: '传统上宜清淡,多选利湿的食物(赤小豆、冬瓜、白萝卜、海带、玉米),少吃肥腻、油炸与甜食。' },
    movement: { en: 'More, and built up steadily: brisk walking, cycling, swimming, until you sweat lightly.', zh: '宜多动,循序渐进:快走、骑车、游泳,以微微出汗为度。' },
  },
  damp_heat: {
    id: 'damp_heat',
    name: { en: 'Damp-heat', zh: '湿热质' },
    picture: { en: 'An oily face prone to spots, a bitter or dry mouth, feels heavy and hot, irritable in humid weather.', zh: '面部油腻易长痘,口苦口干,身体困重且觉得热,闷热天气里容易烦躁。' },
    diet: { en: 'Tradition favours light, cooling foods (mung bean, bitter melon, winter melon, cucumber, celery) and goes easy on pungent, fried, grilled and sweet food and on alcohol.', zh: '传统上宜清淡偏凉的食物(绿豆、苦瓜、冬瓜、黄瓜、芹菜),少吃辛辣、油炸、烧烤、甜腻,少饮酒。' },
    movement: { en: 'Vigorous activity suits: running, swimming, ball games. In summer, exercise in the cooler hours.', zh: '适合较大强度:跑步、游泳、球类。夏天选凉爽的时段运动。' },
  },
  blood_stasis: {
    id: 'blood_stasis',
    name: { en: 'Blood-stasis', zh: '血瘀质' },
    picture: { en: 'A dull complexion, dark lips, bruises easily, dry or rough skin.', zh: '面色晦暗,唇色偏暗,容易出现瘀斑,皮肤偏干或粗糙。' },
    diet: { en: 'Tradition favours foods said to keep things moving (wood ear fungus, black beans, onion, vinegar, eggplant) and goes easy on rich and cold-natured food.', zh: '传统上宜选行气活血的食物(黑木耳、黑豆、洋葱、醋、茄子),少吃肥腻与寒凉。' },
    movement: { en: 'Regular movement that gets the whole body going: walking, dancing, tai chi. Avoid sitting for long.', zh: '宜坚持能活动全身的运动:步行、舞蹈、太极拳。避免久坐。' },
  },
  qi_stagnation: {
    id: 'qi_stagnation',
    name: { en: 'Qi-stagnation', zh: '气郁质' },
    picture: { en: 'Low or anxious moods, sighs often, a tight feeling in the chest or throat, light sleep.', zh: '情绪容易低落或紧张,常叹气,胸口或咽喉有堵闷感,睡眠较浅。' },
    diet: { en: 'Tradition favours aromatic foods said to move qi (citrus, daikon, onion, coriander, basil) and suggests less strong tea and coffee late in the day.', zh: '传统上宜芳香行气的食物(柑橘、白萝卜、洋葱、香菜、罗勒),下午以后少喝浓茶与咖啡。' },
    movement: { en: 'Outdoors and with other people where you can: running, hiking, swimming, ball games.', zh: '尽量到户外、与人结伴:跑步、登山、游泳、球类。' },
  },
  special: {
    id: 'special',
    name: { en: 'Sensitive (special)', zh: '特禀质' },
    picture: { en: 'Reacts easily: sneezing or a runny nose without a cold, itchy skin or hives, sensitive to pollen, foods or medicines.', zh: '容易过敏:没有感冒也打喷嚏、流鼻涕,皮肤易痒或起风团,对花粉、食物或药物敏感。' },
    diet: { en: 'Tradition suggests plain, balanced meals and keeping to foods you know suit you. Your recorded allergens are excluded in any case.', zh: '传统上宜清淡均衡,以确知适合自己的食物为主。你登记的过敏原无论如何都会被排除。' },
    movement: { en: 'Gentle and regular; in pollen season or poor air, prefer indoor activity.', zh: '柔和而规律;花粉季或空气不好时宜在室内活动。' },
  },
};

export interface SelfCheckItem {
  id: string;
  constitution: ConstitutionId;
  text: Text;
}

/**
 * The informal self-check: three statements per tendency, each answered from 1 (never) to 5 (always) about the
 * past year. ZiXi's own wording; see the header for what it is not.
 */
export const SELF_CHECK: readonly SelfCheckItem[] = [
  { id: 'bal-1', constitution: 'balanced', text: { en: 'I have steady energy through the day.', zh: '我一天当中精力比较平稳。' } },
  { id: 'bal-2', constitution: 'balanced', text: { en: 'I sleep well and wake up rested.', zh: '我睡得好,醒来觉得休息够了。' } },
  { id: 'bal-3', constitution: 'balanced', text: { en: 'I adjust easily when the weather or season changes.', zh: '天气或季节变化时,我适应得比较轻松。' } },
  { id: 'qi-1', constitution: 'qi_deficient', text: { en: 'I get tired easily.', zh: '我容易感到疲乏。' } },
  { id: 'qi-2', constitution: 'qi_deficient', text: { en: 'I get short of breath with mild effort, such as a few flights of stairs.', zh: '稍微活动(比如爬几层楼)我就气短。' } },
  { id: 'qi-3', constitution: 'qi_deficient', text: { en: 'I catch colds more often than the people around me.', zh: '我比身边的人更容易感冒。' } },
  { id: 'yang-1', constitution: 'yang_deficient', text: { en: 'My hands and feet are cold.', zh: '我的手脚发凉。' } },
  { id: 'yang-2', constitution: 'yang_deficient', text: { en: 'I feel the cold more than other people and dress more warmly.', zh: '我比别人怕冷,穿得也更多。' } },
  { id: 'yang-3', constitution: 'yang_deficient', text: { en: 'Cold food or drinks leave me uncomfortable.', zh: '吃了凉的东西或冷饮,我会不舒服。' } },
  { id: 'yin-1', constitution: 'yin_deficient', text: { en: 'My palms or the soles of my feet feel hot.', zh: '我的手心或脚心发热。' } },
  { id: 'yin-2', constitution: 'yin_deficient', text: { en: 'My mouth, throat or eyes feel dry.', zh: '我感到口干、咽干或眼睛干涩。' } },
  { id: 'yin-3', constitution: 'yin_deficient', text: { en: 'I feel the heat more than other people and prefer cool drinks.', zh: '我比别人怕热,喜欢喝凉的。' } },
  { id: 'damp-1', constitution: 'phlegm_damp', text: { en: 'My body feels heavy or sluggish.', zh: '我觉得身体沉重、不清爽。' } },
  { id: 'damp-2', constitution: 'phlegm_damp', text: { en: 'My mouth feels sticky, or I notice phlegm in my throat.', zh: '我嘴里发黏,或总觉得喉咙有痰。' } },
  { id: 'damp-3', constitution: 'phlegm_damp', text: { en: 'I feel drowsy after meals, especially rich ones.', zh: '饭后(尤其吃得油腻时)我容易犯困。' } },
  { id: 'heat-1', constitution: 'damp_heat', text: { en: 'My face or nose is oily, or I get spots easily.', zh: '我的面部或鼻子容易出油,或容易长痘。' } },
  { id: 'heat-2', constitution: 'damp_heat', text: { en: 'I have a bitter taste or a strange taste in my mouth.', zh: '我嘴里发苦或有异味。' } },
  { id: 'heat-3', constitution: 'damp_heat', text: { en: 'Hot, humid weather makes me irritable and heavy.', zh: '闷热潮湿的天气让我烦躁、身体发沉。' } },
  { id: 'stasis-1', constitution: 'blood_stasis', text: { en: 'I bruise easily, often without noticing a knock.', zh: '我身上容易出现瘀青,常常不记得碰过哪里。' } },
  { id: 'stasis-2', constitution: 'blood_stasis', text: { en: 'My complexion or lips look dull or dark.', zh: '我的面色或唇色偏暗。' } },
  { id: 'stasis-3', constitution: 'blood_stasis', text: { en: 'My skin is dry or rough.', zh: '我的皮肤偏干或粗糙。' } },
  { id: 'stag-1', constitution: 'qi_stagnation', text: { en: 'I feel low, or worry about small things.', zh: '我容易情绪低落,或为小事担心。' } },
  { id: 'stag-2', constitution: 'qi_stagnation', text: { en: 'I sigh without a clear reason.', zh: '我会无缘无故地叹气。' } },
  { id: 'stag-3', constitution: 'qi_stagnation', text: { en: 'My chest or throat feels tight when I am under pressure.', zh: '有压力时,我觉得胸口或喉咙发紧。' } },
  { id: 'spec-1', constitution: 'special', text: { en: 'I sneeze or have a runny or blocked nose when I do not have a cold.', zh: '没有感冒时,我也会打喷嚏、流鼻涕或鼻塞。' } },
  { id: 'spec-2', constitution: 'special', text: { en: 'My skin itches or comes up in hives easily.', zh: '我的皮肤容易发痒或起风团。' } },
  { id: 'spec-3', constitution: 'special', text: { en: 'I react to pollen, dust, certain foods or medicines.', zh: '我对花粉、灰尘、某些食物或药物有反应。' } },
];

export const SELF_CHECK_SCALE: readonly Text[] = [
  { en: 'Never', zh: '没有' },
  { en: 'Rarely', zh: '很少' },
  { en: 'Sometimes', zh: '有时' },
  { en: 'Often', zh: '经常' },
  { en: 'Always', zh: '总是' },
];

export type SelfCheckAnswers = Readonly<Record<string, number>>;

export interface ConstitutionResult {
  /** 0–100 for each tendency: (sum − items) / (items × 4) × 100, over the statements that were answered */
  scores: Record<ConstitutionId, number>;
  /** the leading tendency; 'balanced' when no other tendency stands out */
  primary: ConstitutionId;
  /** further tendencies that also stand out, strongest first, at most two */
  secondary: ConstitutionId[];
  /** every statement was answered */
  complete: boolean;
}

/** A tendency "stands out" from this score up (answers averaging between "sometimes" and "often"). */
export const SELF_CHECK_THRESHOLD = 55;

/** Score the self-check. With nothing answered every score is 0 and the result is 'balanced' and not complete. */
export function scoreSelfCheck(answers: SelfCheckAnswers): ConstitutionResult {
  const scores = Object.fromEntries(CONSTITUTION_IDS.map((id) => [id, 0])) as Record<ConstitutionId, number>;
  let answered = 0;
  for (const id of CONSTITUTION_IDS) {
    const values = SELF_CHECK.filter((item) => item.constitution === id)
      .map((item) => answers[item.id])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
      .map((v) => Math.min(5, Math.max(1, Math.round(v))));
    answered += values.length;
    scores[id] = values.length ? Math.round(((values.reduce((a, b) => a + b, 0) - values.length) / (values.length * 4)) * 100) : 0;
  }
  const leaning = CONSTITUTION_IDS.filter((id) => id !== 'balanced' && scores[id] >= SELF_CHECK_THRESHOLD).sort((a, b) => scores[b] - scores[a] || CONSTITUTION_IDS.indexOf(a) - CONSTITUTION_IDS.indexOf(b));
  const primary = leaning[0] ?? 'balanced';
  return { scores, primary, secondary: leaning.slice(1, 3), complete: answered === SELF_CHECK.length };
}

export const CONSTITUTION_DISCLAIMER: Text = {
  en: 'An informal self-check in ZiXi’s own words. It is not a validated questionnaire and not a diagnosis: a registered TCM practitioner determines constitution by examination. It only shapes the tradition-based suggestions; it never changes your calories or any safety rule.',
  zh: '这是紫析自拟的非正式自测,不是经过验证的量表,也不是诊断:体质需由注册中医师通过四诊判定。它只影响基于传统的建议,不会改变你的热量或任何安全规则。',
};
