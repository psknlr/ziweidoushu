/**
 * 智能体对话存储(本地):多轮对话按命盘归档,支持历史查看、删除与导出。
 * 存储后端可注入(测试 / 非浏览器环境),默认 localStorage。
 * 这里只管本机的这一份;登录账户并开启「对话历史保存在账户中」后,由 history-sync.ts 与账户里的那一份互相同步。
 */

import { APP_NAME, APP_PUBLISHER } from './brand.js';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
  /** ISO 时间 */
  at: string;
  /** 回答方标签(模型名 / 网关);用于双模型对比时分流历史 */
  label?: string;
  /** 随问题携带的运限上下文(仅送模型,不在气泡中展示) */
  context?: string;
  skill?: string;
  mode?: string;
  /** 命理体系:ziwei / bazi / both / astro / all */
  system?: string;
  /** 模型思考过程(推理型模型),与正文分开呈现,不进入历史上下文 */
  reasoning?: string;
  error?: boolean;
  /** 仍在生成(由对话运行时维护;若启动时仍为 true,说明上次生成被系统中断) */
  pending?: boolean;
  /** 已输出部分内容后连接中断,可「继续生成」 */
  interrupted?: boolean;
  /** 用户主动停止(保留已输出内容) */
  stopped?: boolean;
  /** 附加状态说明(中断原因等),仅界面展示,不送模型 */
  notice?: string;
  /**
   * 这一问在模型服务那里的编号(回答一条):每个请求都带上它,「继续生成」与「重试」沿用,站点当天只计一次提问
   * (lib/zixi-quota.ts)。只有 TaoChronos 默认服务用它
   */
  ask?: string;
}

export interface ConversationMember {
  /** 档案 id(当前盘为 'current') */
  id: string;
  name: string;
  chartHash: string;
}

export interface Conversation {
  id: string;
  chartHash: string;
  /** 命盘可读标签,如「男命 1990-1-15」 */
  chartLabel: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  turns: ChatTurn[];
  /** 群盘成员(单人对话缺省) */
  members?: ConversationMember[];
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const STORAGE_KEY = 'ziwei.chats.v1';
export const MAX_CONVERSATIONS = 200;

/**
 * 存储里发生了什么(供同步用):保存了哪一段,或删除了哪些(latest:其中最晚的一次改动时间,毫秒);
 * cleared 表示整组清空(null = 全部)
 */
export type StoreEvent = { saved: string } | { removed: string[]; latest: number; cleared?: string | null };

const latestOf = (list: Conversation[]): number => list.reduce((most, c) => Math.max(most, Date.parse(c.updatedAt) || 0), 0);

/**
 * The copy of a conversation to build on: the one the page shows, unless the store holds a later one (it came
 * from the person's account a moment ago and the page has yet to catch up). A turn added to the older copy
 * would otherwise replace what another device wrote.
 */
export function latestCopy(store: Pick<ChatStore, 'get'>, shown: Conversation): Conversation {
  const stored = store.get(shown.id);
  return stored && Date.parse(stored.updatedAt) > Date.parse(shown.updatedAt) ? stored : shown;
}

/**
 * 一段对话「此刻被改动」的时间:不早于上一次改动之后。设备时钟偏慢、或这段对话刚从别的设备同步来时,
 * 也保证本机的新改动比原来的那一份新(同步时较新的一份胜出)。
 */
export function laterIso(previous: string | undefined, now: number = Date.now()): string {
  const before = previous ? Date.parse(previous) : NaN;
  return new Date(Number.isNaN(before) ? now : Math.max(now, before + 1)).toISOString();
}

export function createMemoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

function defaultStorage(): KeyValueStorage {
  return typeof localStorage !== 'undefined' ? localStorage : createMemoryStorage();
}

export function newConversation(chartHash: string, chartLabel: string, now = new Date(), members?: ConversationMember[]): Conversation {
  const at = now.toISOString();
  return {
    id: `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    chartHash,
    chartLabel,
    title: '',
    createdAt: at,
    updatedAt: at,
    turns: [],
    ...(members?.length ? { members } : {}),
  };
}

/** 群盘对话键:全体成员哈希排序后拼接(与点选顺序无关);单人即其 chartHash */
export function groupKey(hashes: string[]): string {
  if (hashes.length <= 1) return hashes[0] ?? '';
  return [...new Set(hashes)].sort().join('+');
}

/** 本地时间格式化(对话以 ISO/UTC 存储,展示一律按设备时区) */
const pad2 = (n: number) => String(n).padStart(2, '0');
/** HH:MM */
export function formatClock(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
/** MM-DD HH:MM */
export function formatStamp(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${formatClock(iso)}`;
}
/** YYYY-MM-DD HH:MM:SS */
export function formatFull(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${formatClock(iso)}:${pad2(d.getSeconds())}`;
}

/**
 * 收敛「残留的生成中状态」:应用被系统终止或页面刷新时,回答可能停在 pending。
 * 重新载入后没有任务在跑,把它们标成可续写(有内容)或可重试(无内容)。
 */
export function settleStale(conv: Conversation): Conversation {
  if (!conv.turns.some((t) => t.pending)) return conv;
  return {
    ...conv,
    turns: conv.turns.map((t): ChatTurn => {
      if (!t.pending) return t;
      const { pending: _pending, ...rest } = t;
      return t.content.trim()
        ? { ...rest, interrupted: true, notice: '上次生成被中断(应用被关闭或切到后台过久)' }
        : { ...rest, content: '生成被中断,尚未收到内容', error: true };
    }),
  };
}

/** 对话标题:取首问前 24 字;空问题用技法名兜底 */
export function conversationTitle(question: string, fallback: string): string {
  const q = question.replace(/\s+/g, ' ').trim();
  if (!q) return fallback;
  return q.length > 24 ? `${q.slice(0, 24)}…` : q;
}

/**
 * 供模型使用的历史消息:全部用户轮(含运限上下文)+ 指定回答方的有效回答。
 * 双模型对比时各模型只看到自己的既往回答,避免串流。
 * label 为 null:一问一答的对话(紫析对话里 Tao-R1 与手机直连轮流作答):每个问题取其后最后一条有效回答,不论回答方。
 */
export function historyFor(conv: Conversation, label: string | null): { role: 'user' | 'assistant'; content: string }[] {
  const out: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const t of conv.turns) {
    if (t.role === 'user') {
      out.push({ role: 'user', content: t.content + (t.context ? `\n\n${t.context}` : '') });
    } else if ((label === null || t.label === label) && !t.error && t.content.trim()) {
      const last = out[out.length - 1];
      // one answer a question: a later one (another model's, in a conversation handed over) takes the earlier's place
      if (label === null && last?.role === 'assistant') last.content = t.content;
      else out.push({ role: 'assistant', content: t.content });
    }
  }
  // 末尾若是未获回答的用户轮(刚发出的问题),交由调用方追加,这里去掉
  while (out.length > 0 && out[out.length - 1]!.role === 'user') out.pop();
  return out;
}

/** Conversations of the general ZiXi chat (not tied to a chart) carry a key of this form instead of a chart hash. */
export const isZixiConversation = (conv: Pick<Conversation, 'chartHash'>): boolean => conv.chartHash.startsWith('zixi:');

export function conversationToMarkdown(conv: Conversation, lang: 'en' | 'zh' = 'zh'): string {
  const general = isZixiConversation(conv);
  const en = general && lang === 'en';
  const lines = [
    `# ${conv.title || (general ? (en ? 'ZiXi conversation' : '紫析对话') : '紫微斗数对话')}`,
    '',
    // a general conversation has no chart, so there is nothing to name here
    ...(general ? [] : [`- 命盘:${conv.chartLabel}(hash ${conv.chartHash})`]),
    en ? `- Time: ${formatFull(conv.createdAt)} ~ ${formatFull(conv.updatedAt)}` : `- 时间:${formatFull(conv.createdAt)} ~ ${formatFull(conv.updatedAt)}`,
    en ? `- From: ZiXi (${APP_NAME}) · ${APP_PUBLISHER}` : `- 出品:${APP_NAME} · ${APP_PUBLISHER}`,
    '',
  ];
  if (conv.members?.length) lines.splice(3, 0, `- 参与人物:${conv.members.map((m) => m.name).join('、')}`);
  for (const t of conv.turns) {
    const who = t.role === 'user' ? (en ? '**You**' : '**问**') : en ? `**ZiXi${t.label ? ` (${t.label})` : ''}**` : `**答${t.label ? `(${t.label})` : ''}**`;
    lines.push(`${who}${en ? ':' : ':'}`, '');
    if (t.role === 'assistant' && t.reasoning?.trim()) {
      lines.push(`<details><summary>${en ? 'Reasoning' : '思考过程'}</summary>`, '', t.reasoning.trim(), '', '</details>', '');
    }
    lines.push(t.content.trim(), '');
    if (t.role === 'assistant' && (t.interrupted || t.stopped || t.pending)) lines.push(en ? '> (This answer was not completed)' : '> (本回答未生成完整)', '');
    if (t.role === 'user' && t.context) lines.push('> ' + t.context.split('\n').join('\n> '), '');
  }
  lines.push(
    '---',
    general
      ? en
        ? 'General information for suitable adults. Not medical advice, and not a basis for medical, legal, financial or other major decisions.'
        : '面向适合的成年人的一般性信息,不构成医疗建议,也不作为医疗、法律、财务或其他重大决定的依据。'
      : '命理内容仅供文化研究与自我认知参考,不构成医疗/投资/重大决策建议。',
  );
  return lines.join('\n');
}

export class ChatStore {
  private readonly listeners = new Set<(event: StoreEvent) => void>();

  constructor(
    private readonly storage: KeyValueStorage = defaultStorage(),
    readonly maxConversations = MAX_CONVERSATIONS,
  ) {}

  /** 订阅保存与删除(只有显式的保存 / 删除才通知;因容量淘汰的旧对话不算删除) */
  subscribe(listener: (event: StoreEvent) => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  private emit(event: StoreEvent): void {
    for (const fn of this.listeners) {
      try {
        fn(event);
      } catch {
        /* 订阅方的错误不影响存储 */
      }
    }
  }

  private readAll(): Conversation[] {
    try {
      const raw = JSON.parse(this.storage.getItem(STORAGE_KEY) ?? '[]') as unknown;
      return Array.isArray(raw) ? (raw as Conversation[]).filter((c) => c && typeof c.id === 'string') : [];
    } catch {
      return [];
    }
  }

  /**
   * 写入全部对话。存储写满(配额超限)时不抛错:从最久未更新的一端逐步淘汰后重试,
   * 保证「正在生成的这段」始终能落盘;返回是否写入成功。
   */
  private writeAll(list: Conversation[]): boolean {
    let cur = list;
    for (;;) {
      try {
        this.storage.setItem(STORAGE_KEY, JSON.stringify(cur));
        return true;
      } catch {
        if (cur.length <= 1) return false;
        cur = cur.slice(0, Math.max(1, Math.floor(cur.length * 0.75)));
      }
    }
  }

  /** 按最近更新倒序;传 chartHash 仅取该盘的对话 */
  list(chartHash?: string): Conversation[] {
    return this.readAll()
      .filter((c) => !chartHash || c.chartHash === chartHash)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  get(id: string): Conversation | undefined {
    return this.readAll().find((c) => c.id === id);
  }

  /** 新增或覆盖;超过上限时淘汰最久未更新的对话 */
  save(conv: Conversation): void {
    const rest = this.readAll().filter((c) => c.id !== conv.id);
    rest.push(conv);
    rest.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    this.writeAll(rest.slice(0, this.maxConversations));
    this.emit({ saved: conv.id });
  }

  /**
   * Keep a copy that came from the person's account, without losing anything for it. Where `save` drops the
   * oldest conversations to stay within the cap or the browser's room, this drops only older ones that `spare`
   * says are safe elsewhere (the account holds them): never the copy itself, and never a newer conversation for
   * an older one. False when there was no room: nothing was changed.
   */
  put(conv: Conversation, spare: (c: Conversation) => boolean): boolean {
    const next = this.readAll().filter((c) => c.id !== conv.id);
    next.push(conv);
    next.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    /** drops the oldest conversation that may go; false when there is none */
    const dropOne = (): boolean => {
      for (let i = next.length - 1; i >= 0; i--) {
        const c = next[i]!;
        if (c.id === conv.id) return false; // everything further up is newer than the copy
        if (spare(c)) {
          next.splice(i, 1);
          return true;
        }
      }
      return false;
    };
    while (next.length > this.maxConversations) if (!dropOne()) return false;
    for (;;) {
      try {
        this.storage.setItem(STORAGE_KEY, JSON.stringify(next));
        break;
      } catch {
        if (!dropOne()) return false;
      }
    }
    this.emit({ saved: conv.id });
    return true;
  }

  remove(id: string): void {
    const all = this.readAll();
    this.writeKept(all.filter((c) => c.id !== id));
    const gone = all.filter((c) => c.id === id);
    if (gone.length) this.emit({ removed: [id], latest: latestOf(gone) });
  }

  /** 清空(可限定某张盘) */
  clear(chartHash?: string): void {
    const all = this.readAll();
    const kept = chartHash ? all.filter((c) => c.chartHash !== chartHash) : [];
    this.writeKept(kept);
    const gone = all.filter((c) => !kept.includes(c));
    this.emit({ removed: gone.map((c) => c.id), latest: latestOf(gone), cleared: chartHash ?? null });
  }

  /** 删除类操作:只会让数据变小,写入失败(存储不可用)时静默忽略 */
  private writeKept(list: Conversation[]): void {
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {
      /* 存储不可用 */
    }
  }

  exportJson(chartHash?: string): string {
    return JSON.stringify(
      {
        generator: `${APP_NAME} · IMPF-AI`,
        exportedAt: new Date().toISOString(),
        conversations: this.list(chartHash),
      },
      null,
      2,
    );
  }
}
