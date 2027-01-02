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
        text: 'This is a year for {A} to share out what has so far been carried alone. BaZi calls it a year of Rob Wealth, which in a family comes down to who pays, who cooks and who remembers. {A} works steadily and says little about it, so the hours grow without anyone noticing. Help is closer than it looks: a friend or a colleague has already solved one of these things and would gladly say how (Tian Ji with Hua Ke in the Friends Palace). Take more care with what is said between brothers, sisters and equals, where a half-sentence is easily heard the wrong way (Ju Men with Hua Ji in the Siblings Palace). Until {A}’s birthday the year is about talking, and after it about home, so the conversation comes first and the rebuilding second. What {A} brings to the others is a job that gets finished. What {A} needs from them is that somebody notices before {A} is tired.',
        ask: 'Which of the things you carry would you hand over first, if you knew it would be done well enough?',
        health: 'On rest and pace, which {A} chose to share: hours promised to oneself count as much as hours promised to others, and {A} is quick to cancel the first kind (ten years of Direct Wealth, the theme of steady work). Early and late in the year are good times to drop something that has been kept only out of habit (Pluto opposite the Ascendant). One evening a week with a fixed time to stop is enough to begin with. The others can help by not adding one more thing after it.',
      },
      {
        key: 'B', refs: ['B:zw.hua.lu', 'B:zw.hua.quan', 'B:zw.hua.ji', 'B:bz.year', 'B:bz.decade', 'B:as.before', 'B:as.after'],
        text: 'Much of this year comes easily to {B}, and nobody is hurrying {B} to make something of it. It shows most in showing and explaining: what {B} can do without thinking is exactly what the others would like to learn (a year of Eating God). Care works in both directions now, so an offer of help can simply be accepted (Tai Yin with Hua Lu in the Life Palace). One thing needs a little attention. {B} may keep a small worry back and turn it over at night; said at breakfast, it takes up less room (Ju Men with Hua Ji in the Inner Life Palace). Until {B}’s birthday there is space for play and for making things, and after it the daily round comes back into view. What {B} brings to the others is a lighter way into a chore. What {B} needs from them is a plain answer: yes, no, or not before Friday.',
        ask: 'What would you like to show one of us this year, and how much time would it take?',
      },
      {
        key: 'C', refs: ['C:bz.year', 'C:bz.decade', 'C:bz.meet.1', 'C:bz.meet.2', 'C:as.pass.2'],
        text: 'For {C} the days run well and it is the arrangements that may want another look. The daily order, the meals and the early mornings, is a good place to do something together (the year joins the month pillar, which BaZi reads for work and routine). What was settled long ago, such as who visits whom and who hosts the holidays, may no longer suit everyone (the year rubs against the year pillar, which stands for family). From March 28 to April 28 there is a little more room than usual, and it fits the spring visit well (Jupiter at an easy angle to the Sun). What {C} brings to the others is a sense of how long things really take. What {C} needs is to be asked first, and told second, when a plan includes {C}.',
        ask: 'Which part of the week should stay exactly as it is?',
      },
    ],
    pairs: [
      {
        id: 'A-B',
        text: 'You two find it easy to begin things together and harder to take turns. Cooking, packing, a long drive: side by side it goes by itself (your day pillars combine). Trouble starts when one waits for the other to finish. {B} is the person {A} can go to for advice, and {A} is the one who sees which of {B}’s habits could do with a change. The first is welcome at any time. The second is easily heard as criticism, so agree on when {B} would like to hear it. And because so much works without words, each of you has a spot where the other is left guessing: for {B} it is a worry kept quiet, for {A} a boundary that was never said aloud.',
        tryThis: 'Cook one meal together this week, and agree beforehand who decides and who helps. Next week, change over.',
      },
      {
        id: 'A-C',
        text: 'You two are more alike than your ages suggest (the same Day Master, Bing Fire). You go about a job in the same way, which is pleasant, and it means that you can both overlook the same thing. You like the same kind of afternoon, and planning one will rarely go wrong ({A}’s Venus stands close to {C}’s). The friction is about pace: {C} is already up and doing while {A} is still finding out how everyone feels ({A}’s Moon at a hard angle to {C}’s Mars). So keep the pleasant plan and the difficult sentence on separate days. Mixed together, the second spoils the first.',
        tryThis: 'Choose one recipe or one old photograph. {C} tells the story of it, and {A} writes it down.',
      },
      {
        id: 'B-C',
        text: '{C} can go to {B} for advice, and {C} in turn has a sharp eye for what {B} could do differently. Both are gifts, and the second one arrives unasked more often. {B} tends to wait and {C} tends to start ({B}’s Moon opposite {C}’s Mars), so doing a thing together at the same moment is the hardest way to do it; taking turns is easier. Small, practical things go well between you. Keep the larger subjects for a moment that you have both chosen, and not for the doorway.',
        tryThis: 'Ask {C} to show {B} one thing done the old way, and {B} to show {C} one done the new way, ten minutes each.',
      },
    ],
    together: {
      opening: 'Every household has someone who pushes and someone who steadies, and it need not be the same person in every part of life. Below is who has the wind behind them this year and who does better to keep things as they are, so that you can divide the work with that in mind. It comes from reading each of you three times over the same birth, so it is a way of sorting, and no proof of anything.',
      threads: [
        { id: 'career', text: '{A} has the most going on at work this year, and good advice close by. {B} and {C} each have a good reason to do more and a good reason to keep to the order of the days. Count unpaid work here too: what {C} does in spring belongs on the list. So let the plan for the house follow {A}’s full weeks, because those are the hardest to move.', plan: 'At the start of each month {A} names the two busiest weeks. {B} takes the evening meals in those weeks, and {C} says which of them suits a visit.' },
        { id: 'finances', text: 'For {A} and {C} this is a year to look at shares before spending (a year of Rob Wealth for both). Nothing has to be cut. It is enough to know what is paid by whom, and whether that still feels right. {B} has no stake in the question this year, so {B} can listen for what the other two leave out.', plan: 'Put what is shared and what is not on one sheet of paper. {A} writes it, {C} adds what was agreed in earlier years, and {B} reads it back aloud.' },
        { id: 'relationships', text: '{B} and {C} are the ones with an easy hand for bringing people together, {C} most of all from August 31 to September 3. {A} has no line of their own here. It would be a pity to read that as being left out: somebody has to be invited, and after a full summer {A} may be glad to be that person.', plan: '{B} and {C} each suggest one afternoon for the three of you, and {A} chooses between them.' },
        { id: 'family', text: 'The one with the most to rearrange and the one who does best with things as they are will live under one roof this spring. For {A} home becomes the main subject after the birthday (house 4), while {C} leans on what is familiar. That is easier once it is said aloud, and when only one thing changes at a time.', plan: 'Change one arrangement at a time. {A} says which, {C} says what has to stay, and {B} keeps the date on which you look at it again.' },
        { id: 'learning', text: '{B} and {C} are good teachers this year, and {A} is a good pupil at the start of it, when talking and learning are close by (house 3). Learning is the gentlest subject in which to be unequal. One knows, another wants to, and next month it is the other way round.', plan: 'Once a month one of you teaches the other two something for twenty minutes. {B} begins, {C} follows, and {A} goes third.' },
        { id: 'routines', text: 'Three people keep three different hours, and {C}’s are the steadiest. A household like that needs one point that does not move; everything else can turn around it. The point need not be the same all year: after {B}’s birthday the daily round becomes a subject of its own (house 6).', plan: 'While {C} is staying, {C}’s breakfast hour is the fixed point. {A} and {B} take turns with everything that has to happen before nine.' },
      ],
      dates: 'Three evenings are worth half an hour together. On February 6, Lunar New Year, share out the year. On {A}’s birthday look at the home with fresh eyes, because that is where the year moves for {A}. On {B}’s birthday say what you would like to keep. BaZi has already begun the year on February 4, by the sun and not the moon, so if the 6th is too full, two days earlier is just as good.',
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
      { theme: 'Share it out', text: 'The year begins twice in one week, on February 4 and on February 6, and that is reason enough to sit down once. Until {A}’s birthday talking comes more easily than rebuilding, so settle who does what and leave the furniture where it is.', plan: 'On the first free evening after February 6, each of you names one job to keep and one to hand over.', refs: ['A:bz.year', 'A:zw.year', 'B:zw.year', 'A:as.before'] },
      { theme: 'Make room at home', text: 'After {A}’s birthday the home comes into view. Until April 28 {C} has a little more room than usual, and from April 16 to May 22 {B} may be tired of one particular routine (Uranus opposite the Sun). Three people look at the same rooms, and each would change something else.', plan: 'Choose one corner of the house and change it for two weeks only. Then vote.', refs: ['A:as.after', 'C:as.pass.2', 'B:as.pass.5'] },
      { theme: 'Go at the slower pace', text: 'From June 27 to September 22 {A}’s work takes longer than planned (Saturn on the Midheaven). {B} and {C} have a few light days in the same summer, from August 12 to August 20 and from August 31 to September 3. Let those two go ahead with the picnic, and let {A} say early which weekend is free.', plan: 'Keep one whole weekend in August free of plans, and decide on the Friday what to do with it.', refs: ['A:as.pass.5', 'B:as.pass.6', 'C:as.pass.5'] },
      { theme: 'Say what you would keep', text: 'From November 5 to November 16 {A} can breathe out again (Jupiter opposite the Sun). After {B}’s birthday the mood moves from making things to keeping them up, which is the right moment to turn something that was tried into something that stays.', plan: 'On {B}’s birthday, each of you names one arrangement from this year that should go on.', refs: ['A:as.pass.8', 'B:as.before', 'B:as.after'] },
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
        text: '{A}今年要做的，是把一个人扛着的事分出去。八字管这叫劫财年，放到家里，就是谁付钱、谁做饭、谁记着日子。{A}做事踏实，又不大提起，所以花的时间越来越多，旁人却没察觉。帮手其实不远：手上这些难处，总有朋友或同事已经解决过，问一声，人家多半乐意讲（天机化科落在仆役宫）。要多留心的是兄弟姐妹和平辈之间，话只说半句，最容易听岔（巨门化忌落在兄弟宫）。{A}生日之前宜谈，生日之后才轮到动家里的东西，先后别颠倒。{A}带给这个家的，是事情交到手里就有着落。{A}盼着你们的，是在累倒之前有人先看出来。',
        ask: '你手上的事，如果知道别人也能做得过去，你最想先交出哪一件？',
        health: '休息与节奏，是{A}愿意给大家看的一段。答应别人的时间算数，答应自己的也该算数，而{A}总是先把后一种划掉（大运正财，踏实经营的十年）。年头和年尾，适合放下一件只是因为习惯才留着的事（行运冥王星与上升相对）。先从每周一个晚上按点收工开始就够了；别人能帮的，是过了那个点就不再添一件事。',
      },
      {
        key: 'B', refs: ['B:zw.hua.lu', 'B:zw.hua.quan', 'B:zw.hua.ji', 'B:bz.year', 'B:bz.decade', 'B:as.before', 'B:as.after'],
        text: '{B}今年不少事做起来顺手，也没有人催着非要做出点什么。最明显的是教人：{B}不用想就会做的事，正是别人想学的（食神年）。有人要帮忙，也可以大大方方接下来，不必急着还（太阴化禄落在命宫）。只有一处要留心：小小的心事，{B}容易自己收着，夜里翻来覆去地想；早饭时说出来，就不那么占地方了（巨门化忌落在福德宫）。{B}生日之前，适合玩，适合动手做点东西；生日之后，柴米油盐又回到眼前。{B}带给大家的，是把一件家务变得不那么像家务。{B}需要的是一句痛快话：行，不行，或者星期五以后再说。',
        ask: '今年你最想教我们当中哪一个什么？大概要花多少时间？',
      },
      {
        key: 'C', refs: ['C:bz.year', 'C:bz.decade', 'C:bz.meet.1', 'C:bz.meet.2', 'C:as.pass.2'],
        text: '{C}每天的日子过得顺，该重新想一想的，是那些老规矩。一日三餐、早起的钟点，正适合拉上大家一起做点什么（流年与月柱六合，月柱看的是工作与日常）。多年前说定的事，比如过节在谁家、谁去看谁，如今未必还合每个人的意（流年与年柱相刑，年柱看的是家族）。3 月 28 日到 4 月 28 日比平常宽松一些，正好赶上春天来住（行运木星与太阳角度很顺）。{C}带给大家的，是知道一件事到底要花多长时间。{C}需要的是：凡是算上{C}的计划，先问一声，再通知。',
        ask: '一个星期里，哪一段最好原样不动？',
      },
    ],
    pairs: [
      {
        id: 'A-B',
        text: '你们两个一起开头很容易，轮流做就难一些。做饭、收拾行李、开长途车，并肩做着做着就成了（两个人的日柱六合）；一个等另一个做完，才容易起别扭。{A}拿不定主意，可以去问{B}；{B}有什么习惯该改一改，也是{A}看得最清楚。前一种随时都受欢迎，后一种听着像挑剔，所以先说好，什么时候讲{B}愿意听。正因为许多事不说也成，两个人各有一处让对方猜：{B}是没说出口的心事，{A}是从来没讲明白的界限。',
        tryThis: '这个星期一起做一顿饭，动手之前先说好谁拿主意、谁打下手。下个星期换过来。',
      },
      {
        id: 'A-C',
        text: '你们两个虽然差着辈分，其实很像（日主同是丙火）。做事的路数一样，处起来舒服，也就可能漏掉同一件事。你们喜欢的下午也差不多，约着一起过很少出错（{A}的金星与{C}的金星离得很近）。别扭多半出在快慢上：{C}已经起身去做了，{A}还在问大家心里怎么想（{A}的月亮与{C}的火星对着来）。所以高兴的安排和难开口的话，别放在同一天，不然后一件会把前一件也搅了。',
        tryThis: '挑一道家常菜，或者一张老照片，{C}来讲，{A}来记。',
      },
      {
        id: 'B-C',
        text: '{C}有事可以问{B}，{B}哪里能换个做法，{C}也一眼就看得出来。两样都是好意，只是后一样常常没人请就来了。{B}习惯等一等，{C}习惯先动手（{B}的月亮与{C}的火星对着来），所以同一件事最怕两个人同时上手，轮流来反而省力。小而实在的事，你们俩做得很好。大一点的话题，挑两个人都有空的时候坐下来谈，别在门口说。',
        tryThis: '请{C}教{B}一样老办法，再请{B}教{C}一样新办法，各十分钟。',
      },
    ],
    together: {
      opening: '一家人里，总有人往前推，有人把家里稳住，而且不一定每件事都是同一个人。下面写的是今年哪一处谁更使得上劲、谁保持原样更好，看清楚了，就好分工。这些都是照各人的出生时刻一家一家读出来的，用来理一理头绪，不能当作证明。',
      threads: [
        { id: 'career', text: '{A}今年工作上的动静最大，好主意也就在身边。{B}和{C}都各有一个多做一点的理由，也各有一个先顾好日常的理由。没有工资的活也算工作，{C}春天做的那些，一样要写进单子。家里的安排，就先随着{A}忙的那几周来排，因为那几周最难挪动。', plan: '每个月初，{A}说出最忙的两个星期；那两周的晚饭归{B}；{C}说哪一周来住方便。' },
        { id: 'finances', text: '对{A}和{C}来说，今年花钱之前，先看看怎么分（两个人都逢劫财）。不用省着过，弄清楚哪一样是谁在付、这样分大家还舒不舒服，就够了。这个题目今年跟{B}关系不大，正好由{B}在旁边听着，看另外两个人漏了什么。', plan: '拿一张纸，写清楚哪些是共用的、哪些不是。{A}来写，{C}补上往年说好的事，{B}从头念一遍。' },
        { id: 'relationships', text: '把人聚到一起这件事，{B}和{C}今年做起来最顺手，{C}尤其是 8 月 31 日到 9 月 3 日那几天。{A}在这里没有单独的一条。别看成被落下了：总要有人是被请的那一个，忙完一个夏天，{A}也许正想当一回客人。', plan: '{B}和{C}各提一个三个人一起过的下午，由{A}来选。' },
        { id: 'family', text: '春天住在一个屋檐下的，一个是今年家里变动最多的人，一个是照老样子过得最好的人。{A}生日之后，家成了正题（第 4 宫）；{C}靠的却是熟悉的东西。把这一点说破，一次只改一样，就好办得多。', plan: '一次只改一个安排：{A}说改哪一个，{C}说什么不能动，{B}记住哪一天再回头看。' },
        { id: 'learning', text: '{B}和{C}今年都是好老师，{A}年初正是好学生，那时最适合聊、最适合学（第 3 宫）。学东西这件事，最不怕谁高谁低，这个月你会我不会，下个月就换过来。', plan: '每个月由一个人教另外两个人一样东西，二十分钟。{B}先来，{C}第二，{A}第三。' },
        { id: 'routines', text: '三个人三种作息，其中{C}的最稳。这样一个家，需要一个不动的点，别的都围着它转。这个点不必全年不变：{B}生日之后，每天怎么过又会成为一个单独的题目（第 6 宫）。', plan: '{C}来住的时候，就以{C}吃早饭的时间为准；早上九点以前的事，{A}和{B}轮流。' },
      ],
      dates: '有三个晚上值得一起坐半个小时。2 月 6 日正月初一，把一年的事分一分。{A}生日那天，重新看一看这个家，因为{A}这一年就是从那天起转到家里来的。{B}生日那天，说一说想留下什么。八字按太阳算，2 月 4 日立春就已经换年，要是初一太忙，提前两天也一样。',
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
      { theme: '先分一分', text: '一个星期里过两次年，2 月 4 日一次，2 月 6 日一次，怎么也该坐下来一回。{A}生日之前，谈事情比动手改容易，所以先说好谁做什么，家具暂时别动。', plan: '2 月 6 日之后的第一个空闲晚上，每个人说一件想留着做的事、一件想交出去的事。', refs: ['A:bz.year', 'A:zw.year', 'B:zw.year', 'A:as.before'] },
      { theme: '给家里腾点地方', text: '{A}生日之后，家里的事摆到眼前来。4 月 28 日之前，{C}比平常宽松一些；4 月 16 日到 5 月 22 日，{B}可能对某一件天天照做的事有点腻了（行运天王星与太阳相对）。三个人看着同几间屋子，想改的却各是一处。', plan: '挑家里的一个角落，改两个星期试试，然后投票。', refs: ['A:as.after', 'C:as.pass.2', 'B:as.pass.5'] },
      { theme: '照着慢的来', text: '6 月 27 日到 9 月 22 日，{A}的工作会比原先打算的更花时间（行运土星停在天顶）。同一个夏天，{B}在 8 月 12 日到 20 日、{C}在 8 月 31 日到 9 月 3 日，都有几天轻松日子。让这两个人先去野餐，{A}早一点说哪个周末有空。', plan: '八月留出一个完整的周末，什么都不排，到星期五再决定做什么。', refs: ['A:as.pass.5', 'B:as.pass.6', 'C:as.pass.5'] },
      { theme: '说说想留下什么', text: '11 月 5 日到 16 日，{A}可以松一口气了（行运木星与太阳相对）。{B}生日之后，心思从做新东西转到把日子过稳，正好把试过的事，变成留下来的事。', plan: '{B}生日那天，每个人说一个今年的安排，是明年还想继续的。', refs: ['A:as.pass.8', 'B:as.before', 'B:as.after'] },
    ],
    agreements: [
      { title: '谁接手，谁说了算', detail: '别人可以问，但不在后面重做一遍。' },
      { title: '不替别人许时间', detail: '凡是算上某个人的安排，都等本人点头，发条消息问一声也行。' },
      { title: '说“现在不谈”，要带上日子', detail: '每个人都可以把一个话题往后放一次，但要当场说好哪天再接着谈。' },
    ],
    talk: [
      '家里有没有哪件事，一直由某个人在做，却从来没人问过本人愿不愿意？',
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
      opening: 'In most things one of you has more push this year and the other more patience, and it is not always the same one. Below is who is which, part of life by part of life. It comes from reading each of you three times over the same birth, so it is a way of sorting, and no proof of anything.',
      threads: [
        { id: 'career', text: 'For most of the year the busy side is {A}’s, and with it the good advice, if {A} goes looking for it. {B} could do more or could keep to a steady day, and after {B}’s birthday the steady day wins. It helps to say in advance which weeks {A}’s work will fill, because those are the weeks in which evenings disappear.', plan: 'On the last Sunday of each month {A} marks the two fullest weeks, and {B} says which evening in them stays free.' },
        { id: 'finances', text: 'Money is {A}’s subject this year, and it is about fairness more than about amounts (a year of Rob Wealth). {B} may not feel the question at all. So {A} opens it, and {B} keeps the conversation from turning into a sum.', plan: 'Go through the shared costs once, on one sheet, and agree on a date in autumn to look at it again.' },
        { id: 'family', text: 'After {A}’s birthday home and family take up more of {A}’s thoughts (house 4). {B} may not notice, because nothing similar is going on for {B}. It is {A}’s subject, and it still needs two people to hear it.', plan: '{A} names one visit or one call that matters this spring, and {B} takes care of everything around it.' },
        { id: 'learning', text: '{B} is good at explaining this year (a year of Eating God), and {A} is somebody to explain things to. That is a pleasant reason to spend half an hour together which has nothing to do with the household.', plan: 'Once a month {B} teaches {A} one thing in half an hour. In the month after that, {A} teaches {B}.' },
        { id: 'routines', text: 'Both of you are of two minds about the daily round. {A} wants to keep things steady and would also like to drop something; {B} enjoys an easy day and needs an orderly one. Two people like that do better with one small habit that belongs to both than with a full timetable.', plan: 'Choose one habit for the last half hour of the day, and keep it on four evenings out of seven.' },
      ],
      dates: 'Three days make good landmarks. Plan on February 6, at Lunar New Year. On {A}’s birthday look at what has changed since, and on {B}’s birthday say what you would like to keep. BaZi has already begun the year on February 4, if that evening suits you better.',
    },
    love: {
      text: [
        '{A} likes to know where the lines are, and {B} likes things to be easy (Lian Zhen and Tan Lang in {A}’s Partner Palace, Tian Tong in {B}’s). That works well for a long time. This year it may begin to show that the easy one has left most decisions to the other. {B} has more of a say than {B} uses, and {A} might be relieved to hear it used (Tian Tong takes Hua Quan).',
        'You fall into step without trying (BaZi’s places for a partner, Yin and Hai, combine). Ease has a price of its own: what goes well by itself is seldom talked about, and then work can take its place without a word. Say one of those things aloud now and then, for instance that you like how the other makes the coffee.',
        'After a long day {A} wants calm and company, and {B} wants the real conversation ({A}’s Venus in Taurus, {B}’s in Scorpio). These are two good things to want from one evening, and both fit into it if you say which comes first. Twenty minutes on the sofa before anyone opens a subject may be all it takes.',
      ],
      closer: 'Doing something with your hands at the same time: cooking, repairing, walking a long way. The talking starts by itself when nobody is sitting opposite.',
      careful: 'Anything that begins with “you always”. {A} sees quickly what {B} could do differently, and a suggestion from that side is easily heard as a verdict. Find out whether now is a good moment, and if it isn’t, leave it until tomorrow.',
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
      { theme: 'Choose the evening', text: 'Lunar New Year, on February 6, is a good day to choose the evening. Until {A}’s birthday talking comes easily, so this is the time to try it out and to say what you think of it.', plan: 'After February 6, pick the evening and keep it four times before you judge it.', refs: ['A:bz.year', 'A:zw.year', 'A:as.before'] },
      { theme: 'Break one habit', text: 'After {A}’s birthday {A} looks at the home, and from April 16 to May 22 {B} may be tired of one particular routine (Uranus opposite the Sun). Often it is the same thing seen from two sides, so find out before either of you starts moving furniture.', plan: 'Swap one household job for two weeks, without comments until it is over.', refs: ['A:as.after', 'B:as.pass.5'] },
      { theme: 'Let it take longer', text: 'From June 27 to September 22 {A}’s work takes longer than planned (Saturn on the Midheaven), while {B} has a light week from August 12 to August 20 and would like to go somewhere. If one of you is stretched and the other restless, say so before August.', plan: 'Agree on one weekend away from both lists, with nothing booked after Saturday noon.', refs: ['A:as.pass.5', 'B:as.pass.6'] },
      { theme: 'Keep what worked', text: 'From November 5 to November 16 {A} can breathe out again. After {B}’s birthday the daily round matters more than new plans, so what was an experiment in spring can now become a custom.', plan: 'On {B}’s birthday, each of you names the evening of the year you would repeat.', refs: ['A:as.pass.8', 'B:as.before', 'B:as.after'] },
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
      opening: '多半的事情上，今年总有一个更有冲劲，一个更沉得住气，而且不总是同一个人。下面一处一处写清楚，今年各是谁。这些都是照各人的出生时刻一家一家读出来的，用来理一理头绪，不能当作证明。',
      threads: [
        { id: 'career', text: '一年里大半时间，忙的是{A}，肯去问的话，好主意也在{A}身边。{B}可以多做一点，也可以把每天过稳；{B}生日之后，还是过稳更要紧。{A}的工作哪几周会排满，最好先说出来，晚上往往就是在那几周里没掉的。', plan: '每个月最后一个星期天，{A}标出下个月最满的两周，{B}说这两周里哪个晚上要空出来。' },
        { id: 'finances', text: '钱是{A}今年的题目，要紧的不在多少，在公不公平（劫财年）。{B}也许根本没觉得有什么问题。所以由{A}来开头，{B}来看着这场谈话，别让它变成算账。', plan: '把共同的开销在一张纸上过一遍，说好秋天哪一天再看一次。' },
        { id: 'family', text: '{A}生日之后，家里的事在{A}心里占的地方会变大（第 4 宫）。{B}那边没有类似的事，所以可能察觉不到。这是{A}的题目，但仍然要两个人一起听。', plan: '{A}说出今年春天最要紧的一次回家或者一通电话，前前后后的事由{B}来安排。' },
        { id: 'learning', text: '{B}今年擅长把事情讲明白（食神年），{A}正好是那个听得进去的人。这样一起待半个小时，和家务一点关系也没有，是件乐事。', plan: '每个月由{B}花半小时教{A}一样东西，再下个月换{A}来教{B}。' },
        { id: 'routines', text: '每天怎么过，你们俩各有两种心思。{A}想要安稳，又想丢开一点什么；{B}喜欢松松散散的一天，又少不了一点秩序。这样的两个人，与其排一张满满的时间表，不如有一个属于两个人的小习惯。', plan: '给睡前最后半小时选一个习惯，一个星期里做到四个晚上就算数。' },
      ],
      dates: '有三天适合当作记号。2 月 6 日正月初一，一起做打算；{A}生日那天，看看这段日子有什么变了；{B}生日那天，说一说想留下什么。八字 2 月 4 日立春就已经换年，那天晚上更方便的话，也可以。',
    },
    love: {
      text: [
        '{A}喜欢把界限讲清楚，{B}喜欢大家都自在（{A}的夫妻宫是廉贞和贪狼，{B}的是天同）。这样搭配，可以很久都相安无事。今年也许会渐渐看出来：随和的那一个，把大半的决定都留给了对方。{B}其实很说得上话，只是不大用；真用起来，{A}说不定会松一口气（天同化权）。',
        '你们不用特意配合，步子就能合上（八字里看伴侣的寅和亥，正好六合）。容易也有容易的代价：自己就顺的事，很少拿出来说，于是工作占了它的位置，也没有人出声。不妨偶尔挑一件说出口，比如喜欢对方泡的那杯咖啡。',
        '忙了一天，{A}想要安安静静有人陪，{B}想要认真聊一次（{A}的金星在金牛座，{B}的在天蝎座）。同一个晚上，这两样都放得下，只要先说好哪一样在前。也许先在沙发上坐二十分钟，谁也不提正事，就够了。',
      ],
      closer: '手上一起做点什么：做饭，修东西，走很远的路。不用面对面坐着的时候，话自己就来了。',
      careful: '凡是以“你总是”开头的话。{B}哪里可以换个做法，{A}很快就看得出来，可从那边来的建议，很容易听成结论。先问一句现在方不方便，如果对方说不方便，就留到明天。',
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
      { theme: '选定一个晚上', text: '2 月 6 日正月初一，适合把那个晚上定下来。{A}生日之前，话最好开口，所以趁这段日子先试起来，觉得怎么样就直说。', plan: '2 月 6 日之后选好那个晚上，做满四次再来评价。', refs: ['A:bz.year', 'A:zw.year', 'A:as.before'] },
      { theme: '换一个习惯', text: '{A}生日之后，{A}的眼睛会看着家里；4 月 16 日到 5 月 22 日，{B}可能对某一件天天照做的事有点腻了（行运天王星与太阳相对）。两个人说的常常是同一件事，所以先问清楚，再搬家具。', plan: '互换一件家务，做两个星期，结束之前谁也不点评。', refs: ['A:as.after', 'B:as.pass.5'] },
      { theme: '允许慢一点', text: '6 月 27 日到 9 月 22 日，{A}的工作会比原先打算的更花时间（行运土星停在天顶）；{B}却在 8 月 12 日到 20 日有一段轻松日子，想出去走走。如果一个人绷着，一个人坐不住，就在八月之前说出来。', plan: '选一个周末，把两个人的清单都放下，星期六中午以后什么都不排。', refs: ['A:as.pass.5', 'B:as.pass.6'] },
      { theme: '留下好用的', text: '11 月 5 日到 16 日，{A}可以松一口气了。{B}生日之后，把每天过好比新计划要紧，春天试过的事，可以变成习惯了。', plan: '{B}生日那天，各说一个今年最想再过一遍的晚上。', refs: ['A:as.pass.8', 'B:as.before', 'B:as.after'] },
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
