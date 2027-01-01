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

const month = (n: number, observation: string, action: string) => ({ month: n, observation, action, refs: [`bz.month.${n}`] });

export const SAMPLE_REPORT: Record<ReportLang, NewYearReport> = {
  en: {
    title: 'Teach what you know. Keep your weekends.',
    letter: [
      'Your manager has asked you to lead a project across several teams. You’d like to try. But you remember last year, when a single call on Saturday could mean postponing another date with your partner. Can you take on more responsibility and do things differently this time?',
      'This year, try teaching a colleague to make one decision you usually make alone. Pick a question that interrupted last weekend. Walk them through what you considered, how you decided and exactly when they should call you.',
      'Once they’ve handled it on their own, choose the next task together.',
    ],
    overlooked: 'Handing over a task gives you time back only if you have already agreed who gets that time.',
    systems: [
      { system: 'ziwei', text: 'Under the default rules, Ding-Wei begins on Lunar New Year. In this chart, the star Ju Men takes the Hua Ji transformation in the natal Career Palace. Tradition associates this pattern with careful wording at work. When you say “I’m responsible,” might someone hear “You can call me anytime”？', refs: ['zw.hua.ji', 'zw.year'] },
      { system: 'bazi', text: 'Your Day Master is Yi Wood. After the Start of Spring, the year’s stem is Ding Fire. Wood produces Fire, and both stems are yin. In the Ten Gods system, that relationship is called Eating God. Its link with creative expression suggests teaching what comes naturally to you. One symbol alone cannot tell you how the year will go.', refs: ['bz.day', 'bz.year'] },
      { system: 'astro', text: 'You turn 33 in September. Annual profections move from the ninth house to the tenth on your birthday. You might start with learning and teaching, then pull together examples of what others can now do. If the opportunity comes earlier, take it on its merits.', refs: ['as.before', 'as.after'] },
    ],
    areas: [
      { id: 'career', headline: 'Start with one milestone and a deputy you trust.', opportunity: 'A project lead can decide who answers which questions, and can agree it at the start.', constraint: 'If everything still comes to you, the title only adds calls.', action: 'At the kickoff, bring a real support request and let your deputy write down what they would do.', example: 'You and your deputy each write down an answer. If the two match, let them handle the next one. If they differ, find out what information was missing.', refs: ['zw.hua.ji', 'zw.natal.1'] },
      { id: 'finances', headline: 'Compare the new responsibilities with the rewards.', opportunity: 'Making the work visible in a portfolio is one way to express the Eating God theme.', constraint: 'Any change in pay depends on the agreement you reach, not on the chart.', action: 'Ask who will assess your contribution and when. Keep track of time spent coordinating and rework avoided.', refs: ['bz.year', 'zw.hua.quan'] },
      { id: 'relationships', headline: 'Make a weekend promise you can keep.', opportunity: 'You want time together without checking your phone, and half a day is enough to begin.', constraint: 'The chart cannot speak for your partner. Ask what matters most to them and leave room for a different answer.', action: 'Agree on half a day. If an emergency interrupts it, say how long you expect to be busy and choose a replacement time together.', refs: ['zw.decade', 'zw.natal.3'] },
      { id: 'family', headline: 'Let people know when they can reach you.', opportunity: 'A way to signal urgency lets you put the phone down without missing something important at home.', constraint: 'Keep any arrangement that already works.', action: 'Agree that a phone call means “now,” while everyday messages can wait for a regular catch-up.', refs: ['bz.meet.1', 'zw.natal.4'] },
      { id: 'learning', headline: 'Record a ten-minute answer to a familiar question.', opportunity: 'The months before your birthday suit learning and teaching.', constraint: 'The step you usually introduce with “This part is easy” may be the one that needs the clearest explanation.', action: 'Record one procedure and ask someone new to follow it.', refs: ['as.before', 'zw.hua.ke'] },
      { id: 'routines', headline: 'Leave a little time for yourself, with no goal in mind.', opportunity: 'A free afternoon can stay free: a walk, a book, a shop you’ve been curious about.', constraint: 'Some of what fills an afternoon only brings your work to-do list home.', action: 'At the end of the month, ask which activities you’d gladly repeat.', refs: ['zw.hua.lu'] },
    ],
    seasons: ['Find something you can teach', 'Test how the team works when you step away', 'Turn experience into something others can use', 'Bring results to the review'],
    months: [
      month(1, 'Trace the source of pressure.', 'Write down what prompted the last three requests to work overtime.'),
      month(2, 'Someone has done this before you.', 'Ask a former project lead which task they wish they had handed over first.'),
      month(3, 'Try a different method.', 'Let a newcomer handle one request using only your notes.'),
      month(4, 'Compare commitments.', 'Ask each partner to list what they can take on.'),
      month(5, 'Arrange backup with a peer.', 'Start by covering for each other for a short break.'),
      month(6, 'Pick a clumsy process.', 'Explain what slows you down and suggest an alternative.'),
      month(7, 'Six months of experience is enough for a short lesson.', 'Give the lesson and ask a listener what helped.'),
      month(8, 'Check actual hours against promised resources.', 'Agree on the scope of the next phase.'),
      month(9, 'An extra invitation has a cost.', 'Before accepting one, check your calendar and protect a full weekend.'),
      month(10, 'A review goes better with evidence.', 'Bring two concrete results and ask your manager how they judge success.'),
      month(11, 'Urgent work displaces something.', 'When an urgent request arrives, ask which existing task can move back.'),
      month(12, 'Pass on what you’ve learned.', 'Tell a colleague one thing and write down what you’d like to learn next.'),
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
      '等对方独自处理过一次，再一起选下一件。',
    ],
    overlooked: '交出去一件事，只有先说好这段时间归谁，时间才真的回得来。',
    systems: [
      { system: 'ziwei', text: '按默认规则，丁未年从农历新年开始。在这张命盘里，巨门在本命官禄宫化忌。传统上把它与工作中的措辞联系在一起。你说“我来负责”的时候，别人听到的会不会是“随时可以找我”？', refs: ['zw.hua.ji', 'zw.year'] },
      { system: 'bazi', text: '你的日主是乙木。立春之后，流年天干是丁火。木生火，两者同属阴，十神里把这种关系叫食神。它与表达、创作的联想，提示你可以把做得顺手的事教给别人。单凭一个符号，说不出这一年会怎样。', refs: ['bz.day', 'bz.year'] },
      { system: 'astro', text: '你九月满 33 岁。小限在生日当天从第九宫走到第十宫。可以先学、先教，之后再把别人已经能做的事整理成例子。机会若来得更早，就按机会本身来判断。', refs: ['as.before', 'as.after'] },
    ],
    areas: [
      { id: 'career', headline: '从一个里程碑和一位信得过的副手开始', opportunity: '牵头的人可以在一开始就约定，哪些问题由谁来答。', constraint: '如果什么都还是找你，头衔只会带来更多电话。', action: '启动会上带一个真实的支持请求，请副手写下会怎么处理。', example: '你和副手各写一份答案。两份一致，下一次就交给对方；不一致，就找出缺了哪条信息。', refs: ['zw.hua.ji', 'zw.natal.1'] },
      { id: 'finances', headline: '把新增的责任和回报放在一起看', opportunity: '把做过的事整理成作品集，是表达食神这个主题的一种方式。', constraint: '薪酬会不会变，取决于你们谈成什么，与命盘无关。', action: '问清楚由谁、在什么时候评估你的贡献，并记下花在协调上的时间和避免的返工。', refs: ['bz.year', 'zw.hua.quan'] },
      { id: 'relationships', headline: '许一个守得住的周末约定', opportunity: '你想要不看手机的相处时间，先从半天开始就够。', constraint: '命盘不能替伴侣说话。问问对方最在意什么，也给不同的答案留出余地。', action: '约定半天。临时有急事，就说清要忙多久，并当场一起选好补上的时间。', refs: ['zw.decade', 'zw.natal.3'] },
      { id: 'family', headline: '让家人朋友知道什么时候能找到你', opportunity: '约好怎样表示“急”，你就能放下手机，又不错过家里要紧的事。', constraint: '已经行得通的办法，不必改。', action: '说好打电话表示“现在就要”，日常消息可以等到固定的时间再聊。', refs: ['bz.meet.1', 'zw.natal.4'] },
      { id: 'learning', headline: '用十分钟录下一个常被问到的问题', opportunity: '生日之前的几个月，适合学，也适合教。', constraint: '你习惯用“这步很简单”带过的地方，也许正是最需要讲清楚的地方。', action: '录下一个流程，请一位新人照着做一遍。', refs: ['as.before', 'zw.hua.ke'] },
      { id: 'routines', headline: '给自己留一点没有目标的时间', opportunity: '空出来的下午可以就让它空着：散步、看书，或逛一家好奇已久的小店。', constraint: '有些安排只是把工作清单带回了家。', action: '月底问问自己，哪几件事愿意再来一次。', refs: ['zw.hua.lu'] },
    ],
    seasons: ['找到一件可以教的事', '试试你不在时团队怎么运转', '把经验变成别人用得上的东西', '带着结果去谈'],
    months: [
      month(1, '看看压力从哪里来。', '写下最近三次加班各是因为什么。'),
      month(2, '有人走过这条路。', '请教一位做过项目负责人的同事：最希望早点交出去的是哪件事。'),
      month(3, '换一种方法。', '请一位新人只看你的笔记，处理一个请求。'),
      month(4, '对一对各自的承诺。', '请每个合作方列出自己能承担什么。'),
      month(5, '和同伴互相照应。', '先从替对方顶一次短假开始。'),
      month(6, '挑一个别扭的流程。', '说清楚它慢在哪里，并提出一个替代办法。'),
      month(7, '半年的经验，够讲一堂短课。', '讲一次，再问听的人哪一点有用。'),
      month(8, '把实际工时和承诺的资源对一对。', '谈定下一阶段的范围。'),
      month(9, '多答应一件事，就有代价。', '答应之前先看日历，留出一个完整的周末。'),
      month(10, '有依据，谈起来更顺。', '带两个具体的结果去谈，并问主管怎样算做得好。'),
      month(11, '急事总会挤掉别的事。', '急活来的时候，问一句：哪件原有的工作可以往后放。'),
      month(12, '把学到的传下去。', '告诉同事一个心得，也写下明年想学什么。'),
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
    words: '第一阶段我想来牵头，进度和验收由我负责。日常问题能不能先由值班同事处理，影响交付或改变范围的再找我？我们先试两周，看看漏了什么，再决定要不要长期这样安排。',
    check: '两周后看三件事：有没有延期？副手独自处理了几个急问题？你们约好的半天守住了吗？如果交付没问题，你的时间却还是满的，下一个话题就谈轮值。',
  },
};
