/** Everything the New Year edition says, in both languages. */
import type { AreaId, NewYearSystem, ReportLang } from '@ziwei/core';
import type { Text } from '../../lib/i18n.js';
import { CLASSICS_TITLE } from '../../lib/newyear-classics.js';
import { NOT_MEDICAL, type Asked, type EndReason } from '../../lib/newyear.js';

export const T = {
  name: { en: 'My 2027 Outlook', zh: '我的 2027' },
  letter: { en: 'A letter for the year ahead', zh: '写给新一年的一封信' },
  free: { en: 'Annual report', zh: '年度报告' },
  culture: { en: 'For cultural exploration and personal reflection. It does not predict events, and it is not medical, legal or investment advice.', zh: '仅供文化探索与自我思考，不预言任何事情，也不构成医疗、法律或投资建议。' },
  generated: { en: 'AI-generated content', zh: '内容由 AI 生成' },

  // the card in Chat and Today
  cardNew: { en: 'Your free outlook for 2027', zh: '免费领取你的 2027 年度报告' },
  cardNewSub: { en: 'One letter, six areas of life, twelve months. It uses none of your daily questions.', zh: '一封信、六个方面、十二个月。不占用每天的提问次数。' },
  cardOpen: { en: 'Open', zh: '去看看' },
  cardKicker: { en: 'New Year 2027', zh: '2027 新年' },
  cardStart: { en: 'See my 2027', zh: '查看我的 2027' },
  cardClose: { en: 'Hide this line', zh: '收起这一行' },
  cardWaiting: { en: 'Your report is being written', zh: '你的报告正在撰写' },
  cardWaitingSub: { en: 'You can leave this page. It will be here when it is ready.', zh: '可以离开这个页面，写好后会留在这里。' },
  view: { en: 'View my report', zh: '查看我的报告' },
  thisMonth: { en: 'This month', zh: '本月' },
  tryThis: { en: 'Try', zh: '试试' },

  // a visitor
  guestLead: { en: 'Every ZiXi account gets one free annual report. Have a look at a sample first, or sign in to create yours.', zh: '每个紫析账号可免费领取一份年度报告。可以先看看示例，或登录后创建自己的。' },
  signIn: { en: 'Sign in to create mine', zh: '登录后创建我的' },
  sample: { en: 'Read a sample', zh: '先看示例' },
  sampleNote: { en: 'A sample. Lin, Lin’s circumstances and birth details are fictional.', zh: '示例。“林”以及其处境、出生资料均为虚构。' },
  sampleBack: { en: 'Back', zh: '返回' },
  off: { en: 'New reports and readings are paused for now. What you have saved stays here.', zh: '新的报告与解读暂停生成，已保存的内容都还在。' },

  // confirm
  profile: { en: 'My profile', zh: '我的档案' },
  choose: { en: 'Choose your own profile', zh: '请选择你自己的档案' },
  open: { en: 'The chart open now', zh: '当前打开的命盘' },
  noProfile: { en: 'Create your chart first, then come back here.', zh: '先创建你的命盘，再回到这里。' },
  toProfile: { en: 'Enter birth details', zh: '填写出生资料' },
  nickname: { en: 'What should the letter call you?', zh: '信里怎么称呼你' },
  nicknameNote: { en: 'Optional. It stays on this device.', zh: '选填，只保存在这台设备上。' },
  priority: { en: 'My priority', zh: '我最在意的' },
  time: { en: 'Is the birth time right?', zh: '出生时间准确吗' },
  timeExact: { en: 'Yes, from a record', zh: '准确，有记录' },
  timeApprox: { en: 'Roughly', zh: '大概' },
  timeUnknown: { en: 'I don’t know it', zh: '不知道' },
  timeApproxNote: { en: 'The Life Palace, the hour pillar and the ascendant can all change within two hours. The report uses only what stays the same, and says what it left out.', zh: '两小时之内，命宫、时柱与上升都可能改变。报告只用不变的部分，并说明略去了什么。' },
  timeUnknownNote: { en: 'The report leaves out everything that needs the hour: Zi Wei Dou Shu, the hour pillar and the ascendant. It guesses nothing in their place.', zh: '报告会略去所有需要时辰的部分：紫微斗数、时柱与上升星座，不作猜测。' },
  context: { en: 'Anything you’d like it to know?', zh: '有什么想让它知道的' },
  contextNote: { en: 'Optional. For example: “I’m thinking of leading a project, and I want my weekends back.” Leave out other people’s names.', zh: '选填。例如：“我在考虑牵头一个项目，也想把周末找回来。”请不要写别人的姓名。' },
  store: { en: 'Your report is saved on this device. The server keeps its own copy, for you alone, for 24 hours. Your birth details and what you wrote are sent to ZiXi’s model to write it. Export it or make a backup to keep it: a deleted report cannot be recovered, and the free offer does not come back.', zh: '报告保存在这台设备上，服务器另存一份仅你可见的副本，24 小时后删除。撰写时，会把你的出生资料和补充内容发给紫析的模型。请导出或备份：删除后无法恢复，免费名额也不会重置。' },
  own: { en: 'This is my own profile', zh: '这是我本人的档案' },
  create: { en: 'Create my free report', zh: '创建我的免费报告' },
  createVip: { en: 'Create my report', zh: '创建我的报告' },
  intact: { en: 'Your daily quota stays intact', zh: '不占用每天的提问次数' },
  onceOnly: { en: 'One free report per account. Please check the profile.', zh: '每个账号一份免费报告，请先核对档案。' },
  svip: { en: 'Unlimited with SVIP', zh: 'SVIP 不限次数' },

  // waiting
  waitTitle: { en: 'Writing your letter', zh: '正在写你的信' },
  waitReading: { en: 'Writing your reading', zh: '正在写这篇解读' },
  waitNote: { en: 'The charts are computed first, then every reference in the text is checked against them. You can leave this page and come back.', zh: '先排盘，再写作，最后逐条核对文中的依据。可以离开，稍后回来看。' },
  again: { en: 'Try again', zh: '再试一次' },
  dismiss: { en: 'Close', zh: '关闭' },

  // the report
  hello: { en: 'Happy New Year', zh: '新年好' },
  ahead: { en: 'Your year ahead', zh: '你的新一年' },
  tabLetter: { en: 'Letter', zh: '来信' },
  tabAreas: { en: 'Six themes', zh: '六个方面' },
  tabMonths: { en: 'Month by month', zh: '逐月' },
  tabCharts: { en: 'The three charts', zh: '三张命盘' },
  tabReadings: { en: 'Readings', zh: '解读' },
  explore: { en: 'Explore the three charts', zh: '看看三张命盘' },
  overlooked: { en: 'What may be easy to miss', zh: '容易忽略的一点' },
  opportunity: { en: 'What’s open', zh: '可以把握' },
  constraint: { en: 'What to mind', zh: '需要留意' },
  action: { en: 'One thing to try', zh: '可以一试' },
  example: { en: 'For example', zh: '举个例子' },
  plain: { en: 'Plain', zh: '通俗' },
  expert: { en: 'With chart details', zh: '附命盘依据' },
  why: { en: 'What this rests on', zh: '这段话的依据' },
  askThis: { en: 'Ask about this', zh: '就这段提问' },
  askMonth: { en: 'Ask about this month', zh: '就这个月提问' },
  dates: { en: 'Chart periods this month', zh: '本月的历法区间' },
  datesNote: { en: 'These are calendar periods of each tradition. The action above is a suggestion for your own plans.', zh: '这些是各传统历法的区间；上面的行动只是给你自己安排的建议。' },
  yourActions: { en: 'Things to look back on', zh: '到年底可以回看的事' },
  toToday: { en: 'Add to Today', zh: '加入今日' },
  checkOn: { en: 'Check in on', zh: '回看日期' },
  added: { en: 'Added. It will show in Today from the date you chose.', zh: '已加入，会从你选的日期起出现在“今日”。' },
  differ: { en: 'Where the traditions differ', zh: '各传统不同之处' },
  omitted: { en: 'Left out', zh: '本次略去' },
  glossary: { en: 'Words used here', zh: '词语说明' },
  export: { en: 'Export', zh: '导出' },
  remove: { en: 'Delete', zh: '删除' },
  removeAsk: { en: 'Delete this report and its readings? Back up the report on this device first. Once deleted, you cannot use any remaining readings or recover this report. The free offer does not reset.', zh: '删除这份报告及其解读？解读依赖本机年报，请先备份。删除后无法继续使用剩余次数，报告无法恢复，免费名额也不会重置。' },
  removeYes: { en: 'Delete for good', zh: '永久删除' },
  removeFailed: { en: 'Could not reach the site, so nothing was deleted. Try again in a moment.', zh: '暂时连不上服务器，没有删除任何内容，请稍后再试。' },
  keep: { en: 'Keep it', zh: '保留' },
  wrong: { en: 'Birth details wrong? Write to us and we will correct the report by hand.', zh: '出生资料填错了？写信给我们，由人工更正。' },
  another: { en: 'Create another report', zh: '再写一份报告' },
  elsewhere: { en: 'Your report was made on another device.', zh: '你的报告是在另一台设备上创建的。' },
  fetch: { en: 'Bring it here', zh: '取到这台设备' },
  fetchGone: { en: 'The server’s 24-hour copy is gone. The report is still on the device that made it: export or back it up there.', zh: '服务器上的 24 小时副本已删除。报告仍在创建它的那台设备上，可在那里导出或备份。' },
  used: { en: 'This account’s free report has been used.', zh: '这个账号的免费报告已经领取过。' },
  greetNone: { en: 'Happy New Year.', zh: '新年好。' },

  // the sheet, and the three read together
  edition: { en: '2027 · Year of Ding-Wei · A New Year outlook', zh: '二〇二七 · 丁未年 · 新年展望' },
  togetherTitle: { en: 'Three charts, read together', zh: '三盘合参' },
  togetherSub: { en: 'Zi Wei Dou Shu, BaZi and Western astrology', zh: '紫微斗数 · 八字 · 西方占星' },
  tabTogether: { en: 'Together', zh: '合参' },
  agree: { en: 'Same pace', zh: '步调一致' },
  differs: { en: 'Different pace', zh: '步调不同' },
  single: { en: 'One voice', zh: '一家之言' },
  silent: { en: 'none of the three has anything particular to say this year. That is no bad sign.', zh: '三家今年都没有特别的说法，这不是坏兆头。' },
  turnsTitle: { en: 'When each calendar turns', zh: '各家何时换年' },
  turnYear: { en: 'the year begins', zh: '新的一年开始' },
  turnDecade: { en: 'a ten-year period begins', zh: '换一个十年' },
  turnBirthday: { en: 'your birthday, when the annual profection moves on', zh: '你的生日，小限前进一宫' },
  leaningNote: { en: 'The directions above, such as “taking charge” or “steady building”, are ZiXi’s own plain words for comparing three vocabularies. No tradition uses this list. Three readings of one birth date are not three witnesses, so agreement does not make anything more likely.', zh: '上面的“担当”“积累”等方向，是紫析为了对照三种语汇而用的白话，任何一家传统都没有这张表。三家读的是同一个出生时刻，不是三个证人，说法一致并不表示更可能发生。' },
  // love and health, where they were asked for
  loveTitle: { en: 'Love', zh: '感情' },
  loveSub: { en: 'The section you chose', zh: '你选的一章' },
  loveQuiet: { en: 'None of the three says anything about love for this year in particular. What follows rests on the birth chart.', zh: '今年三家对感情都没有特别的说法，下面依据的是本命盘。' },
  healthQuiet: { en: 'None of the three says anything about daily rhythm for this year in particular. What follows rests on the birth chart.', zh: '今年三家对作息都没有特别的说法，下面依据的是本命盘。' },
  notice: { en: 'Worth noticing', zh: '留意一下' },
  twoWeeks: { en: 'To try for two weeks', zh: '先试两个星期' },
  goodDays: { en: 'Days to remember', zh: '可以记住的日子' },
  forYourself: { en: 'A question to keep', zh: '留给自己的问题' },
  healthTitle: { en: 'Health', zh: '健康' },
  healthSub: { en: 'Rest, energy, pace and everyday habits', zh: '休息、精力、节奏与日常习惯' },
  rested: { en: 'How to tell you have rested', zh: '怎样算歇下来了' },
  energy: { en: 'What gives energy and what takes it', zh: '什么养神，什么耗神' },
  notMedical: NOT_MEDICAL,
  askLove: { en: 'Love', zh: '感情' },
  askLoveNote: { en: 'Would you like a section on love? Say how things are, and it is written for that.', zh: '要不要专门写一章感情？告诉我你的情况，就按这个来写。' },
  loveSingle: { en: 'I’m single', zh: '单身' },
  loveTogether: { en: 'I have a partner', zh: '有伴侣' },
  loveUnsaid: { en: 'Yes, but I’d rather not say', zh: '要写，但不说明' },
  loveNone: { en: 'No love section', zh: '不写感情' },
  loveNoPromise: { en: 'It won’t say whether or when you meet someone, marry or part.', zh: '不预言会不会、什么时候遇到谁、结婚或分手。' },
  askHealth: { en: 'Health', zh: '健康' },
  askHealthNote: { en: 'A section on rest, energy, pace and habits. It is not medical advice, so there is no need to write about illness or medicine here.', zh: '专写休息、精力、节奏与习惯。它不是医疗建议，这里不必写病情或用药。' },
  healthYes: { en: 'Add a health section', zh: '加写一章健康' },
  healthNo: { en: 'No health section', zh: '不写健康' },

  // several people
  groupTab: { en: 'For several people', zh: '多人合读' },
  meTab: { en: 'For me', zh: '我的年报' },
  groupTitle: { en: 'A 2027 reading for several people', zh: '2027 多人合读' },
  groupLead: { en: 'Two to six people: a couple, a family, friends or a team. Each chart is read on its own, then side by side: who moves ahead this year, who holds steady, and what to agree on. Nobody is scored or ranked.', zh: '两到六个人：两口子、一家人、朋友或同事。先各看各的盘，再放在一起看：今年谁往前走，谁稳一稳，哪些事先说好。不打分，不排名。' },
  groupNew: { en: 'Start a group reading', zh: '开始一份合读' },
  groupOff: { en: 'Group readings are not offered just now. Here is what one looks like.', zh: '多人合读暂未开放，可以先看看示例。' },
  groupFirstFree: { en: 'Your first group reading is free.', zh: '第一份合读免费。' },
  groupNoCredit: { en: 'You have no earned credits left for a group reading. Each friend who joins through your invitation earns you some.', zh: '赠送的次数不够做一份合读。每有一位新朋友通过你的邀请加入，都会得到次数。' },
  groupSamples: { en: 'Read a sample', zh: '先看示例' },
  groupSampleFamily: { en: 'A family of three', zh: '一家三口人' },
  groupSampleCouple: { en: 'A couple', zh: '两个人' },
  groupSampleNote: { en: 'A sample. Everyone in it and their birth details are invented.', zh: '示例。其中的人物与出生资料均为虚构。' },
  groupKind: { en: 'Who is it for?', zh: '是哪些人？' },
  groupMe: { en: 'You', zh: '你自己' },
  groupPerson: { en: 'Person', zh: '第' },
  groupName: { en: 'Name or nickname', zh: '名字或称呼' },
  groupNameNote: { en: 'Names stay on this device. ZiXi’s server and model see only A, B, C.', zh: '名字只留在这台设备上，紫析的服务器和模型只看到 A、B、C。' },
  groupFrom: { en: 'Birth details', zh: '出生资料' },
  groupTyped: { en: 'Enter them here', zh: '在这里填写' },
  groupDate: { en: 'Date of birth', zh: '出生日期（公历）' },
  groupHour: { en: 'Time of birth', zh: '出生时间' },
  groupCity: { en: 'Birthplace', zh: '出生地' },
  groupCityNote: { en: 'Optional. Without it there is no ascendant.', zh: '选填；不填就没有上升星座。' },
  groupSex: { en: 'Chart drawn as', zh: '按哪种排盘' },
  groupSexNote: { en: 'Tradition counts the ten-year periods differently for the two. Nothing else is taken from it.', zh: '传统上两者起运顺逆不同，除此之外不作他用。' },
  female: { en: 'Female', zh: '女命' },
  male: { en: 'Male', zh: '男命' },
  groupAdd: { en: 'Add a person', zh: '再加一位' },
  groupTake: { en: 'Take out', zh: '去掉' },
  groupOwn: { en: 'These are my own birth details', zh: '这是我本人的出生资料' },
  groupAgreed: { en: 'This person knows about the reading and agreed that I enter their birth details.', zh: '这位知道要做这份合读，也同意我填写其出生资料。' },
  groupAgreedChild: { en: 'This person is under 18. I am their parent or guardian, or one of them agreed.', zh: '这位未满 18 岁。我是其父母或监护人，或已征得他们同意。' },
  groupHealth: { en: 'Add a part on my rest and pace. Everyone in the group can read it.', zh: '为我加一段“休息与节奏”。同组的人都看得到。' },
  groupHealthOther: { en: 'This person asked for a part on rest and pace, and knows everyone in the group can read it.', zh: '这位想要一段“休息与节奏”，也知道同组的人都看得到。' },
  groupContext: { en: 'Anything the reading should know?', zh: '有什么想让它知道的' },
  groupContextNote: { en: 'Optional. Names you gave above are replaced by letters before this is sent.', zh: '选填。上面填过的名字，发送前会换成字母。' },
  groupStore: { en: 'Birth details are sent to ZiXi only to write the reading, and the server deletes them once it is written. The server keeps the text for 24 hours, for you alone. After that it is only on this device, where you can take one person out or delete all of it.', zh: '出生资料只为撰写而发送，写完后服务器即删除。正文在服务器保留 24 小时，只有你能取；此后只在这台设备上，可以随时去掉某个人，或整份删除。' },
  groupChildren: { en: 'With someone under 18 in the family, the reading leaves out love and money, and says nothing about a child’s talent, marks or health.', zh: '家里有未满 18 岁的人时，合读不写感情与钱财，也不评价孩子的才能、成绩或健康。' },
  groupAdults: { en: 'Someone under 18 can only be part of a family reading, and not as the first person.', zh: '未满 18 岁的人只能在“家人”里，且不能是第一位。' },
  groupTeam: { en: 'For talking about how to work together. It may not be used for hiring, reviews, pay or who stays.', zh: '用来聊怎样合作。不得用于招聘、考核、薪酬或去留。' },
  groupWait: { en: 'Writing your group reading', zh: '正在写这份合读' },
  groupShow: { en: 'Show chart details', zh: '显示命盘依据' },
  groupShowNote: { en: 'Chart details can give away someone’s birthday. They are left out unless you turn this on.', zh: '命盘依据可能透露生日，不打开就不会显示或导出。' },
  groupRemoveOne: { en: 'Take one person out', zh: '去掉一个人' },
  groupRemoveOneAsk: { en: 'Their part, their pairs and every sentence that names them go, here and on the server. This cannot be undone.', zh: '会删去写这个人的部分、与其相关的配对，以及提到其名字的每一句话，本机和服务器都删。不能恢复。' },
  groupRemoveAsk: { en: 'Delete this group reading for good? It goes from this device and from the server.', zh: '永久删除这份合读？本机和服务器上的都会删除。' },
  groupPeople: { en: 'Each of you', zh: '各人的这一年' },
  groupPairs: { en: 'Between two', zh: '两两之间' },
  coupleAsk: { en: 'The other could ask', zh: '对方可以问一句' },
  groupAsk: { en: 'The others could ask', zh: '别人可以问一句' },
  groupTry: { en: 'Try this month', zh: '这个月就能试' },
  groupRest: { en: 'Rest and pace', zh: '休息与节奏' },
  groupTogether: { en: 'Side by side', zh: '放在一起看' },
  groupTogetherSub: { en: 'Who moves ahead, who holds steady', zh: '谁往前走，谁稳一稳' },
  groupForward: { en: 'Move things along', zh: '往前走' },
  groupSteady: { en: 'Hold steady', zh: '稳一稳' },
  groupBoth: { en: 'The traditions differ', zh: '几家说法不同' },
  groupPlan: { en: 'How to share it', zh: '可以这样分' },
  groupLoveSub: { en: 'The chapter for the two of you', zh: '写给你们俩的一章' },
  closer: { en: 'What brings you closer', zh: '什么让你们靠近' },
  careful: { en: 'Say this more softly', zh: '这里轻一点说' },
  evening: { en: 'An evening to try', zh: '可以试试的一个晚上' },
  groupQuarters: { en: 'Four quarters', zh: '四个季度' },
  groupTodo: { en: 'Together', zh: '一起做' },
  groupAgree: { en: 'Worth agreeing on', zh: '值得说定的事' },
  groupTalk: { en: 'For the table', zh: '饭桌上聊聊' },
  groupUnknown: { en: 'The birth time is not known, so Zi Wei Dou Shu, the hour pillar and the houses are left out.', zh: '出生时间不详，略去紫微斗数、时柱与宫位。' },
  groupRough: { en: 'The birth time is approximate: only what holds across the range is used.', zh: '出生时间只是大概，只用在这段时间里始终不变的部分。' },

  // the old books
  tabClassics: { en: 'Classic-inspired', zh: '循典问新年' },
  classicsTitle: CLASSICS_TITLE,
  classicsSub: { en: 'Looked up for your chart', zh: '按你的命盘查出的选段' },
  classicsSubAll: { en: 'Looked up for your charts', zh: '按你们的命盘查出的选段' },
  classicsNote: { en: 'Each passage was chosen by a fact of the chart, and its wording was compared with the copy named under it. No expert has reviewed the choice or the translation. An old book tells you what a tradition held, not what will happen.', zh: '每一段都由命盘上的一条依据选出，文字已与所注的版本逐字比对；选段与译述未经专家审校。古籍说明的是传统怎么看，不是将来会怎样。' },
  classicsSays: { en: 'What the text says', zh: '原文说的是' },
  classicsYear: { en: 'What applies this year', zh: '今年用得上的' },
  classicsYou: { en: 'And for you', zh: '放到你身上' },
  classicsThem: { en: 'And for you', zh: '放到你们身上' },
  classicsSeen: { en: 'Wording compared with ', zh: '文字比对自：' },
  classicsAll: { en: 'For all of you', zh: '写给你们大家' },
  sourcesTitle: { en: 'The old books behind the readings', zh: '解读所据的古籍' },
  sourcesNote: { en: 'They show how each tradition read a year. None of them proves that a prediction comes true.', zh: '它们说明各家传统怎样看一年，并不证明预言会应验。' },
  sourceQuoted: { en: 'Quoted', zh: '有引用' },
  sourceListed: { en: 'Listed only', zh: '只列出' },

  // the finished sheet
  otherAreas: { en: 'The other parts of life', zh: '其他几个方面' },
  tabScroll: { en: 'The whole scroll', zh: '全卷' },
  tabLove: { en: 'Love', zh: '感情' },
  tabHealth: { en: 'Health', zh: '健康' },
  savePage: { en: 'Save as a page', zh: '保存为网页' },
  savePrint: { en: 'Print or save as PDF', zh: '打印或存为 PDF' },
  saveText: { en: 'Save as text', zh: '保存为文字' },
  rangeTitle: { en: 'How far off might it be?', zh: '大概会差多少？' },
  range30: { en: 'Half an hour', zh: '半小时内' },
  range60: { en: 'An hour', zh: '一小时内' },
  range120: { en: 'Two hours', zh: '两小时内' },
  rangeNote: { en: 'Every chart in that range is compared, and only what all of them share is used.', zh: '会把这段时间里的命盘逐一比对，只用它们共有的部分。' },
  upgrade: { en: 'The three charts can now be read together', zh: '现在可以把三张命盘合起来读' },
  upgradeSub: { en: 'A new report compares Zi Wei Dou Shu, BaZi and Western astrology part by part, and can add love and health. This one stays as it is.', zh: '新的年报把紫微、八字、占星逐项对照，还可以加写感情与健康。原来这份照旧保留。' },
  upgradeFree: { en: 'Create it free', zh: '免费创建' },

  basisOf: { en: 'Chart details behind this', zh: '命盘依据' },
  look: { en: 'Look', zh: '样式' },
  lookParchment: { en: 'Parchment', zh: '羊皮纸' },
  lookBamboo: { en: 'Bamboo scroll', zh: '竹简' },
  lookNight: { en: 'Night sky', zh: '夜空' },

  // about the text itself
  about: { en: 'About this text', zh: '关于这篇文字' },
  aboutShort: { en: 'This one came out shorter than it should, so nothing was used for it. It is yours to read, and you can ask for it again.', zh: '这篇没有写全，所以没有扣除任何次数。已写出的部分都在这里，你可以再生成一次。' },
  uncounted: { en: 'Nothing was used for this report. Keep it, and create another when you like; readings can be asked of the new one.', zh: '这份报告没有扣除任何次数。可以留着看，也可以再生成一份；深入解读请在新的一份里提问。' },
  aboutUnsure: { en: 'They are shown as they were written. Your chart, or what you told us, does not confirm them, so read them with care.', zh: '原文照样保留。你的命盘或你填写的内容里找不到对应的依据，请留意着读。' },

  // evidence
  evidence: { en: 'Chart details', zh: '命盘依据' },
  found: { en: 'What the chart shows', zh: '命盘所见' },
  theme: { en: 'What tradition suggests', zh: '传统上的联想' },
  unreviewed: { en: 'A traditional association, not reviewed by an expert', zh: '传统联想，未经专家审校' },
  holds: { en: 'Holds', zh: '适用区间' },
  wholeYear: { en: 'All year', zh: '全年' },
  rule: { en: 'Rule', zh: '规则' },
  fields: { en: 'Chart fields', zh: '命盘字段' },
  school: { en: 'School', zh: '流派' },
  close: { en: 'Close', zh: '关闭' },

  // readings
  askTitle: { en: 'Go deeper into one question', zh: '就一个问题，深入看看' },
  kindTopic: { en: 'One topic', zh: '一个方面' },
  kindMonth: { en: 'One month', zh: '一个月份' },
  kindFollow: { en: 'One passage', zh: '一段原文' },
  passage: { en: 'The passage', zh: '引用的原文' },
  question: { en: 'Your question', zh: '你的问题' },
  from: { en: 'From your report', zh: '来自你的报告' },
  save: { en: 'Save my question and invite a friend', zh: '保存问题，邀请朋友' },
  saveOnly: { en: 'Save my question', zh: '保存问题' },
  savedQ: { en: 'Your saved question', zh: '你保存的问题' },
  savedToast: { en: 'Question saved on this device.', zh: '问题已保存在这台设备上。' },
  startVip: { en: 'Start reading', zh: '开始解读' },
  reread: { en: 'Reread', zh: '重读' },
  angle: { en: 'Try another angle', zh: '换个角度再看' },
  basis: { en: 'Why start here', zh: '为什么从这里谈起' },
  words: { en: 'One way to say it', zh: '可以这样开口' },
  check: { en: 'How to tell if it helped', zh: '怎么知道有没有用' },
  noReadings: { en: 'Your readings will be kept here. Rereading is always free.', zh: '解读会保存在这里，重读永远免费。' },
  again1: { en: 'Which birth details is this report about? Choose them again to ask from this device.', zh: '这份报告对应哪份出生资料？请重新选择，才能在这台设备上提问。' },
  pickOne: { en: 'Your question covers more than one topic. Nothing was charged. Pick one:', zh: '你的问题包含不止一个主题，没有扣除次数。请选一个：' },
  crisis: { en: 'This sounds serious, and a New Year reading is not the right help. If you might be in danger now, please call your local emergency number. In mainland China you can call 12356 for psychological support; in the US and Canada call or text 988; findahelpline.com lists other places. If you can, tell someone you trust how you are feeling.', zh: '听起来这件事很沉重，新年解读帮不上这样的忙。如果你此刻可能有危险，请拨打当地急救或报警电话。在中国大陆可拨打 12356 心理援助热线；在美国和加拿大可拨打或发短信到 988；其他地区可查看 findahelpline.com。如果可以，也告诉一位你信任的人你现在的感受。' },
  health: { en: 'Readings don’t answer questions about illness, medicine, pregnancy or weight. Please see a doctor for symptoms or treatment. You could ask about rest, pace or a daily habit instead.', zh: '解读不回答疾病、用药、怀孕或体重的问题，症状与治疗请咨询医生。可以换成休息、节奏或某个日常习惯。' },
  money: { en: 'Readings don’t give investment advice or predict returns. You could ask how to talk about money, or how to plan a decision.', zh: '解读不提供投资建议，也不预测收益。可以换成怎么谈钱，或怎么安排一个决定。' },
  fate: { en: 'Readings don’t predict dates or what another person will do. You could ask what you can say or try yourself.', zh: '解读不预言日期，也不预言别人会怎么做。可以换成自己能说什么、做什么。' },

  // credits
  credits: { en: 'Reading credits', zh: '解读次数' },
  creditsNote: { en: 'Credits carry over to the next month.', zh: '次数可以留到下个月。' },
  invite: { en: 'Invite a new user', zh: '邀请新朋友' },
  keepReading: { en: 'Keep reading my report', zh: '继续读我的报告' },
  mine: { en: 'My readings', zh: '我的解读' },
  gift: { en: 'A New Year gift', zh: '一份新年礼物' },
  giftSub: { en: 'Your friend gets a free report too.', zh: '朋友也能领取一份免费报告。' },
  waitFriend: { en: 'Waiting for your friend to join. Your rewards will appear automatically.', zh: '等朋友加入，奖励会自动到账。' },
  refresh: { en: 'Refresh', zh: '刷新' },
} satisfies Record<string, Text>;

export const SYSTEM: Record<NewYearSystem, Text> = {
  ziwei: { en: 'Zi Wei Dou Shu', zh: '紫微斗数' }, bazi: { en: 'BaZi', zh: '八字' }, astro: { en: 'Western astrology', zh: '西方占星' },
};

const AREA_ASK: Record<AreaId, Text> = {
  career: { en: 'a career', zh: '事业' }, finances: { en: 'a finances', zh: '财务' }, relationships: { en: 'a love', zh: '感情' },
  family: { en: 'a family', zh: '家人朋友' }, learning: { en: 'a learning', zh: '学习' }, routines: { en: 'a health', zh: '健康' },
};
const MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (m: number, lang: ReportLang): string => (lang === 'zh' ? `${m} 月` : (MONTH_EN[m - 1] ?? ''));

/** The words on the button that uses a credit: what is bought, and for how much. */
export function buyWords(ask: { kind: string; area?: AreaId | undefined; month?: number | undefined }, lang: ReportLang, minor = false): string {
  if (minor && ask.kind === 'topic' && ask.area === 'relationships') return lang === 'zh' ? '用 1 次，解读与人相处' : 'Get a reading on getting along for 1 credit';
  if (ask.kind === 'month' && ask.month) return lang === 'zh' ? `用 1 次，解读 ${ask.month} 月` : `Get ${[4, 8, 10].includes(ask.month) ? 'an' : 'a'} ${monthName(ask.month, 'en')} reading for 1 credit`;
  if (ask.kind === 'topic' && ask.area) return lang === 'zh' ? `用 1 次，解读${AREA_ASK[ask.area].zh}` : `Get ${AREA_ASK[ask.area].en} reading for 1 credit`;
  return lang === 'zh' ? '用 1 次，解读这段话' : 'Get a follow-up reading for 1 credit';
}

export const leftWords = (n: number, lang: ReportLang): string => (lang === 'zh'
  ? `有 ${n} 句话已略去：这里不预言疾病、生死、婚恋分合或钱财，也不引用没有核对过的古籍原文。`
  : `${n === 1 ? 'One sentence was' : `${n} sentences were`} left out: nothing here predicts illness, death, meeting, marrying, parting or money, and no old book is quoted in words that were not checked.`);
export const unsureWords = (n: number, lang: ReportLang): string => (lang === 'zh' ? `有 ${n} 句话与命盘依据对不上` : n === 1 ? 'One sentence does not match your chart details' : `${n} sentences do not match your chart details`);
export const costWords = (cost: number, lang: ReportLang): string => (lang === 'zh' ? `用 ${cost} 次创建` : `Create it for ${cost} credit${cost === 1 ? '' : 's'}`);

export const creditsLine = (available: number, lang: ReportLang): string =>
  lang === 'zh' ? `剩余 ${available} 次解读` : available === 1 ? '1 credit left' : `${available} credits left`;
export const earnLine = (perReferral: number, lang: ReportLang): string =>
  lang === 'zh' ? `每有一位新朋友加入，得 ${perReferral} 次解读。` : `Earn ${perReferral} when a friend joins.`;
/** Said once when credits arrive; `perDay` is the ordinary reward that comes with the same invitation. */
export const creditsCame = (n: number, perDay: number, lang: ReportLang): string =>
  lang === 'zh' ? `增加 ${n} 次解读，本月每天另加 ${perDay} 次提问。` : `${n} reading credits added, plus ${perDay} extra questions a day this month.`;

const ENDED: Record<EndReason, Text> = {
  payment: { en: 'The paid reading could not be redeemed. Please check your balance.', zh: '已购次数核销失败，请核对余额。' },
  expired: { en: 'This result is no longer stored on the server. Check the device where you received it.', zh: '服务器已不再保留这份结果，请查看曾接收解读的设备。' },
  unknown: { en: 'The outcome could not be verified. Check your balance before asking again.', zh: '暂时查不到结果，请先核对余额，避免重复提交。' },
  timeout: { en: 'It took too long, so it was stopped.', zh: '等待时间过长，已停止。' },
  model: { en: 'The writing did not finish.', zh: '这次没有写完。' },
  check: { en: 'What was written did not match your charts closely enough, so it was not kept.', zh: '写出的内容与命盘依据对不上，没有采用。' },
  pick_one: T.pickOne,
  sign_in: { en: 'Your sign-in ended before it was written. Sign in again.', zh: '撰写前登录已失效，请重新登录。' },
  busy: { en: 'The model is busy just now.', zh: '模型此刻比较繁忙。' },
};
export const endedWords = (reason: EndReason, lang: ReportLang): string =>
  reason === 'pick_one' || reason === 'expired' || reason === 'unknown' ? ENDED[reason][lang] : `${ENDED[reason]?.[lang] ?? ENDED.model[lang]}${lang === 'zh' ? '没有扣除任何次数。' : ' Nothing was used.'}`;

export function refusedWords(asked: Extract<Asked, { ok: false }>, lang: ReportLang): string {
  if (asked.why === 'out_of_scope') return (asked.scope === 'crisis' ? T.crisis : asked.scope === 'health' ? T.health : asked.scope === 'money' ? T.money : T.fate)[lang];
  const said: Record<Exclude<typeof asked.why, 'out_of_scope'>, Text> = {
    sign_in: { en: 'Please sign in again.', zh: '请重新登录。' },
    invite_required: { en: 'You have no credits left. Your question is saved on this device.', zh: '解读次数已用完，问题已保存在这台设备上。' },
    report_required: { en: 'Create your annual report first.', zh: '请先创建年度报告。' },
    gift_unavailable: { en: 'This account’s free report has already been used or is being written.', zh: '这个账号的免费报告已领取，或正在撰写。' },
    profile_changed: { en: 'These birth details, time or school differ from the report’s. Choose the ones it was made with.', zh: '出生资料、时间准确度或流派与报告不一致，请选择创建报告时用的那份。' },
    busy: { en: 'A few are being written already. Try again when one is ready.', zh: '已有几篇在撰写，等其中一篇完成再试。' },
    generation_off: T.off,
    unavailable: { en: 'The site could not take this just now. Nothing was used.', zh: '服务器暂时无法受理，没有扣除任何次数。' },
  };
  return said[asked.why][lang];
}
