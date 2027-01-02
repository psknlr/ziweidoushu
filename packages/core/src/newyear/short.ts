/**
 * The year in plain words, before any term of any tradition: what kind of year it is, where it comes easily, where to go
 * slowly, what may need rearranging, and when it changes. It is what a reader wants to know first, and it is put together
 * from the same facts as everything else, by no model: each line is one fact, said without its name. The names, what they
 * rest on and for how long stand at the end of the page (overview.ts: glanceOf).
 *
 * The wording is ZiXi's own. It describes and suggests; it never says what will happen or what someone else will do.
 */
import type { PalaceKey } from '../keys.js';
import type { PillarPos, TenGodKey } from '../bazi/tables.js';
import { TEN_GOD_THEME, houseSaid, type Bi } from './names.js';
import type { NewYearFact, NewYearFacts } from './facts.js';
import type { ReportLang } from './report.js';

export const SHORT = ['kind', 'room', 'slow', 'move', 'turn'] as const;
export type ShortId = (typeof SHORT)[number];
export const SHORT_NAME: Record<ShortId, Bi> = {
  kind: { zh: '这是怎样的一年', en: 'What kind of year' }, room: { zh: '哪里顺手', en: 'Where it comes easily' }, slow: { zh: '哪里要慢', en: 'Where to go slowly' },
  move: { zh: '哪里会动', en: 'What may need rearranging' }, turn: { zh: '什么时候变', en: 'When it changes' },
};
export interface ShortLine { id: ShortId; text: string; /** the facts it says */ refs: string[] }

/** The year's stem to a day master, as the kind of year it is. */
export const GOD_YEAR: Record<TenGodKey, Bi> = {
  biJian: { zh: '与人并肩的一年。目标相近的人会多起来，有的是同伴，有的是对手。跟谁一起走，趁早选定。', en: 'A year among equals. People who want what you want turn up, some as company and some as competition. Decide early whom you go alongside.' },
  jieCai: { zh: '讲究怎么分的一年。来分你时间、钱和功劳的人不少，多半还很客气。先把自己那一份说清楚，再动手。', en: 'A year of sharing. More people than usual would like some of your time, your money or your credit, and most of them ask nicely. Say what your part is before the work begins.' },
  shiShen: { zh: '把本事拿出来的一年：教人、写下来、做出来。你觉得稀松平常的那一手，别人正用得上。', en: 'A year for giving out what you already have in you: teach it, write it, make it. What feels ordinary to you is just what someone else is missing.' },
  shangGuan: { zh: '想改点什么的一年。哪里不对，你一眼就看得出来，看法多半有道理。结果好不好，要看对谁说、什么时候说。', en: 'A year of wanting things done better. You see what is wrong at once, and you are often right. What comes of it depends on whom you tell, and when.' },
  pianCai: { zh: '机会零零散散的一年：临时的活、人情上的往来、顺口提起的合作。大多不坏，只是不能样样都接。', en: 'A year of openings that come unannounced: a side job, a favour, an offer made in passing. Few of them are bad, and you cannot take them all.' },
  zhengCai: { zh: '稳扎稳打的一年。把活做完、把账结清、把该追的追回来，比找捷径省时间。', en: 'A year of steady work and clear accounts. Finishing, settling up and following up will save you more time than any shortcut.' },
  qiSha: { zh: '节奏紧的一年。几件事会同时喊急，分得清哪一件真急，事情就做完了一大半。', en: 'A year at a quick pace. Several things call themselves urgent at once, and sorting out which one really is does half the work.' },
  zhengGuan: { zh: '要交成绩的一年：一个职位、一场考试、一次评审，或者一份材料。先问清标准，就不必样样求全。', en: 'A year in which your work is looked at: a role, an exam, a review, a form to hand in. Ask how it is judged, and you need not be perfect at all of it.' },
  pianYin: { zh: '埋头钻一样东西的一年。你会想关起门来待一阵，先跟身边的人说一声，免得人家以为你冷淡。', en: 'A year for going deep into one thing. You may want to shut the door for a while. Tell people first, so that they do not take it for coldness.' },
  zhengYin: { zh: '有人可问、有书可读的一年。请教、进修、补齐证件都合适，只要别等到卡住了才开口。', en: 'A year with people to learn from. Advice, study and papers put in order all suit it, as long as you ask before you are stuck.' },
};
/** And how much of it, by what the chart as a whole holds. */
const HELPS: Record<string, Bi> = {
  yes: { zh: '你的盘里正缺这股力气，可以放手多做一点。', en: 'Your chart as a whole has room for more of this, so lean into it.' },
  no: { zh: '这股力气你盘里本来就多，用到七分就够。', en: 'Your chart as a whole has plenty of this already, so a little goes a long way.' },
};

/** Where the year's Hua Lu falls. */
export const ROOM: Record<PalaceKey, Bi> = {
  soulPalace: { zh: '你自己身上。要用的东西多半就在手边，先用现成的，再去外面找。', en: 'In yourself. Most of what you need is already at hand, so use that before you look further.' },
  siblingsPalace: { zh: '兄弟姐妹和同辈朋友之间。有事先找他们商量，比找外人省力。', en: 'With brothers, sisters and friends of your own age. Ask them first; it takes less explaining.' },
  spousePalace: { zh: '最亲近的人那里。多给一点时间，比多说几句话管用。', en: 'With the person closest to you. Time given there counts for more than words.' },
  childrenPalace: { zh: '晚辈那里，或是一件你亲手带大的事：一个项目、一门手艺、一园花草。', en: 'With the young people in your life, or something you are bringing up yourself: a project, a craft, a garden.' },
  wealthPalace: { zh: '钱上，而且是不起眼的那种：固定的进项、小笔的积蓄、能省掉的一项开支。', en: 'In money, of the quiet kind: what comes in regularly, what can be put by, a cost you can drop.' },
  healthPalace: { zh: '作息上。今年适合把休息的钟点定下来，定了就不再挪。', en: 'In the rhythm of your days. It is a good year to fix an hour for rest and leave it where it is.' },
  surfacePalace: { zh: '外面：别的地方、新认识的人、要出门的事。', en: 'Away from home: other places, people you have just met, work that takes you out.' },
  friendsPalace: { zh: '同事和朋友当中。把需要什么说清楚，帮手就在附近。', en: 'Among colleagues and friends. Help is near, once you have said exactly what you need.' },
  careerPalace: { zh: '工作上，在需要耐心的那一部分，不在抢眼的那一部分。', en: 'At work, in the patient part of it and not the showy part.' },
  propertyPalace: { zh: '家里：住的地方，还有慢慢攒下来的东西。', en: 'At home: the place you live in, and what you put aside little by little.' },
  spiritPalace: { zh: '属于你自己的时间里。安静的乐趣今年来得容易，不必先忙完才配享受。', en: 'In time of your own. Quiet pleasures come easily this year, and you need not earn them first.' },
  parentsPalace: { zh: '长辈、老师和上级那里。今年适合去坐一坐、问一问。', en: 'With parents, teachers and people senior to you. It is a good year to sit down and ask.' },
} as Record<PalaceKey, Bi>;
/** Where the year's Hua Ji falls. In a year of Ding it is Ju Men's, the star of words, so what tangles is what was said. */
export const SLOW: Record<PalaceKey, Bi> = {
  soulPalace: { zh: '你怎么说自己的事。容易解释太多，或者说得太晚，先讲最要紧的那一句。', en: 'In how you speak for yourself. It is easy to explain too much, or too late. Say the main thing first.' },
  siblingsPalace: { zh: '兄弟姐妹和同辈之间。话说一半最容易结疙瘩，趁事情还小就讲开。', en: 'Between equals: brothers, sisters, close friends. Half-said things tangle there, so say them while they are small.' },
  spousePalace: { zh: '最亲近的人之间。同一句话能听出两种意思，多问一句“你听到的是什么”。', en: 'With the person closest to you. One remark can be heard in two ways, so ask which way it was heard.' },
  childrenPalace: { zh: '晚辈那里，或者你亲手带大的一件事上。多讲一遍，不算啰嗦。', en: 'With the young people in your life, or a project you have brought up yourself. Explain it once more than seems needed.' },
  wealthPalace: { zh: '谈钱的时候。数目和日子都写下来，熟人之间更要写。', en: 'In talk about money. Put amounts and dates in writing, above all among friends.' },
  healthPalace: { zh: '怎么收工。白天的话容易跟着你到晚上，写下来，就放在那儿。', en: 'In how you end the day. What was said at work likes to follow you home. Write it down, and leave it there.' },
  surfacePalace: { zh: '出门在外、跟不熟的人打交道的时候。时间、地点、谁答应了什么，都再确认一遍。', en: 'When you are away, or among people you hardly know. Check the time, the place and who promised what.' },
  friendsPalace: { zh: '同事和朋友之间。不替人传话，听来的先核实。', en: 'Among colleagues and friends. Carry no messages for others, and check what you hear second-hand.' },
  careerPalace: { zh: '工作上的措辞。随口一句“我来”，可能搭进去好几个晚上。说清做哪一段、什么时候交。', en: 'In the wording of things at work. A quick “I’ll take care of it” can cost you several evenings. Say which part, and by when.' },
  propertyPalace: { zh: '房子和家里的事：合同、修缮、谁拿主意，都落在纸上。', en: 'In matters of the house: contracts, repairs, who decides. Settle them on paper.' },
  spiritPalace: { zh: '你自己心里。担心的事越闷越大，找个人讲出来。', en: 'In your own head. A worry grows while it is kept, so tell it to someone.' },
  parentsPalace: { zh: '长辈、老师或上级那里。旧误会容易翻出来，只答眼前这一句。', en: 'With parents, teachers or a boss. Old misunderstandings come back up. Answer only the question in front of you.' },
} as Record<PalaceKey, Bi>;
const PILLAR_IS: Record<PillarPos, Bi> = {
  year: { zh: '家里和老关系', en: 'family and old ties' }, month: { zh: '工作和每天的安排', en: 'work and the order of your days' }, day: { zh: '你自己和最亲近的人', en: 'yourself and those closest to you' }, hour: { zh: '往后的打算', en: 'your plans for later' },
};

const EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const upper = (t: string): string => t.replace(/^[a-z]/, (c) => c.toUpperCase());

/** The lines this chart has; what the hour of birth would be needed for is not there without it. */
export function shortOf(facts: NewYearFacts, lang: ReportLang, { dates = true }: { /** false: without the days that come from a birth date */ dates?: boolean } = {}): ShortLine[] {
  const zh = lang === 'zh';
  const all = new Map(facts.facts.map((f) => [f.id.replace(/^[A-F]:/, ''), f]));
  const day = (d: string): string => { const [, m, n] = d.split('-').map(Number) as [number, number, number]; return zh ? `${m} 月 ${n} 日` : `${EN[m - 1]} ${n}`; };
  const out: ShortLine[] = [];
  const put = (id: ShortId, text: string | undefined, of: (NewYearFact | undefined)[]): void => { if (text) out.push({ id, text, refs: of.flatMap((f) => (f ? [f.id] : [])) }); };

  const year = all.get('bz.year');
  const kind = year && GOD_YEAR[year.fields.tenGod as TenGodKey]?.[lang];
  put('kind', kind && [kind, HELPS[String(year!.fields.helps ?? '')]?.[lang]].filter(Boolean).join(zh ? '' : ' '), [year]);

  const hua = (k: string): NewYearFact | undefined => [...all.values()].find((f) => f.fields.transformation === k && f.fields.palace);
  const [lu, ji] = [hua('sihuaLu'), hua('sihuaJi')];
  put('room', lu && ROOM[lu.fields.palace as PalaceKey]?.[lang], [lu]);
  put('slow', ji && SLOW[ji.fields.palace as PalaceKey]?.[lang], [ji]);

  const meets = [...all].filter(([id, f]) => /^bz\.meet\.\d/.test(id) && f.fields.pillar && f.lean === 'change').map(([, f]) => f);
  const where = [...new Set(meets.map((f) => PILLAR_IS[f.fields.pillar as PillarPos]?.[lang]).filter((t): t is string => !!t))];
  put('move', where.length ? (zh ? `${where.join('，还有')}。原来的安排不一定还合适，趁早看一遍，改一处是一处。` : `${upper(where.join(', and also '))}. The old arrangement may not fit any more, so look at it early and change one piece at a time.`) : undefined, meets);

  const [a, b, next] = [all.get('as.before'), all.get('as.after'), all.get('bz.decade.after')];
  const said: string[] = [];
  if (a?.fields.house && b?.fields.house && b.from) {
    const [p, q] = [houseSaid(Number(a.fields.house))[lang], houseSaid(Number(b.fields.house))[lang]];
    said.push(zh ? `${dates ? `${day(b.from)}生日` : '生日'}之前，重心在${p}；之后移到${q}。` : `Until your birthday${dates ? ` on ${day(b.from)}` : ''} the weight is on ${p}; after it, on ${q}.`);
  }
  if (next?.from) {
    const theme = TEN_GOD_THEME[next.fields.tenGod as TenGodKey]?.[lang].split(zh ? '：' : ': ')[0];
    if (theme) said.push(zh ? `${dates ? `${day(next.from)}起` : '年内'}换一步大运，往后十年的主题是${theme}。` : `A new ten-year period begins ${dates ? `on ${day(next.from)}` : 'during the year'}, and its subject is ${theme}.`);
  }
  put('turn', said.join(zh ? '' : ' '), [a, b, next]);
  return out;
}
