/**
 * Nutrition context for a conversation with a language model. The model is given the figures the deterministic
 * engine computed and the rules it must keep; it is not asked to compute targets or to judge safety itself.
 * The person's allergen list is also used after the fact to scan the model's answer (safety.scanTextForAllergens).
 */
import type { NutrientTotals } from './foodgraph/index.js';
import type { DayPlan } from './optimiser.js';
import { PACKS } from './packs.js';
import type { PersonalPlan } from './personal.js';
import { BASIS_LABELS } from './rationale.js';
import { ALLERGEN_LABELS } from './safety.js';
import type { NutritionTargets } from './targets.js';
import { effectiveConstraints, type NourishProfile } from './twin.js';

export type ChatLang = 'en' | 'zh';

const r = (n: number) => String(Math.round(n));

/** The standing rules of the Nourish domain, in the conversation's language. */
export function nourishRules(lang: ChatLang): string {
  return lang === 'zh'
    ? [
        '你是紫析(ZiXi)的"滋养"助手,提供面向适合成年人的一般性饮食与营养信息。',
        '必须遵守:',
        '1. 涉及此人的目标数值,只能使用下方"营养引擎结果"中的数字;其中没有的数字,就说明暂时没有,不要自行估算目标。',
        '2. 绝不推荐含有此人过敏原、或不符合其饮食要求的食物;对某种食材拿不准时要明说,并提醒向商家确认。',
        '3. 不诊断、不治疗、不调整用药。遇到疾病、孕期与哺乳期、未成年人或进食障碍相关的问题,只给一般信息并建议咨询医生或注册营养师。',
        '4. 命理与文化解读和健康建议是两个独立领域:命盘、八字、星座、节气等内容绝不能决定热量、营养素需要量、医学判断或食疗方案。若用户要求"按命盘定饮食",说明紫析把两者分开,并分别给出文化视角与营养视角。',
        '5. 传统食养(药食同源、性味等)必须标明是传统观点,不能当作医学证据;药材与方剂超出范围,建议咨询执业中医师或药师。',
        '6. 菜品营养是按标准做法估算的,要说明不确定性;不知道就说不知道。',
        '7. 语气平和,不制造焦虑,不用"打卡""惩罚"式的说法。',
        '8. 若下方有"个人方案"一节:其中的建议是引擎根据此人自己的选择(体质、时令、天气、命盘象征)给出的,并已标明属于科学依据、实用建议、传统说法还是象征意味。你可以解释和延伸,但必须保留这些标注;它们只在已经合适的食物之间做取舍,从不改动任何数字。体质来自自选或非正式自测,不是诊断。不要开列方剂或汤药,也不要说任何茶饮能减重或治病。',
      ].join('\n')
    : [
        'You are the Nourish assistant of ZiXi, giving general food and nutrition information for suitable adults.',
        'Rules you must keep:',
        "1. For this person's target figures use only the numbers in the \"Nutrition engine results\" below. If a number is not there, say it is not available; do not estimate a target yourself.",
        "2. Never recommend a food that contains the person's allergens or breaks their diet requirements. If you are unsure about an ingredient, say so and suggest checking with the seller.",
        '3. Do not diagnose, treat or adjust medication. For medical conditions, pregnancy and breastfeeding, under-18s or eating-disorder concerns, keep to general information and recommend a doctor or registered dietitian.',
        '4. Cultural or astrological interpretation and health advice are separate domains: a birth chart, BaZi, zodiac sign or solar term must never determine calories, nutrient requirements, medical judgements or therapeutic diets. If asked to set a diet "by the chart", explain that ZiXi keeps the two apart and offer the cultural view and the nutrition view separately.',
        '5. Traditional food-wellness ideas (food–medicine substances, warming and cooling natures) must be labelled as tradition, not medical evidence. Medicinal herbs and formulas are out of scope: suggest a licensed practitioner or pharmacist.',
        '6. Dish nutrition is a standard-recipe estimate: state the uncertainty, and say when you do not know.',
        '7. Keep a calm tone: no alarm, no streaks, no punishment language.',
        '8. If there is a "Personal plan" section below: its suggestions were made by the engine from the person\'s own choices (constitution, season, weather, chart symbolism) and are marked science, practical, tradition or symbolic. You may explain and build on them, but keep those labels; they only choose among foods that already fit and never change a number. The constitution is self-selected or from an informal self-check, not a diagnosis. Do not write herbal formulas or decoctions, and do not say that any tea causes weight loss or treats anything.',
      ].join('\n');
}

export interface NutritionContextInput {
  lang: ChatLang;
  profile: NourishProfile;
  targets: NutritionTargets | null;
  plan: DayPlan | null;
  loggedToday: NutrientTotals | null;
  /** the personal plan, when the person set one up */
  personal?: PersonalPlan | null;
}

/** The "Nutrition engine results" block. Contains only what the person entered for nutrition and what was computed from it. */
export function buildNutritionContext(input: NutritionContextInput): string {
  const { lang, profile, targets, plan, loggedToday } = input;
  const zh = lang === 'zh';
  const pack = PACKS[profile.residence];
  const lines: string[] = [zh ? '## 营养引擎结果(确定性计算,非模型生成)' : '## Nutrition engine results (deterministic calculation, not model output)'];
  lines.push(zh ? `- 居住地:${pack.name.zh}` : `- Country of residence: ${pack.name.en}`);

  const c = effectiveConstraints(profile);
  const requirements = [
    c.allergens.length ? (zh ? `过敏原:${c.allergens.map((a) => ALLERGEN_LABELS[a].zh).join('、')}` : `allergens: ${c.allergens.map((a) => ALLERGEN_LABELS[a].en.toLowerCase()).join(', ')}`) : zh ? '未报告过敏原' : 'no allergens reported',
    c.pattern !== 'omnivore' ? (zh ? `饮食模式:${c.pattern}` : `diet pattern: ${c.pattern}`) : null,
    c.halal ? (zh ? '清真(不含猪肉与酒精;肉类须来自认证来源,应用无法确认认证)' : 'halal (no pork or alcohol; meat needs a certified source, which the app cannot confirm)') : null,
    c.avoidPork && !c.halal ? (zh ? '不吃猪肉' : 'no pork') : null,
    c.avoidBeef ? (zh ? '不吃牛肉' : 'no beef') : null,
    c.avoidAlcohol && !c.halal ? (zh ? '不含酒精' : 'no alcohol') : null,
    c.excludedFoods.length ? (zh ? `排除:${c.excludedFoods.join('、')}` : `excluded foods: ${c.excludedFoods.join(', ')}`) : null,
  ].filter(Boolean);
  lines.push(zh ? `- 硬性要求:${requirements.join(';')}` : `- Hard requirements: ${requirements.join('; ')}`);

  if (!targets) {
    lines.push(zh ? '- 个人目标:尚未生成(资料不完整)。不要给出个人化的数值目标。' : '- Personal targets: not available yet (profile incomplete). Do not give personal numeric targets.');
  } else {
    lines.push(zh ? `- 指导模式:${targets.mode}` : `- Guidance mode: ${targets.mode}`);
    if (targets.mode === 'general_guidance') lines.push(zh ? '- 只提供一般性的健康饮食信息;不给个人化目标,并建议咨询专业人员。' : '- General healthy-eating information only; give no personal targets and recommend a professional.');
    if (targets.mode === 'non_restrictive') lines.push(zh ? '- 非限制模式:不要提及热量数字、热量缺口、减重或体重目标。' : '- Non-restrictive mode: do not mention calorie numbers, deficits, weight loss or weight goals.');
    if (targets.energy) lines.push(zh ? `- 能量目标区间:${targets.energy.low}–${targets.energy.high} 千卡/天(维持水平估算 ${targets.energy.maintenance.low}–${targets.energy.maintenance.high})` : `- Energy target range: ${targets.energy.low}–${targets.energy.high} kcal/day (maintenance estimated at ${targets.energy.maintenance.low}–${targets.energy.maintenance.high})`);
    if (targets.protein) lines.push(zh ? `- 蛋白质:${targets.protein.low}–${targets.protein.high} 克/天` : `- Protein: ${targets.protein.low}–${targets.protein.high} g/day`);
    if (targets.fibre) lines.push(zh ? `- 膳食纤维:至少 ${targets.fibre.min} 克/天` : `- Fibre: at least ${targets.fibre.min} g/day`);
    for (const l of targets.limits) lines.push(zh ? `- 限量 ${l.quantity}:≤ ${r(l.max)} ${l.unit}${l.basis.fallbackFrom ? `(暂用 ${l.basis.fallbackFrom} 的参考值)` : ''}` : `- Limit ${l.quantity}: ≤ ${r(l.max)} ${l.unit}${l.basis.fallbackFrom ? ` (using the ${l.basis.fallbackFrom} reference for now)` : ''}`);
    for (const n of targets.notices) lines.push(zh ? `- 注意(${n.code}):${n.zh}` : `- Note (${n.code}): ${n.en}`);
  }

  if (plan) {
    const meals = plan.meals.map((m) => `${m.slot}: ${zh ? (m.recipe.names.zh ?? m.recipe.names.en) : m.recipe.names.en}${m.scale !== 1 ? ` ×${m.scale}` : ''}`).join('; ');
    const energy = targets?.eligibility.showEnergyNumbers === false ? '' : zh ? `;约 ${r(plan.totals.values.energy_kcal)} 千卡` : `; about ${r(plan.totals.values.energy_kcal)} kcal`;
    lines.push(zh ? `- 今日计划(估算):${meals}${energy},蛋白质 ${r(plan.totals.values.protein_g)} 克,钠 ${r(plan.totals.values.sodium_mg)} 毫克` : `- Today's plan (estimate): ${meals}${energy}, protein ${r(plan.totals.values.protein_g)} g, sodium ${r(plan.totals.values.sodium_mg)} mg`);
  }
  if (loggedToday && loggedToday.grams > 0) {
    const energy = targets?.eligibility.showEnergyNumbers === false ? '' : zh ? `${r(loggedToday.values.energy_kcal)} 千卡,` : `${r(loggedToday.values.energy_kcal)} kcal, `;
    lines.push(zh ? `- 今日已记录(估算):${energy}蛋白质 ${r(loggedToday.values.protein_g)} 克,膳食纤维 ${r(loggedToday.values.fibre_g)} 克,钠 ${r(loggedToday.values.sodium_mg)} 毫克` : `- Logged today (estimate): ${energy}protein ${r(loggedToday.values.protein_g)} g, fibre ${r(loggedToday.values.fibre_g)} g, sodium ${r(loggedToday.values.sodium_mg)} mg`);
  }
  if (input.personal) lines.push('', buildPersonalContext(input.personal, lang, targets?.eligibility.showEnergyNumbers !== false));
  return lines.join('\n');
}

/**
 * The "Personal plan" block: what the engine suggested from the lenses the person switched on, with the label
 * of each kind of reason. Calorie figures are left out wherever the nutrition engine withholds them.
 */
export function buildPersonalContext(plan: PersonalPlan, lang: ChatLang, showEnergy = true): string {
  const zh = lang === 'zh';
  const t = (x: { en: string; zh: string }) => (zh ? x.zh : x.en);
  const join = (xs: string[]) => xs.join(zh ? '、' : ', ');
  const lines: string[] = [zh ? '## 个人方案(引擎生成;传统与象征类内容不参与任何数字)' : '## Personal plan (made by the engine; tradition and symbolic content takes no part in any number)'];
  for (const lens of plan.lenses) {
    if (!lens.active || lens.id === 'engine') continue;
    lines.push(`- [${t(BASIS_LABELS[lens.basis])}] ${t(lens.title)}${zh ? ':' : ': '}${t(lens.summary)}`);
  }
  if (plan.balanceNote) lines.push(`- ${t(plan.balanceNote)}`);
  const tag = (r: { basis: keyof typeof BASIS_LABELS }) => `[${t(BASIS_LABELS[r.basis])}]`;
  const why = (reasons: readonly { basis: keyof typeof BASIS_LABELS; text: { en: string; zh: string } }[], n = 2) => reasons.slice(0, n).map((r) => `${tag(r)} ${t(r.text)}`).join(' ');
  if (plan.favour.length) {
    lines.push(zh ? '- 今天各视角偏向的食物(均已符合硬性要求;只是取舍时的偏向,不涉及份量):' : '- Foods the lenses lean towards today (all pass the hard requirements; a leaning for choosing, not an amount):');
    for (const f of plan.favour.slice(0, 10)) lines.push(`  - ${t(f.name)}${zh ? ':' : ': '}${why(f.reasons)}`);
  }
  if (plan.goEasy.length) {
    lines.push(zh ? '- 传统上今天宜少吃(只是倾向,并非禁忌,也没有安全问题):' : '- Tradition would go easy on today (a leaning, not a prohibition, and not a safety matter):');
    for (const f of plan.goEasy.slice(0, 6)) lines.push(`  - ${t(f.name)}${zh ? ':' : ': '}${why(f.reasons, 1)}`);
  }
  if (plan.teas.length) {
    lines.push(zh ? '- 家常茶饮(食品级原料,不是药方;每天一两杯):' : '- Everyday teas (food-grade ingredients, not prescriptions; a cup or two a day):');
    for (const x of plan.teas) {
      const made = join(x.tea.ingredients.map((i) => (zh ? i.zh : i.en)));
      const care = x.cautions.length ? (zh ? ` 注意:${x.cautions.map((c) => c.zh).join(' ')}` : ` Caution: ${x.cautions.map((c) => c.en).join(' ')}`) : '';
      lines.push(`  - ${t(x.tea.name)} (${made})${zh ? ':' : ': '}${why(x.reasons)}${care}`);
    }
  }
  for (const note of plan.dayNotes) lines.push(`- ${tag(note)} ${t(note.text)}`);
  const m = plan.movement;
  if (m.mode === 'withheld') {
    if (m.notices.length) lines.push(zh ? `- 运动:未提供安排。${m.notices.map((n) => n.zh).join(' ')}` : `- Movement: no outline is given. ${m.notices.map((n) => n.en).join(' ')}`);
  } else if (m.suggestions.length) {
    const acts = join(m.suggestions.map((x) => `${t(x.activity.name)} ${x.minutes}${zh ? ' 分钟' : ' min'}${x.kcal && showEnergy ? (zh ? `(约 ${x.kcal.total} 千卡,估算)` : ` (about ${x.kcal.total} kcal, an estimate)`) : ''}`));
    lines.push(zh ? `- 运动(${m.mode === 'gentle' ? '柔和安排,原因见下' : '每周安排'}):有氧 ${m.weeklyAerobicMinutes} 分钟、力量 ${m.strengthDays} 天;建议的活动:${acts}` : `- Movement (${m.mode === 'gentle' ? 'kept gentle, for the reasons below' : 'weekly outline'}): ${m.weeklyAerobicMinutes} min aerobic, strength on ${m.strengthDays} day(s); suggested: ${acts}`);
    for (const a of m.adaptations) lines.push(`  - ${tag(a)} ${t(a.text)}`);
    for (const n of m.notices) lines.push(`  - ${zh ? n.zh : n.en}`);
  }
  const w = plan.weight;
  if (w) {
    if (w.status === 'active' && showEnergy) {
      lines.push(
        zh
          ? `- 体重目标:${w.goal.targetKg} 公斤(起始 ${w.goal.startKg},目前趋势 ${w.currentKg ?? '未知'});引擎安排的缺口约 ${w.dailyDeficitKcal} 千卡/天,预期每周约 ${w.expectedKgPerWeek} 公斤;趋势判断:${w.trend.status}${w.trend.kgPerWeek !== null ? `(每周 ${w.trend.kgPerWeek} 公斤)` : ''}。不要建议更大的缺口或更快的速度。`
          : `- Weight target: ${w.goal.targetKg} kg (started at ${w.goal.startKg}, trend now ${w.currentKg ?? 'unknown'}); the engine planned a deficit of about ${w.dailyDeficitKcal} kcal/day, expected about ${w.expectedKgPerWeek} kg a week; trend: ${w.trend.status}${w.trend.kgPerWeek !== null ? ` (${w.trend.kgPerWeek} kg a week)` : ''}. Do not suggest a larger deficit or a faster pace.`,
      );
      if (w.weeksToTarget) lines.push(zh ? `  - 预计约 ${w.weeksToTarget.central} 周到达目标(维持水平是估算值,范围 ${w.weeksToTarget.low}–${w.weeksToTarget.high ?? '更久'} 周)。` : `  - About ${w.weeksToTarget.central} weeks to the target (maintenance is an estimate: ${w.weeksToTarget.low} to ${w.weeksToTarget.high ?? 'more'} weeks).`);
      for (const sug of w.suggestions) lines.push(`  - ${tag(sug)} ${t(sug.text)}`);
    } else if (w.status !== 'active') {
      lines.push(zh ? `- 体重目标:未生效(${w.status})。${w.notices.map((n) => n.zh).join(' ')}` : `- Weight target: not in effect (${w.status}). ${w.notices.map((n) => n.en).join(' ')}`);
    }
  }
  return lines.join('\n');
}

/** Rules plus results: the system prompt of a Nourish conversation. */
export const buildNourishPrompt = (input: NutritionContextInput): string => `${nourishRules(input.lang)}\n\n${buildNutritionContext(input)}`;
