/** Everything the New Year edition says, in both languages. */
import type { AreaId, ReportLang } from '@ziwei/core';
import type { Text } from '../../lib/i18n.js';
import type { Asked, EndReason } from '../../lib/newyear.js';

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
  timeApproxNote: { en: 'Within about two hours, the Life Palace, the hour pillar and the ascendant can all change. The report says which parts rest on the time.', zh: '相差两小时左右，命宫、时柱与上升都可能改变。报告会注明哪些部分取决于时间。' },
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
  yourActions: { en: 'Three things to look back on', zh: '到年底可以回看的三件事' },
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
  health: { en: 'Readings don’t answer health questions. For general food and daily-life information open Nourish; for symptoms or treatment, please see a doctor.', zh: '解读不回答健康问题。一般的饮食与生活资料可看“滋养”；症状与治疗请咨询医生。' },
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

const AREA_ASK: Record<AreaId, Text> = {
  career: { en: 'a career', zh: '事业' }, finances: { en: 'a finances', zh: '财务' }, relationships: { en: 'a relationships', zh: '关系' },
  family: { en: 'a family', zh: '家人朋友' }, learning: { en: 'a learning', zh: '学习' }, routines: { en: 'a daily routines', zh: '日常' },
};
const MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (m: number, lang: ReportLang): string => (lang === 'zh' ? `${m} 月` : (MONTH_EN[m - 1] ?? ''));

/** The words on the button that uses a credit: what is bought, and for how much. */
export function buyWords(ask: { kind: string; area?: AreaId | undefined; month?: number | undefined }, lang: ReportLang): string {
  if (ask.kind === 'month' && ask.month) return lang === 'zh' ? `用 1 次，解读 ${ask.month} 月` : `Get ${[4, 8, 10].includes(ask.month) ? 'an' : 'a'} ${monthName(ask.month, 'en')} reading for 1 credit`;
  if (ask.kind === 'topic' && ask.area) return lang === 'zh' ? `用 1 次，解读${AREA_ASK[ask.area].zh}` : `Get ${AREA_ASK[ask.area].en} reading for 1 credit`;
  return lang === 'zh' ? '用 1 次，解读这段话' : 'Get a follow-up reading for 1 credit';
}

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
