/**
 * The reason attached to every recommendation of the personal plan, and the four kinds of reason there are.
 *
 * The kinds are never mixed: a reader can always tell whether a line rests on the nutrition engine or a cited
 * guideline, on plain good sense, on Chinese food tradition, or on the symbolism of a chart or a card.
 */

export type Text = { en: string; zh: string };

export type ReasonBasis =
  /** the nutrition engine's own figures, or a guideline sentence that is cited where it is shown */
  | 'science'
  /** everyday good sense; not a guideline figure */
  | 'practical'
  /** Chinese food tradition; not evaluated as a health claim */
  | 'tradition'
  /** the symbolism of a birth chart or a card; for reflection, with no health meaning */
  | 'symbolic';

export const BASIS_LABELS: Record<ReasonBasis, { en: string; zh: string; explain: Text }> = {
  science: { en: 'Science', zh: '科学依据', explain: { en: 'From the nutrition engine or a cited guideline. Only this kind decides calories, nutrients and safety.', zh: '出自营养引擎或有出处的指南。只有这一类决定热量、营养素与安全。' } },
  practical: { en: 'Practical', zh: '实用建议', explain: { en: 'Everyday good sense, not a guideline figure.', zh: '日常经验之谈,不是指南数据。' } },
  tradition: { en: 'Tradition', zh: '传统说法', explain: { en: 'How Chinese food tradition sees it. Texts differ and it has not been tested as a health claim.', zh: '传统饮食文化的说法。各家记载不一,也未作为健康声称得到验证。' } },
  symbolic: { en: 'Symbolic', zh: '象征意味', explain: { en: 'The symbolism of your chart or a card: something to enjoy and reflect on, with no health meaning.', zh: '来自命盘或牌面的象征:可供玩味与自省,不具健康含义。' } },
};

/** Which part of the plan a reason comes from. */
export type LensId = 'engine' | 'goal' | 'constitution' | 'season' | 'weather' | 'bazi' | 'sun_sign' | 'ziwei' | 'tarot';

export const LENS_LABELS: Record<LensId, Text> = {
  engine: { en: 'Nutrition engine', zh: '营养引擎' },
  goal: { en: 'Your goal', zh: '你的目标' },
  constitution: { en: 'Constitution', zh: '体质' },
  season: { en: 'Solar term and season', zh: '节气与时令' },
  weather: { en: 'Weather', zh: '天气' },
  bazi: { en: 'BaZi', zh: '八字' },
  sun_sign: { en: 'Sun sign', zh: '太阳星座' },
  ziwei: { en: 'Zi Wei Dou Shu', zh: '紫微斗数' },
  tarot: { en: 'Tarot', zh: '塔罗' },
};

export interface Reason {
  basis: ReasonBasis;
  lens: LensId;
  text: Text;
  /** for a cited guideline: the page, and the sentence as it stands there */
  source?: { title: string; url: string };
  quote?: string;
}

export const reason = (basis: ReasonBasis, lens: LensId, en: string, zh: string): Reason => ({ basis, lens, text: { en, zh } });

/** How much each lens may tip a choice. Science is not on this list: it is a gate, not a weight. */
export const LENS_WEIGHTS: Record<Exclude<LensId, 'engine' | 'goal' | 'tarot'>, number> = { constitution: 3, weather: 2, season: 2, bazi: 1, sun_sign: 1, ziwei: 1 };
/** A second or third constitution tendency counts for half of the leading one. */
export const SECONDARY_SHARE = 0.5;

/** The standing explanation of how the layers relate, shown at the top of every personal plan. */
export const PLAN_PRINCIPLE: Text = {
  en: 'How this plan is built: your calories, nutrients, allergens and every safety rule come from nutrition science alone. Constitution, season, weather and chart symbolism never change those numbers. They only help choose among foods, drinks and kinds of movement that already fit, and each suggestion says which kind of reason it rests on.',
  zh: '这份方案的构成:热量、营养素、过敏原与所有安全规则只由营养科学决定。体质、节气、天气与命盘象征都不会改动这些数字,只在已经合适的食物、茶饮与运动之间帮你取舍;每条建议都会标明它依据的是哪一类理由。',
};
