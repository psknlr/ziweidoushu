/**
 * A sample of a group's reading. Everyone in it is invented: their names, their birth details and how they live. The facts
 * are the engine's own, and a test holds both texts to the same checks as a real one.
 */
import { ZiweiEngine, groupFacts, type GroupFacts, type GroupPerson, type GroupReport, type MemberKey, type ReportLang } from '@ziwei/core';

export const SAMPLE_GROUP: GroupPerson[] = [
  { input: { year: 1988, month: 3, day: 12, hour: 14, minute: 20, gender: 'female', city: '杭州' }, time: 'exact', health: true },
  { input: { year: 1986, month: 11, day: 27, hour: 9, minute: 10, gender: 'male', city: '成都' }, time: 'exact' },
  { input: { year: 1958, month: 6, day: 8, hour: 12, gender: 'female', city: '杭州' }, time: 'unknown' },
];
export const SAMPLE_NAMES: Record<ReportLang, Partial<Record<MemberKey, string>>> = { en: { A: 'Anning', B: 'Bo', C: 'Grandma Qin' }, zh: { A: '安宁', B: '阿博', C: '秦奶奶' } };
export const SAMPLE_GROUP_CONTEXT: Record<ReportLang, string> = {
  en: '{A} and {B} share a flat and a budget. {C} is the mother of {A} and comes to stay in spring. Everything gets decided at the last minute.',
  zh: '{A}和{B}住在一起，开销也在一起。{C}是{A}的妈妈，春天会来住一阵。家里的事总是到最后一刻才定。',
};

let facts: GroupFacts | undefined;
export const sampleGroupFacts = (): GroupFacts => (facts ??= groupFacts(new ZiweiEngine('wenmo-zhongzhou'), 'family', SAMPLE_GROUP, 2027));

export const SAMPLE_GROUP_REPORT: Record<ReportLang, GroupReport> = {
  en: {
    title: 'Say who carries what before the year gets busy',
    letter: [
      'This year the three of you meet one question from three sides: who carries what, and who knows about it. You told us that things get decided at the last minute. That seldom means that nobody cares. More often each of you assumes that another has it in hand.',
      'There are two likely reasons, and they ask for different cures. Perhaps the jobs are clear and the time is not: then a shared calendar is enough. Perhaps the time is clear and nobody has said who decides: then no calendar will help, and one sentence will. To find out which it is, take the last thing that went wrong and ask each person, separately, who they thought was in charge of it. Three different names point to the second reason.',
      'Start with something that can be undone. Choose one weekly job, give it to one person for four weeks with the right to do it their own way, and sit down on the fifth Sunday for half an hour. Look at one thing only: how often somebody had to remind somebody else. If it was less than before, hand over the next job. If it was not, take it back, and nothing is lost.',
    ],
    people: [
      {
        key: 'A', refs: ['A:zw.hua.ji', 'A:zw.hua.ke', 'A:bz.year', 'A:bz.decade', 'A:as.before', 'A:as.after'],
        text: '{A} is asked this year to say things a little earlier than feels necessary. In Zi Wei Dou Shu, Ju Men takes Hua Ji in the natal Siblings Palace, which tradition links with snags in what is said between equals. Tian Ji takes Hua Ke in the natal Friends Palace, and that points the other way: useful advice is near, for the asking. BaZi calls the stem of the year Rob Wealth and asks what a fair division looks like. Western astrology gives the change of subject a date: until March 11 the annual profection stands in house 3, with talking and short trips, and from March 12 it stands in house 4, with home and roots. What {A} brings to the others is steady work; the ten-year cycle rests on Direct Wealth, which asks whether the hours match what was promised. What {A} needs the others to notice is when those hours have quietly grown.',
        ask: 'Which of the things you carry would you hand over first, if you knew it would be done well enough?',
        health: 'On rest and pace, which {A} chose to share: BaZi’s ten-year cycle under Direct Wealth asks whether the hours match what was promised, and hours promised to oneself count too. Pluto stands opposite the Ascendant at both ends of the year and asks what no longer needs to be kept. A small way to begin is one evening a week with a fixed time to stop. The others can help by not asking for one more thing after it.',
      },
      {
        key: 'B', refs: ['B:zw.hua.lu', 'B:zw.hua.quan', 'B:zw.hua.ji', 'B:bz.year', 'B:bz.decade', 'B:as.before', 'B:as.after'],
        text: '{B} has an opening this year in all three readings, and a reason to use it without hurry. Tai Yin takes Hua Lu in the natal Life Palace, and tradition asks which care is already here to be used. Tian Tong takes Hua Quan in the natal Partner Palace, so the question of who decides sits between two people rather than in a job description. Ju Men takes Hua Ji in the natal Inner Life Palace: a small worry takes up less room once it has been said at breakfast. In BaZi the stem of the year is Eating God to an Yi Day Master, the theme of explaining what one already does well, and the ten-year cycle adds Indirect Resource, looking at things from a different side. In Western astrology house 5, with making things and play, stays in view until November 26; from November 27 it is house 6, with daily work and routines. What {B} brings to the others is a lighter way into a chore. What {B} needs from them is a plain answer: yes, no, or not before Friday.',
        ask: 'What would you like to show one of us this year, and how much time would it take?',
      },
      {
        key: 'C', refs: ['C:bz.year', 'C:bz.decade', 'C:bz.meet.1', 'C:bz.meet.2', 'C:as.pass.2'],
        text: 'No birth time is known for {C}, so Zi Wei Dou Shu, the hour pillar and the houses are left out here, and nothing has been guessed in their place. Two traditions still have something to say. BaZi finds a Bing Day Master, as it does for {A}, and so gives the year the same name: Rob Wealth, the question of fair shares. It finds a rub between the year and the year pillar Wu-Xu, which tradition ties to family and where one comes from, and a joining with the month pillar Wu-Wu, which it ties to work and the order of the days. Put side by side, an old arrangement may want another look, while the daily order is a good place for doing something together. Western astrology has Jupiter at an easy angle to the natal Sun from March 28 to April 28 and asks where a little more space would help. What {C} brings to the others is a sense of how long things really take. What {C} needs is to be asked first, and told second, when a plan includes {C}.',
        ask: 'Which part of the week should stay exactly as it is?',
      },
    ],
    pairs: [
      {
        id: 'A-B',
        text: 'Between {A} and {B}, BaZi finds a joining: the day pillars Bing-Yin and Yi-Hai combine, and tradition asks what suits the two of you to do side by side. It also names what each brings up for the other. {B} is Direct Resource to {A}: asking, and talking to someone who has been there. {A} is Hurting Officer to {B}: which habit is due for a change. The second is easily heard as criticism, so it helps to agree on when it is welcome. Western astrology finds an easy angle between {A}’s Ascendant and {B}’s Sun and a harder one between {A}’s Sun and {B}’s Ascendant, so beginning together comes more easily than taking turns. Zi Wei Dou Shu points to one place on each side where something needs saying more clearly: Tian Ji takes Hua Ji in {B}’s Inner Life Palace, and Lian Zhen takes Hua Ji in {A}’s Partner Palace. The pace is not the same in all three: two see an opening to use, while BaZi puts the weight on doing it together. Read as an order of steps, that is no contradiction: open the subject first, then do it side by side.',
        tryThis: 'Cook one meal together this week, and agree beforehand who decides and who helps. Next week, change over.',
      },
      {
        id: 'A-C',
        text: '{A} and {C} have the same Day Master, Bing Fire, so in BaZi’s terms each is a friend to the other: peers, side by side, whatever their ages. Two people who go about things in the same way can also overlook the same thing. Western astrology finds both sides of it. {A}’s Venus stands close to {C}’s Venus, which suggests something the two could begin together, and {A}’s Moon is at a hard angle to {C}’s Mars, which asks how to take turns. Zi Wei Dou Shu can be read on {A}’s side only. There, by {C}’s birth year, Tan Lang takes Hua Lu in the Partner Palace, something {C} can make easier, and Tian Ji takes Hua Ji in the Friends Palace, something to say more clearly. So the traditions differ in pace for these two. A fair way to use that is to keep the pleasant plan and the difficult sentence on separate days.',
        tryThis: 'Choose one recipe or one old photograph. {C} tells the story of it, and {A} writes it down.',
      },
      {
        id: 'B-C',
        text: 'BaZi calls {B} Direct Resource to {C}, someone to ask, and {C} Hurting Officer to {B}, someone who brings up which habit is due for a change. Western astrology sets {B}’s Moon opposite {C}’s Mars: two ways of doing things face each other, and taking turns works better than doing everything at once. Zi Wei Dou Shu, read on {B}’s side only, puts Tan Lang with Hua Lu in the Parents Palace and asks what {C} can make easier for {B} there. It puts Tian Ji with Hua Ji in the Inner Life Palace and asks what the two need to say more clearly. Here too there is an opening and a request for care at the same time, and BaZi adds that something may need rearranging. Use the opening for small, practical things, and keep the larger subjects for a moment that both have chosen.',
        tryThis: 'Ask {C} to show {B} one thing done the old way, and {B} to show {C} one done the new way, ten minutes each.',
      },
    ],
    together: {
      opening: 'Each of you was read by three traditions, and the three were then laid side by side. Zi Wei Dou Shu asks in which part of life a subject comes up. BaZi asks what kind of effort the year calls for. Western astrology asks when. Where they agree for one of you, the same birth has been read three times, so agreement does not make anything more likely. What a group can use is something else: a picture of who is asked to move ahead this year and who to hold steady, so that you can divide things with that in mind.',
      threads: [
        { id: 'career', text: '{A} is asked to move things along: Tian Ji takes Hua Ke and says that good advice is near, and at the turn of the year Jupiter stood at an easy angle to the Midheaven. For {B} and {C} the traditions differ, one voice asking for more and another for the order of the days. Work here also means work that nobody pays for, and what {C} does in spring belongs on the list. Since {A} has both voices on the same side, it is fair to let the plan for the house follow {A}’s busy weeks.', plan: 'At the start of each month {A} names the two busiest weeks. {B} takes the evening meals in those weeks, and {C} says which of them suits a visit.' },
        { id: 'finances', text: '{A} and {C} are both asked to hold steady. The same Rob Wealth stands in both charts for the year, and it asks what a fair division looks like. For {B} none of the three has anything particular to say about money, which is no bad sign. Two people who are asked the same question can ask it together, and the third is free to listen for what was left out.', plan: 'Put what is shared and what is not on one sheet of paper. {A} writes it, {C} adds what was agreed in earlier years, and {B} reads it back aloud.' },
        { id: 'relationships', text: '{B} and {C} are asked to move things along. For {B} it is Tian Tong with Hua Quan in the Partner Palace, which asks who decides; for {C} it is Jupiter at an easy angle to the natal Venus from August 31 to September 3. {A} has no line here. It would be a pity to read that as being left out: the two who have an opening are also the two who can do the inviting.', plan: '{B} and {C} each suggest one afternoon for the three of you, and {A} chooses between them.' },
        { id: 'family', text: '{C} is asked to hold steady, and for {A} the traditions differ. Tian Ji with Hua Ke says that advice is near, Rob Wealth asks for fair shares, and from March 12 house 4 brings home into view. So the one with the most to rearrange and the one who is asked to keep things as they are live under one roof this spring. That is easier when it is said aloud, and when only one thing changes at a time.', plan: 'Change one arrangement at a time. {A} says which, {C} says what has to stay, and {B} keeps the date on which you look at it again.' },
        { id: 'learning', text: '{B} and {C} are asked to move ahead. For {A} the traditions differ: the year repeats a branch of the hour pillar Yi-Wei and asks what may need rearranging, while the annual profection opens the year in house 3, with talking and learning close by. Learning is the gentlest subject in which to be unequal. One knows and another asks, and next month it is the other way round.', plan: 'Once a month one of you teaches the other two something for twenty minutes. {B} begins, {C} follows, and {A} goes third.' },
        { id: 'routines', text: '{C} is asked to hold steady, and for {A} and {B} the traditions differ. A household with three rhythms needs one point that does not move, and everything else can turn around it. The point need not be the same all year: from November 27, when {B}’s annual profection reaches house 6, daily routines become a subject of their own.', plan: 'While {C} is staying, {C}’s breakfast hour is the fixed point. {A} and {B} take turns with everything that has to happen before nine.' },
      ],
      dates: 'BaZi begins the Ding-Wei year on February 4, at the Start of Spring, for all three of you. Zi Wei Dou Shu begins it on February 6, at Lunar New Year, and is read here for {A} and {B}. Neither date is a mistake: one follows the sun, the other the moon as well. On {A}’s birthday, March 12, and on {B}’s, November 27, the annual profection moves on by one house. Three of these days are worth half an hour together: February 6 to share out the year, March 12 to look at home with fresh eyes, and November 27 to say what you would like to keep.',
    },
    classics: [
      { key: 'all', passage: 'bz.dingwei', refs: ['A:bz.year'],
        year: 'From February 4, 2027, at the Start of Spring, it is the Ding-Wei year for everyone. This is the one passage here that depends on nobody’s birth.',
        you: 'Rain falls on the whole field and nobody in particular owns it. A shared budget, a shared kitchen and a shared Sunday are like that: everything else leans on them, and so they are easily taken for granted. Which of them has had no thanks for a while?' },
      { key: 'A', passage: 'bz.jieCai', refs: ['A:bz.year', 'C:bz.year'], who: ['A', 'C'],
        year: '{A} and {C} have the same Day Master, Bing, so from February 4 the year’s stem is Rob Wealth to both: the theme of sharing and splitting.',
        you: 'The old author expects a quarrel and admires the two brothers who gave way. You needn’t do either. {A} keeps a budget with {B}, and {C} comes to stay in spring. Say before the visit what each of you will pay for, and then let small things go uncounted.' },
      { key: 'B', passage: 'bz.shiShen', refs: ['B:bz.year'], who: ['B'],
        year: 'To {B}’s Yi Day Master the same year is the Eating God, from February 4: giving something out, by explaining or by making.',
        you: 'It is welcome, says the book, because something useful comes of it. {B} might choose one thing that always gets decided at the last minute, and show the others how to do it a week early. Once is enough to begin with.' },
      { key: 'A-B', passage: 'bz.liuHe', refs: ['A-B:bz.days'], who: ['A', 'B'],
        year: 'This one rests on two birthdays and holds in any year: the day pillars Bing-Yin and Yi-Hai combine.',
        you: 'Coming together of themselves is pleasant, and it has one drawback: nobody notices that nothing was agreed. {A} and {B} could pick one evening this month and plan something that would have happened anyway, only to see who had been carrying it.' },
      { key: 'A-C', passage: 'as.hard', refs: ['A-C:as.1'], who: ['A', 'C'],
        year: 'This too holds in any year: {A}’s Moon stands square to {C}’s Mars.',
        you: 'Different kinds of sign, says Ptolemy, and the rest is later opinion. {A} may want to settle how everyone feels about a thing before {C} gets up to do it. In spring, when you share a flat, agree that one of you begins and the other has the last word.' },
      { key: 'B-C', passage: 'as.hard', refs: ['B-C:as.1'], who: ['B', 'C'],
        year: 'The same angle, a wider one: {B}’s Moon stands opposite {C}’s Mars, whatever the year.',
        you: 'Opposite seats at a table also see more of the room. Where {B} would wait and {C} would start, try it each way once, on two different mornings, and keep the way that left more time for breakfast.' },
      { key: 'end', passage: 'all.method', refs: ['A:bz.year'],
        year: 'Each of you was read for the Ding-Wei year by more than one tradition, and they did not always say the same.',
        you: 'That is how it should be used: as several ways of asking. If a passage here fits one of you and annoys another, let it go, and keep the question that you would have asked anyway.' },
    ],
    quarters: [
      { theme: 'Share it out', text: 'The year turns twice this quarter, on February 4 in BaZi and on February 6 in Zi Wei Dou Shu. Until March 11 {A}’s annual profection stands in house 3, with talking and short trips. These weeks suit the conversation itself, and the rebuilding can wait.', plan: 'On the first free evening after February 6, each of you names one job to keep and one to hand over.', refs: ['A:bz.year', 'A:zw.year', 'B:zw.year', 'A:as.before'] },
      { theme: 'Make room at home', text: 'Since March 12 {A}’s annual profection has stood in house 4, with home and roots. Jupiter keeps an easy angle to {C}’s Sun until April 28 and asks where more space would help. From April 16 to May 22 Uranus stands opposite {B}’s Sun and asks which routine could be done another way. Three people look at the same rooms, each with a question of their own.', plan: 'Choose one corner of the house and change it for two weeks only. Then vote.', refs: ['A:as.after', 'C:as.pass.2', 'B:as.pass.5'] },
      { theme: 'Go at the slower pace', text: 'From June 27 to September 22 Saturn stands on {A}’s Midheaven and asks what needs longer than you had planned. In the same weeks the other two have shorter and lighter dates: Jupiter stands at an angle to {B}’s Sun from August 12 to August 20, and to {C}’s Venus from August 31 to September 3. So the summer has one slow thread and two quick ones. Let the quick ones wait for the slow one now and then, and let the slow one speak up early.', plan: 'Keep one whole weekend in August free of plans, and decide on the Friday what to do with it.', refs: ['A:as.pass.5', 'B:as.pass.6', 'C:as.pass.5'] },
      { theme: 'Say what you would keep', text: 'From November 5 to November 16 Jupiter stands opposite {A}’s Sun and asks where a little more space would help. On November 27 {B}’s annual profection moves from house 5 to house 6, from making things to daily work and routines. The end of the year is a good time to turn something that was tried into something that stays.', plan: 'On {B}’s birthday, each of you names one arrangement from this year that should go on.', refs: ['A:as.pass.8', 'B:as.before', 'B:as.after'] },
    ],
    agreements: [
      { title: 'Whoever has the job decides how', detail: 'The others may ask about it. They don’t do it again after you.' },
      { title: 'Nobody gives away another person’s time', detail: 'A plan that includes someone waits for that person’s own yes, by message if need be.' },
      { title: '“Not now” comes with a day', detail: 'Anyone may put a subject off once, and names the day on which it will be picked up again.' },
    ],
    talk: [
      'Which job in this house is done by someone who was never asked whether they wanted it?',
      'What did we decide at the last minute last year, and would a week’s notice have changed the decision?',
      'What should still be the same when we sit here next New Year?',
    ],
    overlooked: 'Each of you may be waiting for the right moment to say something small. A small thing said on an ordinary Tuesday costs less than the same thing saved up for New Year.',
  },
  zh: {
    title: '趁年头清闲，把谁担什么说明白',
    letter: [
      '这一年，你们三个人会从三个方向碰到同一个问题：谁在担着什么，别人知不知道。你们说，家里的事总是到最后一刻才定。这多半不是没人在意，而是每个人都以为别人已经在管了。',
      '原因大概有两种，办法也不一样。也许分工清楚，只是时间没对上，那么一份共用的日历就够了。也许时间都知道，却没人说过谁来拿主意，那么再好的日历也没用，要的是一句话。想分清是哪一种，就挑最近一件没办好的事，分头问每个人：你当时以为是谁在管？如果问出三个不同的名字，就是第二种。',
      '先从一件可以反悔的事试起。挑一件每周都要做的家务，交给一个人四个星期，怎么做由他自己定。第五个星期天，大家坐下来谈半小时，只看一件事：这个月里，谁提醒谁的次数有没有变少。少了，就再交出下一件；没有少，就收回来，什么也没耽误。',
    ],
    people: [
      {
        key: 'A', refs: ['A:zw.hua.ji', 'A:zw.hua.ke', 'A:bz.year', 'A:bz.decade', 'A:as.before', 'A:as.after'],
        text: '今年给{A}的提醒是：话可以比自己觉得必要的时候再早一点说。紫微斗数里，巨门化忌落在本命兄弟宫，传统上联系到平辈之间容易卡住的话。天机化科落在本命仆役宫，说的却是另一面：肯开口问，身边就有人能给出有用的意见。八字把流年天干叫作劫财，问的是怎样分才算公平。西方占星给出了换题目的日子：3 月 11 日之前，小限在第 3 宫，谈的是沟通；3 月 12 日起走到第 4 宫，谈的是家庭与根基。{A}带给这个家的是踏实，大运天干是正财，问的是时间与付出对不对得上。{A}需要你们留意的，是那些不知不觉多出来的时间。',
        ask: '你手上的事，如果知道别人也能做得过去，你最想先交出哪一件？',
        health: '休息与节奏，是{A}愿意给大家看的一段。八字的大运天干是正财，问的是时间与付出对不对得上，答应给自己的时间也算在里面。年头和年尾，行运冥王星与上升相对，问的是什么可以不必再留着。可以先从每周一个晚上按点收工开始；别人能帮的，是过了那个点就不再添一件事。',
      },
      {
        key: 'B', refs: ['B:zw.hua.lu', 'B:zw.hua.quan', 'B:zw.hua.ji', 'B:bz.year', 'B:bz.decade', 'B:as.before', 'B:as.after'],
        text: '三家都替{B}看到一处可以用的空间，也都不催。太阴化禄落在本命命宫，传统上问的是：哪些照应其实已经在这里了。天同化权落在本命夫妻宫，所以“谁来拿主意”是两个人之间的事，不是一张分工表能写完的。巨门化忌落在本命福德宫，心里的小疙瘩，早饭时说出来，就不那么占地方了。八字里，流年天干对日主乙为食神，说的是把会的东西讲给别人；大运天干是偏印，说的是换个角度再看。西方占星里，11 月 26 日之前小限在第 5 宫，谈的是创造；11 月 27 日起到第 6 宫，谈的是日常工作与作息。{B}带给大家的，是把一件家务变得不那么像家务。{B}需要的是一句痛快话：行，不行，或者星期五以后再说。',
        ask: '今年你最想教我们当中哪一个什么？大概要花多少时间？',
      },
      {
        key: 'C', refs: ['C:bz.year', 'C:bz.decade', 'C:bz.meet.1', 'C:bz.meet.2', 'C:as.pass.2'],
        text: '{C}的出生时间不知道，所以紫微斗数、时柱和宫位都略去了，也没有拿猜测来补。余下两家仍然有话说。八字的日主和{A}一样是丙火，所以流年的名字也一样：劫财，问的是怎样分才公平。流年与年柱戊戌相刑，传统上联系到家族与来处；与月柱戊午六合，传统上联系到工作与日常秩序。放在一起看：有个老安排也许该重新想一想，而每天的生活秩序，正适合一起来做点什么。西方占星里，3 月 28 日到 4 月 28 日，行运木星与本命太阳的角度很顺，问的是哪里可以放宽一点。{C}带给大家的，是知道一件事到底要花多长时间。{C}需要的是：凡是算上{C}的计划，先问一声，再通知。',
        ask: '一个星期里，哪一段最好原样不动？',
      },
    ],
    pairs: [
      {
        id: 'A-B',
        text: '{A}和{B}之间，八字看到的是“合”：日柱丙寅与乙亥，地支六合，传统上问的是哪些事适合两个人一起做。八字还说出两个人各给对方带来什么题目。{B}对{A}为正印，是请教，是向走过的人问一问。{A}对{B}为伤官，是哪个做法该换一换。后一种很容易听成挑剔，所以最好先说好，什么时候说这种话对方愿意听。西方占星看到一顺一逆：{A}的上升与{B}的太阳合得上，{A}的太阳与{B}的上升对着来，所以一起开个头容易，轮流做反而要多商量。紫微斗数在两边各指出一处要说清楚的地方：天机化忌落在{B}的福德宫，廉贞化忌落在{A}的夫妻宫。三家步调并不一样，两家说可以顺势往前，八字说重在一起做。把它看成先后，就不矛盾了：先把话头打开，再并肩去做。',
        tryThis: '这个星期一起做一顿饭，动手之前先说好谁拿主意、谁打下手。下个星期换过来。',
      },
      {
        id: 'A-C',
        text: '{A}和{C}的日主都是丙火，在八字里互为比肩，不论年纪，都是站在同一处的人。做事路数相近，也就可能漏掉同一件事。西方占星两面都看到了：{A}的金星与{C}的金星离得很近，适合一起开个头；{A}的月亮与{C}的火星对着来，问的是怎样轮流。紫微斗数只能从{A}这一边看：按{C}的生年，贪狼化禄落在夫妻宫，是{C}能给的方便；天机化忌落在仆役宫，是要说得更清楚的话。所以这两个人之间，几家的步调并不相同。用得上的办法是：高兴的安排和难开口的话，别放在同一天。',
        tryThis: '挑一道家常菜，或者一张老照片，{C}来讲，{A}来记。',
      },
      {
        id: 'B-C',
        text: '八字里，{B}对{C}为正印，是可以请教的人；{C}对{B}为伤官，会让人想到哪个做法该换一换。西方占星里，{B}的月亮与{C}的火星对着来，两种做法面对面，轮流比一起上更省力。紫微斗数只能从{B}这一边看：贪狼化禄落在父母宫，问的是{C}在这方面能给{B}什么方便；天机化忌落在福德宫，问的是哪些话两个人要说得更清楚。这里同样是一处空间和一处提醒并排放着，八字还添了一句：有些事也许要重新安排。小而实在的事，就趁着顺手去做；大一点的话题，留到两个人都选好的时候再谈。',
        tryThis: '请{C}教{B}一样老办法，再请{B}教{C}一样新办法，各十分钟。',
      },
    ],
    together: {
      opening: '你们每个人都先由三种传统各看一遍，再把三份并排放在一起。紫微斗数问的是题目落在生活的哪一处，八字问的是这一年要用哪一种力气，西方占星问的是什么时候。如果三家对某个人说法一致，那是同一个出生时刻被读了三遍，并不表示更可能发生。一群人真正用得上的是另一件事：今年谁往前走，谁稳一稳，看清楚了，就好分工。',
      threads: [
        { id: 'career', text: '{A}是往前走的：天机化科，说的是身边有可以请教的人；年初行运木星与天顶的角度也很顺。{B}和{C}这里，几家说法不同，一家说可以多做一点，一家说先顾好每天的秩序。这里说的工作，也包括没有工资的那些，{C}春天做的事，一样要写进单子里。既然{A}这边两家说到了一处，家里的安排就先随着{A}忙的那几周来排。', plan: '每个月初，{A}说出最忙的两个星期；那两周的晚饭归{B}；{C}说哪一周来住方便。' },
        { id: 'finances', text: '{A}和{C}都是稳一稳。两张命盘里，流年都是劫财，问的是怎样分才公平。{B}这边，三家今年对钱都没有特别的说法，这不是坏兆头。两个人被问到同一个问题，正好一起回答；第三个人正好在旁边听，看漏了什么。', plan: '拿一张纸，写清楚哪些是共用的、哪些不是。{A}来写，{C}补上往年说好的事，{B}从头念一遍。' },
        { id: 'relationships', text: '{B}和{C}是往前走的。{B}是天同化权落在夫妻宫，问的是谁来拿主意；{C}是 8 月 31 日到 9 月 3 日，行运木星与本命金星的角度很顺。{A}在这里没有单独的一条。别把它看成被落下了：手边有空间的那两个人，正好可以来张罗。', plan: '{B}和{C}各提一个三个人一起过的下午，由{A}来选。' },
        { id: 'family', text: '{C}是稳一稳，{A}这里几家说法不同：天机化科说有人可以请教，劫财问怎样分才公平，3 月 12 日起小限在第 4 宫，家又成了正题。也就是说，要重新安排最多的人，和这一年适合保持原样的人，春天正好住在一个屋檐下。把这一点说破，一次只改一样，就好办得多。', plan: '一次只改一个安排：{A}说改哪一个，{C}说什么不能动，{B}记住哪一天再回头看。' },
        { id: 'learning', text: '{B}和{C}是往前走的。{A}这里几家说法不同：流年与时柱乙未地支相同，问的是哪里需要重新安排；年初小限在第 3 宫，又正好是沟通。学东西这件事，最不怕谁高谁低，这个月你会我问，下个月就换过来。', plan: '每个月由一个人教另外两个人一样东西，二十分钟。{B}先来，{C}第二，{A}第三。' },
        { id: 'routines', text: '{C}是稳一稳，{A}和{B}这里几家说法不同。一个家里有三种作息，就需要一个不动的点，别的都围着它转。这个点不必全年不变：11 月 27 日起，{B}的小限走到第 6 宫，日常作息又会成为一个单独的题目。', plan: '{C}来住的时候，就以{C}吃早饭的时间为准；早上九点以前的事，{A}和{B}轮流。' },
      ],
      dates: '八字在 2 月 4 日立春换年，对你们三个人都一样；紫微斗数在 2 月 6 日正月初一换年，这里只看{A}和{B}。两个日子都没有错，一个按太阳算，一个连月亮也算进去。{A}3 月 12 日生日、{B}11 月 27 日生日，小限各往前走一宫。这里面有三天值得一起坐半个小时：2 月 6 日，把一年的事分一分；3 月 12 日，重新看一看这个家；11 月 27 日，说一说想留下什么。',
    },
    classics: [
      { key: 'all', passage: 'bz.dingwei', refs: ['A:bz.year'],
        year: '从 2027 年 2 月 4 日立春起，对每个人来说都是丁未年。这里只有这一段，不取决于谁的生日。',
        you: '雨落在整片地上，不归哪一个人。一起的开销、一起的厨房、一起的星期天，也是这样：别的事都靠着它们，所以也最容易被当成理所当然。哪一样已经很久没人道过谢了？' },
      { key: 'A', passage: 'bz.jieCai', refs: ['A:bz.year', 'C:bz.year'], who: ['A', 'C'],
        year: '{A}和{C}的日主都是丙，所以从 2 月 4 日起，流年天干对两个人都是劫财，说的是分享与分担。',
        you: '古人料定会相争，又佩服那对互相推让的兄弟。你们不必走到哪一头。{A}和{B}的开销在一起，{C}春天要来住。来之前先说好各自付哪几样，说好之后，小钱就不必再数。' },
      { key: 'B', passage: 'bz.shiShen', refs: ['B:bz.year'], who: ['B'],
        year: '同一年，对{B}的日主乙来说是食神，从 2 月 4 日算起：把东西讲出来，或者做出来。',
        you: '书里说它讨人喜欢，是因为能生出有用的东西。{B}不妨挑一件总是拖到最后一刻才定的事，教大家怎样提前一个星期办。开头教一次就够。' },
      { key: 'A-B', passage: 'bz.liuHe', refs: ['A-B:bz.days'], who: ['A', 'B'],
        year: '这一条依据的是两个人的生日，哪一年都一样：日柱丙寅与乙亥，地支六合。',
        you: '自己就能合到一处，是好事，也有一个缺点：没人发现其实什么都没说定。{A}和{B}可以在这个月挑一个晚上，把一件反正也会发生的事正经计划一遍，看看平时是谁在担着。' },
      { key: 'A-C', passage: 'as.hard', refs: ['A-C:as.1'], who: ['A', 'C'],
        year: '这一条也不分年份：{A}的月亮与{C}的火星四分相。',
        you: '托勒密只说两个星座不是同一类，其余都是后人的说法。{A}也许想先弄清大家心里怎么想，{C}却可能已经起身去做了。春天住在一起的时候，不妨说好：一个人起头，另一个人说最后一句。' },
      { key: 'B-C', passage: 'as.hard', refs: ['B-C:as.1'], who: ['B', 'C'],
        year: '同一类角度，隔得更开：{B}的月亮与{C}的火星对分相，哪一年都是这样。',
        you: '坐在桌子两头的人，看到的也更全。遇到{B}想等、{C}想动手的事，两种办法各试一个早上，留下那个让早饭更从容的。' },
      { key: 'end', passage: 'all.method', refs: ['A:bz.year'],
        year: '丁未这一年，你们每个人都不止用一家来看，几家的说法也不总是一样。',
        you: '就该这样用：把它们当作几种问法。哪一段对一个人合适、却让另一个人听着别扭，就放下它，留着你们本来就想问的那个问题。' },
    ],
    quarters: [
      { theme: '先分一分', text: '这个季度换两次年：八字在 2 月 4 日，紫微斗数在 2 月 6 日。3 月 11 日之前，{A}的小限在第 3 宫，谈的是沟通。所以这几周适合先把话谈开，动手改可以等一等。', plan: '2 月 6 日之后的第一个空闲晚上，每个人说一件想留着做的事、一件想交出去的事。', refs: ['A:bz.year', 'A:zw.year', 'B:zw.year', 'A:as.before'] },
      { theme: '给家里腾点地方', text: '3 月 12 日起，{A}的小限在第 4 宫，谈的是家庭与根基。4 月 28 日之前，行运木星与{C}的太阳角度很顺，问的是哪里可以放宽一点。4 月 16 日到 5 月 22 日，行运天王星与{B}的太阳相对，问的是哪个习惯可以换个做法。三个人看的是同几间屋子，各带着各的问题。', plan: '挑家里的一个角落，改两个星期试试，然后投票。', refs: ['A:as.after', 'C:as.pass.2', 'B:as.pass.5'] },
      { theme: '照着慢的来', text: '6 月 27 日到 9 月 22 日，行运土星停在{A}的天顶，问的是哪件事比原先打算的更花时间。同一段日子里，另外两个人的日期又短又轻：8 月 12 日到 20 日，行运木星与{B}的太阳成角度；8 月 31 日到 9 月 3 日，行运木星与{C}的金星成角度。一个夏天，一条慢线，两条快线。快的偶尔等一等慢的，慢的早一点开口。', plan: '八月留出一个完整的周末，什么都不排，到星期五再决定做什么。', refs: ['A:as.pass.5', 'B:as.pass.6', 'C:as.pass.5'] },
      { theme: '说说想留下什么', text: '11 月 5 日到 16 日，行运木星与{A}的太阳相对，问的是哪里可以放宽一点。11 月 27 日，{B}的小限从第 5 宫走到第 6 宫，从创造走到日常工作与作息。年底正适合把试过的事，变成留下来的事。', plan: '{B}生日那天，每个人说一个今年的安排，是明年还想继续的。', refs: ['A:as.pass.8', 'B:as.before', 'B:as.after'] },
    ],
    agreements: [
      { title: '谁接手，谁说了算', detail: '别人可以问，但不在后面重做一遍。' },
      { title: '不替别人许时间', detail: '凡是算上某个人的安排，都等本人点头，发条消息问一声也行。' },
      { title: '说“现在不谈”，要带上日子', detail: '每个人都可以把一个话题往后放一次，但要当场说好哪天再接着谈。' },
    ],
    talk: [
      '家里有没有哪件事，一直由某个人在做，却从来没人问过他愿不愿意？',
      '去年哪些事是最后一刻才定的？如果提早一个星期说，结果会不会不一样？',
      '明年新年再坐到这里，你希望什么还是老样子？',
    ],
    overlooked: '也许你们每个人都在等一个合适的时候，说一件小事。平常星期二说出来的小事，比攒到过年再说，要轻得多。',
  },
};

// ---------------------------------------------------------------- the same two people, read as a couple

export const SAMPLE_COUPLE_CONTEXT: Record<ReportLang, string> = {
  en: '{A} and {B} have been together for four years and share a flat. Work has been eating the evenings.',
  zh: '{A}和{B}在一起四年了，住在一起。最近晚上的时间总被工作占掉。',
};
let two: GroupFacts | undefined;
export const sampleCoupleFacts = (): GroupFacts => (two ??= groupFacts(new ZiweiEngine('wenmo-zhongzhou'), 'couple', SAMPLE_GROUP.slice(0, 2), 2027));

/** What was said of a family, said to two. */
const forTwo = (t: string) => t.replace(/\b([Tt])he others\b/g, '$1he other').replace('needs from them', 'needs from the other').replace('show one of us', 'show me').replace('教我们当中哪一个什么', '教我什么');
const of = (lang: ReportLang): Pick<GroupReport, 'people' | 'pairs'> => ({
  people: SAMPLE_GROUP_REPORT[lang].people.slice(0, 2).map((p) => ({ ...p, text: forTwo(p.text), ask: forTwo(p.ask), ...(p.health ? { health: forTwo(p.health) } : {}) })),
  pairs: SAMPLE_GROUP_REPORT[lang].pairs.slice(0, 1),
});

export const SAMPLE_COUPLE_REPORT: Record<ReportLang, GroupReport> = {
  en: {
    ...of('en'),
    title: 'Say it early, then do it side by side',
    letter: [
      'You told us that work has been eating the evenings. After four years that is rarely about one bad week. It is more often about an evening that belongs to nobody in particular, so that whatever shouts loudest gets it.',
      'There may be two different things behind it. Perhaps there is simply too little time, and then an evening has to be taken out of the week on purpose. Or perhaps there is time, and it is spent next to each other rather than with each other. To find out, look back at the last three evenings you both enjoyed and ask what they had in common. If the answer is a free calendar, make room. If it is what you did, do that again, even for half an hour.',
      'Try one evening a week for a month. One of you chooses what you do, the other chooses when it ends, and the next week you change over. After the fourth time, each of you says one thing to keep. If it felt like one more appointment, drop it, and nothing is lost.',
    ],
    together: {
      opening: 'Each of you was read by three traditions, and the two sets were laid side by side. Where the three agree for one of you, the same birth has been read three times, so agreement does not make anything more likely. What the two of you can use is the picture of who is asked to move ahead this year and who to hold steady, part of life by part of life.',
      threads: [
        { id: 'career', text: '{A} is asked to move things along: Tian Ji takes Hua Ke and points to useful advice nearby. For {B} the traditions differ, with one voice asking for more and another, from November 27, for daily work and routines. So for most of the year the push comes from {A}’s side, and it helps to say in advance which weeks that will fill.', plan: 'On the last Sunday of each month {A} marks the two fullest weeks, and {B} says which evening in them stays free.' },
        { id: 'finances', text: '{A} is asked to hold steady, since BaZi calls the year Rob Wealth and asks what a fair division looks like. For {B} none of the three has anything particular to say here. The one with the question can open it, and the other can keep the conversation from turning into a sum.', plan: 'Go through the shared costs once, on one sheet, and agree on a date in autumn to look at it again.' },
        { id: 'family', text: 'For {A} the traditions differ: advice is near, fair shares are asked for, and from March 12 house 4 brings home and roots into view. For {B} there is nothing particular. It may be {A}’s subject this year, and it still needs two people to hear it.', plan: '{A} names one visit or one call that matters this spring, and {B} takes care of everything around it.' },
        { id: 'learning', text: '{B} is asked to move ahead, and for {A} the traditions differ. Eating God is the theme of explaining what one does well, and here it has somebody to explain it to.', plan: 'Once a month {B} teaches {A} one thing in half an hour. In the month after that, {A} teaches {B}.' },
        { id: 'routines', text: 'For both of you the traditions differ. {A}’s ten-year cycle is about steady work, while Pluto stands opposite the Ascendant and asks what no longer needs to be kept. {B} has Hua Lu in the Life Palace and a theme of ease on one side, and house 6 with its routines on the other. Two people who are each of two minds need one small habit that belongs to both.', plan: 'Choose one habit for the last half hour of the day, and keep it on four evenings out of seven.' },
      ],
      dates: 'BaZi begins the Ding-Wei year on February 4, at the Start of Spring, and Zi Wei Dou Shu on February 6, at Lunar New Year. On {A}’s birthday, March 12, and on {B}’s, November 27, the annual profection moves on by one house. February 6 is a good day to plan, March 12 to ask what has changed, and November 27 to say what you would like to keep.',
    },
    love: {
      text: [
        'Zi Wei Dou Shu looks at the Partner Palace in each chart. {A} has Lian Zhen and Tan Lang there, which tradition links with boundaries and with interests and choices. {B} has Tian Tong there, linked with ease and contentment, and this year Tian Tong takes Hua Quan, the theme of who decides. So one of you is asked where the lines are, and the other whether ease has quietly become leaving every decision to somebody else.',
        'BaZi keeps a place for a partner in the day branch. {A}’s is Yin and holds Indirect Resource, looking from a different side. {B}’s is Hai and holds Direct Resource, asking and talking to someone who has been there. The two branches combine, which tradition reads as things coming together easily. Ease has a price of its own: what comes easily is seldom talked about.',
        'Western astrology puts {A}’s Venus in Taurus, the wish for calm and steady company, and {B}’s in Scorpio, honesty and trust. House 7 is Aquarius for {A} and Gemini for {B}. One may look for quiet together and the other for the real conversation. These are two good things to want from one evening, and both fit into it if you say which comes first.',
      ],
      closer: 'Doing something with your hands at the same time: cooking, repairing, walking a long way. The talking starts by itself when nobody is sitting opposite.',
      careful: 'Anything that begins with “you always”. {A}’s Day Master is Hurting Officer to {B}, and a suggestion from that side is quickly heard as a verdict. Ask whether now is a good moment, and take a no for an answer until tomorrow.',
      say: 'I miss us in the evenings. I don’t need a plan or an apology. Could we keep Thursday, and could you pick what we do this time?',
      evening: 'Each of you brings one photograph from before you met. Put the phones away, make something simple to eat, and tell each other what happened just before and just after the picture was taken.',
    },
    classics: [
      { key: 'all', passage: 'bz.dingwei', refs: ['A:bz.year'],
        year: 'From February 4, 2027, at the Start of Spring, it is the Ding-Wei year for everyone. This is the one passage here that depends on nobody’s birth.',
        you: 'Rain falls on the whole field and nobody in particular owns it. For the two of you that may be the evenings: everything else leans on them, and lately work has been taking them first. Which evening would you miss most, and does the other one know?' },
      { key: 'A', passage: 'bz.jieCai', refs: ['A:bz.year'], who: ['A'],
        year: 'To {A}’s Bing Day Master the year’s stem is Rob Wealth from February 4, the theme of sharing and splitting.',
        you: 'The author is thinking of money. What the two of you are short of is time, and it behaves the same way: as soon as there is a free hour, both have a use for it. {A} could say early in the week which hour is spoken for, so that giving way becomes a choice and not a surprise.' },
      { key: 'B', passage: 'bz.shiShen', refs: ['B:bz.year'], who: ['B'],
        year: 'To {B}’s Yi Day Master the same stem is the Eating God from February 4: giving something out.',
        you: 'It is a giving out of strength before it is anything else, and {B}’s evenings are where that strength comes back. Before {B} offers to take one more thing on, it is fair to ask which evening it will cost.' },
      { key: 'A-B', passage: 'bz.liuHe', refs: ['A-B:bz.days'], who: ['A', 'B'],
        year: 'This rests on two birthdays and holds in any year: the day pillars Bing-Yin and Yi-Hai combine.',
        you: 'After four years much comes together of itself, and that is exactly what gets forgotten first when work is loud. Choose one small thing that you no longer arrange because it always happened, and arrange it. It says nothing about how long anything lasts. It is only a good evening.' },
      { key: 'end', passage: 'all.method', refs: ['A:bz.year'],
        year: 'Each of you was read for the Ding-Wei year by more than one tradition, and they did not always say the same.',
        you: 'That is how it should be used: as several ways of asking. If a passage here fits one of you and annoys another, let it go, and keep the question that you would have asked anyway.' },
    ],
    quarters: [
      { theme: 'Choose the evening', text: 'The year turns on February 4 in BaZi and on February 6 in Zi Wei Dou Shu. Until March 11 {A}’s annual profection stands in house 3, with talking close at hand. It is a fitting stretch for choosing the evening and trying it out.', plan: 'After February 6, pick the evening and keep it four times before you judge it.', refs: ['A:bz.year', 'A:zw.year', 'A:as.before'] },
      { theme: 'Break one habit', text: 'From March 12 {A}’s annual profection stands in house 4, with home and roots. From April 16 to May 22 Uranus stands opposite {B}’s Sun and asks which routine could be done another way. One of you is looking at the home and the other at the habit, and often it is the same thing.', plan: 'Swap one household job for two weeks, without comments until it is over.', refs: ['A:as.after', 'B:as.pass.5'] },
      { theme: 'Let it take longer', text: 'From June 27 to September 22 Saturn stands on {A}’s Midheaven and asks what needs longer than planned. From August 12 to August 20 Jupiter stands at an angle to {B}’s Sun and asks where more space would help. If one of you is stretched and the other restless, say so before August.', plan: 'Agree on one weekend away from both lists, with nothing booked after Saturday noon.', refs: ['A:as.pass.5', 'B:as.pass.6'] },
      { theme: 'Keep what worked', text: 'From November 5 to November 16 Jupiter stands opposite {A}’s Sun and asks where a little more space would help. On November 27 {B}’s annual profection moves from house 5 to house 6, from making things to daily routines. What was an experiment can now become a custom.', plan: 'On {B}’s birthday, each of you names the evening of the year you would repeat.', refs: ['A:as.pass.8', 'B:as.before', 'B:as.after'] },
    ],
    agreements: [
      { title: 'One evening is taken', detail: 'Work may ask for it, and the other person decides.' },
      { title: 'Ask before you fix', detail: '“Do you want an idea or an ear?” comes before the idea.' },
      { title: 'A pause has an end', detail: 'Either of you can stop a quarrel. Whoever stops it says when you go on.' },
    ],
    talk: ['What do we do more often than either of us wants to?', 'When did you last feel that we were on the same side?', 'What would you like me to ask you about more often?'],
    overlooked: 'Four years is long enough to know the answers by heart, and some of them are four years old. Ask one of the old questions again.',
  },
  zh: {
    ...of('zh'),
    title: '早一点开口，再并肩去做',
    letter: [
      '你们说，晚上的时间总被工作占掉。在一起四年以后，这往往不是某一个星期太糟，而是晚上这段时间没有说好归谁，于是谁喊得最响就归了谁。',
      '背后可能是两件不同的事。也许真的没有时间，那就要特意从一个星期里拿出一个晚上。也许时间是有的，只是两个人挨着坐，却各过各的。想分清楚，就回想最近三个两个人都高兴的晚上，它们有什么共同的地方。如果是因为那天都没事，就去腾时间；如果是因为做的事，就把那件事再做一次，半个小时也行。',
      '先试一个月，每周一个晚上。这周一个人选做什么，另一个人定几点结束，下周换过来。四次以后，各说一样想留下的。要是觉得又多了一个任务，就取消，什么也没损失。',
    ],
    together: {
      opening: '你们两个人都先由三种传统各看一遍，再把两份并排放在一起。三家对某个人说法一致，那是同一个出生时刻被读了三遍，并不表示更可能发生。两个人真正用得上的，是一个方面一个方面地看清楚：今年谁往前走，谁稳一稳。',
      threads: [
        { id: 'career', text: '{A}是往前走的：天机化科，说的是身边有可以请教的人。{B}这里几家说法不同，一家说可以多做一点，另一家从 11 月 27 日起，说的是日常工作与作息。所以一年里大半时间，忙的劲头在{A}这一边，哪几周会排满，最好先说出来。', plan: '每个月最后一个星期天，{A}标出下个月最满的两周，{B}说这两周里哪个晚上要空出来。' },
        { id: 'finances', text: '{A}是稳一稳，八字里流年是劫财，问的是怎样分才算公平。{B}这边三家都没有特别的说法。心里有问题的人来开头，另一个人来保证这场谈话不会变成算账。', plan: '把共同的开销在一张纸上过一遍，说好秋天哪一天再看一次。' },
        { id: 'family', text: '{A}这里几家说法不同：有人可以请教，要分得公平，3 月 12 日起小限又走到第 4 宫，家庭与根基成了正题。{B}这边没有特别的说法。这也许是{A}今年的题目，但仍然要两个人一起听。', plan: '{A}说出今年春天最要紧的一次回家或者一通电话，前前后后的事由{B}来安排。' },
        { id: 'learning', text: '{B}是往前走的，{A}这里几家说法不同。食神说的是把会的东西讲给别人，而在这里，正好有一个可以讲给他听的人。', plan: '每个月由{B}花半小时教{A}一样东西，再下个月换{A}来教{B}。' },
        { id: 'routines', text: '两个人这里，几家说法都不同。{A}的大运说的是踏实经营，行运冥王星又与上升相对，问的是什么可以不必再留着。{B}一边是太阴化禄落在命宫，说的是顺手，另一边是第 6 宫的作息。两个人各有各的两头，就需要一个属于两个人的小习惯。', plan: '给睡前最后半小时选一个习惯，一个星期里做到四个晚上就算数。' },
      ],
      dates: '八字在 2 月 4 日立春换年，紫微斗数在 2 月 6 日正月初一换年。{A}3 月 12 日生日、{B}11 月 27 日生日，小限各往前走一宫。2 月 6 日适合一起做打算，3 月 12 日适合问一问有什么变了，11 月 27 日适合说一说想留下什么。',
    },
    love: {
      text: [
        '紫微斗数看各人的夫妻宫。{A}这里是廉贞和贪狼，传统上联系到界限与原则、兴趣与选择。{B}这里是天同，联系到放松与知足，今年天同又化权，题目变成了谁来拿主意。所以一个人要问的是：哪些地方需要说清楚边界；另一个人要问的是：随和久了，是不是把决定都留给了对方。',
        '八字把日支看作伴侣的位置。{A}的日支是寅，主气偏印，说的是换个角度再看；{B}的日支是亥，主气正印，说的是向走过的人问一问。寅和亥六合，传统上说容易凑到一处。容易也有容易的代价：太顺手的事，反而很少拿出来谈。',
        '西方占星里，{A}的金星在金牛座，看重安稳与踏实的陪伴；{B}的金星在天蝎座，看重坦诚与信任。第 7 宫，{A}在水瓶座，{B}在双子座。也许一个想要安安静静待在一起，一个想要认真聊一次。同一个晚上，这两样都放得下，只要先说好哪一样在前。',
      ],
      closer: '手上一起做点什么：做饭，修东西，走很远的路。不用面对面坐着的时候，话自己就来了。',
      careful: '凡是以“你总是”开头的话。{A}的日主对{B}为伤官，从那边来的建议，很容易听成结论。先问一句现在方不方便，如果对方说不方便，就留到明天。',
      say: '最近晚上，我有点想念我们俩。不用你道歉，也不用排计划。星期四留给我们，好不好？这次做什么，你来挑。',
      evening: '各找一张认识对方以前的照片。手机收起来，做一点简单的东西吃，讲一讲拍照之前和之后发生了什么。',
    },
    classics: [
      { key: 'all', passage: 'bz.dingwei', refs: ['A:bz.year'],
        year: '从 2027 年 2 月 4 日立春起，对每个人来说都是丁未年。这里只有这一段，不取决于谁的生日。',
        you: '雨落在整片地上，不归哪一个人。对你们俩来说，那也许就是晚上的时间：别的事都靠着它，最近却总是先被工作拿走。你最舍不得的是哪一个晚上？对方知道吗？' },
      { key: 'A', passage: 'bz.jieCai', refs: ['A:bz.year'], who: ['A'],
        year: '流年天干对{A}的日主丙是劫财，从 2 月 4 日算起，说的是分享与分担。',
        you: '古人想的是钱。你们俩缺的是时间，而时间也是一样：一有空出来的一小时，两个人都用得上。{A}可以在周初就说好哪一小时已经有安排，这样让一让就是自己选的，而不是临时才知道的。' },
      { key: 'B', passage: 'bz.shiShen', refs: ['B:bz.year'], who: ['B'],
        year: '同一个天干，对{B}的日主乙来说是食神，从 2 月 4 日算起，说的是往外给。',
        you: '它首先是把力气用出去，而{B}的力气，正是在晚上养回来的。{B}想再多接一件事之前，不妨先问一句：这会用掉哪个晚上？' },
      { key: 'A-B', passage: 'bz.liuHe', refs: ['A-B:bz.days'], who: ['A', 'B'],
        year: '这一条依据的是两个人的生日，哪一年都一样：日柱丙寅与乙亥，地支六合。',
        you: '在一起四年，许多事自己就合上了，工作一吵，最先忘掉的也正是这些。挑一件你们早就不再特意安排、因为“反正都会有”的小事，认真安排一次。它不说明什么会长久，只是一个不错的晚上。' },
      { key: 'end', passage: 'all.method', refs: ['A:bz.year'],
        year: '丁未这一年，你们每个人都不止用一家来看，几家的说法也不总是一样。',
        you: '就该这样用：把它们当作几种问法。哪一段对一个人合适、却让另一个人听着别扭，就放下它，留着你们本来就想问的那个问题。' },
    ],
    quarters: [
      { theme: '选定一个晚上', text: '八字在 2 月 4 日换年，紫微斗数在 2 月 6 日换年。3 月 11 日之前，{A}的小限在第 3 宫，谈的是沟通。这段日子正适合选定一个晚上，先试起来。', plan: '2 月 6 日之后选好那个晚上，做满四次再来评价。', refs: ['A:bz.year', 'A:zw.year', 'A:as.before'] },
      { theme: '换一个习惯', text: '3 月 12 日起，{A}的小限在第 4 宫，谈的是家庭与根基。4 月 16 日到 5 月 22 日，行运天王星与{B}的太阳相对，问的是哪个习惯可以换个做法。一个人看的是家，一个人看的是习惯，常常说的是同一件事。', plan: '互换一件家务，做两个星期，结束之前谁也不点评。', refs: ['A:as.after', 'B:as.pass.5'] },
      { theme: '允许慢一点', text: '6 月 27 日到 9 月 22 日，行运土星停在{A}的天顶，问的是哪件事比原先打算的更花时间。8 月 12 日到 20 日，行运木星与{B}的太阳成角度，问的是哪里可以放宽一点。如果一个人绷着，一个人坐不住，就在八月之前说出来。', plan: '选一个周末，把两个人的清单都放下，星期六中午以后什么都不排。', refs: ['A:as.pass.5', 'B:as.pass.6'] },
      { theme: '留下好用的', text: '11 月 5 日到 16 日，行运木星与{A}的太阳相对，问的是哪里可以放宽一点。11 月 27 日，{B}的小限从第 5 宫走到第 6 宫，从创造走到日常作息。试过的事，可以变成习惯了。', plan: '{B}生日那天，各说一个今年最想再过一遍的晚上。', refs: ['A:as.pass.8', 'B:as.before', 'B:as.after'] },
    ],
    agreements: [
      { title: '有一个晚上已经有主了', detail: '工作可以来要，给不给由对方决定。' },
      { title: '先问，再出主意', detail: '“你想听办法，还是想有人听？”这句话放在办法前面。' },
      { title: '喊停的人，说好何时继续', detail: '谁都可以让争吵停下来，同时说好什么时候接着谈。' },
    ],
    talk: ['有哪件事，我们做得比两个人真正想要的都多？', '上一次觉得我们站在同一边，是什么时候？', '你希望我多问问你哪方面的事？'],
    overlooked: '四年够长了，很多答案都背得出来，可有些答案也已经四岁了。挑一个老问题，再问一次。',
  },
};
