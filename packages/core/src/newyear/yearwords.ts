/**
 * What the general reading of 2027 says to everyone, or by the month: the Four Transformations of a Ding year, the twelve
 * solar months, what a month's stem is to a day master, and the turns of the sky worth a line.
 *
 * The facts under these words are worked out elsewhere (year2027.ts, yearbook.ts) and named here by what they are, never by
 * a date. The wording is ZiXi's own.
 */
import type { MutagenKey, StarKey } from '../keys.js';
import type { TenGodKey } from '../bazi/tables.js';
import type { ZodiacRelation } from './zodiac.js';
import type { Bi } from './names.js';

/** The transformations of the stem Ding, the same for every chart; where they land is not. */
export const HUA_2027: readonly { star: StarKey; hua: MutagenKey; says: Bi; step: Bi }[] = [
  {
    star: 'taiyinMaj', hua: 'sihuaLu',
    says: { zh: '太阴如静水，传统上联系到积蓄、住处与细活；化禄是有余地。今年宽裕的地方，多半不显眼。', en: 'Tai Yin is still water, linked with savings, the home and careful work, and Hua Lu is room to move. Where there is ease this year, it tends to be out of the spotlight.' },
    step: { zh: '从最不起眼的一项开支省起，省下的另外放。', en: 'Save on the least noticeable expense first, and keep what you save apart.' },
  },
  {
    star: 'tiantongMaj', hua: 'sihuaQuan',
    says: { zh: '天同主和气与享受；化权是有人拿主意。想过得舒服，也要有一个人把舒服安排出来。', en: 'Tian Tong stands for harmony and comfort, and Hua Quan for taking the decision. Someone has to arrange even a comfortable time.' },
    step: { zh: '把一句“大家随意”，改成几点、在哪里、谁负责。', en: 'Turn one “whatever suits everyone” into a time, a place and a name.' },
  },
  {
    star: 'tianjiMaj', hua: 'sihuaKe',
    says: { zh: '天机主谋划与变通；化科是条理和名声。计划写得清楚，别人才看得见你想过。', en: 'Tian Ji stands for planning and change, and Hua Ke for clarity and a good name. Others see that you have thought it through once the plan is written clearly.' },
    step: { zh: '把脑子里的方案画成一页流程，给没参与的人看。', en: 'Draw the plan in your head on one page, and show it to someone who was not part of it.' },
  },
  {
    star: 'jumenMaj', hua: 'sihuaJi',
    says: { zh: '巨门主言语与疑问；化忌是放不下、绕回来。没说完的、转述的、靠猜的话，今年最容易打结。', en: 'Ju Men stands for speech and doubt, and Hua Ji for what you keep coming back to. Words half said, passed on or guessed at are the ones that knot this year.' },
    step: { zh: '要紧的话再用文字确认一次，不替第三个人传话。', en: 'Confirm what matters in writing, and carry no messages for a third person.' },
  },
];

/** The twelve solar months, from the Start of Spring. One word for the month, and what it is good for. */
export const MONTH_2027: readonly { word: Bi; theme: Bi }[] = [
  { word: { zh: '列单', en: 'List' }, theme: { zh: '换年的头一个月，消息多、定论少。先把想做的列出来，还不用排先后。', en: 'The first month after the year turns has much news and few conclusions. List what you would like to do; the order can wait.' } },
  { word: { zh: '约定', en: 'Agree' }, theme: { zh: '把冬天谈过的事挑两件，写成双方都认的约定。', en: 'Take two things you talked about over the winter and turn them into something both sides accept.' } },
  { word: { zh: '重启', en: 'Restart' }, theme: { zh: '停住的事可以再推一把，先推最旧的那一件。', en: 'What had come to a halt can be pushed again. Begin with the oldest.' } },
  { word: { zh: '回应', en: 'Answer' }, theme: { zh: '话多、事快。答应之前先看一眼日历，拿不准的说“明天回你”。', en: 'Much talk and quick business. Look at the calendar before you agree, and where you are unsure say “I will tell you tomorrow”.' } },
  { word: { zh: '慢半拍', en: 'Half a beat' }, theme: { zh: '一年里火气最旺、声量最大的一个月。回复晚半拍，意思反而更清楚。', en: 'The loudest and hottest month of the year. An answer half a beat later comes across more clearly.' } },
  { word: { zh: '对照', en: 'Compare' }, theme: { zh: '月与年同是丁未，年初定的主题会再来一次，正好对照一下做到了哪里。', en: 'Month and year are both Ding-Wei, so the theme you set in spring comes round again. Compare it with where you have got to.' } },
  { word: { zh: '交付', en: 'Deliver' }, theme: { zh: '收成的季节从这里开始。能交的先交，别等凑齐一整套。', en: 'The season of harvest begins. Hand over what is ready, without waiting for the full set.' } },
  { word: { zh: '核对', en: 'Check' }, theme: { zh: '细账月：合同、发票、名单，逐行看过去。', en: 'A month for small print: contracts, invoices and lists, read line by line.' } },
  { word: { zh: '旧题', en: 'Old questions' }, theme: { zh: '旧人旧事会回头。先问清来意，再决定要不要重开。', en: 'Old acquaintances and old matters come back. Ask what they come for before you open them again.' } },
  { word: { zh: '合力', en: 'Together' }, theme: { zh: '亥与今年的未相合，人聚得起来，挑一件事一起做完。', en: 'Hai is allied with this year’s Wei, and people are easy to gather. Choose one thing and finish it together.' } },
  { word: { zh: '一页纸', en: 'One page' }, theme: { zh: '把一年写成一页：做成的、放下的、还欠着的。', en: 'Put the year on one page: what was done, what was dropped, what is still owed.' } },
  { word: { zh: '清场', en: 'Clear out' }, theme: { zh: '丑与今年的未相对，年尾要搬、要清。旧账在立春之前了结，别带进下一年。', en: 'Chou stands opposite this year’s Wei, and the tail of the year wants moving and clearing. Settle old accounts before spring begins.' } },
];

/** What a month's stem is to a day master: one word and one thing to do. Two of each, since two stems come twice in the year. */
export const GOD_MONTH: Record<TenGodKey, { word: Bi; of: readonly [Bi, Bi] }> = {
  biJian: { word: { zh: '并肩', en: 'Side by side' }, of: [{ zh: '同样的人、同样的事会撞到一起，先分清你做哪一半。', en: 'The same people and the same task meet. Settle first which half is yours.' }, { zh: '一个人扛了很久的活，分一半出去。', en: 'Pass on half of something you have carried alone for a long time.' }] },
  jieCai: { word: { zh: '分担', en: 'Sharing out' }, of: [{ zh: '请客、垫款、合买，先说好怎么分。', en: 'Before you treat, advance or buy together, say how it will be split.' }, { zh: '有人来借东西、借时间，给一个你不心疼的数。', en: 'When someone asks for your things or your hours, give an amount you will not regret.' }] },
  shiShen: { word: { zh: '慢工', en: 'Slow work' }, of: [{ zh: '留出整段的时间，把一件东西做到自己满意。', en: 'Keep a long stretch free, and work on one thing until it pleases you.' }, { zh: '把会做的教给一个人，顺便看看自己漏了哪一步。', en: 'Teach someone a thing you know, and notice which step you leave out.' }] },
  shangGuan: { word: { zh: '直言', en: 'Plain speech' }, of: [{ zh: '想说的话很多。先写下来，隔一夜再发。', en: 'You have a lot to say. Write it down, and send it after a night’s sleep.' }, { zh: '提一个改进的建议，连同你愿意做的那部分一起提。', en: 'Propose one improvement, together with the part of it you would do yourself.' }] },
  pianCai: { word: { zh: '活水', en: 'Moving money' }, of: [{ zh: '临时的机会多，先定上限再试。', en: 'Chances come unannounced. Set the limit, then try.' }, { zh: '清一清闲置的东西，能卖的卖，能送的送。', en: 'Go through what you no longer use, and sell or give away what you can.' }] },
  zhengCai: { word: { zh: '细账', en: 'Close accounts' }, of: [{ zh: '对账、报销、催款，都排在这个月。', en: 'Reconciling, claiming expenses and chasing payments all belong in this month.' }, { zh: '把下一季的固定开支排出来，少一项是一项。', en: 'Lay out the next quarter’s fixed costs, and remove any one of them.' }] },
  qiSha: { word: { zh: '限期', en: 'Deadlines' }, of: [{ zh: '最不想碰的那一件，先做二十分钟。', en: 'Give twenty minutes to the task you least want to touch.' }, { zh: '别人的急，不一定是你的急。先问最晚哪一天。', en: 'Their hurry need not be yours. Ask for the latest possible day.' }] },
  zhengGuan: { word: { zh: '守约', en: 'Keeping time' }, of: [{ zh: '守时、回信、交材料，小处做足。', en: 'Be punctual, answer letters, hand in papers: do the small things fully.' }, { zh: '去见一位能拍板的人，带一页纸。', en: 'See someone who can decide, and bring a single page.' }] },
  pianYin: { word: { zh: '钻研', en: 'Going deep' }, of: [{ zh: '少开会。每天留一小时不回消息，专做一个题目。', en: 'Fewer meetings. Keep an hour a day without messages for a single subject.' }, { zh: '换一种问法看老问题，答案先留着，不急着给人看。', en: 'Ask an old question in a new way, and keep the answer to yourself for now.' }] },
  zhengYin: { word: { zh: '请教', en: 'Asking advice' }, of: [{ zh: '请人看一遍你的稿子，只听，不辩。', en: 'Let someone read your draft. Listen, and do not defend it.' }, { zh: '补一份证件、一份说明，或者一次复习。', en: 'Renew a document, finish a set of instructions, or revise something you once learned.' }] },
};

/** A month whose branch has a tie to the reader's sign. The other months are left alone. */
export const TIE_MONTH: Partial<Record<ZodiacRelation, Bi>> = {
  zhi: { zh: '月支就是你的属相：适合回头看一看', en: 'the month of your own sign: good for a look back' },
  chong: { zh: '月支与你的属相相冲：行程多留一天空档', en: 'the month opposite your sign: leave a spare day in your plans' },
  hai: { zh: '月支与你的属相相害：话多确认一遍', en: 'the month at odds with your sign: confirm things once more' },
  liuHe: { zh: '月支与你的属相相合：适合约人商量', en: 'the month paired with your sign: good for arranging talks' },
};

/** The dates of the year worth a line of their own, by what happens; yearbook.ts finds each in the table of the sky. */
export const DATE_SAYS = {
  lichun: { title: { zh: '立春，八字换年', en: 'Start of Spring: BaZi changes the year' }, text: { zh: '从这一刻起年柱是丁未，属相也在此更替。之前的日子仍算丙午。', en: 'From this minute the year pillar is Ding-Wei, and the sign changes with it. Everything before still belongs to Bing-Wu.' } },
  newYear: { title: { zh: '农历新年，紫微换流年', en: 'Lunar New Year: Zi Wei Dou Shu changes the year' }, text: { zh: '四化从正月初一起算，比立春晚两天。两套算法各用各的年界，不是谁错了。', en: 'The four transformations count from the first day of the first month, two days after the Start of Spring. The two systems each keep their own boundary; neither is mistaken.' } },
  solar1: { title: { zh: '日环食，水瓶座', en: 'Annular solar eclipse in Aquarius' }, text: { zh: '日食也是一次新月，传统上当作起点。写下一件想和别人一起开始的事。', en: 'A solar eclipse is a new moon as well, and is taken as a beginning. Write down one thing you would like to start with others.' } },
  mercury1: { title: { zh: '水星逆行，双鱼座到水瓶座', en: 'Mercury retrograde, Pisces to Aquarius' }, text: { zh: '旧信、旧人、旧约定会再看一遍。年初许的愿，先别急着宣布。', en: 'Old letters, people and arrangements are looked at again. Keep the resolutions of the new year to yourself a little longer.' } },
  mars: { title: { zh: '火星结束逆行', en: 'Mars turns direct' }, text: { zh: '从一月起推不动的事，可以重新用力了。先改方案，再加人手。', en: 'What would not move since January can be pushed again. Change the plan first and add hands second.' } },
  trine1: { title: { zh: '木星与土星成三分相', en: 'Jupiter trine Saturn' }, text: { zh: '放宽与约束合得来，适合谈长期的安排；七月会再有一次，可以当作复查日。', en: 'Growth and restraint get along, which suits talks about long arrangements. It happens again in July: make that the day of review.' } },
  mercury2: { title: { zh: '水星逆行，巨蟹座到双子座', en: 'Mercury retrograde, Cancer to Gemini' }, text: { zh: '家里人的安排、行程与票据多核对一次。签字前再读一遍，不必停下不签。', en: 'Check family plans, journeys and tickets once more. Read again before you sign; there is no need to stop signing.' } },
  jupiter: { title: { zh: '木星进入处女座', en: 'Jupiter enters Virgo' }, text: { zh: '余地从“站出来”转到“做细致”。上半年开的头，从这一天起排流程。', en: 'The room to grow moves from stepping forward to getting the detail right. Give what you began a procedure from this day on.' } },
  solar2: { title: { zh: '日全食，狮子座', en: 'Total solar eclipse in Leo' }, text: { zh: '与二月的日食隔着半圈相望：那时想和别人开始的事，现在轮到你说自己要哪一份。', en: 'It faces the eclipse of February across the circle. You wrote then what to start with others; now say which part of it you want yourself.' } },
  saturn: { title: { zh: '土星逆行，白羊座', en: 'Saturn retrograde in Aries' }, text: { zh: '给自己定过的规矩，逐条看哪一条还站得住，站不住的改掉。', en: 'Go through the rules you set for yourself, and change those that no longer hold.' } },
  square: { title: { zh: '木星与天王星成四分相', en: 'Jupiter square Uranus' }, text: { zh: '想加码和想改道的念头会同时来。大的改动分两步走，中间隔两周。', en: 'The wish for more and the wish for something else arrive together. Make a large change in two steps, two weeks apart.' } },
  mercury3: { title: { zh: '水星逆行，天蝎座到天秤座', en: 'Mercury retrograde, Scorpio to Libra' }, text: { zh: '共同的账与合作的条款，正好重读。发现出入，先问，再下结论。', en: 'A time to reread joint accounts and the terms of a partnership. Where something does not match, ask before you conclude.' } },
  ends: { title: { zh: '立春，丁未年结束', en: 'Start of Spring: Ding-Wei ends' }, text: { zh: '这份读法到这里为止。', en: 'This reading ends here.' } },
} as const satisfies Record<string, { title: Bi; text: Bi }>;
export type DateId = keyof typeof DATE_SAYS;
