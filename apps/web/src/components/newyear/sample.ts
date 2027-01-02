/**
 * The sample a visitor reads before signing in: Lin, who does not exist. The report and the reading are written by
 * hand after the New Year edition's design; the chart is computed like anyone's (sampleFacts), and a test holds the
 * text to the same check a generated report passes (apps/web/test/newyear.test.ts).
 */
import { ZiweiEngine, newYearFacts, type BirthInput, type NewYearFacts, type NewYearReading, type NewYearReport, type ReadingAsk, type ReportLang } from '@ziwei/core';

export const SAMPLE_BIRTH: BirthInput = { year: 1994, month: 9, day: 16, hour: 4, minute: 30, gender: 'female', city: '上海' };
export const SAMPLE_PRESET = 'wenmo-zhongzhou';
export const SAMPLE_NAME = { en: 'Lin', zh: '林' };

let facts: NewYearFacts | null = null;
export function sampleFacts(): NewYearFacts {
  if (!facts) {
    const engine = new ZiweiEngine(SAMPLE_PRESET);
    facts = newYearFacts(engine, engine.fromBirth(SAMPLE_BIRTH), 2027, 'exact');
  }
  return facts;
}

const month = (n: number, refs: string[], observation: string, action: string) => ({ month: n, observation, action, refs });

export const SAMPLE_REPORT: Record<ReportLang, NewYearReport> = {
  en: {
    title: 'Teach what you know. Keep your weekends.',
    letter: [
      'Your manager has asked you to lead a project across several teams, and you’d like to try. You also remember last year, when one call on a Saturday could put off another date with your partner. Can you take on more and still keep your weekends?',
      'Your chart is made for the first half of that. This is a year for giving out what you know, and it suits a project that lives on explaining (the year is your Eating God, in BaZi’s words). The second half takes more care. The sentence to watch is a quick “I’ll take care of it”, said in a meeting and paid for in the evening. And the year has a hinge: until your birthday in September it is about learning and teaching, and after it about what you can show.',
      'So teach one colleague to make one decision that only you make now. Take a question that interrupted a recent weekend. Go through what you weighed, how you decided, and when they should still call you.',
      'Two things could have cost you those weekends. Either nobody else knew the answer, or everybody knew and still preferred to ask you. Teaching solves the first, and saying who decides solves the second. To find out which it was, look at the last five calls: did the person lack a fact, or a permission?',
      'Once your colleague has handled it alone, choose the next task together. If it goes badly, take the decision back for a month; nothing is lost. On your birthday, count one thing only: how many Saturdays stayed yours.',
    ],
    overlooked: 'Handing over a task gives you time back only if you have already agreed who gets that time.',
    systems: [
      { system: 'ziwei', text: 'Zi Wei Dou Shu lays twelve areas of life around the hour you were born, and follows four stars that the year sets moving. Two of them matter most here. Ju Men, the star of words, takes Hua Ji in your Career Palace: that is the snag, and it is why these pages say so much about how a promise is worded. Tai Yin takes Hua Lu in your Inner Life Palace: that is the easy place, and it is time of your own.', refs: ['zw.hua.ji', 'zw.hua.lu', 'zw.year'] },
      { system: 'bazi', text: 'BaZi compares the year with the day you were born on. You are Yi Wood, the year is Ding Fire, and wood feeds fire: something goes out from you. That relation is called Eating God, and it covers teaching, writing and making. Your own element is on the weak side in this chart, so there is less to give than it feels like in February. The advice to teach in small portions comes from there.', refs: ['bz.day', 'bz.year'] },
      { system: 'astro', text: 'Western astrology moves you one house on at each birthday. At 32 you are in house 9, with learning and travel; on September 16 you turn 33 and step into house 10, with career and standing. The same rule gives the year its hinge.', refs: ['as.before', 'as.after'] },
    ],
    together: {
      opening: 'BaZi gives the pace of the year, Zi Wei Dou Shu the part of life that feels it, and Western astrology the date on which it shifts. So where they seem to disagree, they are mostly answering different questions. For work and for learning the pace does differ, and each part below says which one to follow.',
      threads: [
        { id: 'career', text: 'Let the work be rearranged, and be slow only with what goes into writing. The new plan is being drawn anyway, and holding it up would cost you your say in it (the year’s stem opposes your month pillar). The brake belongs on promises: when a date, a scope or a name is about to be written down, take a day before you agree (Ju Men with Hua Ji in the Career Palace). From September 16 keep one page that shows the new arrangement working, because by then that is what people want to see (house 10, with Mercury as lord of the year).', ask: 'Which three sentences have to be in writing before the project starts?' },
        { id: 'finances', text: 'Say yes sooner than feels comfortable, with the terms attached. From May 16 side jobs and favours are the theme, and they often arrive dressed as a small request (a ten-year cycle of Indirect Wealth opens). You are the one to name the amount and the deadline, so do it in the same breath as the yes (Tian Tong with Hua Quan in your Wealth Palace).', ask: 'Which extra work would you take on only once the terms are agreed?' },
        { id: 'family', text: 'Look at one family arrangement that has stopped fitting: who hosts, who drives, who rings whom. It is easier to change while nobody is annoyed about it. Only BaZi speaks of this part of life (the year’s branch rubs against your year pillar, the place of the family).', ask: 'Is there one family arrangement that everyone quietly finds awkward?' },
        { id: 'learning', text: 'Explain first, and study afterwards. You will get to know this year’s material best by having to teach it, even badly (Eating God). Keep the course or the study group for the second thing you take on; until your birthday company does more for you than working alone (house 9, with Venus as lord of the year).', ask: 'To whom could you explain one thing this month, and with whom would you like to learn the next?' },
      ],
      dates: 'Four days turn a page. Give each of them one question. In the first week of February: what do I keep from last year? On May 16: what do I want in writing? On September 16: what can I show by now?',
    },
    love: {
      situation: 'together',
      text: [
        'You are good at looking after people, and these are the years in which that matters most at home. The ten years you are in run through the part of the chart that stands for a partner, and the star there is one that gives (Tai Yang in the Partner Palace). The catch is the order. You look after a whole team first, so by Friday evening your partner may be getting what is left of you: kindly meant, and half asleep.',
        'The second catch is your eye for what could be better. At work it is the reason they want you on the project. At home the same remark sounds like a mark out of ten (BaZi’s place for a partner, the day branch, holds Hurting Officer). Before you explain the better way to load the dishwasher, find out whether an idea is wanted just now.',
        'You would rather have honesty than fuss, and it may take you a long time to say that something hurt (natal Venus in Scorpio). Your partner cannot answer what you have not said. One sentence on a Tuesday is easier to hear than five on a Sunday night.',
      ],
      notice: 'When a weekend has to change, who hears it first: your partner, or the person who called?',
      say: 'I said yes to the project, and I don’t want us to pay for it. Which half-day matters most to you this month? I’ll keep that one free. If something breaks into it, I’ll tell you before I answer the call.',
      tryThis: 'For two weeks, leave your phone in another room from dinner until bedtime. Then each of you writes down, separately, what was missed. Compare the two notes.',
      dates: 'The middle of May is a good time to put two calendars side by side: from May 6 the Zi Wei month sits on your Partner Palace, and ten days later your ten-year cycle changes. On your birthday, ask how the arrangement has felt. Put both in the calendar now, half an hour each, with no phone on the table.',
      ask: 'When did you last ask a question at home that you didn’t already know the answer to?',
      refs: ['zw.natal.3', 'zw.decade', 'bz.partner', 'as.venus', 'as.seventh'],
    },
    health: {
      text: [
        'You rest the way you work: alone, and only when everything is done. Everything is never done, so the rest keeps being put off (Qi Sha in the palace that tradition names after health, read here for daily rhythm only).',
        'This is a good year to change that, because quiet things come easily. A walk without a podcast counts, and so does an hour with nothing to show for it (Tai Yin with Hua Lu in the Inner Life Palace). Teaching a colleague can lighten the week too, but only if the hour it saves goes to you. After the first lesson, write down where that hour went.',
        'From June 5 to July 11, and again from November 23, your usual routine may feel a size too small (Uranus square your Ascendant). Use the first stretch to try one habit another way, and the second to decide whether it stays.',
      ],
      rest: 'You have rested when you can sit down without reaching for the next thing. For some people that takes ten minutes and for others an afternoon. Notice which it is for you, on a working day and on a Sunday.',
      energy: 'For one week, put a small plus or minus beside each thing in your calendar, according to how you felt an hour later. Look for the plus that costs the least time, and for the minus that nobody would miss.',
      tryThis: 'Choose a fixed time to end the working day on two evenings a week, and do the same small thing each time you stop: close the laptop, open a window, walk around the block. Try it for two weeks.',
      dates: 'Your birthday on September 16 falls about halfway between those two stretches: look at the habit then, for five minutes. Put all three dates on the page where you wrote the habit down.',
      ask: 'What would you stop doing first if being tired were a good enough reason?',
      refs: ['zw.rest', 'zw.hua.lu', 'bz.year', 'as.sixth', 'as.pass.3', 'as.pass.8'],
    },
    classics: [
      { key: 'q1', passage: 'bz.ding', refs: ['bz.year'],
        year: 'The year’s own stem is Ding, the quieter of the two Fires: a lamp, where Bing is the sun. In BaZi it holds from February 4, 2027, at the Start of Spring, for as long as the year lasts.',
        you: 'You are about to lead a project, and the usual way to start is to burn brightly for six weeks. The use of a lamp is that it is still lit in November. Which part of the work could you do at a pace you would keep all year?' },
      { key: 'q2', passage: 'bz.shiShen', refs: ['bz.year'],
        year: 'To your Yi Day Master, the Ding stem of the year is the Eating God. That is true from the Start of Spring on February 4, and it makes giving something out the theme of the year.',
        you: 'The book is candid about the price: what you teach, you first spend. Last year it was your weekends that you spent. So take the hour for that first lesson out of a working day, and put it in the calendar as work.' },
      { key: 'q3', passage: 'bz.turn', refs: ['bz.decade.after'],
        year: 'Your ten-year cycle changes this year. From May 16, 2027 it is Ji-Si, with Indirect Wealth on its stem, a name for openings and favours. A change like that comes once in ten years.',
        you: 'It is tempting to expect a new cycle to settle things by itself. If a door opens in May, look at it as you would look at any offer: what it asks of you, by when, and who says so. If the same month is heavy, it is one heavy month.' },
      { key: 'q4', passage: 'zw.tianjiMaj', refs: ['zw.year.stars'],
        year: 'From February 6 the year’s Life Palace sits on your natal Life Palace, and the star there is Tian Ji, the star of planning and changing course. So in Zi Wei Dou Shu the year passes through this star.',
        you: 'You already know of one change, because you were asked to make it. Choose the second one yourself. Which one thing in your week would you like to be different by summer, and which should stay exactly as it is?' },
      { key: 'q5', passage: 'zw.ji', refs: ['zw.hua.ji'],
        year: 'This year Ju Men takes Hua Ji in your natal Career Palace, which tradition links with snags in what is said at work. It holds from February 6, for the lunar year.',
        you: 'Seven parts in ten is a fair measure for a first project as its lead. Promise the milestone that you are sure of, and say aloud which three parts are still unknown. Your manager can plan around a gap that has been named. Nobody can plan around “I’m responsible”.' },
      { key: 'q6', passage: 'as.count', refs: ['as.before'],
        year: 'You are 32 until your birthday, so the count has reached house 9 for the second time. From January 1 to September 15 it is the house of learning, travel and beliefs; on September 16 it moves on by one.',
        you: 'The use of a count this plain is a date on which to change the question. Until the middle of September: what am I learning here? After that: what can I show?' },
      { key: 'q7', passage: 'as.venus', refs: ['as.before'],
        year: 'Until September 15 house 9 is in Taurus, so Venus is the lord of your year.',
        you: 'Gentler and more pleasant is not a bad instruction for someone about to hand work to other people. Think of the last time someone taught you something well. What did they leave out, and how did they make it easy to ask twice?' },
      { key: 'q8', passage: 'zw.limit', refs: ['zw.year'],
        year: 'This is no comment on 2027. It comes from the same book as the verses above, and it holds for every year that is read by them, this one included.',
        you: 'Your manager, your partner and your own calendar know things about this year that no chart holds. Where one of them contradicts a chart, believe them.' },
    ],
    areas: [
      { id: 'career', headline: 'Start with one milestone and a deputy you trust.', opportunity: 'You are the one asked to draw the new plan, so you can settle at the kickoff who answers which question. On an ordinary Tuesday that means a support request goes to your deputy first, and reaches you only if it changes the date or the budget.', constraint: '“I’m responsible” will be heard as “ask me”, and then the title only adds calls. Say what you decide, what your deputy decides, and what neither of you has decided yet.', action: 'Bring one real support request to the kickoff and let your deputy write down what they would do. Look again on your birthday: how many of last month’s requests never reached you?', example: 'You and your deputy each write down an answer. If the two match, let them handle the next one. If they differ, find out what information was missing.', refs: ['zw.hua.ji', 'zw.natal.1', 'bz.meet.2', 'as.after'] },
      { id: 'finances', headline: 'Settle the terms before you take on the extra work.', opportunity: 'An offer may come in the form of a request: could you also look after this? That is the moment to find out what comes with it, before you have said yes out of kindness.', constraint: 'Any change in pay depends on the agreement you reach, not on the chart. Work that is taken on as a favour is hard to price six months later.', action: 'Before the project starts, ask who will assess your contribution, by what, and when. From then on keep two figures a week: hours spent coordinating, and rework avoided. Take both to the talk in October.', refs: ['bz.year', 'zw.hua.quan', 'bz.decade.after'] },
      { id: 'relationships', headline: 'Make a weekend promise you can keep.', opportunity: 'You want time together without checking your phone, and half a day is enough to begin. A small promise that is kept four times says more than a free weekend that is moved twice.', constraint: 'The chart cannot speak for your partner. Ask what matters most to them, and leave room for an answer you did not expect: it may be Friday evening and not Saturday at all.', action: 'Agree on half a day before the month begins, not in the week itself. If an emergency interrupts it, say how long you expect to be busy and choose a replacement time together before you hang up.', refs: ['zw.decade', 'zw.natal.3'] },
      { id: 'family', headline: 'Let people know when they can reach you.', opportunity: 'Messages from home tend to arrive in the middle of a meeting. An agreed sign for “urgent” lets you put the phone down without missing what matters.', constraint: 'Where an arrangement already works, leave it alone. Rules made for a busy spring tend to outlive it, so give this one an end date.', action: 'Agree that a phone call means “now”, and that everyday messages wait for a regular catch-up. Try it until the summer, then ask at home whether anyone felt left waiting.', refs: ['bz.meet.1', 'zw.natal.4'] },
      { id: 'learning', headline: 'Record a ten-minute answer to a familiar question.', opportunity: 'You have answered the same question often enough to know where people get lost. That is a lesson waiting to be recorded, with your name on it (Tian Ji with Hua Ke in the Life Palace).', constraint: 'The step you introduce with “This part is easy” is probably the one that needs the most explaining. Teach one thing at a time, and keep some of your evenings for learning something yourself.', action: 'Record one procedure this month and ask someone new to follow it without your help. Note where they stop. Redo only that minute, and keep the second version.', refs: ['as.before', 'zw.hua.ke', 'bz.year'] },
      { id: 'routines', headline: 'Leave a little time for yourself, with no goal in mind.', opportunity: 'A free afternoon can stay free: a walk, a book, a shop you’ve been curious about. It does not have to become a project.', constraint: 'Some of what fills an afternoon only brings your work to-do list home. You can tell by the evening: one kind leaves you with something to talk about, the other with something to finish.', action: 'At the end of each month, mark the two activities you would gladly repeat and the one you would not miss. Give the first its place in the calendar before anything else goes in.', refs: ['zw.hua.lu'] },
    ],
    seasons: ['Find something you can teach', 'Test how the team works when you step away', 'Turn experience into something others can use', 'Bring results to the review'],
    months: [
      month(1, ['zw.month.2026-12-09', 'bz.year.before'], 'In BaZi’s count last year runs on until February 4. Before it closes, find out what filled your evenings.', 'Write down what prompted the last three requests to work overtime.'),
      month(2, ['bz.year', 'zw.year'], 'Two calendars turn the year within three days, on February 4 and February 6. It is a good week to learn from someone who has led a project before you do.', 'Ask a former project lead which task they wish they had handed over first.'),
      month(3, ['zw.month.2027-03-08'], 'From March 8 hours are money (the Zi Wei month sits on your Wealth Palace). A handover costs time before it saves any, so count it.', 'Let a newcomer handle one request using only your notes, and count the hours it took.'),
      month(4, ['bz.month.4'], 'From April 5 several people want the same hours (the Jia-Chen month brings Rob Wealth). Two teams can each assume that the other has time.', 'Ask each partner to list what they can take on and what they cannot.'),
      month(5, ['bz.decade.after', 'zw.month.2027-05-06'], 'Home and work want you in the same weeks: from May 6 the Zi Wei month sits on your Partner Palace, and on May 16 your ten-year cycle moves on.', 'Arrange cover with a peer first, then promise a Saturday.'),
      month(6, ['as.pass.3', 'bz.month.6'], 'Something you have always done the same way may start to chafe between June 5 and July 11 (Uranus square your Ascendant, and Hurting Officer in the Bing-Wu month).', 'Pick a clumsy process, explain what slows you down and suggest an alternative.'),
      month(7, ['bz.month.7', 'bz.year'], 'From July 7 the month repeats the year’s own pillar, Ding-Wei. By now you have half a year of examples, which is enough for a short lesson.', 'Give the lesson and ask a listener what helped.'),
      month(8, ['as.pass.5', 'bz.month.8'], 'Between August 16 and August 25 it is tempting to promise more than the hours allow (Jupiter square your Midheaven, in a month of Direct Wealth).', 'Check actual hours against promised resources, and agree on the scope of the next phase.'),
      month(9, ['as.before', 'as.after', 'zw.month.2027-09-01'], 'On September 16 you step from learning to showing (house 9 to house 10). Until September 29 keep an eye on what the new role costs you as well (the Zi Wei month is still on your Inner Life Palace).', 'Pair one result the team can show with a count of the weekends you kept.'),
      month(10, ['bz.month.10'], 'From October 8 your work is looked at (Direct Officer in the Geng-Xu month). It helps to know what they count.', 'Bring two concrete results and ask your manager how they judge success.'),
      month(11, ['as.pass.7', 'bz.month.11'], 'November pulls two ways: urgent work from November 7, and a generous spell from November 10 to November 22 (Seven Killings in the Xin-Hai month, Jupiter on your natal Sun). Keep some of the second out of reach of the first.', 'When an urgent request arrives, ask which existing task can move back.'),
      month(12, ['zw.month.2027-11-28'], 'From November 28 to December 27 think of the people who made a free afternoon possible (the Zi Wei month sits on your Friends Palace).', 'Thank one person for something specific, and write down what you’d like to learn next.'),
    ],
    actions: [
      { title: 'Hand over one task only you could do', detail: 'In spring.' },
      { title: 'Let a teammate cover a weekend', detail: 'By summer.' },
      { title: 'Look back with your partner', detail: 'At year’s end, see how much of the time you set aside you actually spent together.' },
    ],
    questions: [
      { area: 'career', text: 'How do I set terms for my first role as project lead?' },
      { area: 'relationships', text: 'How do I bring up a weekend rule without sounding like a complaint?' },
      { area: 'learning', text: 'Which of my skills is worth turning into a lesson first?' },
    ],
  },
  zh: {
    title: '把会的教给别人，把周末留给自己',
    letter: [
      '主管请你牵头一个跨团队的项目，你也想试试。可去年的事你还记得：周六一个电话，和伴侣的约会就又往后推了。这一次，能不能多担一点责任，又守得住周末？',
      '前一半，你这张盘很合适。今年适合把本事拿出来教人，而这个项目靠的正是讲得明白（八字里，今年是你的食神）。后一半要当心。最该留意的，是会上随口一句“我来”，到头来用晚上去还。这一年还有个分界：九月生日之前，重在边学边教；生日之后，要看你拿得出什么。',
      '所以先教会一位同事，替你做一个平时只有你能做的决定。挑一个最近周末打断过你的问题，把你掂量了什么、怎么定的、什么情况下还得打给你，从头讲一遍。',
      '去年的周末是怎么没的，可能有两种。要么别人真的不会，要么人人都会，只是习惯了来问你。前一种要靠教，后一种要讲清楚谁说了算。想知道是哪一种，翻一翻最近五个电话：对方缺的是一条信息，还是一句准许？',
      '等同事自己处理过一次，再一起挑下一件。万一不顺，把决定收回来一个月就是，不损失什么。生日那天只数一样：有几个周六还是你自己的。',
    ],
    overlooked: '交出去一件事，只有先说好这段时间归谁，时间才真的回得来。',
    systems: [
      { system: 'ziwei', text: '紫微斗数按出生的时辰排出十二宫，再看这一年牵动的四颗星落在哪里。对你最要紧的有两颗。巨门管言语，今年化忌，落在官禄宫，这是容易卡住的地方，所以前面反复讲怎么答应事情。太阴化禄，落在福德宫，这是顺手的地方，也就是属于你自己的时间。', refs: ['zw.hua.ji', 'zw.hua.lu', 'zw.year'] },
      { system: 'bazi', text: '八字拿这一年和你出生的那一天作比较。你是乙木，今年是丁火，木生火，就是有东西从你这里往外走。这种关系叫食神，管的是教人、写作和动手做。你自己这一行在盘里偏弱，能往外拿的没有年初以为的那么多，所以前面劝你一次只教一点。', refs: ['bz.day', 'bz.year'] },
      { system: 'astro', text: '西方占星每过一次生日，往前走一宫。今年 32 岁，走到第 9 宫，讲学习与远行；9 月 16 日满 33 岁，走到第 10 宫，讲事业与声望。前面说的那个分界，就是从这里来的。', refs: ['as.before', 'as.after'] },
    ],
    together: {
      opening: '八字定这一年的快慢，紫微斗数看落在生活的哪一块，西方占星看哪一天转过去。所以它们看着说法不同，多半是在答不同的问题。你的工作和学习这两处，快慢确实不一样，下面都写明了先听哪一家。',
      threads: [
        { id: 'career', text: '工作照新的排法走，只在落笔的事上慢一点。新计划反正要定，拖着不动，反而没了你说话的份（流年天干与月柱相冲）。该踩刹车的是承诺：日期、范围、谁负责，凡是要写下来的，隔一天再点头（巨门化忌落在官禄宫）。9 月 16 日以后，手边留一页能证明新办法行得通的材料，那时大家要看的就是这个（第 10 宫，年主星水星）。', ask: '项目开始之前，哪三句话必须先写下来？' },
        { id: 'finances', text: '答应可以比平时爽快，条件要一起说出来。5 月 16 日起，外活和人情会多起来，样子常常像顺口一提（大运换到偏财）。数目和期限由你来开口，和那句“好”一起说（天同化权落在财帛宫）。', ask: '哪些额外的事，要先谈好条件你才肯接？' },
        { id: 'family', text: '挑一件家里早就不合适的安排看一看：谁张罗、谁接送、谁给谁打电话。趁还没有人为它不高兴，改起来最容易。这一处只有八字有话说（流年地支与年柱相刑，年柱看的是家里）。', ask: '家里有没有一个安排，大家都觉得别扭却没人说？' },
        { id: 'learning', text: '先讲，再学。今年的新东西，讲给别人听一遍记得最牢，讲得不好也算数（食神）。报班、结伴学，留给第二样；生日之前，有人一起学比一个人闷头学管用（第 9 宫，年主星金星）。', ask: '这个月你可以把哪一样讲给谁听，下一样又想和谁一起学？' },
      ],
      dates: '这几天各翻一页，每次只问自己一句。二月头一个星期：去年的事，留下哪一件？5 月 16 日：哪些话要写下来？9 月 16 日：我现在拿得出什么？',
    },
    love: {
      situation: 'together',
      text: [
        '你很会照应人，这几年家里尤其用得上。你正走的这十年，正好行到看伴侣的那一宫，宫里那颗星是肯付出的（太阳在夫妻宫）。麻烦在先后。你总是先照应完一整个团队，到了星期五晚上，伴侣分到的往往是剩下的那个你：心是好的，人已经困了。',
        '另一处麻烦，是你一眼就看得出哪里能更好。工作上，大家正是看中这一点。回到家里，同一句话听着就像在打分（日支是八字看伴侣的位置，你这里是伤官）。想讲碗该怎么洗之前，先问一声：现在想不想听办法。',
        '比起哄你高兴，你更想听实话；自己心里不舒服，却可能要过很久才说（本命金星在天蝎座）。你没说出口的，对方没法接。星期二讲一句，比星期天晚上讲五句好听得多。',
      ],
      notice: '周末的安排要变的时候，最先知道的是伴侣，还是打电话来的那个人？',
      say: '项目我答应下来了，但我不想让我们俩来承担后果。这个月哪半天对你最要紧？那半天我空出来。要是临时有事，我先跟你说，再去接电话。',
      tryThis: '试两个星期：从晚饭到睡前，把手机放到另一个房间。到时候两个人各写一句漏掉了什么，再对着看。',
      dates: '五月中旬适合把两个人的日历摆到一起看：5 月 6 日起，紫微流月命宫落在夫妻宫，再过十天，八字换一步大运。生日那天再问一问，这样安排下来觉得怎么样。现在就把这两次记进日历，各留半个小时，手机不上桌。',
      ask: '上一次在家里问一个自己不知道答案的问题，是什么时候？',
      refs: ['zw.natal.3', 'zw.decade', 'bz.partner', 'as.venus', 'as.seventh'],
    },
    health: {
      text: [
        '你歇着的样子和做事一样：一个人来，而且要等所有事都做完。事情从来做不完，所以歇也就一推再推（七杀在疾厄宫，这里只用来看作息）。',
        '今年正好改一改，因为安静的事来得容易。不听节目、单单走一段路，算；一个小时什么也没做成，也算（太阴化禄落在福德宫）。教会一位同事也能让一周松一点，前提是省下来的那个小时归你。第一次讲完，写一句：那个小时去了哪里。',
        '6 月 5 日到 7 月 11 日，还有 11 月 23 日以后，平常那套作息可能会觉得紧（行运天王星与本命上升成刑）。头一段用来把一个习惯换个做法，后一段再决定留不留。',
      ],
      rest: '能坐下来，不急着去够下一件事，就算真的歇下来了。有人要十分钟，有人要一个下午。留意一下你要多久，工作日和星期天各看一次。',
      energy: '用一个星期，在日程里每件事旁边画个小加号或小减号，按做完一小时以后的感觉来画。找出最不花时间的那个加号，再找出没有人会想念的那个减号。',
      tryThis: '每周选两个晚上，定一个收工的时间。收工时都做同一件小事：合上电脑，开一扇窗，或者下楼走一圈。先试两个星期。',
      dates: '9 月 16 日生日，差不多正在这两段日子的中间，可以花五分钟看一眼那个习惯。把这三个日子和习惯写在同一页上。',
      ask: '如果“累了”本身就是足够的理由，你会先停下哪一件事？',
      refs: ['zw.rest', 'zw.hua.lu', 'bz.year', 'as.sixth', 'as.pass.3', 'as.pass.8'],
    },
    classics: [
      { key: 'q1', passage: 'bz.ding', refs: ['bz.year'],
        year: '这一年的天干是丁，两种火里较静的一种：丙像太阳，丁像灯烛。八字从 2027 年 2 月 4 日立春起算，一直管到这一年结束。',
        you: '你正要牵头一个项目，常见的开头是猛烧六个星期。灯的用处是到了十一月还亮着。哪一部分工作，可以用一个全年都守得住的速度来做？' },
      { key: 'q2', passage: 'bz.shiShen', refs: ['bz.year'],
        year: '流年天干丁，对你的日主乙来说是食神。从 2 月 4 日立春起都是如此，所以这一年的主题是“往外给”。',
        you: '书里把代价也说得很老实：教给别人的，先要自己花出去。去年花掉的是周末。所以头一次教人的那个小时，从工作日里拿，当作工作记进日历。' },
      { key: 'q3', passage: 'bz.turn', refs: ['bz.decade.after'],
        year: '你的大运今年更替。从 2027 年 5 月 16 日起换到己巳，天干是偏财，说的是机会与人情往来。这样的更替，十年一次。',
        you: '人很容易盼着换了大运，事情自己就顺了。五月若有机会找上门，就照平常看机会那样去看：要你做什么，什么时候要，谁说了算。五月若很忙，那也就是忙一个月。' },
      { key: 'q4', passage: 'zw.tianjiMaj', refs: ['zw.year.stars'],
        year: '从 2 月 6 日起，流年命宫落在你的本命命宫，宫里的主星是天机，说的是谋划与应变。所以在紫微斗数里，这一年正走到这颗星。',
        you: '有一个变动你已经知道了，因为那正是别人请你去做的事。第二个由你自己来挑：到夏天，你希望一周里哪一件事不一样？哪一件最好原样不动？' },
      { key: 'q5', passage: 'zw.ji', refs: ['zw.hua.ji'],
        year: '今年巨门化忌，落在你的本命官禄宫，传统上联系到工作里容易卡住的话。从 2 月 6 日起，管这一个农历年。',
        you: '第一次牵头，七分正合适。答应你有把握的那个里程碑，再把还说不准的三分当面讲出来。说清楚的缺口，主管可以提前安排；一句“我来负责”，谁也没法安排。' },
      { key: 'q6', passage: 'as.count', refs: ['as.before'],
        year: '生日之前你 32 岁，数到第 9 宫，这是第二轮走到这里。1 月 1 日到 9 月 15 日，谈的是学习与远行；9 月 16 日再往前走一宫。',
        you: '这么简单的算法，用处是给你一个换问题的日子。九月中旬之前问：我在这里学到什么？之后再问：我能拿出什么给人看？' },
      { key: 'q7', passage: 'as.venus', refs: ['as.before'],
        year: '9 月 15 日之前，第 9 宫在金牛座，所以年主星是金星。',
        you: '对一个正要把事情交给别人的人来说，“更温婉、更讨人喜欢”是个不坏的提醒。想一想上一次有人把一件事教会你：对方省掉了什么，又是怎样让你敢问第二遍的？' },
      { key: 'q8', passage: 'zw.limit', refs: ['zw.year'],
        year: '这句话不是专说 2027 年的。它和上面的歌诀出自同一部书，凡是用这部书来看的年份都适用，今年也在内。',
        you: '关于这一年，主管、伴侣和你自己的日程，知道许多命盘上没有的事。哪里说得不一样，就信他们。' },
    ],
    areas: [
      { id: 'career', headline: '从一个里程碑和一位信得过的副手开始', opportunity: '新计划由你来排，所以在启动会上就可以把“哪类问题由谁来答”定下来。放到平常的一个星期二，就是支持请求先到副手那里，只有会改动日期或预算的才转给你。', constraint: '“我来负责”会被听成“都来找我”，那样头衔只会带来更多电话。把话拆成三句：哪些由你定，哪些由副手定，哪些还没有定。', action: '启动会上带一个真实的支持请求，请副手写下会怎么处理。生日那天回头看一次：上个月的请求里，有几件根本没到你手上？', example: '你和副手各写一份答案。两份一致，下一次就交给对方；不一致，就找出缺了哪条信息。', refs: ['zw.hua.ji', 'zw.natal.1', 'bz.meet.2', 'as.after'] },
      { id: 'finances', headline: '先谈条件，再接多出来的活', opportunity: '机会常常长得像一句请求：“这块你也顺便看一下？”趁还没有出于好意答应下来，先问清楚附带什么条件。', constraint: '薪酬会不会变，取决于你们谈成什么，与命盘无关。当人情接下的活，半年之后很难再定价。', action: '项目开始之前，问清楚由谁、凭什么、在什么时候评估你的贡献。之后每周只记两个数：花在协调上的时间，避免掉的返工。十月带着这两个数去谈。', refs: ['bz.year', 'zw.hua.quan', 'bz.decade.after'] },
      { id: 'relationships', headline: '许一个守得住的周末约定', opportunity: '你想要不看手机的相处时间，先从半天开始就够。守住四次的小约定，比改期两次的整个周末更能让人放心。', constraint: '命盘不能替伴侣说话。问问对方最在意什么，也给意料之外的答案留出余地：也许对方要的是周五晚上，根本不是周六。', action: '在月初就约好半天，不要等到那一周才说。临时有急事，就讲清要忙多久，挂电话之前当场一起选好补上的时间。', refs: ['zw.decade', 'zw.natal.3'] },
      { id: 'family', headline: '让家人朋友知道什么时候能找到你', opportunity: '家里的消息，总爱在开会的时候接连弹出来。约好怎样表示“急”，你就能放下手机，又不错过要紧的事。', constraint: '已经行得通的办法，不必改。为忙碌的春天定的规矩，常常一直留到秋天，所以给它写上一个截止的日子。', action: '说好打电话表示“现在就要”，日常消息等到固定的时间再聊。先试到入夏，再问一问家里：有没有谁觉得被晾着了？', refs: ['bz.meet.1', 'zw.natal.4'] },
      { id: 'learning', headline: '用十分钟录下一个常被问到的问题', opportunity: '同一个问题你答过许多遍，知道别人会在哪里卡住。这就是一堂现成的课，录下来，署上自己的名字（天机化科落在命宫）。', constraint: '你习惯用“这步很简单”带过的地方，多半正是最该讲清楚的地方。一次教一样就好，也给自己留几个晚上去学点新的。', action: '这个月录下一个流程，请一位新人照着做，你不插手，只记下对方停在哪里。回头只重录那一分钟，留下第二版。', refs: ['as.before', 'zw.hua.ke', 'bz.year'] },
      { id: 'routines', headline: '给自己留一点没有目标的时间', opportunity: '空出来的下午可以就让它空着：散步、看书，或逛一家好奇已久的小店，不必再变成一个项目。', constraint: '有些安排只是把工作清单带回了家。到晚上就分得出来：一种让你有话想讲，另一种让你还有事没做完。', action: '每个月底，圈出两件愿意再来一次的事，划掉一件少了也不可惜的。下个月排日历时，先把愿意再来的放进去。', refs: ['zw.hua.lu'] },
    ],
    seasons: ['找到一件可以教的事', '试试你不在时团队怎么运转', '把经验变成别人用得上的东西', '带着结果去谈'],
    months: [
      month(1, ['zw.month.2026-12-09', 'bz.year.before'], '按八字的算法，去年要到 2 月 4 日才算完。趁它收尾，先弄清楚晚上都是被什么占掉的。', '写下最近三次加班各是因为什么。'),
      month(2, ['bz.year', 'zw.year'], '2 月 4 日和 2 月 6 日，两套历法先后换年。这一周适合去找一位带过项目的人，先听听经验。', '请教一位做过项目负责人的同事：最希望早点交出去的是哪件事。'),
      month(3, ['zw.month.2027-03-08'], '3 月 8 日起，时间就是钱（流月命宫落在财帛宫）。交接一件事，总是先花时间、后省时间，所以要记数。', '请一位新人只看你的笔记处理一个请求，并记下用了几个小时。'),
      month(4, ['bz.month.4'], '4 月 5 日起，好几个人会想要同一段时间（甲辰月，月干为劫财）。两个团队都可能以为对方还有余力。', '请每个合作方列出能承担什么、不能承担什么。'),
      month(5, ['bz.decade.after', 'zw.month.2027-05-06'], '家里和工作会在同几个星期里需要你：5 月 6 日起，紫微流月命宫落在夫妻宫；5 月 16 日，八字大运换到己巳。', '先和同伴约好谁来顶班，再许下一个周六。'),
      month(6, ['as.pass.3', 'bz.month.6'], '6 月 5 日至 7 月 11 日，有个一直这么做的习惯可能开始硌人（行运天王星与上升成刑，丙午月又带来伤官）。', '挑一个别扭的流程，说清楚它慢在哪里，并提出一个替代办法。'),
      month(7, ['bz.month.7', 'bz.year'], '7 月 7 日起是丁未月，与流年同一干支。攒了半年的例子，够讲一堂短课了。', '讲一次，再问听的人哪一点有用。'),
      month(8, ['as.pass.5', 'bz.month.8'], '8 月 16 日至 25 日，容易答应得比工时还多（行运木星与天顶成刑，戊申月的月干是正财）。', '把实际工时和承诺的资源对一对，谈定下一阶段的范围。'),
      month(9, ['as.before', 'as.after', 'zw.month.2027-09-01'], '9 月 16 日起，从“学到什么”转到“拿得出什么”（小限从第 9 宫走到第 10 宫）。9 月 29 日之前，也留意新角色占去了你什么（紫微流月命宫仍在福德宫）。', '拿出一个团队可以展示的成果，同时数一数守住了几个周末。'),
      month(10, ['bz.month.10'], '10 月 8 日起，会有人来看你做得怎么样（庚戌月，月干为正官）。先弄清楚对方数的是什么。', '带两个具体的结果去谈，并问主管怎么判断。'),
      month(11, ['as.pass.7', 'bz.month.11'], '十一月两头拉：11 月 7 日起急活多，11 月 10 日至 22 日又有一段宽裕的日子（辛亥月月干为七杀，行运木星与本命太阳相合）。给后者留一点，别全让急活占了。', '急活来的时候，问一句：哪件原有的工作可以往后放。'),
      month(12, ['zw.month.2027-11-28'], '11 月 28 日至 12 月 27 日，想一想是谁让你有过空闲的下午（紫微流月命宫落在仆役宫）。', '为一件具体的事谢谢一个人，也写下明年想学什么。'),
    ],
    actions: [
      { title: '交出一件只有你会做的事', detail: '春天完成。' },
      { title: '让队友顶一个周末', detail: '入夏之前。' },
      { title: '和伴侣一起回看', detail: '年底数一数，留出来的时间，有多少真的一起度过。' },
    ],
    questions: [
      { area: 'career', text: '第一次当项目负责人，怎么先把条件谈清楚？' },
      { area: 'relationships', text: '怎么提周末的约定，才不像在抱怨？' },
      { area: 'learning', text: '我会的事里，哪一件最值得先整理成课？' },
    ],
  },
};

export const SAMPLE_ASK: Record<ReportLang, ReadingAsk> = {
  en: { kind: 'topic', area: 'career', question: 'How do I set terms for my first role as project lead?' },
  zh: { kind: 'topic', area: 'career', question: '第一次当项目负责人，怎么先把条件谈清楚？' },
};
export const SAMPLE_READING: Record<ReportLang, NewYearReading> = {
  en: {
    title: 'How do I set terms for my first role as project lead?',
    answer: [
      'Try offering to own the first milestone. Then ask your manager which decisions you can make, which the team can make and which your manager needs to approve. That gives your manager a clear picture of how you intend to lead.',
      'Consider two ways someone might hear “I’m responsible.” You might mean that you’ll make sure the project finishes on time. Your manager might hear that you’ll personally deal with every request. The only way to tell is to ask.',
    ],
    basis: { text: 'In this chart, Ju Men takes the Hua Ji transformation in the natal Career Palace during a Ding year, which tradition links with wording at work. The Yi Wood and Ding Fire pairing brings in the Eating God theme of teaching: you can show leadership by writing a clear handoff. A useful test is whether another person can explain the division of work in their own words.', refs: ['zw.hua.ji', 'bz.day', 'bz.year'] },
    situations: [
      { when: 'If you already have authority', then: 'Use it. Ask your deputy which task feels least familiar. Walk through it together, then let them try it alone.' },
      { when: 'If staffing is tight', then: 'Ask which current task can wait. If everything must stay on your plate, try one milestone with one team before making a commitment for the entire quarter.' },
    ],
    classics: [
      { key: 'q1', passage: 'zw.ji', refs: ['zw.hua.ji'],
        year: 'From February 6, for the lunar year, Ju Men takes Hua Ji in your natal Career Palace. Tradition links that with wording at work, and this line is the book’s own advice for it.',
        you: 'Use it as a size for your first offer. Put seven parts of the project under your name, and leave three open in writing: staffing, the date of the second phase, and who answers at weekends. Terms that start at ten have nowhere to go but down.' },
      { key: 'q2', passage: 'as.mercury', met: false, refs: ['as.after'],
        year: 'On September 16 your annual profection reaches house 10, the house of career and standing, and Mercury becomes the lord of your year until the end of December and beyond. In your birth chart it stands in Libra, neither well nor badly placed, so read the line as something to work toward, not as a description.',
        you: 'Careful and orderly is something you can prepare by then. Keep a page of the decisions your deputy made alone, with dates. In September that page says more about how you lead than any title could.' },
      { key: 'q3', passage: 'bz.boat', refs: ['bz.decade'],
        year: 'Until May 15, 2027 your ten-year cycle still has Direct Officer on its stem, the name for duty and for how good work is judged. So the water under this question is an old one.',
        you: 'The boat here is the new role. Before you ask how fast it can go, ask how deep the water is: how many people, how many hours, whose approval. If the answers are shallow, a smaller boat is no disgrace.' },
    ],
    words: 'I’d like to lead the first phase. I’ll own the schedule and sign-off. Could the person on duty handle routine questions and bring me anything that affects delivery or changes the scope? Let’s try it for two weeks and see what we missed before deciding on a longer arrangement.',
    check: 'Two weeks later: Did a deadline slip? How many urgent questions did your deputy handle alone? Did you keep the half-day you promised each other? If delivery stayed on track but your time was still full, make the on-call rotation the next topic.',
  },
  zh: {
    title: '第一次当项目负责人，怎么先把条件谈清楚？',
    answer: [
      '先提出由你负责第一个里程碑，再请主管说清楚三件事：哪些决定你能做，哪些团队能做，哪些要主管点头。这样主管一开始就看得见你打算怎么带。',
      '“我来负责”可以有两种听法。你的意思也许是保证项目按时完成，主管听到的却可能是每个请求都由你亲自处理。到底是哪一种，只有问了才知道。',
    ],
    basis: { text: '这张命盘里，丁年巨门在本命官禄宫化忌，传统上与工作中的措辞有关。乙木遇丁火，带出食神“教”的主题：写一份清楚的交接，也是在带团队。检验的办法很简单，看另一个人能不能用自己的话把分工讲出来。', refs: ['zw.hua.ji', 'bz.day', 'bz.year'] },
    situations: [
      { when: '如果你已经有决定权', then: '就用起来。问副手哪件事最没把握，一起走一遍，再让对方独自试一次。' },
      { when: '如果人手很紧', then: '问清楚手上哪件事可以往后放。如果样样都要你扛，先和一个团队做一个里程碑，别急着答应一整个季度。' },
    ],
    classics: [
      { key: 'q1', passage: 'zw.ji', refs: ['zw.hua.ji'],
        year: '从 2 月 6 日起的这个农历年里，巨门在你的本命官禄宫化忌，传统上与工作里的措辞有关。这句话是书里自己给的应对办法。',
        you: '拿它来定第一次开口的分量。七分写在你名下，三分用文字留白：人手、第二阶段的日期、周末由谁来接。一开口就是十分，往后只能往下减。' },
      { key: 'q2', passage: 'as.mercury', met: false, refs: ['as.after'],
        year: '9 月 16 日，你的小限走到第 10 宫，谈的是事业与名望，年主星换成水星，一直到年底以后。你本命盘里的水星在天秤座，不特别得力，也不落陷，所以这句话可以当作要练的功夫，不是在说你已经如此。',
        you: '谨慎、讲条理，是可以提前准备的。留一页纸，记下副手独自做了哪些决定、在哪一天。到了九月，这一页比任何头衔都更能说明你怎样带人。' },
      { key: 'q3', passage: 'bz.boat', refs: ['bz.decade'],
        year: '2027 年 5 月 15 日之前，你的大运天干仍是正官，说的是职责，以及怎样算做得好。所以这个问题底下的水，是早就有的。',
        you: '这里的船，就是新角色。先别问能开多快，先问水有多深：几个人，几个小时，谁点头才算数。如果问下来水很浅，换一条小一点的船，并不丢脸。' },
    ],
    words: '第一阶段我想来牵头，进度和验收由我负责。日常问题能不能先由值班同事处理，影响交付或改变范围的再找我？我们先试两周，看看漏了什么，再决定要不要长期这样安排。',
    check: '两周后看三件事：有没有延期？副手独自处理了几个急问题？你们约好的半天守住了吗？如果交付没问题，你的时间却还是满的，下一个话题就谈轮值。',
  },
};
