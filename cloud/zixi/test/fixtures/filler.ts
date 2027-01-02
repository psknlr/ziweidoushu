/**
 * Sentences to make a text long with, each of them said once: what one part repeats from another is a fault by itself
 * (packages/core/src/newyear/lint.ts), and would be found here in place of what a test is about.
 */
const EN = [
  ['On Monday', 'After lunch', 'Before the quarter ends', 'While the kettle boils', 'At the next meeting', 'In the quiet half hour', 'Once the bill is paid', 'When the train is late', 'Back at your desk', 'During the long weekend', 'With the door open', 'As the evening cools'],
  ['write down what was agreed', 'say who decides', 'look at the plan again', 'move one date forward', 'ask for a second opinion', 'read the last page first', 'put the phone in a drawer', 'count the hours you spent', 'thank whoever covered for you', 'draw the week on paper', 'choose the smaller of two jobs', 'leave one evening empty'],
  ['and tell one person about it.', 'and keep the note where you can see it.', 'then walk once round the block.', 'before anything new is promised.', 'so that nobody has to guess.', 'and stop when the hour is over.', 'even if it feels too early.', 'and let the rest wait a day.', 'because the first try is the cheapest.', 'and ask what was left out.', 'then close the book for today.', 'and start from there next time.'],
  ['in pencil', 'without hurrying', 'on your own', 'with a friend beside you', 'for ten breaths', 'before you answer', 'with the lamp on', 'as calmly as you can', 'just this once', 'out loud', 'at the kitchen table', 'with your coat still on'],
] as const;
const ZH = [
  ['星期一早上', '吃过午饭', '季度结束之前', '等水烧开的工夫', '下一次开会时', '安静的半小时里', '账单付清以后', '火车晚点的时候', '回到桌前', '长周末里', '门开着的时候', '傍晚凉下来'],
  ['把说好的事写下来', '讲清楚由谁决定', '再看一遍计划', '把一个日子提前', '多问一个人的看法', '先读最后一页', '把手机放进抽屉', '数一数花掉的钟点', '谢谢替你顶班的人', '在纸上画出这一周', '两件事里挑小的那件', '留一个空着的晚上'],
  ['，再告诉一个人。', '，便条贴在看得见的地方。', '，然后绕着街区走一圈。', '，先不答应新的事。', '，免得别人去猜。', '，到点就停。', '，哪怕觉得太早。', '，其余的放一天再说。', '，头一回试最省钱。', '，顺便问问漏了什么。', '，今天就合上本子。', '，下次从这里接着做。'],
  ['用铅笔', '不慌不忙', '一个人', '和朋友一道', '慢慢喘口气', '回话之前', '点着灯', '平平静静', '就这一次', '念出声来', '坐在厨房桌旁', '外套还没脱'],
] as const;
export function filler(lang: 'en' | 'zh'): (times: number) => string {
  let n = 0;
  const [a, b, c, d] = lang === 'en' ? EN : ZH;
  const one = (): string => {
    const i = n++;
    // neighbours share no clause
    const x = i % 12, y = (Math.floor(i / 12) + i) % 12, z = (Math.floor(i / 144) + Math.floor(i / 12) * 5 + i) % 12;
    const w = (x + y + z) % 12; // so that no two sentences share more than two of their four clauses
    return lang === 'en' ? ` ${a[x]}, ${d[w]}, ${b[y]}, ${c[z]}` : `${a[x]}${d[w]}${b[y]}${c[z]}`;
  };
  return (times) => Array.from({ length: times }, one).join('');
}
