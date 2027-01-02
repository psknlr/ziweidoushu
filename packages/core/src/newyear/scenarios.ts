/**
 * Everyday situations, each behind a door that only some charts open.
 *
 * Folk advice is good at the concrete ("don't stand surety for a friend"), and bad at saying to whom it applies. Here a
 * situation is offered only where two facts of this very chart pull against each other in a way that fits it, so that two
 * charts do not get the same advice, and no part of life gets the one another part already has. Which ones, is worked out
 * before the model writes; it is told them with the facts they rest on, and turns them into the reader's own words.
 */
import type { NewYearFact, NewYearFacts } from './facts.js';
import type { AreaId, Bi } from './names.js';
import { weightOf } from './timeline.js';

type Is = (f: NewYearFact) => boolean;
const id = (re: RegExp): Is => (f) => re.test(f.id.split(':').pop()!);
const hua = (kind: 'lu' | 'quan' | 'ke' | 'ji', ...palaces: string[]): Is => (f) => id(new RegExp(`^zw\\.hua\\.${kind}$`))(f) && (!palaces.length || palaces.includes(String(f.fields.palace)));
const god = (...gods: string[]): Is => (f) => id(/^bz\.(?:year|decade(?:\.after)?)$/)(f) && gods.includes(String(f.fields.tenGod));
const meet = (pillar: string, ...kinds: string[]): Is => (f) => id(/^bz\.meet\./)(f) && f.fields.pillar === pillar && (!kinds.length || kinds.includes(String(f.fields.relation)));
const JOIN = ['stemHe', 'liuHe'];
const STIR = ['fuyin', 'zhiFuyin', 'fanyin', 'stemChong', 'liuChong', 'xing', 'hai', 'po'];
const house = (...n: number[]): Is => (f) => id(/^as\.(?:before|after)$/)(f) && n.includes(Number(f.fields.house));
const pass = (planet: string, hard?: boolean): Is => (f) => id(/^as\.pass\./)(f) && f.fields.transit === planet && (hard === undefined || (f.fields.aspect === 'square' || f.fields.aspect === 'opposition' || f.fields.aspect === 'conjunction') === hard);
const any = (...of: Is[]): Is => (f) => of.some((x) => x(f));

export interface Scenario { id: string; area: AreaId; /** the two sides that pull against each other; both must be in the chart, in different facts */ needs: [Is, Is]; text: Bi; adult?: true }
export const SCENARIOS: Scenario[] = [
  { id: 'surety', area: 'finances', adult: true, needs: [any(god('biJian', 'jieCai'), meet('year', 'liuHe', 'hai')), any(hua('ji', 'wealthPalace', 'friendsPalace', 'siblingsPalace', 'propertyPalace'), house(2, 8), god('pianCai', 'zhengCai'))], text: { zh: '熟人请你担保、垫钱或借名字用：人情往里走，钱的去向却要问清。先看条款，再说能帮到哪一步。', en: 'Someone close asks you to guarantee a loan, pay in advance or lend your name: affection pulls one way and the question where the money goes pulls the other. Read the terms first, then say how far you can help.' } },
  { id: 'partners', area: 'career', adult: true, needs: [any(meet('month', ...JOIN), hua('lu', 'careerPalace', 'friendsPalace'), house(7, 11)), any(hua('ji'), god('jieCai', 'shangGuan', 'qiSha'), pass('saturn', true))], text: { zh: '有人找你合伙或搭班子：好商量，也最容易不写下来。谁出什么、谁拍板、怎么退出，第一周就写成一页。', en: 'Someone wants to start something with you: you agree easily, which is how nothing gets written down. Who puts in what, who decides and how one leaves belong on one page in the first week.' } },
  { id: 'face', area: 'finances', adult: true, needs: [any(god('pianCai'), hua('lu', 'wealthPalace', 'friendsPalace', 'surfacePalace'), pass('jupiter')), any(hua('quan', 'wealthPalace', 'friendsPalace'), god('zhengCai', 'biJian', 'shiShen'), hua('ji', 'wealthPalace', 'spiritPalace'))], text: { zh: '请客、随礼、升级套餐：钱来得顺时，面子上的开销最先涨。月初定一个数，花完就改成亲手做的心意。', en: 'Treating people, gifts, the better package: when money comes easily, what is spent for appearances grows first. Settle a sum at the start of the month, and after that give something made by hand.' } },
  { id: 'takeover', area: 'career', adult: true, needs: [any(hua('quan', 'careerPalace', 'soulPalace'), god('zhengGuan', 'qiSha'), house(10)), any(hua('ji', 'careerPalace', 'spiritPalace', 'surfacePalace', 'soulPalace'), meet('day', ...STIR), pass('saturn', true))], text: { zh: '升了责任，没升人手：担子往你这边来，时间却没有多出来。接下之前，先谈好交出去哪一样。', en: 'More to answer for and no more hands: the load comes your way and the hours do not. Before you take it on, agree on what you hand over.' } },
  { id: 'wording', area: 'career', needs: [hua('ji', 'careerPalace'), any(god('shiShen', 'shangGuan'), hua('ke'), meet('month', ...STIR))], text: { zh: '同一句“我来负责”，你说的是拿主意，别人听成随时找你。写明哪些事找你、几点以后不找。', en: 'You say “I’m responsible” and mean the decision; others hear that you can be called at any hour. Write down what you are to be called for, and until when.' } },
  { id: 'rework', area: 'career', needs: [any(god('shangGuan'), pass('uranus')), any(god('zhengGuan', 'zhengYin'), hua('ke', 'careerPalace'), house(6, 10))], text: { zh: '你看出流程该改，上面却要照旧：先拿自己那一段试两周，带着结果去谈，别带着意见去谈。', en: 'You see that a procedure should change, and the rule says it stays: try it for two weeks on your own stretch, and come with a result, not with an opinion.' } },
  { id: 'move', area: 'routines', needs: [any(meet('day', ...STIR), hua('ji', 'surfacePalace'), pass('uranus', true)), any(hua('lu', 'surfacePalace', 'propertyPalace'), house(1, 4, 12), god('zhengCai', 'zhengYin', 'pianYin'))], text: { zh: '行程老在变，日子跟着散：不求天天一样，只留一样不动，比如周三晚上谁都不约。', en: 'Plans keep moving and the days come loose: nothing has to be the same every day, but keep one thing still, such as a Wednesday evening with no appointments.' } },
  { id: 'late', area: 'routines', needs: [any(hua('ji', 'spiritPalace', 'soulPalace'), god('pianYin'), pass('neptune')), any(hua('quan'), god('shiShen', 'qiSha'), house(6, 12))], text: { zh: '人已经下线，脑子还在开会：把明天第一件事写在纸上，写完合上本子，今天就到这里。', en: 'You have signed off and the meeting goes on in your head: write tomorrow’s first task on paper, close the notebook, and let the day end there.' } },
  { id: 'lendout', area: 'family', adult: true, needs: [any(god('jieCai'), hua('lu', 'siblingsPalace', 'parentsPalace', 'childrenPalace', 'friendsPalace')), any(meet('year', ...STIR), hua('ji', 'siblingsPalace', 'friendsPalace', 'parentsPalace'), house(4, 8))], text: { zh: '家里人开口要你出钱出力：帮是要帮的，兄弟姐妹之间各出多少，先在一张纸上摆平。', en: 'The family asks for your money or your time: of course you help, and how much each of you gives is best laid out on one sheet first.' } },
  { id: 'oldplan', area: 'family', needs: [meet('year', ...STIR), any(hua('ji'), hua('ke', 'parentsPalace', 'propertyPalace', 'siblingsPalace'), house(4, 11), god('zhengYin'))], text: { zh: '有一样家里的老安排，人人觉得别扭，没人先提：今年由你提，只问一句“还要照旧吗”。', en: 'There is one family arrangement that everyone finds awkward and nobody brings up: bring it up this year, with one question, “do we still want it this way?”' } },
  { id: 'hosting', area: 'family', needs: [any(meet('year', ...JOIN), hua('lu', 'propertyPalace', 'friendsPalace', 'childrenPalace'), house(4, 5, 11)), any(god('shiShen', 'pianCai', 'biJian'), hua('ji', 'friendsPalace', 'spiritPalace'), pass('saturn'))], text: { zh: '大家爱到你这儿聚，收拾的却总是你：下次请人来的时候，把三样活一起发出去。', en: 'People like to gather at your place, and you are the one who clears up: next time, send out three jobs with the invitation.' } },
  { id: 'teach', area: 'learning', needs: [any(god('shiShen'), hua('ke')), any(hua('lu', 'spiritPalace', 'soulPalace', 'careerPalace'), god('zhengYin', 'pianYin', 'biJian'), house(3, 9))], text: { zh: '会的东西一直只在你手上：挑一样教给一个人，教到他能不问你就做完。', en: 'Something you know stays in your hands alone: pick one thing and teach it to one person until they can finish it without asking you.' } },
  { id: 'course', area: 'learning', needs: [any(god('zhengYin', 'pianYin'), house(9, 3), pass('jupiter')), any(hua('ji', 'spiritPalace', 'wealthPalace'), god('pianCai', 'zhengCai', 'shangGuan'), pass('neptune'))], text: { zh: '课程越囤越多，学完的没几门：手上这一门用出一样东西来，再报下一门。', en: 'The courses pile up and few are finished: make one thing with what you learn in this one before you enrol in the next.' } },
  { id: 'first', area: 'relationships', needs: [any(hua('ji', 'spousePalace'), meet('day', ...STIR)), any(hua('lu'), hua('ke'), god('shiShen', 'zhengGuan', 'biJian'), house(5, 7))], text: { zh: '计划一变，最后知道的总是最亲近的人：改之前先告诉对方，再去回复别人。', en: 'When plans change, the person closest to you is the last to hear: tell them before you answer anyone else.' } },
  { id: 'halves', area: 'relationships', needs: [any(meet('day', ...JOIN), hua('lu', 'spousePalace'), house(7, 5)), any(god('jieCai', 'pianCai', 'qiSha'), hua('quan'), pass('saturn'))], text: { zh: '两个人一起做事，合得来时不分你我：把谁管哪一样说清楚，合得来才长久。', en: 'You do things together and never count who does what: say who looks after which part, and the ease lasts longer.' } },
];

/** What a chart calls for: at most one situation a part of life, the heavier pair first, each with the facts it rests on. */
export interface ChosenScenario { id: string; area: AreaId; text: Bi; refs: [string, string] }
export function scenariosFor(facts: NewYearFacts): ChosenScenario[] {
  const live = facts.facts.filter((f) => !f.over && !f.derived);
  const found = SCENARIOS.flatMap((s): (ChosenScenario & { weight: number })[] => {
    if (facts.minor && (s.adult || s.area === 'relationships')) return [];
    const best = live.filter(s.needs[0]).flatMap((a) => live.filter((b) => b.id !== a.id && s.needs[1](b)).map((b) => ({ a, b, w: weightOf(a, facts) + weightOf(b, facts) }))).sort((x, y) => y.w - x.w)[0];
    return best ? [{ id: s.id, area: s.area, text: s.text, refs: [best.a.id, best.b.id], weight: best.w }] : [];
  }).sort((a, b) => b.weight - a.weight);
  return found.filter((s, i) => found.findIndex((x) => x.area === s.area) === i).map(({ weight: _, ...s }) => s);
}
