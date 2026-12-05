/**
 * Daily ZiXi: the short briefing on the Today tab. It is assembled from the person's own plan and records and
 * from cited guideline messages. It never scolds, counts streaks or invents urgency; a day with nothing logged
 * simply gets a general suggestion.
 */
import type { NutrientTotals } from './foodgraph/index.js';
import type { DayPlan } from './optimiser.js';
import { CN_GUIDELINE_MESSAGES } from './policies/cn.js';
import { SG_GUIDELINE_MESSAGES } from './policies/sg.js';
import { US_GUIDELINE_MESSAGES } from './policies/us.js';
import { WHO_RULES } from './policies/who.js';
import { seasonalFrame } from './solar-terms.js';
import type { NutritionTargets } from './targets.js';
import type { NourishProfile } from './twin.js';

export interface BriefingCard {
  kind: 'greeting' | 'meals' | 'focus' | 'tip' | 'cultural' | 'reflection';
  title: { en: string; zh: string };
  body: { en: string; zh: string };
  source?: { label: string; url: string };
  /** cultural content: shown apart from, and never mixed into, health information */
  cultural?: boolean;
}

export interface BriefingInput {
  now: Date;
  profile: NourishProfile | null;
  targets: NutritionTargets | null;
  plan: DayPlan | null;
  /** totals of yesterday's food log, when the person logged */
  yesterday: NutrientTotals | null;
}

const dayOfYear = (d: Date) => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 86_400_000);

const REFLECTIONS: readonly { en: string; zh: string }[] = [
  { en: 'What gave you energy today, and what took it away?', zh: '今天什么让你有精神,什么在消耗你?' },
  { en: 'Which meal did you enjoy most this week, and what made it good?', zh: '这周哪一餐吃得最舒服?好在哪里?' },
  { en: 'What is one small thing you would like to be different by next week?', zh: '到下周,你希望有哪一件小事变得不一样?' },
  { en: 'Who did you share food or time with recently? How did it feel?', zh: '最近和谁一起吃过饭、相处过?感觉如何?' },
  { en: 'When did you last feel properly rested? What helped?', zh: '上一次真正休息好是什么时候?是什么帮到了你?' },
  { en: 'What are you looking forward to tomorrow?', zh: '明天有什么让你期待的事?' },
  { en: 'Is there something you have been postponing that deserves ten minutes today?', zh: '有没有一件一直拖着、今天值得花十分钟的事?' },
];

const fmt = (n: number) => String(Math.round(n));

export function buildBriefing(input: BriefingInput): BriefingCard[] {
  const { now, profile, targets, plan, yesterday } = input;
  const cards: BriefingCard[] = [];
  const hour = now.getHours();
  const part = hour < 5 ? { en: 'Good evening', zh: '夜深了' } : hour < 12 ? { en: 'Good morning', zh: '早上好' } : hour < 18 ? { en: 'Good afternoon', zh: '下午好' } : { en: 'Good evening', zh: '晚上好' };
  cards.push({
    kind: 'greeting',
    title: part,
    body: profile ? { en: 'Here is your day at a glance.', zh: '这是你今天的概览。' } : { en: 'Set up Nourish to see meals and nutrition here. Your birth chart lives under Discover.', zh: '设置"滋养"后,这里会显示餐食与营养。命盘在"探索"里。' },
  });

  if (plan) {
    const names = (lang: 'en' | 'zh') => plan.meals.map((m) => (m.recipe.names as Record<string, string | undefined>)[lang] ?? m.recipe.names.en).join(lang === 'zh' ? '、' : ', ');
    const energy = targets?.eligibility.showEnergyNumbers ? { en: ` About ${fmt(plan.totals.values.energy_kcal)} kcal.`, zh: `约 ${fmt(plan.totals.values.energy_kcal)} 千卡。` } : { en: '', zh: '' };
    cards.push({ kind: 'meals', title: { en: "Today's meals", zh: '今日餐食' }, body: { en: `${names('en')}.${energy.en}`, zh: `${names('zh')}。${energy.zh}` } });
  } else if (profile) {
    cards.push({ kind: 'meals', title: { en: "Today's meals", zh: '今日餐食' }, body: { en: 'No plan for today yet. Nourish can suggest one in a few seconds, and you can change any meal.', zh: '今天还没有计划。"滋养"可以在几秒内给出建议,每一餐都能更换。' } });
  }

  // one focus from yesterday's own record, if there is one; otherwise a cited general message
  let focus: BriefingCard | null = null;
  if (yesterday && targets && yesterday.values.energy_kcal > 0) {
    const gaps: { share: number; card: BriefingCard }[] = [];
    if (targets.fibre && yesterday.coverage.fibre_g >= 0.5) {
      gaps.push({
        share: yesterday.values.fibre_g / targets.fibre.min,
        card: { kind: 'focus', title: { en: 'A little more fibre', zh: '多一点膳食纤维' }, body: { en: `Yesterday's log came to about ${fmt(yesterday.values.fibre_g)} g of fibre against ${fmt(targets.fibre.min)} g. Vegetables, fruit, beans and wholegrains are the main sources.`, zh: `昨天的记录约有 ${fmt(yesterday.values.fibre_g)} 克膳食纤维,参考量为 ${fmt(targets.fibre.min)} 克。蔬菜、水果、豆类与全谷物是主要来源。` } },
      });
    }
    if (targets.protein && yesterday.coverage.protein_g >= 0.5) {
      gaps.push({
        share: yesterday.values.protein_g / targets.protein.low,
        card: { kind: 'focus', title: { en: 'Protein across the day', zh: '把蛋白质分到各餐' }, body: { en: `Yesterday's log came to about ${fmt(yesterday.values.protein_g)} g of protein against a range starting at ${fmt(targets.protein.low)} g. A source at each meal makes it easier.`, zh: `昨天的记录约有 ${fmt(yesterday.values.protein_g)} 克蛋白质,目标区间从 ${fmt(targets.protein.low)} 克起。每餐都有一份蛋白质来源会更容易达到。` } },
      });
    }
    const worst = gaps.filter((g) => g.share < 0.85).sort((a, b) => a.share - b.share)[0];
    if (worst) focus = worst.card;
    const sodium = targets.limits.find((l) => l.quantity === 'sodium_mg');
    if (!focus && sodium && yesterday.values.sodium_mg > sodium.max) {
      focus = { kind: 'focus', title: { en: 'Easing off sodium', zh: '钠可以少一点' }, body: { en: `Yesterday's log came to about ${fmt(yesterday.values.sodium_mg)} mg of sodium; the guideline level is ${fmt(sodium.max)} mg. Sauces, gravies and soups are usually the largest share: asking for less is often enough.`, zh: `昨天的记录约有 ${fmt(yesterday.values.sodium_mg)} 毫克钠,指南水平为 ${fmt(sodium.max)} 毫克。酱料、卤汁和汤通常占比最大,点餐时说一句"少一点"往往就够了。` } };
    }
  }
  if (!focus) {
    const index = dayOfYear(now);
    if (profile?.residence === 'US') {
      const m = US_GUIDELINE_MESSAGES[index % US_GUIDELINE_MESSAGES.length] as (typeof US_GUIDELINE_MESSAGES)[number];
      focus = { kind: 'tip', title: { en: 'From the guidelines', zh: '来自指南' }, body: { en: m.en, zh: m.zh }, source: { label: 'Dietary Guidelines for Americans, 2025-2030', url: m.source_url } };
    } else if (profile?.residence === 'SG') {
      const m = SG_GUIDELINE_MESSAGES[index % SG_GUIDELINE_MESSAGES.length] as (typeof SG_GUIDELINE_MESSAGES)[number];
      focus = { kind: 'tip', title: { en: 'From the guidelines', zh: '来自指南' }, body: { en: m.en, zh: m.zh }, source: { label: 'Health Promotion Board, HealthHub', url: m.source_url } };
    } else if (profile?.residence === 'CN') {
      const m = CN_GUIDELINE_MESSAGES[index % CN_GUIDELINE_MESSAGES.length] as (typeof CN_GUIDELINE_MESSAGES)[number];
      focus = { kind: 'tip', title: { en: 'From the guidelines', zh: '来自指南' }, body: { en: m.en, zh: m.zh }, source: { label: '中国居民膳食指南(2022)', url: m.source_url } };
    } else {
      const general = [
        { rule: 'who.veg_fruit_g', en: 'Aim for at least 400 g of vegetables and fruit a day: roughly five handfuls.', zh: '每天至少 400 克蔬菜和水果,大约五捧。' },
        { rule: 'who.sodium_mg', en: 'Keep sodium under 2,000 mg a day (about one teaspoon of salt in total, including sauces).', zh: '每天的钠不超过 2,000 毫克(连同酱料在内,约一茶匙盐)。' },
        { rule: 'who.fibre_g', en: 'Aim for at least 25 g of fibre a day from whole foods.', zh: '每天从天然食物中摄入至少 25 克膳食纤维。' },
        { rule: 'who.free_sugars_pct_energy', en: 'Keep free sugars under a tenth of your energy: sweet drinks are the easiest place to cut.', zh: '游离糖控制在能量的十分之一以内:含糖饮料是最容易减的地方。' },
      ];
      const pick = general[index % general.length] as (typeof general)[number];
      const rule = WHO_RULES.find((r) => r.policy_id === pick.rule);
      focus = { kind: 'tip', title: { en: 'From the guidelines', zh: '来自指南' }, body: { en: pick.en, zh: pick.zh }, ...(rule?.source_url ? { source: { label: rule.guideline_version, url: rule.source_url } } : {}) };
    }
  }
  cards.push(focus);

  if (profile?.foodWellness) {
    const frame = seasonalFrame(now, { hemisphere: profile.hemisphere, climate: profile.climate });
    cards.push({
      kind: 'cultural',
      cultural: true,
      title: { en: `${frame.term.en} · ${frame.term.zh}`, zh: `${frame.term.zh} · ${frame.term.en}` },
      body: { en: `${frame.theme.en}${frame.term.custom && frame.relevance !== 'mirrored' ? ` Custom: ${frame.term.custom.en}` : ''} ${frame.note.en}`, zh: `${frame.theme.zh}${frame.term.custom && frame.relevance !== 'mirrored' ? `食俗:${frame.term.custom.zh}` : ''}${frame.note.zh}` },
    });
  }

  cards.push({ kind: 'reflection', title: { en: 'A moment to reflect', zh: '片刻回想' }, body: REFLECTIONS[dayOfYear(now) % REFLECTIONS.length] as { en: string; zh: string } });
  return cards;
}
