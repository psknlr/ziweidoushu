/**
 * The year of Ding-Wei for each of the ten day masters: the stem of the day a person was born on.
 *
 * What the tradition gives is the relation of two stems to that day, Ding of the year and Ji, the first stem hidden in
 * Wei, each of which is a ten god. Both are named in `tie` and worked out again in a test. What follows from them for work,
 * money and people is ZiXi's own plain wording, put as something to try. The day stem alone does not say whether a ten god
 * is welcome in a chart; that takes all four pillars, and the page says so.
 *
 * `love` is left out by whoever shows this where the date of birth is that of someone under eighteen (yearbook.ts).
 */
import type { StemKey } from '../keys.js';
import type { ReportLang } from './report.js';

export interface DayReading {
  /** what this stem is likened to */
  image: string;
  /** one sentence that stands alone */
  line: string;
  /** the two ten gods, and what they are read as together */
  tie: string;
  work: string;
  money: string;
  love: string;
  people: string;
  learn: string;
  /** the question this person may want to go on with */
  ask: string;
}

export const DAY_2027: Record<StemKey, Record<ReportLang, DayReading>> = {
  jiaHeavenly: {
    zh: {
      image: '乔木',
      line: '先亮出本事，再谈价钱。',
      tie: '丁是甲木的伤官，未中本气己土是正财，合起来叫“伤官生财”：想法要说出口、做出样子，才换得到回报。甲木习惯先站稳再开口，今年次序不妨反过来，先拿一个样品出来。',
      work: '方案别等完美了才给人看。先交一版能讨论的，附一句“我最拿不准的是这里”，比闷头再改两周有用。与上级意见不合，内容多半有理，场合常常不对，会后单独讲。',
      money: '有价值的是做出来的东西：课程、稿件、图纸、手艺。先定价再动工。熟人价可以给，写在单子上，别只说一句“看着给”。',
      love: '你心里有判断，说出口就容易成了评语。对方讲一件烦心事，先问“你想听主意，还是想有人听”。',
      people: '伤官当年，看得准，说得也快。当众只谈事，谈人放到私下，同样的话会好听得多。',
      learn: '学一样能拿出手的技能，三个月做一件成品。只听课不交作业的那种，今年先别报。',
      ask: '我想把一项本事变成收入，第一步怎么定价、怎么开口？',
    },
    en: {
      image: 'the tall tree',
      line: 'Show what you can do, then name the price.',
      tie: 'To Jia wood, Ding is the Hurting Officer and Ji, the main stem inside Wei, is Direct Wealth. Together they are read as “output feeding wealth”: an idea earns something once it has been said aloud and given a shape. Jia likes to stand firm before it speaks. This year, try it the other way round and begin with a sample.',
      work: 'Do not wait for the perfect plan. Hand in a version that can be discussed, with one line on the part you are least sure of; that does more than two further weeks alone. When you disagree with someone senior, you may well have the facts right and the moment wrong. Say it after the meeting, in private.',
      money: 'What has value is what you have made: a course, a text, a drawing, a craft. Fix the price before you start. Friends may have a lower one, written on the bill instead of “pay what you like”.',
      love: 'You form a judgement quickly, and spoken aloud it can sound like a verdict. When your partner tells you about a bad day, ask first: “Do you want ideas, or do you want me to listen?”',
      people: 'With the Hurting Officer about, you see clearly and speak fast. In front of others keep to the matter, and talk about the person in private. The same words will land far better.',
      learn: 'Pick a skill that ends in something you can show, and finish one piece in three months. Leave courses without homework for another year.',
      ask: 'I want to earn something from a skill of mine. How do I set the first price, and how do I bring it up?',
    },
  },
  yiHeavenly: {
    zh: {
      image: '花草藤萝',
      line: '慢慢养的那一枝，该摆到窗台上了。',
      tie: '丁是乙木的食神，未土是偏财，未又是木库，藏着乙木的根。旧说“食神生财”，讲的是从容做出来的东西自有去处。乙木善于借力，今年不急着找更高的架子，先把手上这一枝养壮。',
      work: '把平时顺手替人做的事列成单子，挑出别人反复来找你的那一样，写进正式的工作内容。客气地多做，不如名正言顺地做。',
      money: '偏财是流动的钱：临时的活、转手的物件、一次性的合作。接之前问清结款日，过了约定十天没到账，就发一封写明日期的提醒。',
      love: '你常用照顾代替表达。做完饭、订好票，补一句“我这样做，是想让你轻松点”，那份心意才有了名字。',
      people: '请人帮忙时，你习惯绕三个弯。试试第一句就讲要什么，第二句再讲为什么。',
      learn: '食神利于写、做、教。把一个小窍门讲成五分钟，教会一个人，比再收藏二十篇文章记得牢。',
      ask: '别人总来找我帮的那件事，怎么变成一份正式的工作？',
    },
    en: {
      image: 'vines and flowers',
      line: 'The branch you have been tending is ready for the window.',
      tie: 'To Yi wood, Ding is the Eating God and the earth of Wei is Indirect Wealth; Wei is also where wood is stored, so Yi keeps a root there. The old phrase is “the Eating God feeds wealth”: what is made without hurry finds its takers. Yi climbs well with support. This year there is no need to look for a higher trellis; make the one branch strong.',
      work: 'List the favours you do in passing, find the one that people keep coming back for, and have it written into your job. Doing it by right beats doing it out of politeness.',
      money: 'Indirect Wealth is money that moves: odd jobs, things resold, one-off work. Ask for the payment date before you accept, and ten days after it has passed send a reminder with the date in it.',
      love: 'You look after people where others would say something. After you have cooked or booked the tickets, add “I did this so that you could have it easier”. Then the kindness has a name.',
      people: 'Asking for help, you take three detours. Try saying what you need in the first sentence and why in the second.',
      learn: 'The Eating God is at home in writing, making and teaching. Turn one small trick into five minutes and teach it to one person; it stays with you longer than twenty saved articles.',
      ask: 'People keep asking me for the same kind of help. How do I turn it into a proper part of my job?',
    },
  },
  bingHeavenly: {
    zh: {
      image: '太阳',
      line: '光可以分出去，账要自己管。',
      tie: '丁与丙同属火，是丙火的劫财；未中己土是伤官。劫财说的是同类来分：同行、同辈、合伙人都围得近。去年丙午，是与自己一样的大太阳；今年换作灯火，热闹还在，可以挑一挑跟谁分。',
      work: '抢着做的人一多，先讲清哪块算谁的。发布成果时把名字写全，自己的也别漏。功劳写得含糊，事后很难补。',
      money: '劫财当年，传统上最常提醒的是替人扛账。借出去的写明数目和归还的日子；一起投的项目，先约好各自最多出多少，到线就停。',
      love: '你把热情分给许多人，身边那位可能只拿到剩下的。每周留一晚，手机放到另一个房间。',
      people: '朋友带朋友，圈子自然会大。新认识的人，先一起做件小事，再谈大事。',
      learn: '你学得快，丢得也快。找一个同样在学的人，每周互相出一道题。',
      ask: '和朋友合伙之前，我该先讲定哪几件事？',
    },
    en: {
      image: 'the sun',
      line: 'Share the light, and keep the accounts yourself.',
      tie: 'Ding is fire like Bing, which makes it the Rob Wealth star, and the Ji earth inside Wei is the Hurting Officer. Rob Wealth speaks of equals who come for a share: colleagues, peers and partners stand close. Last year, Bing-Wu, was another sun like yourself. This year is lamplight; the company is still there, and you can choose whom to share with.',
      work: 'When many hands reach for the same job, settle first whose part is whose. Put every name on the result, your own included. Credit that was left vague is hard to repair later.',
      money: 'With Rob Wealth in the year, what the tradition warns of most often is carrying someone else’s bill. Write down what you lend and when it comes back. For anything you fund together, agree on the most each will put in, and stop at that line.',
      love: 'You give warmth to a great many people, and the one at home may be getting what is left. Keep one evening a week, with the phone in another room.',
      people: 'Friends bring friends, and the circle grows by itself. With someone new, do a small thing together before you discuss a large one.',
      learn: 'You learn fast and lose it fast. Find someone who is learning the same thing and set each other one question a week.',
      ask: 'Before I go into business with a friend, what should the two of us settle first?',
    },
  },
  dingHeavenly: {
    zh: {
      image: '灯烛',
      line: '照自己的路，不跟别人比亮。',
      tie: '今年天干就是丁，对丁火来说是比肩：同样的人、同样的主意会一起冒出来。未中己土是食神，未里又藏着丁，火有根。比肩给底气，也带来比较，要练的是分清“我要的”和“别人有的”。',
      work: '你想到的，可能有人同时在做。不必急着争先后，把自己那一版的细节写下来、标上日期，差别自然看得见。有独当一面的机会，先要一个明确的范围。',
      money: '看见同辈买了什么、赚了多少，隔一周再决定。自己的开支分三格：必须的、想要的、别人都有的，第三格砍一半。',
      love: '两个人都有主意时，轮流定：这个周末听你的，下个周末听我的。赢了一场争论，往往输掉一个晚上。',
      people: '同辈是镜子，也是帮手。挑一位做事方式相近的人，每月互看一次进度，只讲看见的，不打分。',
      learn: '食神在地支，适合把会的讲给别人听。讲不顺的那一段，就是自己还没弄懂的地方。',
      ask: '我总拿自己和同辈比，怎样定一个只属于自己的年度目标？',
    },
    en: {
      image: 'the lamp',
      line: 'Light your own path, and leave brightness to others.',
      tie: 'The year’s own stem is Ding, so for Ding fire it is the Friend star: people like you, and ideas like yours, turn up at the same time. The Ji earth in Wei is the Eating God, and Wei keeps a little Ding as well, which gives the fire a root. The Friend star lends confidence and invites comparison. What to practise is telling “what I want” from “what they have”.',
      work: 'Someone may be working on the very idea you just had. There is no need to race. Write down the details of your version and date it, and the difference will show. When you are offered something to run alone, ask for its exact limits first.',
      money: 'When you see what a friend has bought or earned, decide a week later. Sort your own spending into three boxes, needed, wanted, and “everyone has one”, and halve the third.',
      love: 'When both of you have a plan, take turns: your weekend, then mine. Winning an argument tends to cost the evening.',
      people: 'Your peers are a mirror, and they can help as well. Choose one who works the way you do, and look at each other’s progress once a month. Say what you see and give no marks.',
      learn: 'With the Eating God in the branch, explaining suits you. The passage you stumble over is the one you have not understood yet.',
      ask: 'I keep measuring myself against my peers. How do I set a goal for the year that is only mine?',
    },
  },
  wuHeavenly: {
    zh: {
      image: '高山',
      line: '今年轮到山，也找一处可以靠。',
      tie: '丁是戊土的正印，旧说印主文书、师长与庇护；未中己土是劫财，同类来聚。一边有人肯教，一边有人来分。戊土向来是别人靠着的那座山，今年可以坐下来当一回学生。',
      work: '合同、证书、审批、交接说明，这类纸面上的事，多花一小时不冤。碰到没做过的题目，先请教做过的人，再召集大家开会。',
      money: '土多的年份，钱容易变成搬不动的东西：房、车、设备、囤货。买之前先写一句：“三个月后要脱手，卖给谁？”',
      love: '你以为沉默是稳重，对方可能读成不在意。难讲的话不用讲得漂亮，先说“这件事我还没想好，但我在想”。',
      people: '来找你的人会排队。给每个“可以”配一个日期，给每个“不行”配一个能去问的人。',
      learn: '正印最宜系统地学。一本教材、一位老师、一张证书，选一样学到底，别同时开三门。',
      ask: '我想补一门系统的学习，怎么挑老师、怎么定期限？',
    },
    en: {
      image: 'the mountain',
      line: 'This year the mountain may lean on someone too.',
      tie: 'To Wu earth, Ding is the Direct Resource, the star of papers, teachers and shelter, and the Ji earth in Wei is Rob Wealth, company of your own kind. On one side there are people willing to teach, on the other people who would like a share. Others lean on Wu as on a mountain. This year you may sit down and be the student.',
      work: 'Contracts, certificates, approvals, handover notes: an extra hour on paper is never wasted this year. With a task you have not done before, ask someone who has before you call the meeting.',
      money: 'In a year with this much earth, money tends to turn into things that cannot be carried: a house, a car, machines, stock. Before you buy, write one line: “If I had to sell it in three months, to whom?”',
      love: 'You take silence for steadiness, and it may be read as not caring. A hard thing need not be said well. “I have not worked this out yet, but I am thinking about it” is enough to begin with.',
      people: 'People will queue for your help. Give every “yes” a date, and every “no” the name of someone else to ask.',
      learn: 'The Direct Resource favours study with a plan: one textbook, one teacher or one certificate, to the end. Do not open three at once.',
      ask: 'I want to study something properly this year. How do I choose a teacher and set a deadline?',
    },
  },
  jiHeavenly: {
    zh: {
      image: '田园',
      line: '主意先收一收，只种一块地。',
      tie: '丁是己土的偏印，主独门的心思、偏门的学问；未中本气就是己，是比肩。偏印多思，遇上比肩更有自己的一套。长处是钻得深，要留意的是想了十遍，手还没动过一次。',
      work: '适合研究、找毛病、改良流程这类安静活。每想出一个主意，当天做一个最小的试验，写一行结果，免得主意在脑子里排长队。',
      money: '你会为“将来用得上”花钱：课程、工具、材料。下单之前，先用掉一样已经买了的。',
      love: '你在心里把两个人的话都讲完了，对方却一句没听见。想到第三遍，就开口。',
      people: '信得过的人少而稳，是你的长处。今年有意添一位不同行的朋友，听听外行怎么问。',
      learn: '偏印爱冷门：古法、手艺、一门编程语言、一种小语种都行。先定一个出口：学完给谁看，拿来做什么。',
      ask: '我想法多、动手慢，怎样把一个主意缩成这周就能做的试验？',
    },
    en: {
      image: 'the garden soil',
      line: 'Gather your ideas in, and plant one bed.',
      tie: 'To Ji earth, Ding is the Indirect Resource, the star of private thoughts and out-of-the-way learning, and the main stem of Wei is Ji itself, the Friend star. The one thinks a great deal, and the other makes you surer of your own method. You go deep. What to watch is having thought of it ten times and touched it never.',
      work: 'Quiet work suits the year: research, finding faults, improving how something is done. For every idea, run the smallest possible trial the same day and write one line on the result, so that they do not stand in a queue in your head.',
      money: 'You spend on what “will be useful one day”: courses, tools, materials. Before the next order, use up one thing you already own.',
      love: 'In your head you have spoken both parts of the conversation, and your partner has heard none of it. When you think of it for the third time, say it.',
      people: 'You trust few people and keep them long, which serves you well. Add one friend from another line of work this year and listen to what an outsider asks.',
      learn: 'The Indirect Resource likes the unusual: an old craft, a programming language, a rarely taught tongue. Decide on the way out first: who will see it, and what it will be used for.',
      ask: 'I have many ideas and start slowly. How do I cut one down to a trial I can run this week?',
    },
  },
  gengHeavenly: {
    zh: {
      image: '斧钺之金',
      line: '先守约，再谈破例。',
      tie: '丁是庚金的正官，未中己土是正印，合称“官印相生”：规矩与职责在前，名分与支持在后。旧说庚金要见丁火才成器。今年靠的不是一股劲，是说到做到，而且让人看见。',
      work: '考核、评级、审批、岗位职责，主动去问标准是什么，再把自己做到的逐条对上，不必等别人想起来。',
      money: '收入走正路更顺手：写进合同的、开得出票据的、日子固定的。一笔钱说不清名目，就先不接。',
      love: '你承诺给得重，细节给得少。把“放心”换成具体的话：几点到、谁去接、哪天办。',
      people: '年长的人、带过你的人，今年值得重新联系。带一个具体问题去，比一句“好久不见”更聊得下去。',
      learn: '适合考一个公认的资格。先弄清考纲和报名日，再买书。',
      ask: '我想争取一次评级或升职，材料该怎样准备？',
    },
    en: {
      image: 'the axe',
      line: 'Keep to what was agreed, then ask for the exception.',
      tie: 'To Geng metal, Ding is the Direct Officer and the Ji earth in Wei is the Direct Resource, a pair called “officer and seal supporting each other”: rules and duties come first, standing and backing follow. Tradition holds that Geng becomes a tool only in the fire of Ding. What carries the year is less a burst of strength than doing what you said, where others can see it.',
      work: 'Reviews, grades, approvals, the wording of your post: go and ask what the standard is, then set what you have done beside it, line by line. Do not wait for someone to remember.',
      money: 'Income goes best by the regular road: in the contract, with an invoice, on a fixed day. If no one can say what a payment is for, leave it for now.',
      love: 'You promise in earnest and explain little. Put facts in place of “don’t worry”: what time you will arrive, who picks up whom, which day it will be done.',
      people: 'This is a good year to write to older people, and to those who once trained you. A concrete question carries a conversation further than “it has been a while”.',
      learn: 'A recognised qualification fits. Find out the syllabus and the closing date first, and buy the books after that.',
      ask: 'I would like to go for a promotion or a higher grade. How should I prepare my case?',
    },
  },
  xinHeavenly: {
    zh: {
      image: '珠玉',
      line: '压力先拆开看，再决定接哪一块。',
      tie: '丁是辛金的七杀，传统上联系到催促、要求与急活；未中己土是偏印，能把火气化成学问，叫“杀印相生”。关键在中间那个“印”字：先弄懂，再应战。辛金精细，不宜被人催着粗做。',
      work: '急事来了先问三句：哪天要、做到什么程度、谁来验收。把答案写成一条消息发回去，要求有了边，才好动手。',
      money: '催你当天决定的买卖，一律隔一晚。正经的报价，不怕你多问一天。',
      love: '外面要求多，回家话就短。进门先讲一句“今天很累，不是因为你”，再去歇着。',
      people: '挑剔你的人里，总有一两位说在点子上。意见分成两堆，能改的改，改不了的谢过就放下。',
      learn: '偏印化杀，靠的是方法。找一位把同类难题做了十年的人，看人家先做哪一步。',
      ask: '手上同时压着几件急事，怎样跟上级谈先后？',
    },
    en: {
      image: 'the jewel',
      line: 'Take pressure apart before you decide which piece to carry.',
      tie: 'To Xin metal, Ding is the Seven Killings, a star linked with deadlines, demands and urgent work, and the Ji earth in Wei is the Indirect Resource, which turns that heat into skill; the pair is called “killings and seal”. The seal in the middle is the point: understand first, answer after. Xin is fine work and should not be rushed into rough work.',
      work: 'When something urgent arrives, ask three things: by what day, how finished, and who accepts it. Send the answers back in one message. A demand with edges is one you can start on.',
      money: 'Any deal that must be decided today waits one night, without exception. An honest offer does not mind one more question.',
      love: 'After a day of demands you come home with few words. Say one sentence at the door, “I am tired, and it is not because of you”, and then go and rest.',
      people: 'Of those who find fault with you, one or two have a point. Make two piles: change what you can, and thank them for the rest and let it go.',
      learn: 'Method is what turns pressure into skill. Find someone who has done this kind of hard task for ten years, and watch which step they take first.',
      ask: 'I have several urgent things on my desk at once. How do I talk to my manager about what comes first?',
    },
  },
  renHeavenly: {
    zh: {
      image: '江河',
      line: '答应下来的，一件一件落到日历上。',
      tie: '丁是壬水的正财，又与壬相合；未中己土是正官。见财又见官，讲的是可以经营的资源，与必须担起的责任一起来。合也有牵住的意思：壬水爱流动，今年有人、有事想留你在一处。',
      work: '认真看一看长期的位置、固定的客户、写明职责的岗位。接之前先问：一年之后，我还能调整哪一部分？',
      money: '正财是按部就班的钱。设一个每月自动转走的数目，宁小勿断，再给自己留一笔不用交代的零花。',
      love: '丁壬相合，传统上常拿来讲情分。合得来，不等于讲得清。钱、时间、两边家里的事，各谈一次，每次只谈一件。',
      people: '你跟谁都聊得来，别人会以为你都答应了。散场前复述一遍：“这件我能做，那件我做不了。”',
      learn: '把兴趣收成一条河道：选一个主题学满一季，中途遇到的新鲜事，先记在一张纸上。',
      ask: '面前有一个稳定的长期机会，我怎样判断该不该定下来？',
    },
    en: {
      image: 'the river',
      line: 'Put what you have promised on the calendar, one by one.',
      tie: 'To Ren water, Ding is Direct Wealth and also the stem it combines with, and the Ji earth in Wei is the Direct Officer. Wealth and office together speak of resources to manage that come with duties to carry. To combine is also to be held: Ren likes to flow, and this year someone or something would like you to stay in one place.',
      work: 'Look seriously at the lasting post, the regular client, the job with its duties in writing. Before you accept, ask: a year from now, which part of this can I still change?',
      money: 'Direct Wealth is money that comes step by step. Set a sum that leaves your account every month, small and never interrupted, and keep some pocket money you need not explain.',
      love: 'The bond of Ding and Ren is the one tradition likes to speak of for affection. Getting along well does not settle the practical side. Talk about money, about time and about both families once each, one subject at a time.',
      people: 'You get on with everyone, and everyone may think you have said yes. Before you leave, repeat it: “This one I can do, that one I cannot.”',
      learn: 'Give your interests one riverbed: a single subject for a whole quarter. Whatever else catches your eye goes on a list for later.',
      ask: 'I have a steady, long-term offer in front of me. How do I tell whether I should commit?',
    },
  },
  guiHeavenly: {
    zh: {
      image: '雨露',
      line: '机会来得快，规矩就走得慢一点。',
      tie: '丁是癸水的偏财，天干上又与癸相冲；未中己土是七杀。旧说“财来生杀”：来得快的机会，后面常跟着限期与要求。癸水细而能渗，不必硬碰，找对缝隙，分几次进去。',
      work: '新项目先看后半段：交付以后谁维护、可以改几次、拖期怎么算。问完这三样，再决定报多少。',
      money: '偏财遇七杀，最要紧的是上限。每件事先写下“最多投多少、到哪天为止”，交给一个会提醒你的人。',
      love: '你容易先体谅、后委屈。把“没关系”留给真的没关系的时候，其余的当天说。',
      people: '遇到强势的人，不必躲，也不必争。请对方把要求写成文字，你来我往都有据可查。',
      learn: '零碎的时间归你。每天二十分钟，连续六十天，只学一个小题目。',
      ask: '一个来得很快的机会，怎样在答应之前设好上限？',
    },
    en: {
      image: 'rain and dew',
      line: 'When the chance is quick, let your rules be slow.',
      tie: 'To Gui water, Ding is Indirect Wealth and at the same time the stem that stands against it, and the Ji earth in Wei is the Seven Killings. The old phrase is “wealth feeds the killings”: a chance that comes fast tends to bring a deadline behind it. Gui is fine rain that finds its way in. There is no need to push; look for the gap and go in by stages.',
      work: 'With a new project, look at the second half first: who maintains it after delivery, how many changes are included, what happens if it runs late. Quote a figure after those three.',
      money: 'Where Indirect Wealth meets the Seven Killings, what counts is the ceiling. For each venture write down “at most this much, until this day”, and give the note to someone who will remind you.',
      love: 'You understand first and feel hurt later. Keep “it’s fine” for when it is, and say the rest the same day.',
      people: 'With a forceful person, neither hide nor fight. Ask for the demand in writing, so that both sides can look it up.',
      learn: 'The scraps of time are yours. Twenty minutes a day for sixty days, on one small subject.',
      ask: 'A chance has come up very quickly. How do I set a limit before I say yes?',
    },
  },
};
