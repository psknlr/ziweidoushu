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
      'Your manager has asked you to lead a project across several teams. You’d like to try. But you remember last year, when a single call on Saturday could mean postponing another date with your partner. Can you take on more responsibility and do things differently this time?',
      'This year, try teaching a colleague to make one decision you usually make alone. Pick a question that interrupted last weekend. Walk them through what you considered, how you decided and exactly when they should call you.',
      'Two things could have cost you those weekends. Either nobody else knew how to answer, or everybody knew and still preferred to ask you. The first is solved by teaching, the second by saying who decides. To find out which it was, look at the last five calls: did the person lack a fact, or a permission?',
      'Once they’ve handled it on their own, choose the next task together. If it goes badly, take the decision back for a month; nothing is lost. Look again on your birthday in September and count one thing only: how many Saturdays stayed yours.',
    ],
    overlooked: 'Handing over a task gives you time back only if you have already agreed who gets that time.',
    systems: [
      { system: 'ziwei', text: 'Under the default rules, Ding-Wei begins on Lunar New Year. In this chart, the star Ju Men takes the Hua Ji transformation in the natal Career Palace. Tradition associates this pattern with careful wording at work. When you say “I’m responsible,” might someone hear “You can call me anytime”?', refs: ['zw.hua.ji', 'zw.year'] },
      { system: 'bazi', text: 'Your Day Master is Yi Wood. After the Start of Spring, the year’s stem is Ding Fire. Wood produces Fire, and both stems are yin. In the Ten Gods system, that relationship is called Eating God. Its link with creative expression suggests teaching what comes naturally to you. Your own element is on the weak side in this chart, and the year asks you to give rather than to gather, so teach in small portions.', refs: ['bz.day', 'bz.year'] },
      { system: 'astro', text: 'You turn 33 in September. Annual profections move from the ninth house to the tenth on your birthday. You might start with learning and teaching, then pull together examples of what others can now do. If the opportunity comes earlier, take it on its merits.', refs: ['as.before', 'as.after'] },
    ],
    together: {
      opening: 'Three traditions have read one birth date. So they are not three witnesses; each is asked for something else. BaZi sets the tone of the year and its pace, Zi Wei Dou Shu says in which part of life it shows, and Western astrology says when. Where their paces differ, the one that leads is named below.',
      threads: [
        { id: 'career', text: 'Zi Wei Dou Shu has Ju Men with Hua Ji in your Career Palace, and asks you to slow down and say exactly what you mean. In BaZi the year’s stem opposes your month pillar, which tradition reads as work being rearranged. Western astrology reaches your tenth house in September, with Mercury as lord of the year, and asks what you can show. BaZi leads here, since it sets the pace of the whole year: the rearranging goes ahead. Change over to Ju Men’s slower pace whenever something is being promised in writing.', ask: 'The work is going to be rearranged either way. What has to be written down before the project starts, and what can wait until September?' },
        { id: 'finances', text: 'Tian Tong with Hua Quan in your Wealth Palace is about who decides on resources. In BaZi a ten-year cycle of Indirect Wealth opens on May 16, a name linked with openings and favours. Both lean towards acting, for different reasons: one is about deciding, the other about what you agree to.', ask: 'Which extra work would you take on only once the terms are agreed?' },
        { id: 'family', text: 'Only BaZi speaks here. The year’s branch rubs against your year pillar, which stands for family and where you come from. The other two say nothing, and that silence is no sign of trouble.', ask: 'Is there one family arrangement that everyone quietly finds awkward?' },
        { id: 'learning', text: 'Tai Yin with Hua Lu points to something you already have, and Eating God to explaining it. Until your birthday the ninth house, with Venus as lord of the year, adds a steadier note: learn in company. Follow BaZi first and explain one thing soon; the company is for the second thing.', ask: 'To whom could you explain one thing this month, and with whom would you like to learn the next?' },
      ],
      dates: 'The year has no single first day. BaZi turns on February 4 and Zi Wei Dou Shu on February 6. Your ten-year cycle in BaZi changes on May 16, and the Western year on your birthday, September 16. Use them as four moments to look again, each with a question of its own: what to keep, what to put in writing, what to change, and what you can show by now.',
    },
    love: {
      situation: 'together',
      text: [
        'None of the three traditions has anything special to say about love in this particular year. What they have is your birth chart, and there each of them asks a different question. In Zi Wei Dou Shu, Tai Yang stands in your Partner Palace, and the ten-year period you are in runs through the same palace. Tradition links this star with giving and looking out for others. You already look out for a whole team, so the question is a plain one: does your partner get the care you would choose to give first, or the care that is left over on Friday evening?',
        'BaZi keeps a place for a partner in the day branch. In your chart it holds Hurting Officer, a name for questioning and improving. At work, an eye for what could be better is welcome. At home, the same remark can sound like a correction. Before you offer an idea, you could ask whether an idea is wanted just now, or an ear.',
        'Western astrology has your natal Venus in Scorpio, which tradition links with honesty and trust, and house 7, the house of partners and agreements, in Pisces. So there are three subjects: giving, correcting and trusting. They do not add up to one answer, and they needn’t. Start with the one you recognise from last month.',
      ],
      notice: 'When a weekend has to change, who hears it first: your partner, or the person who called?',
      say: 'I said yes to the project, and I don’t want us to pay for it. Which half-day matters most to you this month? I’ll keep that one free. If something breaks into it, I’ll tell you before I answer the call.',
      tryThis: 'For two weeks, leave your phone in another room from dinner until bedtime. Then each of you writes down, separately, what was missed. Compare the two notes.',
      dates: 'From May 6 the Zi Wei month sits on your Partner Palace, and on May 16 your ten-year cycle in BaZi changes, so the middle of May is a natural time to put two calendars side by side. Your birthday, September 16, is a good day to ask how the arrangement has felt. Put both in the calendar now, as half an hour with no phone on the table.',
      ask: 'When did you last ask a question at home that you didn’t already know the answer to?',
      refs: ['zw.natal.3', 'zw.decade', 'bz.partner', 'as.venus', 'as.seventh'],
    },
    health: {
      text: [
        'Here the traditions are asked about rest and pace, and about nothing else. In Zi Wei Dou Shu, Qi Sha stands in the palace that tradition names after health, and its theme is deciding quickly and working alone. That describes a habit, not a body: people who decide alone often rest alone as well, and only once everything is done. Tai Yin takes Hua Lu in your Inner Life Palace, which points the other way, to quiet things that are already there to be used.',
        'In BaZi the year’s stem is Eating God, a name linked with expression and also with ease. It asks whether teaching a colleague can lighten your week as well as fill it. Count the hours after the first lesson, and you will have your own answer.',
        'Western astrology dates the question. Uranus squares your Ascendant from June 5 to July 11 and again from November 23, and asks which routine could be done another way. All three lean towards loosening something this year, each for a reason of its own, and that remains your choice.',
      ],
      rest: 'You have rested when you can sit down without reaching for the next thing. For some people that takes ten minutes and for others an afternoon. Notice which it is for you, on a working day and on a Sunday.',
      energy: 'For one week, put a small plus or minus beside each thing in your calendar, according to how you felt an hour later. Look for the plus that costs the least time, and for the minus that nobody would miss.',
      tryThis: 'Choose a fixed time to end the working day on two evenings a week, and do the same small thing each time you stop: close the laptop, open a window, walk around the block. Try it for two weeks.',
      dates: 'June 5 to July 11 is a fitting stretch to try one habit another way, and November 23 a good day to ask whether it has lasted. Your birthday, September 16, falls in between and makes a natural halfway point. Write the three dates on the same page as the habit itself.',
      ask: 'What would you stop doing first if being tired were a good enough reason?',
      refs: ['zw.rest', 'zw.hua.lu', 'bz.year', 'as.sixth', 'as.pass.3', 'as.pass.8'],
    },
    classics: [
      { key: 'q1', passage: 'bz.ding', refs: ['bz.year'],
        year: 'The year’s own stem is Ding, the quieter of the two Fires: a lamp, where Bing is the sun. In BaZi it holds from February 4, 2027, at the Start of Spring, for as long as the year lasts.',
        you: 'You are about to lead a project, and the usual way to start is to burn brightly for six weeks. A lamp is useful for another reason: it is still lit in November. Which part of the work could you do at a pace you would keep all year?' },
      { key: 'q2', passage: 'bz.shiShen', refs: ['bz.year'],
        year: 'To your Yi Day Master, the Ding stem of the year is the Eating God. That is true from the Start of Spring on February 4, and it makes giving something out the theme of the year.',
        you: 'The book is candid about the price: what you teach, you first spend. You told us that your weekends were what you spent last year. So before you teach a colleague that first decision, ask what the hour will come out of, and take it from a working day.' },
      { key: 'q3', passage: 'bz.turn', refs: ['bz.decade.after'],
        year: 'Your ten-year cycle changes this year. From May 16, 2027 it is Ji-Si, with Indirect Wealth on its stem, a name for openings and favours. A change like that comes once in ten years.',
        you: 'It is tempting to expect a new cycle to settle things by itself. The passage warns against both hopes and fears of that kind. If a door opens in May, look at it as you would look at any offer. If the same month is heavy, that is a heavy month, and not the sound of the next ten years.' },
      { key: 'q4', passage: 'zw.tianjiMaj', refs: ['zw.year.stars'],
        year: 'From February 6 the year’s Life Palace sits on your natal Life Palace, and the star there is Tian Ji, the star of planning and changing course. So in Zi Wei Dou Shu the year passes through this star.',
        you: 'You already know of one change, because you were asked to make it. The line says only that something shifts. What shifts, and how far, is still open. Which one thing in your week would you like to be different by summer, and which should stay exactly as it is?' },
      { key: 'q5', passage: 'zw.ji', refs: ['zw.hua.ji'],
        year: 'This year Ju Men takes Hua Ji in your natal Career Palace, which tradition links with snags in what is said at work. It holds from February 6, for the lunar year.',
        you: 'Seven parts in ten is a fair measure for a first project as its lead. Promise the milestone that you are sure of, and say aloud which three parts are still unknown. Your manager can plan around a gap that has been named. Nobody can plan around “I’m responsible”.' },
      { key: 'q6', passage: 'as.count', refs: ['as.before'],
        year: 'You are 32 until your birthday, so the count has reached house 9 for the second time. From January 1 to September 15 it is the house of learning, travel and beliefs; on September 16 it moves on by one.',
        you: 'A count this plain cannot know anything about your project. What it offers is a date on which to change the question. Until mid-September: what am I learning here? After that: what can I show?' },
      { key: 'q7', passage: 'as.venus', refs: ['as.before'],
        year: 'Until September 15 house 9 is in Taurus, so Venus is the lord of your year.',
        you: 'Gentler and more pleasant is not a bad instruction for someone about to hand work to other people. Think of the last time someone taught you something well. What did they leave out, and how did they make it easy to ask twice?' },
      { key: 'q8', passage: 'zw.limit', refs: ['zw.year'],
        year: 'This is no comment on 2027. It comes from the same book as the verses above, and it holds for every year that is read by them, this one included.',
        you: 'So treat everything on these pages as one road among several. Your manager, your partner and your own calendar know things about this year that no chart holds. Where one of them contradicts a chart, believe them.' },
    ],
    areas: [
      { id: 'career', headline: 'Start with one milestone and a deputy you trust.', opportunity: 'Work is being rearranged this year, and you are the one asked to draw the new plan. That puts you in a good place to settle, at the kickoff, who answers which question. On an ordinary Tuesday it means that a support request goes to your deputy first and reaches you only if it changes the date or the budget.', constraint: 'Ju Men with Hua Ji in the Career Palace is the year’s reminder about wording. “I’m responsible” will be heard as “ask me”, and then the title only adds calls. Say what you decide, what your deputy decides, and what neither of you has decided yet.', action: 'Bring one real support request to the kickoff and let your deputy write down what they would do. Look again on September 16, when the question turns from learning to showing: how many of last month’s requests never reached you?', example: 'You and your deputy each write down an answer. If the two match, let them handle the next one. If they differ, find out what information was missing.', refs: ['zw.hua.ji', 'zw.natal.1', 'bz.meet.2', 'as.after'] },
      { id: 'finances', headline: 'Settle the terms before you take on the extra work.', opportunity: 'From May 16 a ten-year cycle of Indirect Wealth opens, a name linked with openings and favours, and Tian Tong with Hua Quan in the Wealth Palace asks who decides. So an offer may come in the form of a request: could you also look after this? That is the moment to ask what comes with it.', constraint: 'Any change in pay depends on the agreement you reach, not on the chart. Work that is taken on as a favour is hard to price six months later.', action: 'Before the project starts, ask who will assess your contribution, by what, and when. From then on keep two figures a week: hours spent coordinating, and rework avoided. Take both to the talk in October.', example: '', refs: ['bz.year', 'zw.hua.quan', 'bz.decade.after'] },
      { id: 'relationships', headline: 'Make a weekend promise you can keep.', opportunity: 'You want time together without checking your phone, and half a day is enough to begin. A small promise that is kept four times says more than a free weekend that is moved twice.', constraint: 'The chart cannot speak for your partner. Ask what matters most to them, and leave room for an answer you did not expect: it may be Friday evening and not Saturday at all.', action: 'Agree on half a day before the month begins, not in the week itself. If an emergency interrupts it, say how long you expect to be busy and choose a replacement time together before you hang up.', example: '', refs: ['zw.decade', 'zw.natal.3'] },
      { id: 'family', headline: 'Let people know when they can reach you.', opportunity: 'The year’s branch rubs against your year pillar, which stands for family and where you come from. Read as everyday life, it is the small friction of messages that arrive in the middle of a meeting. An agreed sign for “urgent” lets you put the phone down without missing what matters at home.', constraint: 'Where an arrangement already works, leave it alone. Rules made for a busy spring tend to outlive it, so give this one an end date.', action: 'Agree that a phone call means “now”, and that everyday messages wait for a regular catch-up. Try it until the summer, then ask at home whether anyone felt left waiting.', example: '', refs: ['bz.meet.1', 'zw.natal.4'] },
      { id: 'learning', headline: 'Record a ten-minute answer to a familiar question.', opportunity: 'Until your birthday the count stands in house 9, the house of learning, and Tian Ji with Hua Ke in your Life Palace favours a clear method with your name on it. You have answered the same question often enough to know where people get lost.', constraint: 'The step you introduce with “This part is easy” is probably the one that needs the most explaining. Your own element is on the weak side, so teach one thing at a time and keep some of your evenings for learning something yourself.', action: 'Record one procedure this month and ask someone new to follow it without your help. Note where they stop. Redo only that minute, and keep the second version.', example: '', refs: ['as.before', 'zw.hua.ke', 'bz.year'] },
      { id: 'routines', headline: 'Leave a little time for yourself, with no goal in mind.', opportunity: 'Tai Yin with Hua Lu falls in the Inner Life Palace, a quiet kind of plenty. A free afternoon can stay free: a walk, a book, a shop you’ve been curious about. It does not have to become a project.', constraint: 'Some of what fills an afternoon only brings your work to-do list home. You can tell by the evening: one kind leaves you with something to talk about, the other with something to finish.', action: 'At the end of each month, mark the two activities you would gladly repeat and the one you would not miss. Give the first its place in the calendar before anything else goes in.', example: '', refs: ['zw.hua.lu'] },
    ],
    seasons: ['Find something you can teach', 'Test how the team works when you step away', 'Turn experience into something others can use', 'Bring results to the review'],
    months: [
      month(1, ['zw.month.2026-12-09', 'bz.year.before'], 'Until January 7 the Zi Wei month sits on your Career Palace, and BaZi is still in the old Bing-Wu year. Read January as the end of last year’s story.', 'Write down what prompted the last three requests to work overtime.'),
      month(2, ['bz.year', 'zw.year'], 'BaZi turns the year on February 4 and Zi Wei Dou Shu on February 6. For two days the calendars disagree, and neither is wrong.', 'Ask a former project lead which task they wish they had handed over first.'),
      month(3, ['zw.month.2027-03-08'], 'From March 8 the month’s Life Palace sits on your Wealth Palace. A handover costs hours before it saves any.', 'Let a newcomer handle one request using only your notes, and count the hours it took.'),
      month(4, ['bz.month.4'], 'The Jia-Chen month opens on April 5 under Rob Wealth, BaZi’s name for sharing and splitting. Two teams can each assume the other has time.', 'Ask each partner to list what they can take on and what they cannot.'),
      month(5, ['bz.decade.after', 'zw.month.2027-05-06'], 'On May 16 your ten-year cycle in BaZi moves on to Ji-Si. From May 6 the Zi Wei month sits on your Partner Palace, so home and work ask for attention in the same weeks.', 'Arrange cover with a peer first, then promise a Saturday.'),
      month(6, ['as.pass.3', 'bz.month.6'], 'Uranus squares your Ascendant from June 5 to July 11, and the Bing-Wu month brings Hurting Officer. Two traditions put the same question: which routine no longer fits?', 'Pick a clumsy process, explain what slows you down and suggest an alternative.'),
      month(7, ['bz.month.7', 'bz.year'], 'The Ding-Wei month repeats the year’s own pillar from July 7, with Eating God once more. Six months of experience is enough for a short lesson.', 'Give the lesson and ask a listener what helped.'),
      month(8, ['as.pass.5', 'bz.month.8'], 'Jupiter squares your Midheaven from August 16 to August 25, while the Wu-Shen month brings Direct Wealth, a name for steady work.', 'Check actual hours against promised resources, and agree on the scope of the next phase.'),
      month(9, ['as.before', 'as.after', 'zw.month.2027-09-01'], 'Your birthday on September 16 moves the annual profection from house 9 to house 10. Until September 29 the Zi Wei month still sits on your Inner Life Palace, so ask what the new role costs you as well as what it shows.', 'Pair one result the team can show with a count of the weekends you kept.'),
      month(10, ['bz.month.10'], 'The Geng-Xu month opens on October 8 under Direct Officer, which BaZi links with how good work is judged.', 'Bring two concrete results and ask your manager how they judge success.'),
      month(11, ['as.pass.7', 'bz.month.11'], 'Jupiter meets your natal Sun from November 10 to November 22. The Xin-Hai month, which opens on November 7, brings Seven Killings, a name for urgency.', 'When an urgent request arrives, ask which existing task can move back.'),
      month(12, ['zw.month.2027-11-28'], 'From November 28 to December 27 the Zi Wei month sits on your Friends Palace. Think of who made a free afternoon possible.', 'Thank one person for something specific, and write down what you’d like to learn next.'),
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
      '主管请你牵头一个跨团队的项目，你也想试试。可你还记得去年，周六的一个电话，就可能让你和伴侣的约会再推迟一次。这一次，能不能既多担一点责任，又换一种做法？',
      '今年不妨教会一位同事，替你做一个平时只有你能做的决定。挑一个上周末打断过你的问题，把你考虑了什么、怎么决定的、什么情况下才需要打给你，从头讲一遍。',
      '去年那些周末被占掉，可能有两个原因：要么别人真的不会答，要么人人都会，只是仍旧习惯来问你。前一种靠教，后一种靠讲清楚谁说了算。想知道是哪一种，翻一翻最近五个电话：对方缺的是一条信息，还是一句准许？',
      '等对方独自处理过一次，再一起选下一件。万一不顺，把决定收回来一个月就是，什么也没丢。九月生日那天回头看，只数一样：有几个周六还是你自己的。',
    ],
    overlooked: '交出去一件事，只有先说好这段时间归谁，时间才真的回得来。',
    systems: [
      { system: 'ziwei', text: '按默认规则，丁未年从农历新年开始。在这张命盘里，巨门在本命官禄宫化忌。传统上把它与工作中的措辞联系在一起。你说“我来负责”的时候，别人听到的会不会是“随时可以找我”？', refs: ['zw.hua.ji', 'zw.year'] },
      { system: 'bazi', text: '你的日主是乙木。立春之后，流年天干是丁火。木生火，两者同属阴，十神里把这种关系叫食神。它与表达、创作的联想，提示你可以把做得顺手的事教给别人。你自己这一行在盘里偏弱，今年又是往外给的一年，所以一次教一点就好。', refs: ['bz.day', 'bz.year'] },
      { system: 'astro', text: '你九月满 33 岁。小限在生日当天从第九宫走到第十宫。可以先学、先教，之后再把别人已经能做的事整理成例子。机会若来得更早，就按机会本身来判断。', refs: ['as.before', 'as.after'] },
    ],
    together: {
      opening: '三种传统读的是同一个出生时刻。所以它们不是三个证人，而是各管一层：八字定这一年的底色与快慢，紫微斗数说落在生活的哪一块，西方占星说什么时候。步调不一样的地方，下面都写明先听哪一家。',
      threads: [
        { id: 'career', text: '紫微看到巨门在官禄宫化忌，提醒你慢一点，把话说清楚。八字里，流年天干与月柱相冲，传统上看作工作要重新安排。西方占星到九月走进第 10 宫，年主星是水星，问的是你能拿出什么给人看。这里先听八字，因为它定的是全年的快慢：安排照动；等到要白纸黑字答应什么的时候，再换成巨门那样慢一点的步子。', ask: '安排总是要动的。哪些话要在项目开始之前写下来，哪些可以等到九月？' },
        { id: 'finances', text: '天同在财帛宫化权，说的是资源由谁来定。八字从 5 月 16 日起换到偏财大运，传统上联系到机会与人情往来。两家都偏向行动，理由却不一样：一个关于决定，一个关于答应什么。', ask: '哪些额外的事，要先谈好条件你才肯接？' },
        { id: 'family', text: '这里只有八字开口：流年地支与年柱相刑，年柱代表家族与来处。另外两家没有说法。', ask: '家里有没有一个安排，大家都觉得别扭却没人说？' },
        { id: 'learning', text: '太阴化禄，指向你已经有的东西；食神，指向把它讲出来。生日之前，第 9 宫的年主星是金星，语气更稳：和别人一起学。先听八字，早一点讲出一样东西；一起学，留给下一样。', ask: '这个月你可以把哪一样讲给谁听，下一样又想和谁一起学？' },
      ],
      dates: '这一年没有唯一的第一天。八字在 2 月 4 日换年，紫微在 2 月 6 日换年，八字大运在 5 月 16 日更替，西方的一年从 9 月 16 日生日算起。把它们当作四次回头看看的时机，每次只问一件：留下什么，写清什么，换掉什么，拿得出什么。',
    },
    love: {
      situation: 'together',
      text: [
        '今年这一年，三家对感情都没有特别的说法。它们有话说的是你的本命盘，而且各问各的。紫微斗数里，太阳落在本命夫妻宫，你现在走的大限也正好行到这一宫，传统上联系到付出与照应他人。你平时已经照应着一整个团队，所以问题很直接：伴侣得到的，是你最想先给的那一份，还是星期五晚上剩下的那一份？',
        '八字把日支看作伴侣的位置，你这里的主气是伤官，说的是质疑与改进。工作上，一眼看出哪里能更好，是长处；回到家里，同一句话就可能听着像在挑毛病。开口之前，不妨先问一声：你现在是想听听办法，还是想有人听你说？',
        '西方占星里，你的本命金星在天蝎座，传统上看重坦诚与信任；第 7 宫在双鱼座，说的是伴侣与合作。这样就有了三个题目：付出、纠正、信任。它们合不成一个答案，也不需要合成一个。从上个月里最眼熟的那一个开始就好。',
      ],
      notice: '周末的安排要变的时候，最先知道的是伴侣，还是打电话来的那个人？',
      say: '项目我答应下来了，但我不想让我们俩来承担后果。这个月哪半天对你最要紧？那半天我空出来。要是临时有事，我先跟你说，再去接电话。',
      tryThis: '试两个星期：从晚饭到睡前，把手机放到另一个房间。到时候两个人各写一句漏掉了什么，再对着看。',
      dates: '5 月 6 日起，紫微的流月命宫落在夫妻宫；5 月 16 日，八字换一步大运。所以五月中旬正适合把两个人的日历摆到一起。9 月 16 日你生日，可以问一问这样安排下来感觉怎么样。现在就把这两天记进日历，各留半个小时，手机不上桌。',
      ask: '上一次在家里问一个自己不知道答案的问题，是什么时候？',
      refs: ['zw.natal.3', 'zw.decade', 'bz.partner', 'as.venus', 'as.seventh'],
    },
    health: {
      text: [
        '这里只向三家请教休息与节奏，别的一概不问。紫微斗数里，七杀落在传统上以健康命名的疾厄宫，说的是决断与独当一面。这说的是习惯，不是身体：习惯一个人拿主意的人，往往也一个人歇，而且要等所有事都做完才歇。太阴化禄落在本命福德宫，说的是另一面：有些安静的事，本来就在手边，可以先用起来。',
        '八字里，流年天干是食神，说的是把会的东西讲给别人，传统上也带着从容的意思。它问的是：教会一位同事，能不能让你这一周轻一点，而不是更满。讲完第一次，数一数花了几个小时、省了几个小时，答案就在你自己手里。',
        '西方占星给出了日子：6 月 5 日到 7 月 11 日，还有 11 月 23 日以后，行运天王星与本命上升成刑，问的是哪个习惯可以换一种做法。三家今年都偏向把什么松一松，理由各不相同，松不松、松哪里，由你决定。',
      ],
      rest: '能坐下来，不急着去够下一件事，就算真的歇下来了。有人要十分钟，有人要一个下午。留意一下你要多久，工作日和星期天各看一次。',
      energy: '用一个星期，在日程里每件事旁边画个小加号或小减号，按做完一小时以后的感觉来画。找出最不花时间的那个加号，再找出没有人会想念的那个减号。',
      tryThis: '每周选两个晚上，定一个收工的时间。收工时都做同一件小事：合上电脑，开一扇窗，或者下楼走一圈。先试两个星期。',
      dates: '6 月 5 日到 7 月 11 日，适合把一个习惯换个做法；11 月 23 日，适合问一问它有没有留下来。9 月 16 日你生日，正好在中间，可以当作半程。把这三个日子和习惯写在同一页上。',
      ask: '如果“累了”本身就是足够的理由，你会先停下哪一件事？',
      refs: ['zw.rest', 'zw.hua.lu', 'bz.year', 'as.sixth', 'as.pass.3', 'as.pass.8'],
    },
    classics: [
      { key: 'q1', passage: 'bz.ding', refs: ['bz.year'],
        year: '这一年的天干是丁，两种火里较静的一种：丙像太阳，丁像灯烛。八字从 2027 年 2 月 4 日立春起算，一直管到这一年结束。',
        you: '你正要牵头一个项目，常见的开头是猛烧六个星期。灯的好处在别处：到了十一月它还亮着。哪一部分工作，可以用一个全年都守得住的速度来做？' },
      { key: 'q2', passage: 'bz.shiShen', refs: ['bz.year'],
        year: '流年天干丁，对你的日主乙来说是食神。从 2 月 4 日立春起都是如此，所以这一年的主题是“往外给”。',
        you: '书里把代价也说得很老实：教给别人的，先要自己花出去。你说过，去年花掉的是周末。那么在教同事做那第一个决定之前，先问一问这一小时从哪里来，把它从工作日里拿。' },
      { key: 'q3', passage: 'bz.turn', refs: ['bz.decade.after'],
        year: '你的大运今年更替。从 2027 年 5 月 16 日起换到己巳，天干是偏财，说的是机会与人情往来。这样的更替，十年一次。',
        you: '人很容易盼着换了大运，事情自己就顺了。这段话对这种盼望和害怕都泼了一点冷水。五月若有一扇门打开，就照平常看一个机会那样去看；五月若很重，那也只是一个很重的月份，不是往后十年的声音。' },
      { key: 'q4', passage: 'zw.tianjiMaj', refs: ['zw.year.stars'],
        year: '从 2 月 6 日起，流年命宫落在你的本命命宫，宫里的主星是天机，说的是谋划与应变。所以在紫微斗数里，这一年正走到这颗星。',
        you: '有一个变动你已经知道了，因为那正是别人请你去做的事。这句话只说会有变动，变什么、变多少，都还没定。到夏天，你希望一周里哪一件事不一样？哪一件最好原样不动？' },
      { key: 'q5', passage: 'zw.ji', refs: ['zw.hua.ji'],
        year: '今年巨门化忌，落在你的本命官禄宫，传统上联系到工作里容易卡住的话。从 2 月 6 日起，管这一个农历年。',
        you: '第一次牵头，七分正合适。答应你有把握的那个里程碑，再把还说不准的三分当面讲出来。说清楚的缺口，主管可以提前安排；一句“我来负责”，谁也没法安排。' },
      { key: 'q6', passage: 'as.count', refs: ['as.before'],
        year: '生日之前你 32 岁，数到第 9 宫，这是第二轮走到这里。1 月 1 日到 9 月 15 日，谈的是学习与远行；9 月 16 日再往前走一宫。',
        you: '这么简单的算法，当然不会知道你的项目。它能给你的，是一个换问题的日子。九月中旬之前问：我在这里学到什么？之后再问：我能拿出什么给人看？' },
      { key: 'q7', passage: 'as.venus', refs: ['as.before'],
        year: '9 月 15 日之前，第 9 宫在金牛座，所以年主星是金星。',
        you: '对一个正要把事情交给别人的人来说，“更温婉、更讨人喜欢”是个不坏的提醒。想一想上一次有人把一件事教会你：对方省掉了什么，又是怎样让你敢问第二遍的？' },
      { key: 'q8', passage: 'zw.limit', refs: ['zw.year'],
        year: '这句话不是专说 2027 年的。它和上面的歌诀出自同一部书，凡是用这部书来看的年份都适用，今年也在内。',
        you: '所以，这几页上写的，都只当作几条路里的一条。关于这一年，主管、伴侣和你自己的日程，知道许多命盘上没有的事。哪里说得不一样，就信他们。' },
    ],
    areas: [
      { id: 'career', headline: '从一个里程碑和一位信得过的副手开始', opportunity: '今年工作上的安排要重新排过，而排新表的人正好是你。所以在启动会上就把“哪类问题由谁来答”定下来，名正言顺。放到平常的一个星期二，就是支持请求先到副手那里，只有会改动日期或预算的才转给你。', constraint: '巨门在官禄宫化忌，提醒的是措辞。“我来负责”会被听成“都来找我”，那样头衔只会带来更多电话。把话拆成三句：哪些由你定，哪些由副手定，哪些还没有定。', action: '启动会上带一个真实的支持请求，请副手写下会怎么处理。9 月 16 日回头看一次，那天起问题从“学到什么”转到“拿得出什么”：上个月的请求里，有几件根本没到你手上？', example: '你和副手各写一份答案。两份一致，下一次就交给对方；不一致，就找出缺了哪条信息。', refs: ['zw.hua.ji', 'zw.natal.1', 'bz.meet.2', 'as.after'] },
      { id: 'finances', headline: '先谈条件，再接多出来的活', opportunity: '5 月 16 日起，大运转到偏财，传统上联系到机会与人情往来；天同在财帛宫化权，问的是由谁来定。所以机会很可能长得像一句请求：“这块你也顺便看一下？”这正是开口问条件的时候。', constraint: '薪酬会不会变，取决于你们谈成什么，与命盘无关。当人情接下的活，半年之后很难再定价。', action: '项目开始之前，问清楚由谁、凭什么、在什么时候评估你的贡献。之后每周只记两个数：花在协调上的时间，避免掉的返工。十月带着这两个数去谈。', example: '', refs: ['bz.year', 'zw.hua.quan', 'bz.decade.after'] },
      { id: 'relationships', headline: '许一个守得住的周末约定', opportunity: '你想要不看手机的相处时间，先从半天开始就够。守住四次的小约定，比改期两次的整个周末更能让人放心。', constraint: '命盘不能替伴侣说话。问问对方最在意什么，也给意料之外的答案留出余地：也许对方要的是周五晚上，根本不是周六。', action: '在月初就约好半天，不要等到那一周才说。临时有急事，就讲清要忙多久，挂电话之前当场一起选好补上的时间。', example: '', refs: ['zw.decade', 'zw.natal.3'] },
      { id: 'family', headline: '让家人朋友知道什么时候能找到你', opportunity: '流年地支与年柱相刑，年柱代表家族与来处。放到日常里，就是开会时接连弹出来的家里消息。约好怎样表示“急”，你就能放下手机，又不错过要紧的事。', constraint: '已经行得通的办法，不必改。为忙碌的春天定的规矩，常常一直留到秋天，所以给它写上一个截止的日子。', action: '说好打电话表示“现在就要”，日常消息等到固定的时间再聊。先试到入夏，再问一问家里：有没有谁觉得被晾着了？', example: '', refs: ['bz.meet.1', 'zw.natal.4'] },
      { id: 'learning', headline: '用十分钟录下一个常被问到的问题', opportunity: '生日之前小限在第 9 宫，问的是学习；天机在命宫化科，利于把方法讲清楚，署上自己的名字。同一个问题你答过许多遍，知道别人会在哪里卡住。', constraint: '你习惯用“这步很简单”带过的地方，多半正是最该讲清楚的地方。你自己这一行偏弱，一次教一样就好，也给自己留几个晚上去学点新的。', action: '这个月录下一个流程，请一位新人照着做，你不插手，只记下对方停在哪里。回头只重录那一分钟，留下第二版。', example: '', refs: ['as.before', 'zw.hua.ke', 'bz.year'] },
      { id: 'routines', headline: '给自己留一点没有目标的时间', opportunity: '太阴化禄落在福德宫，是安静的一种宽裕。空出来的下午可以就让它空着：散步、看书，或逛一家好奇已久的小店，不必再变成一个项目。', constraint: '有些安排只是把工作清单带回了家。到晚上就分得出来：一种让你有话想讲，另一种让你还有事没做完。', action: '每个月底，圈出两件愿意再来一次的事，划掉一件少了也不可惜的。下个月排日历时，先把愿意再来的放进去。', example: '', refs: ['zw.hua.lu'] },
    ],
    seasons: ['找到一件可以教的事', '试试你不在时团队怎么运转', '把经验变成别人用得上的东西', '带着结果去谈'],
    months: [
      month(1, ['zw.month.2026-12-09', 'bz.year.before'], '1 月 7 日之前，紫微的流月命宫还在官禄宫，八字也仍是丙午年。一月更像去年的尾声。', '写下最近三次加班各是因为什么。'),
      month(2, ['bz.year', 'zw.year'], '八字在 2 月 4 日换年，紫微在 2 月 6 日换年。中间两天，两种历法说法不同，谁也没有错。', '请教一位做过项目负责人的同事：最希望早点交出去的是哪件事。'),
      month(3, ['zw.month.2027-03-08'], '3 月 8 日起，流月命宫落在财帛宫。交接一件事，总是先花时间，后省时间。', '请一位新人只看你的笔记处理一个请求，并记下用了几个小时。'),
      month(4, ['bz.month.4'], '4 月 5 日进入甲辰月，月干为劫财，在八字里说的是分享与分担。两个团队都可能以为对方还有余力。', '请每个合作方列出能承担什么、不能承担什么。'),
      month(5, ['bz.decade.after', 'zw.month.2027-05-06'], '5 月 16 日，八字大运换到己巳；5 月 6 日起，紫微流月命宫落在夫妻宫。家里和工作会在同几个星期里需要你。', '先和同伴约好谁来顶班，再许下一个周六。'),
      month(6, ['as.pass.3', 'bz.month.6'], '6 月 5 日至 7 月 11 日，行运天王星与上升成刑；丙午月又带来伤官。两种传统问的是同一件事：哪个习惯已经不合用？', '挑一个别扭的流程，说清楚它慢在哪里，并提出一个替代办法。'),
      month(7, ['bz.month.7', 'bz.year'], '7 月 7 日起的丁未月，与流年同一干支，食神再次出现。半年的经验，够讲一堂短课。', '讲一次，再问听的人哪一点有用。'),
      month(8, ['as.pass.5', 'bz.month.8'], '8 月 16 日至 25 日，行运木星与天顶成刑；戊申月的月干是正财，说的是踏实经营。', '把实际工时和承诺的资源对一对，谈定下一阶段的范围。'),
      month(9, ['as.before', 'as.after', 'zw.month.2027-09-01'], '9 月 16 日生日，小限从第 9 宫走到第 10 宫。9 月 29 日之前，紫微流月命宫仍在福德宫：新角色带来什么，也要问它占去什么。', '拿出一个团队可以展示的成果，同时数一数守住了几个周末。'),
      month(10, ['bz.month.10'], '10 月 8 日进入庚戌月，月干为正官，八字里说的是怎样算做得好。', '带两个具体的结果去谈，并问主管怎么判断。'),
      month(11, ['as.pass.7', 'bz.month.11'], '11 月 10 日至 22 日，行运木星与本命太阳相合；11 月 7 日起的辛亥月，月干为七杀，说的是紧迫。', '急活来的时候，问一句：哪件原有的工作可以往后放。'),
      month(12, ['zw.month.2027-11-28'], '11 月 28 日至 12 月 27 日，紫微流月命宫落在仆役宫。想一想，是谁让你有过空闲的下午。', '为一件具体的事谢谢一个人，也写下明年想学什么。'),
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
