/**
 * The year of 2027 for each of the twelve sun signs.
 *
 * The ground is the sky of the year (year2027.ts) laid over solar houses: the sun sign counts as the first house and every
 * sign after it as the next. Columns in newspapers and magazines are written this way, and it is coarser than a chart,
 * whose houses begin at the ascendant; the page says so. Which house each planet is in is worked out in yearbook.ts and
 * never written into a text by hand, so a text names its house's subject and not its number.
 *
 * None of the texts speaks of romance, so that all of them can be shown to a reader of any age.
 */
import type { SignKey } from '../astro/tables.js';
import type { ReportLang } from './report.js';

/** The four long stays of the year, each in one sign: Jupiter's two, Saturn's and Uranus's. */
export const STAYS = ['jupiter1', 'jupiter2', 'saturn', 'uranus'] as const;
export type Stay = (typeof STAYS)[number];
export type SunReading = { line: string } & Record<Stay, string>;

export const SUN_2027: Record<SignKey, Record<ReportLang, SunReading>> = {
  aries: {
    zh: {
      line: '先做完，再做多。',
      jupiter1: '适合把一件一直当爱好的东西做完，拿给三个人看。',
      jupiter2: '重心回到日常工作：流程、清单、交接。上半年的热情，靠下半年的次序留下来。',
      saturn: '土星就在你自己的星座，旧说这是给自己立规矩的时候。先减掉一个身份，再添新的。',
      uranus: '消息、路程、说话的方式会换。要紧的话，换一种渠道再讲一遍。',
    },
    en: {
      line: 'Finish one thing before you add another.',
      jupiter1: 'A good stretch for finishing something you have always called a hobby, and for showing it to three people.',
      jupiter2: 'The weight returns to everyday work: procedures, lists, handovers. It takes the order of the second half to keep the enthusiasm of the first.',
      saturn: 'Saturn stands in your own sign, traditionally the time to set rules for yourself. Put down one role before you take on another.',
      uranus: 'News, travel and the way you speak with people are changing. Say what matters a second time by another channel.',
    },
  },
  taurus: {
    zh: {
      line: '家里先腾出一张桌子。',
      jupiter1: '住处与家里的事有了余地。修一修、换一换都行，先量尺寸，再下单。',
      jupiter2: '轻松的部分回来了：动手做的、好玩的、做给自己看的。腾出来的那张桌子，正好用上。',
      saturn: '这一段讲收尾与独处。手上没结的旧事，每月了结一件，不必告诉别人。',
      uranus: '进账与花钱的方式会变。新的收入方式先小额试三个月，旧的别急着停。',
    },
    en: {
      line: 'Clear one table at home first.',
      jupiter1: 'There is room around the place you live and the people you share it with. Repair or replace something; measure before you order.',
      jupiter2: 'The light side comes back: things made by hand, things done for fun, things for no eyes but yours. The table you cleared will come in useful.',
      saturn: 'This stretch is about closing things and being alone. Settle one old matter a month, and tell no one about it.',
      uranus: 'How money comes in and goes out is changing. Try a new source of income on a small scale for three months before you let the old one go.',
    },
  },
  gemini: {
    zh: {
      line: '话题可以多，落点只留一个。',
      jupiter1: '写、说、学、短途都顺手。开一个固定的栏目，哪怕只有十个读者。',
      jupiter2: '心思转回家里：谁住哪间、老人的安排、租约哪天到期，趁这段时间谈妥。',
      saturn: '朋友与团体要挑一挑。留下肯一起做事的，退出只剩点赞的。',
      uranus: '天王星就在你的星座。形象、工具、说法都可以换，一次换一样，给身边的人一点时间认得你。',
    },
    en: {
      line: 'Talk about many things, and land on one.',
      jupiter1: 'Writing, speaking, study and short trips come easily. Start something regular, even for ten readers.',
      jupiter2: 'Your mind turns homeward: who has which room, what your parents need, when the lease ends. Settle these while the time is there.',
      saturn: 'Choose among your groups. Stay with the people who do things together, and leave the ones where only likes are left.',
      uranus: 'Uranus is in your own sign. Your look, your tools and your way of putting things may all change; change one at a time, so that people can keep up.',
    },
  },
  cancer: {
    zh: {
      line: '先算清自己的，再照顾别人的。',
      jupiter1: '把报价、工资、家用重新算一遍。照顾别人之前，先看自己还剩多少。',
      jupiter2: '讲到谈话、写信、兄弟姐妹和住得近的人。搁了很久的那几句，写信比当面容易。',
      saturn: '职位与名声要认真对待。看得见的责任，该配一份看得见的授权，缺了后一半就先去要。',
      uranus: '独处的时候会冒出新念头。床头放一张纸，醒来记一行，白天再判断。',
    },
    en: {
      line: 'Work out your own sums, then look after theirs.',
      jupiter1: 'Go through your rates, your pay and the household budget again. Before you take care of anyone, see what you have left.',
      jupiter2: 'This touches conversations, letters, brothers and sisters, and those who live near. What you have put off saying may be easier to write than to speak.',
      saturn: 'Your post and your name ask to be taken seriously. A visible duty should come with visible authority. If the second half is missing, go and ask for it.',
      uranus: 'New thoughts come when you are alone. Keep paper by the bed, write one line on waking, and judge it by daylight.',
    },
  },
  leo: {
    zh: {
      line: '站到前面去，把数字也带上。',
      jupiter1: '木星就在你的星座，十二年一回。想开的头、想换的样子，放在这一段，先讲给一个会认真问你的人听。',
      jupiter2: '该算账了。前一段许下的，逐条标上花费，留得起的才留。',
      saturn: '学问与远行要下功夫。选一门要考试、要交作业的，别选只听不练的。',
      uranus: '圈子在换新。多认识几位行当不同的人，看他们怎样把同一件事做成别的样子。',
    },
    en: {
      line: 'Step to the front, and bring the figures along.',
      jupiter1: 'Jupiter is in your own sign, which happens once in twelve years. What you want to begin, or to look like, belongs here. Tell it first to someone who will question you properly.',
      jupiter2: 'Time for the bill. Put a cost beside each thing promised in the months before, and keep what you can afford to keep.',
      saturn: 'Study and long journeys ask for effort. Choose the course with an exam and homework over the one you only listen to.',
      uranus: 'Your circle is renewing itself. Meet a few people from other trades, and see how they do the same thing differently.',
    },
  },
  virgo: {
    zh: {
      line: '前半段收，后半段放。',
      jupiter1: '幕后、收尾、歇一歇。把没人看见的整理做完，不急着宣布。',
      jupiter2: '木星进到你自己的星座，轮到你露面：投稿、报名、申请换岗，材料在前一段已经备齐了。',
      saturn: '讲的是跟别人共有的钱与责任。房贷、合伙、家里的账，逐份看清楚写的是谁的名字。',
      uranus: '职业的样子会变。头衔不动、做法全换，也算换了一份工作。',
    },
    en: {
      line: 'Gather in the first half, give out in the second.',
      jupiter1: 'Backstage, endings, a pause. Finish the tidying that nobody sees, and keep the announcement for later.',
      jupiter2: 'Jupiter comes into your own sign, and it is your turn to appear: submit the piece, put your name down, apply for the move. The papers have been ready since the stretch before.',
      saturn: 'This is about money and duties you hold with others. Mortgage, partnership, household account: check whose name is on each.',
      uranus: 'The shape of your profession is changing. The same title with a wholly new way of working is also a new job.',
    },
  },
  libra: {
    zh: {
      line: '交情再好，也写几条约定。',
      jupiter1: '朋友、同好与长远的愿望。找几个人做一件为期一年的事，比各自许愿走得远。',
      jupiter2: '人多之后，该退一步。留出没有安排的周末，把答应过的整理一遍。',
      saturn: '伴侣、搭档、签约的另一方都在这里。把默契写成约定：谁做什么、多久看一次、怎样喊停。',
      uranus: '你的看法会被一本书、一趟路或一个外地人改变。先记下变了什么，再决定信不信。',
    },
    en: {
      line: 'However good the friendship, put a few terms in writing.',
      jupiter1: 'Friends, fellow enthusiasts and hopes for the long run. A few people with one project for a year get further than a few separate wishes.',
      jupiter2: 'After the company, a step back. Keep some weekends free of appointments, and sort out what you have promised.',
      saturn: 'A partner at home, a partner in work and the other side of any contract are all found here. Turn what is understood into what is agreed: who does what, how often you look at it, how either of you can stop.',
      uranus: 'A book, a journey or a stranger may change your mind. Note what has changed before you decide whether to believe it.',
    },
  },
  scorpio: {
    zh: {
      line: '被看见之后，更要守时。',
      jupiter1: '位置与名声。想争取的职位、想公开的成果，趁这一段把材料递出去。',
      jupiter2: '位置坐稳之后看人。列出帮过你的几位，各还一件具体的事。',
      saturn: '日常工作要有骨架。每天固定两小时，只做最难的一件，别的往后排。',
      uranus: '跟别人共用的钱与东西，规则会变。密码、授权、共同账户，一季查一次。',
    },
    en: {
      line: 'Once you are seen, be on time.',
      jupiter1: 'Position and reputation. For a post you want or a result you would like to make public, this is the stretch to hand in the papers.',
      jupiter2: 'With the position settled, turn to people. List those who helped you, and do one definite thing for each.',
      saturn: 'Everyday work needs a frame. Two fixed hours a day for the hardest thing, and everything else after that.',
      uranus: 'The rules for what you share with others are changing. Go through passwords, permissions and joint accounts once a quarter.',
    },
  },
  sagittarius: {
    zh: {
      line: '路要走得远，票要订得早。',
      jupiter1: '远行、进修、出版，正是你最熟的地方。只选一个，当天订下日期。',
      jupiter2: '学来的该用上了。把一路的见闻，改成一份上级或客户看得懂的成果。',
      saturn: '玩也要练。挑一样爱好，每周同一天练一小时，练到能给人看。',
      uranus: '身边最近的人会换节奏。别急着劝，先问：“这样安排，你自己觉得怎么样？”',
    },
    en: {
      line: 'Go far, and book early.',
      jupiter1: 'Travel, further study, publishing: your home ground. Choose only one, and fix its date the same day.',
      jupiter2: 'What you learned is to be used. Turn what you saw on the way into a result that a manager or a client can read.',
      saturn: 'Play takes practice too. Pick one pastime, give it an hour on the same day each week, and go on until you can show it.',
      uranus: 'The person closest to you is changing pace. Before you advise, ask: “And how does this arrangement feel to you?”',
    },
  },
  capricorn: {
    zh: {
      line: '借力可以，名字要写清。',
      jupiter1: '贷款、合伙、补助、家里共用的钱，适合重谈条件。利息与期限摆在一起比，不单看哪一个低。',
      jupiter2: '从账本里抬起头来。报一门课，或者去一个没人认识你的城市，带着一个问题去。',
      saturn: '家里的责任要分工：谁出钱、谁出力、谁来定，写在同一张纸上。',
      uranus: '每天干活的方法会换。新工具先在一件小事上用两周，再考虑全盘改。',
    },
    en: {
      line: 'Borrow strength, and be clear whose name is on it.',
      jupiter1: 'Loans, partnerships, grants and family money are open to new terms. Compare interest and duration side by side, not the lower of either alone.',
      jupiter2: 'Look up from the ledger. Take a course, or go to a city where nobody knows you, with one question in your pocket.',
      saturn: 'Duties at home want sharing out. Who pays, who does the work and who decides belong on the same sheet of paper.',
      uranus: 'The way you do your daily work is changing. Use a new tool on one small job for two weeks before you change everything.',
    },
  },
  aquarius: {
    zh: {
      line: '一个人的主意，找第二个人来试。',
      jupiter1: '多安排两个人的谈话，少开八个人的会。合作与相处，都在一对一里谈得深。',
      jupiter2: '合作之后，算共同的账。收益、设备、名字归谁，趁关系好的时候谈。',
      saturn: '说话与写字要负责。少发三条，多核一遍。',
      uranus: '创作的路子会拐弯。准许自己做一件没有用处、只是好玩的东西。',
    },
    en: {
      line: 'Your idea, and a second person to test it.',
      jupiter1: 'Arrange more talks between two and fewer meetings of eight. Working together and getting along both go deeper one to one.',
      jupiter2: 'After the joint work come the joint accounts. Who has the proceeds, the equipment and the name? Discuss it while you are on good terms.',
      saturn: 'Be answerable for what you say and write. Send three messages fewer, and check one of them twice.',
      uranus: 'The way you make things is taking a turn. Allow yourself one piece with no purpose except that it is fun.',
    },
  },
  pisces: {
    zh: {
      line: '把善意，也排进时间表。',
      jupiter1: '日常的活有改进的余地：工作流程、桌面、通勤路线，只改小处，一次一处。',
      jupiter2: '理顺的日子，可以请人进来了。找一位做事有条理的搭档，你出主意，对方管日期。',
      saturn: '钱要有边界。定一个每月帮人的上限，用完就说“下个月”。',
      uranus: '住处或家里的习惯会变。先换家具的位置，再考虑换房子。',
    },
    en: {
      line: 'Put kindness on the timetable too.',
      jupiter1: 'Daily work can be improved: a procedure, a desk, a way to the office. Small places only, one at a time.',
      jupiter2: 'Once the days run smoothly, someone may join them. Find a partner with a sense of order: you bring the ideas, they keep the dates.',
      saturn: 'Money needs an edge. Set a monthly limit for helping others, and when it is spent say “next month”.',
      uranus: 'Your home or its habits are changing. Move the furniture before you think of moving house.',
    },
  },
};
