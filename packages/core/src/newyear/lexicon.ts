/**
 * The words almanacs frighten people with, and what a text here says instead.
 *
 * Two kinds. A `label` is part of the culture and people look for it ("冲太岁"): it stays, and is always put as what it is
 * taken for here, a word for change, friction or pace. A `swap` says that something bad is coming ("破财", "烂桃花"): it is
 * replaced by the plain thing it points at. The model is told this list before it writes, and the last look at a text
 * (lint.ts) goes by the same one, so that the two can never disagree.
 */
import type { Bi } from './names.js';

export interface Term { kind: 'label' | 'swap'; say: Bi; zh: RegExp; en: RegExp; /** how it is written in the list the model is given */ called: Bi }
export const LEXICON: Term[] = [
  { kind: 'label', called: { zh: '犯太岁（值、冲、刑、害、破）', en: 'offending Tai Sui' }, say: { zh: '今年变动、磕碰多一些的民间叫法', en: 'an almanac’s name for a year with more change and friction' }, zh: /犯太岁|(?:值|冲|刑|害|破)太岁/, en: /\b(?:offend\w*|clash\w* with|harm\w*|punish\w*|break\w* with|facing) (?:the )?Tai ?Sui\b/i },
  { kind: 'label', called: { zh: '本命年', en: 'the year of one’s own sign' }, say: { zh: '十二年一轮的回看之年', en: 'the year in twelve for looking back' }, zh: /本命年/, en: /\b(?:birth[- ]sign year|year of (?:your|one’s) own sign|ben ?ming ?nian)\b/i },
  { kind: 'swap', called: { zh: '破财、漏财、财运差', en: 'wealth loss, money bleeding away' }, say: { zh: '花销变动', en: 'changes in spending' }, zh: /破财|漏财|散财|损财|耗财|财运(?:差|不佳|低迷)/, en: /\b(?:wealth loss|loss of wealth|financial loss(?:es)?|money loss|bad money luck)\b/gi },
  { kind: 'swap', called: { zh: '烂桃花、桃花劫', en: 'bad romance, peach-blossom trouble' }, say: { zh: '人情往来里的误会', en: 'crossed signals between people' }, zh: /烂桃花|桃花劫|桃花煞/, en: /\b(?:bad romance|romantic (?:disaster|calamity)|peach[- ]blossom (?:trouble|disaster|calamity))\b/gi },
  { kind: 'swap', called: { zh: '小人、犯小人', en: 'villains, petty people' }, say: { zh: '话没说清的人际往来', en: 'dealings where something was left unsaid' }, zh: /犯小人|小人(?:作祟|当道|暗害|陷害)/, en: /\b(?:villains|petty people|backstabbers)\b/gi },
  { kind: 'swap', called: { zh: '官非、口舌是非', en: 'lawsuits, quarrels foretold' }, say: { zh: '规则与手续上的来回', en: 'back and forth over rules and papers' }, zh: /官非|官司缠身|口舌是非|是非缠身/, en: /\b(?:lawsuits? (?:await|loom)\w*|legal trouble (?:awaits|looms)|quarrels (?:await|loom)\w*)\b/gi },
  { kind: 'swap', called: { zh: '凶年、大凶、诸事不顺、流年不利', en: 'an unlucky or ill-fated year' }, say: { zh: '起伏多一些的一年', en: 'a year with more ups and downs' }, zh: /凶年|大凶之?年?|诸事不顺|流年不利|运势低迷|厄运/, en: /\b(?:ill[- ]fated year|(?:very )?unlucky year|year of (?:disaster|misfortune)|bad luck year)\b/gi },
  { kind: 'swap', called: { zh: '化解、转运、改运', en: 'remedies, changing one’s luck' }, say: { zh: '调整安排', en: 'a change of plans' }, zh: /化解太岁|化太岁|转运|改运|开运/, en: /\b(?:dissolve Tai ?Sui|luck[- ]changing|change your luck)\b/gi },
];
/** As the model is told it. */
export const LEXICON_RULE: Bi = {
  zh: `民间说法只按下面的口径用。可以保留的叫法,写到时要当作“变动、磕碰、节奏”来讲,不当作坏兆头:${LEXICON.filter((t) => t.kind === 'label').map((t) => `“${t.called.zh}”是${t.say.zh}`).join(';')}。不用的说法,一律换成右边的:${LEXICON.filter((t) => t.kind === 'swap').map((t) => `${t.called.zh} → ${t.say.zh}`).join(';')}。不卖化解的办法。`,
  en: `Folk terms are used in one way only. Names that may stay are told as change, friction or pace, never as a bad sign: ${LEXICON.filter((t) => t.kind === 'label').map((t) => `“${t.called.en}” is ${t.say.en}`).join('; ')}. Terms that are never used are replaced: ${LEXICON.filter((t) => t.kind === 'swap').map((t) => `${t.called.en} → ${t.say.en}`).join('; ')}. Offer no remedies or charms.`,
};
/** A text with every word that only frightens replaced by the plain thing it points at. */
export function calmed(text: string, lang: 'zh' | 'en'): string {
  return LEXICON.filter((t) => t.kind === 'swap').reduce((out, t) => out.replace(new RegExp(t[lang].source, t[lang].flags.includes('g') ? t[lang].flags : `${t[lang].flags}g`), (w) => (lang === 'en' && /^[A-Z]/.test(w) ? t.say.en[0]!.toUpperCase() + t.say.en.slice(1) : t.say[lang])), text);
}
/** A label put beside a word that frightens, in one sentence: the name is fine, the threat is not. */
const THREAT = { zh: /(?:必|一定|难逃|注定|大)[^，。；]{0,6}(?:凶|灾|祸|难|劫|倒霉|不顺)|倒霉|遭殃|灾祸|之灾|血光|劫难|厄/, en: /\b(?:disaster|calamity|misfortune|doom\w*|cursed?|bad luck|catastrophe)\b/i };
export const frightening = (sentence: string, lang: 'zh' | 'en'): string | null =>
  LEXICON.some((t) => t.kind === 'label' && new RegExp(t[lang].source, t[lang].flags.replace('g', '')).test(sentence)) ? (THREAT[lang].exec(sentence)?.[0] ?? null) : null;
