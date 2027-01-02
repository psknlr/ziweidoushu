/**
 * The general reading of 2027 for each sign of the zodiac: what someone can read without a chart, and what the personal
 * texts open with.
 *
 * This is folk almanac matter and is marked so (provenance.ts: `folk_almanac`). Its only ground is the relation between a
 * sign's branch and the year's, which zodiac.ts works out; everything else is ZiXi's own plain wording, put as everyday
 * situations to think about. No old book is named for any of it, because none was found that says it. The entries were
 * written for the year of Ding-Wei and for no other: `almanacOf` gives nothing for another year.
 *
 * What holds for every entry (packages/core/test/newyear-zodiac.test.ts): nothing of a body, an illness, love, a sure gain
 * or a loss; none of the words of lexicon.ts that only frighten; no everyday situation used for two signs; and a first
 * line of one sentence, short enough to stand on a picture.
 */
import type { BranchKey } from '../keys.js';
import type { ReportLang } from './report.js';
import type { Bi } from './names.js';

export interface SignReading {
  /** one sentence that stands alone */
  line: string;
  /** the year for this sign, in two or three sentences */
  overview: string;
  work: string;
  money: string;
  people: string;
  /** rest and the order of the days; nothing of a body */
  pace: string;
  /** one small thing to do */
  step: string;
}
export const ALMANAC_YEAR = 2027;

/** What the year is for everyone, before any sign. */
export const YEAR_READING: Record<ReportLang, { title: string; text: string[] }> = {
  zh: {
    title: '丁未年，先看天气',
    text: [
      '丁是灯烛之火，未是夏末的土：火光不大，照得久。民间看这样的年份，说它不靠冲劲，靠的是续得上。',
      '与去年的丙午相比，声势收了一些，手上的事反而看得更清楚。适合把开了头的做完，把说过的写下来。',
    ],
  },
  en: {
    title: 'The year of Ding-Wei, as a climate',
    text: [
      'Ding is the fire of a lamp and Wei the earth of late summer: a small light that lasts. Folk wisdom says that such a year is carried by keeping on, and not by a rush.',
      'After last year’s Bing-Wu, a noon sun, there is less show and more to see by. It suits finishing what was begun and writing down what was only said.',
    ],
  },
};

const ENTRIES: Record<BranchKey, Record<ReportLang, SignReading>> = {
  ziEarthly: {
    zh: {
      line: '多问一句，少猜三天。',
      overview: '鼠与羊相害，民间叫“害太岁”。说的不是坏事临头，而是话说了一半、各自以为，小误会攒久了才露出来。今年顺不顺，多半看你肯不肯早一点问清楚。',
      work: '口头答应的分工最容易走样。开完会发一条消息，写明谁做什么、哪天给，对方回个“对”再动手。',
      money: '有人请你帮忙担保、垫款或者借名字用，先说“我回去看看条款”。碍于情面当场点头，是今年最不划算的一种客气。',
      people: '群里一句话没有语气，容易看岔。觉得对方冷淡时，打个电话，比揣摩一晚上强。',
      pace: '心里挂着没问出口的事，夜里就静不下来。睡前把它写成一句问话，第二天去问。',
      step: '挑一件你一直在猜的事，今天就去问当事人。',
    },
    en: {
      line: 'Ask once more, and save yourself three days of guessing.',
      overview: 'The Rat and the Goat are a pair that get in each other’s way, which almanacs call “harming” Tai Sui. It is no bad omen. It speaks of things half said and taken for granted, which surface only after they have piled up. How smoothly the year goes depends a good deal on how early you ask.',
      work: 'Work shared out by word of mouth is what drifts. After a meeting, send one message with who does what by which day, and start when the other person has answered “yes”.',
      money: 'When someone asks you to guarantee a loan, pay in advance or lend your name, say that you will read the terms first. Nodding on the spot to save face is the most expensive politeness of the year.',
      people: 'A line in a group chat has no tone of voice and is easily misread. If someone seems cold, call them instead of turning it over all evening.',
      pace: 'A question you have not asked keeps the evening busy. Write it down as one sentence before bed, and ask it the next day.',
      step: 'Take one thing you have been guessing about, and ask the person today.',
    },
  },
  chouEarthly: {
    zh: {
      line: '先定好哪一件不动，其余才好动。',
      overview: '牛与羊相对，民间叫“冲太岁”；丑未又相刑，所以历书常把牛放在最前面提醒。冲是节奏相反：计划容易改期，岗位、住处、合作的人可能有变。变动多的年份，最要紧的是留一样不动。',
      work: '调岗、换组、改流程，今年听到的可能比往年多。别急着表态，先问三件事：我的事归谁、什么时候开始、原来的怎么收尾。',
      money: '搬家、换车、装修这类大件，尽量错开，不要挤在同一个季度签。每签一份，隔三天再签下一份。',
      people: '你认准的步子，别人未必跟得上。说“我打算这样”之前，先问一句“你那边方便吗”。',
      pace: '行程一乱，日子就散。给每周留一个不许动的半天，谁约都不改。',
      step: '写下今年不打算变的一件事，贴在看得见的地方。',
    },
    en: {
      line: 'Settle first what stays put, and the rest is free to move.',
      overview: 'The Ox stands opposite the Goat on the circle, which almanacs call facing Tai Sui, and the two rub against each other as well, so the Ox is often named first. Opposite means a different rhythm: dates slip, and a post, a home or a partner in work may change. In a year with this much movement, the one thing you keep still matters most.',
      work: 'You may hear of new posts, new teams and new procedures more than in other years. Before you take a side, ask three things: who takes over my work, from when, and how is the old work closed.',
      money: 'Moving, changing the car and renovating are best kept apart. Do not sign for two of them in one quarter, and leave three days between one signature and the next.',
      people: 'Others may not keep up with a pace you are sure of. Before “this is what I am going to do”, try “would that work for you?”',
      pace: 'When the calendar comes loose, so do the days. Keep one half-day a week that nobody may move.',
      step: 'Write down the one thing you do not plan to change this year, and put it where you can see it.',
    },
  },
  yinEarthly: {
    zh: {
      line: '手上的事，少一件才做得成三件。',
      overview: '虎在今年不犯太岁，历书很少点到。寅属木，未属土，木能管土：事情会往你手里送，人也习惯等你拿主意。好处是说话有分量，要留意的是什么都接。',
      work: '别人说“你来定”的时候，先定一个期限和一个帮手，再定方案。只给主意不给帮手的活，可以不接。',
      money: '你爱一次买到位。大件先租、先借、先试一个月，再决定要不要拥有。',
      people: '你一开口就像下命令，自己未必觉得。换成问句，同一件事办得更快。',
      pace: '连着忙几周之后，给自己一个什么都不负责的晚上，连晚饭都由别人定。',
      step: '今天推掉一件“顺手就做了”的事。',
    },
    en: {
      line: 'Put one thing down, and three others get finished.',
      overview: 'The Tiger has no tie to Tai Sui this year, and almanacs say little about it. Yin is wood and Wei is earth, and wood keeps earth in order: matters are handed to you, and people wait for your word. Your word carries weight. What to watch is taking everything on.',
      work: 'When you hear “you decide”, decide on a deadline and a helper first and on the plan second. A task that comes with advice and no helper can be declined.',
      money: 'You like to buy the whole thing at once. Rent it, borrow it or try it for a month before you decide to own it.',
      people: 'You may sound as if you were giving orders without noticing it. Put it as a question, and the same thing is done sooner.',
      pace: 'After several full weeks, take an evening in which you are in charge of nothing, not even of what is for dinner.',
      step: 'Turn down one thing today that you would have done “while you were at it”.',
    },
  },
  maoEarthly: {
    zh: {
      line: '同路的人多，账要记在前头。',
      overview: '兔、羊、猪是一组三合，民间说今年“三合太岁”：找得到人一起做，别人也愿意带上你。合得来的年份，麻烦常出在太合得来，话没写清。',
      work: '适合搭班子、做联名、一起投标。第一次碰头就写下三行：各出什么、各拿什么、谁有最后决定权。',
      money: '朋友合伙，先谈怎么散，再谈怎么赚。退出时东西归谁、钱怎么结，写一页纸，双方签字。',
      people: '你怕扫兴，常常先说“都行”。今年试着先报一个真正想要的选项。',
      pace: '约会多，独处少。每三个约会之间，留一个只属于自己的傍晚。',
      step: '把一件正在合作的事，写成一页双方都看得懂的约定。',
    },
    en: {
      line: 'With so many going your way, write the shares down first.',
      overview: 'Rabbit, Goat and Pig form one of the four alliances of the circle, so almanacs speak of being allied with Tai Sui: you find people to do things with, and they are glad to have you. In a year when everyone gets along, trouble comes from getting along so well that nothing is written down.',
      work: 'Good for forming a team, a joint product or a shared bid. At the first meeting write three lines: what each puts in, what each takes out, and who has the last word.',
      money: 'Going into business with a friend, talk about how it ends before how it earns. One page on who keeps what and how accounts are settled, signed by both, is enough.',
      people: 'You hate to spoil the mood and say “anything is fine”. This year, name the option you actually want first.',
      pace: 'Many appointments and little time alone. After every three, keep one early evening that is only yours.',
      step: 'Turn one thing you are doing with someone into a page that both of you can read and agree on.',
    },
  },
  chenEarthly: {
    zh: {
      line: '地方清出来，新的才放得下。',
      overview: '龙与羊都属土，今年不犯太岁。土上加土，是厚实，也是堆积：旧项目、旧物件、旧想法都还在。今年不缺材料，缺的是腾地方。',
      work: '手上挂着“以后再说”的事，数一数有几件。每季度正式结束一件，写明“到此为止”，别让它挂着。',
      money: '查一查按月扣的会员和订阅，用不上的当天就退。慢慢漏掉的，常常比一次花掉的多。',
      people: '你认定的事，很难有人劝得动。请一个说话直的人，每个月挑你一个毛病。',
      pace: '桌面、手机相册、衣柜，任选一样，每周清一格。地方松了，日子也松。',
      step: '今天结束一件拖了半年以上的事，哪怕结论是“不做了”。',
    },
    en: {
      line: 'Clear some room, and something new has a place to stand.',
      overview: 'Dragon and Goat are both earth, and there is no tie to Tai Sui this year. Earth upon earth is solid, and it also piles up: old projects, old things and old ideas are all still there. You do not lack material this year. You lack space.',
      work: 'Count the tasks that hang under “later”. Close one each quarter and write “this ends here”, so that it does not hang any longer.',
      money: 'Look through the memberships and subscriptions that renew every month, and cancel the unused ones the same day. What trickles away is often more than what is spent at once.',
      people: 'Once you are sure, few can move you. Ask someone outspoken to find one fault with your plan each month.',
      pace: 'A desk, a photo album or a wardrobe: pick one and clear one section of it a week. When there is room around you, the days feel roomier too.',
      step: 'End one thing today that has dragged on for over half a year, even if the answer is “I won’t do it”.',
    },
  },
  siEarthly: {
    zh: {
      line: '帮到哪一步为止，开头就说好。',
      overview: '蛇、马、羊同在南方一组，声气相通，今年不犯太岁。巳火生未土，是付出的一方：点子、时间、门路，都容易先给出去。给得出是本事，今年要练的是给多少。',
      work: '别人来请教，你常常顺手替他做完。改成只给第一步，约好三天后看他做到哪里。',
      money: '帮朋友做事，开工前就报价。说“先做着，回头再算”的，最后往往谁都不好意思提。',
      people: '你的好意对方未必察觉。做之前说一声“这次我来”，做完也别等人来夸。',
      pace: '替人忙完之后，别立刻接下一件。先散一次步，问问自己：这件是我想做的吗？',
      step: '给一件正在帮的忙，定一个结束的日子，告诉对方。',
    },
    en: {
      line: 'Say at the start how far your help goes.',
      overview: 'Snake, Horse and Goat stand together in the south of the circle, close in mood, and the Snake has no tie to Tai Sui this year. Si is fire and feeds the earth of Wei, so you are the giving side: ideas, time and introductions go out first. Being able to give is a gift. This year’s practice is how much.',
      work: 'When someone asks for advice, you tend to finish the job for them. Give only the first step, and agree to look at it in three days.',
      money: 'When you do a job for a friend, name your price before you begin. “Let’s start and settle it later” usually ends with nobody daring to bring it up.',
      people: 'Your kindness may go unnoticed. Say “I’ll take this one” beforehand, and do not wait for praise afterwards.',
      pace: 'After finishing something for someone else, do not pick up the next thing at once. Take a walk first and ask whether the next one is something you want.',
      step: 'Set an end date for one favour you are in the middle of, and tell the other person.',
    },
  },
  wuEarthly: {
    zh: {
      line: '答应得慢一点，做到的就多一点。',
      overview: '马与羊是六合，民间说今年“合太岁”：事情凑得拢，人也好商量。去年的本命年刚过，步子可以放下来。合的年份，难的不是找机会，是说“这次不了”。',
      work: '邀请会比往年多。给自己定一条规矩：当天不回复，隔一夜再答应。隔一夜还想去的，才是真想去。',
      money: '请客、送礼、抢着买单，今年最容易超。月初把“人情钱”单独放一份，花完就换成自己动手做的心意。',
      people: '你把大家拢到一起，自己反而没说上几句。聚会里挑一个人，好好聊完一件事。',
      pace: '热闹之后要有空当。连着两天有约，第三天就空着。',
      step: '翻开下个月的日历，划掉一个只是出于客气才答应的约。',
    },
    en: {
      line: 'Say yes more slowly, and more of it gets done.',
      overview: 'Horse and Goat are one of the six pairs, in step with Tai Sui: things come together and people are easy to agree with. The year of your own sign has just ended, and you can slow down. In such a year, finding an opening is easy. The hard part is saying “not this time”.',
      work: 'There will be more invitations than usual. Make it a rule not to answer on the day. What you still want after a night’s sleep is what you want.',
      money: 'Treating people, gifts and reaching for the bill are what run over this year. Put aside a sum for them at the start of each month, and when it is gone, make something by hand instead.',
      people: 'You bring everyone together and hardly get to talk yourself. At the next gathering, choose one person and finish one conversation.',
      pace: 'Company needs a gap after it. With plans on two days running, keep the third one empty.',
      step: 'Open next month’s calendar, and cross out one date you agreed to only out of politeness.',
    },
  },
  weiEarthly: {
    zh: {
      line: '不必样样重来，挑一件重新来。',
      overview: '羊年遇羊，是本命年，民间也叫“值太岁”。十二年走完一圈，旁人会问你有什么打算，你自己也会。把它当作一次盘点就好：上一圈留下了什么，下一圈想带走什么。',
      work: '别因为“本命年”就不敢动，也别因为它就非动不可。照常做事，只把一件做了多年的事，换一种做法试一季。',
      money: '不必为了讨彩头买东西。把这笔钱存进一个只写着“明年”的账户，年底看它有多少。',
      people: '大家都来给你出主意。听完谢谢，过一周还记得的那条，才值得想。',
      pace: '今年少定新规矩，多留旧习惯。能让你踏实的那几样，一样也别撤。',
      step: '翻出十二年前的一张照片，写下那时的你会为今天的哪件事高兴。',
    },
    en: {
      line: 'Not everything has to start over, so choose one thing that does.',
      overview: 'A Goat year for a Goat: the year of your own sign, “on duty with Tai Sui” in the almanacs. Twelve years have gone round, and people will ask about your plans, as you will yourself. Take it as a stocktaking: what the last round left you, and what you want to carry into the next.',
      work: 'Do not stand still because it is “your year”, and do not force a change because of it either. Work as usual, and for one quarter do one long-standing task in a new way.',
      money: 'There is no need to buy anything “for luck”. Put that money into an account named “next year”, and see in December what it came to.',
      people: 'Everyone has advice for you. Thank them, and think only about the piece you still remember a week later.',
      pace: 'Make few new rules this year and keep old habits. Of the things that steady you, give up none.',
      step: 'Find a photo from twelve years ago, and write down what in your life today would have pleased the person in it.',
    },
  },
  shenEarthly: {
    zh: {
      line: '肯请教的人，少走一段回头路。',
      overview: '猴在今年不犯太岁。未土生申金，是得人托一把的位置：有人愿意教，有旧资料可翻。你反应快，常常没听完就动手，今年的便宜恰恰在听完。',
      work: '接手新事，先找上一个做过的人，问两句：你最后悔哪一步？重来会先做什么？',
      money: '课程、工具、装备，买的时候觉得都用得上。规定自己：上一样用满十次，才买下一样。',
      people: '你爱接话，也接得巧。等对方停两秒再开口，会听到他真正想说的那句。',
      pace: '同时开着好几件事，每件都剩个尾巴。每周五只收尾，不开新头。',
      step: '约一位做过同样事情的人，请教一个具体的问题。',
    },
    en: {
      line: 'Whoever asks the way walks less of it twice.',
      overview: 'The Monkey has no tie to Tai Sui this year. The earth of Wei feeds the metal of Shen, which is the place of someone who is given a hand: there are people willing to teach and old notes to draw on. You are quick and often start before the other has finished. This year the gain lies in hearing them out.',
      work: 'Taking over something new, find the last person who did it and ask two things: which step do you regret, and what would you do first next time?',
      money: 'Courses, tools and equipment all look useful when you buy them. Make a rule: use the last one ten times before you buy the next.',
      people: 'You are good at picking up a sentence and turning it. Wait two seconds after the other stops, and you will hear what they meant to say.',
      pace: 'Several things are open at once, each with its tail left over. On Fridays, only finish and start nothing.',
      step: 'Ask someone who has done the same thing one precise question about it.',
    },
  },
  youEarthly: {
    zh: {
      line: '做到八分就交出去，剩下的请别人添。',
      overview: '鸡在今年不犯太岁。未土生酉金，底子有人垫着，适合把手艺做细。你看得见别人看不见的毛刺，要留意的是总也舍不得放手。',
      work: '给每份东西定一个“够好了”的标准，写在开头。到了就交，改动留给下一版。',
      money: '接活按小时算，别按件算。你肯返工，按件算等于自己给自己打折。',
      people: '指出问题之前，先说一处做得好的。对方听得进去，你也少说两遍。',
      pace: '收拾停当才肯坐下的习惯，今年改一改：先坐十分钟，再收拾。',
      step: '把一件改了又改的东西，今天就交给第一个读者。',
    },
    en: {
      line: 'Hand it over when it is nearly done, and let someone add the rest.',
      overview: 'The Rooster has no tie to Tai Sui this year. The earth of Wei feeds the metal of You, so there is ground under you, and it suits refining a craft. You see the rough edge that others miss. What to watch is never letting go of the piece.',
      work: 'Set a standard of “good enough” for each piece and write it at the top. When it is reached, hand it in, and leave changes for the next version.',
      money: 'Charge by the hour and not by the piece. You are willing to redo things, and by the piece you would be giving yourself a discount.',
      people: 'Before you point out a flaw, name one thing that was done well. They will hear you, and you will not have to say it twice.',
      pace: 'You sit down only when everything is tidy. Turn it round this year: sit for ten minutes first, and tidy afterwards.',
      step: 'Take something you have revised again and again, and give it to its first reader today.',
    },
  },
  xuEarthly: {
    zh: {
      line: '先看规矩怎么写，再论谁有理。',
      overview: '狗与羊相刑又相破，民间叫“刑太岁”。刑说的是规矩和手续：流程、合同、证件上的磕碰；破说的是旧约定会松。你看重公道，今年先把白纸黑字看明白，公道才有地方落。',
      work: '遇到“一直都是这么办的”，请对方把规定发来看一眼。找得到就照办，找不到再商量。',
      money: '租约、保险、合同，把到期日抄进日历，提前一个月看。熟人之间借钱，也写张条子，写上哪天还。',
      people: '话到嘴边带了刺，多半是因为你在替别人不平。先问那个人：需不需要我开口？',
      pace: '手续磨人。一天只办一件，办完就算收工。',
      step: '找出一份快到期的文件，看清楚最后一天是哪天。',
    },
    en: {
      line: 'Read what the rule says before you argue who is right.',
      overview: 'Dog and Goat rub against each other and loosen each other, which almanacs call “friction” with Tai Sui. Friction is about rules and papers: a procedure, a contract, a certificate. Loosening is about old agreements. Fairness matters to you, and this year it needs black and white to stand on.',
      work: 'When you hear “we have always done it this way”, ask to see the rule. If there is one, follow it. If there is none, talk.',
      money: 'Copy the end dates of leases, insurance and contracts into your calendar and look a month ahead. Write a note for a loan between friends as well, with the day it is due back.',
      people: 'When your words come out sharp, you are usually angry on someone else’s behalf. Ask that person first: do you want me to speak up?',
      pace: 'Paperwork wears people down. Do one piece a day, and call it a day when it is done.',
      step: 'Find one document that runs out soon, and look up its very last day.',
    },
  },
  haiEarthly: {
    zh: {
      line: '大方是你的长处，数目写下来才长久。',
      overview: '猪、兔、羊是一组三合，民间说今年“三合太岁”：走到哪里都有人招呼，聚得起来，也留得住人。你待人宽，今年要给宽厚加一条边。',
      work: '你适合当牵线的人。把两边介绍认识之后就退半步，别替他们把后面的事都扛了。',
      money: '借出去的，当作收不回来也不影响日子的数目；超过这个数，就说“我只能帮到这里”。',
      people: '你常说“没事没事”。有事的时候，也说一次“这件我介意”。',
      pace: '聚会一场接一场，回到家已经没话。每周留一顿只和家里人、不带手机的饭。',
      step: '想一个你今年帮得起的总数，写下来，只给自己看。',
    },
    en: {
      line: 'Generosity is your strength, and it lasts when the amount is written down.',
      overview: 'Pig, Rabbit and Goat form one of the four alliances, allied with Tai Sui in the almanacs: wherever you go someone waves you over, and people stay when you gather them. You are easy on others. This year, give that ease an edge.',
      work: 'You make a good go-between. Once the two sides have met, take half a step back, and do not carry the rest of it for them.',
      money: 'Lend only what would not change your days if it never came back. Above that, say “this is as far as I can help”.',
      people: 'You often say “it’s nothing”. When it is something, say once: “this one matters to me”.',
      pace: 'One gathering follows another, and at home there are no words left. Keep one meal a week for your household alone, with no phones.',
      step: 'Settle on the total you can afford to help with this year, and write it down for your eyes only.',
    },
  },
};
/** The reading of one sign for a year; null for a year that none was written for. */
export const almanacOf = (sign: BranchKey, year: number, lang: ReportLang): SignReading | null => (year === ALMANAC_YEAR ? ENTRIES[sign][lang] : null);
export const SIGN_PARTS = ['work', 'money', 'people', 'pace'] as const;
export const SIGN_PART_NAME: Record<(typeof SIGN_PARTS)[number], Bi> = {
  work: { zh: '做事', en: 'Work' }, money: { zh: '花钱', en: 'Money' }, people: { zh: '待人', en: 'People' }, pace: { zh: '作息', en: 'Pace' },
};
