/**
 * The ZiXi conversation: the home of the app. One composer for everything that is not a chart reading
 * (food and nutrition, planning, reflection); chart readings keep their own panel, which works from the
 * deterministic chart.
 *
 * What happens to a question: the router picks a domain; the system prompt is assembled from that domain's
 * rules, the nutrition engine's results (never the model's own arithmetic) and the memories the person allowed
 * for that domain; the answer is scanned for the person's allergens when it arrives. Generation runs in the
 * shared chat runtime, so it continues when the person leaves this tab.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ALLERGEN_LABELS, buildNourishPrompt, scanTextForAllergens, type AllergenId } from '@ziwei/nutrition';
import { AGENTS, buildCorePrompt, CRISIS_LINES, route, type AgentId, type Route } from '../lib/agents.js';
import { effectiveChannel, loadDirectProviders, providerReady, streamDirect, type Channel, type ChatMessage } from '../lib/ai-channel.js';
import { CONTINUE_PROMPT, RESUME_WAIT_NOTICE, RESUMING_NOTICE, type RunTarget } from '../lib/chat-runtime.js';
import { conversationTitle, conversationToMarkdown, formatClock, formatStamp, historyFor, laterIso, latestCopy, newConversation, settleStale, type ChatTurn, type Conversation } from '../lib/chat-store.js';
import { copyText } from '../lib/clipboard.js';
import { saveTextFile } from '../lib/export-file.js';
import { tr, useLang, type Lang, type Text } from '../lib/i18n.js';
import { APP_SLOGAN } from '../lib/brand.js';
import { Markdown } from '../lib/markdown.js';
import { memoryPrompt } from '../lib/memory.js';
import type { NourishSection, View } from '../lib/nav.js';
import { planFor, plansStore, logStore, profileStore, targetsFor, totalsOn } from '../lib/nourish-store.js';
import { personalFor } from '../lib/personal.js';
import { personalStore } from '../lib/personal-store.js';
import { usePwa } from '../lib/pwa.js';
import { askHistoryFirst, useHistorySync } from '../lib/history-sync-instance.js';
import { chatRuntime, chatStore, useRuntimeSnapshot } from '../lib/runtime-instance.js';
import { HistoryPrompt } from './HistorySync.js';
import { newTurnId, streamTao, TAO_LABEL, taoIsService, useTaoAccount } from '../lib/taochronos.js';
import { answeredByPhone, directLabel, forgetDirect, loadDirect, streamPhone, useDirect } from '../lib/direct-model.js';
import { useQuota } from '../lib/zixi-quota.js';
import { dailyCard, tarotStore } from '../lib/tarot-store.js';
import { localDate } from '../lib/tasks.js';
import { toast } from '../lib/toast.js';
import { memoryStore } from '../lib/zixi-stores.js';
import { IconArrowDown, IconArrowUp, IconBowl, IconCalendar, IconChart, IconClose, IconCompose, IconContinue, IconCopy, IconDownload, IconLog, IconMoon, IconMore, IconNourish, IconRetry, IconSidebar, IconStop, IconTrash } from './Icons.js';
import type { NavigateTarget } from './TodayView.js';
import { NewYearCard } from './newyear/NewYearCard.js';
import { Logo } from './Logo.js';
import { QuotaNote } from './QuotaNote.js';

/** every ZiXi conversation is filed under this key in the chat store (chart readings use the chart's hash) */
export const CORE_KEY = 'zixi:core';
const SIDE_KEY = 'ziwei.chat.side.v1';
const isWide = () => typeof window !== 'undefined' && !!window.matchMedia?.('(min-width: 921px)').matches;

export interface CoreChatProps {
  active: boolean;
  channel: Channel;
  /** a question handed over from another tab; sent once per nonce */
  /** a question from another page; `draft`: it waits in the box for its writer to send */
  ask: { text: string; nonce: number; draft?: boolean } | null;
  /** open this stored conversation (from a "finished in the background" notice) */
  openRequest: { id: string; nonce: number } | null;
  chartLoaded: boolean;
  onNavigate: (target: NavigateTarget) => void;
}

/** The chat runtime's own status lines, in English (it writes them in Chinese). */
const NOTICE_EN: Record<string, string> = {
  [RESUME_WAIT_NOTICE]: 'The connection was interrupted in the background. Writing on when you come back…',
  [RESUMING_NOTICE]: 'Writing on…',
};

const T = {
  title: { en: 'How can I help you today?', zh: '今天想聊点什么?' },
  sub: APP_SLOGAN,
  placeholder: { en: 'Ask ZiXi anything…', zh: '问问紫析…' },
  followUp: { en: 'Ask a follow-up…', zh: '继续追问…' },
  newChat: { en: 'New chat', zh: '新对话' },
  history: { en: 'Conversations', zh: '对话历史' },
  empty: { en: 'Nothing here yet. Conversations are saved on this device only.', zh: '暂无记录。对话只保存在本机。' },
  emptySynced: { en: 'Nothing here yet. Conversations are saved on this device and in your account.', zh: '暂无记录。对话保存在本机和你的账户中。' },
  emptyAsk: { en: 'Nothing here yet.', zh: '暂无记录。' },
  generating: { en: 'Generating', zh: '生成中' },
  stopped: { en: 'Stopped', zh: '已停止' },
  unfinished: { en: 'Unfinished', zh: '未完成' },
  copy: { en: 'Copy', zh: '复制' },
  copied: { en: 'Copied', zh: '已复制' },
  copyFailed: { en: 'Could not copy', zh: '复制失败' },
  continue: { en: 'Continue', zh: '继续生成' },
  retry: { en: 'Retry', zh: '重试' },
  send: { en: 'Send', zh: '发送' },
  stop: { en: 'Stop generating', zh: '停止生成' },
  thinking: { en: 'Thinking', zh: '思考中' },
  thought: { en: 'Reasoning', zh: '思考过程' },
  background: { en: 'Generating · you can switch tabs, it continues in the background', zh: '正在生成 · 可切换到其他页面,后台继续' },
  offline: { en: 'You are offline: past conversations can be read and exported; new answers need a connection.', zh: '当前离线:历史对话可以照常查看与导出,新的回答需要联网。' },
  disclaimer: { en: 'General information, not medical advice. Chart readings are for reflection only.', zh: '仅为一般信息,不是医疗建议。命理解读仅供自我反思。' },
  delete: { en: 'Delete', zh: '删除' },
  clear: { en: 'Clear all', zh: '清空' },
  export: { en: 'Export this conversation (Markdown)', zh: '导出本次对话(Markdown)' },
  copyAll: { en: 'Copy this conversation', zh: '复制本次对话' },
  more: { en: 'More', zh: '更多操作' },
  untitled: { en: '(untitled)', zh: '(无标题)' },
  latest: { en: 'Jump to latest', zh: '回到最新' },
  chartHint: { en: 'Chart readings use your chart’s facts in', zh: '命盘解读会用到排盘事实,请到' },
  chartHintLink: { en: 'Chart reading', zh: '命盘解读' },
  needModelTitle: { en: 'Choose how ZiXi answers', zh: '先选一种作答方式' },
  taoSignInTitle: { en: 'Sign in to start', zh: '登录后即可开始' },
  taoSignIn: {
    en: `ZiXi answers with ${TAO_LABEL}. Sign in with your TaoChronos account: there is nothing else to set up.`,
    zh: `紫析使用 ${TAO_LABEL} 作答。用 TaoChronos 账户登录即可,无需其他设置。`,
  },
  taoWait: { en: 'Connecting to the account service. Try again in a moment.', zh: '正在连接账户服务,请稍后再试。' },
  taoDownTitle: { en: 'Not connected yet', zh: '尚未接通' },
  taoDown: {
    en: 'The TaoChronos account service is not connected to this site yet, so ZiXi cannot answer here for now. Everything else works, and your data stays on this device.',
    zh: 'TaoChronos 账户服务还没有接到本站,紫析暂时无法在这里作答。其他功能照常可用,数据只保存在本设备。',
  },
} satisfies Record<string, Text>;

interface Chip {
  label: Text;
  desc: Text;
  icon: typeof IconBowl;
  act: { kind: 'go'; view: View; nourish?: NourishSection; chartReading?: boolean } | { kind: 'ask'; text: Text };
}

const CHIPS: readonly Chip[] = [
  { label: { en: 'Plan my meals', zh: '规划我的餐食' }, desc: { en: 'A day or a week inside your requirements', zh: '在你的饮食要求之内安排一天或一周' }, icon: IconBowl, act: { kind: 'go', view: 'nourish', nourish: 'plan' } },
  { label: { en: 'Analyse my food', zh: '分析我吃的' }, desc: { en: 'Log a meal and see what it adds up to', zh: '记录一餐,看看它带来了什么' }, icon: IconLog, act: { kind: 'go', view: 'nourish', nourish: 'log' } },
  { label: { en: 'Explore food wellness', zh: '了解食养' }, desc: { en: 'Food tradition and the solar terms', zh: '饮食传统与二十四节气' }, icon: IconNourish, act: { kind: 'go', view: 'nourish', nourish: 'wellness' } },
  { label: { en: 'Explore my birth chart', zh: '探索我的命盘' }, desc: { en: 'Zi Wei, BaZi and astrology in one place', zh: '紫微、八字、星座三盘合一' }, icon: IconChart, act: { kind: 'go', view: 'discover' } },
  {
    label: { en: 'Plan my week', zh: '规划这一周' },
    desc: { en: 'What matters, and a realistic outline', zh: '理清重点,排一个可行的安排' },
    icon: IconCalendar,
    act: { kind: 'ask', text: { en: 'Help me plan my week. Ask me what matters most this week, one question at a time, then suggest a realistic outline.', zh: '帮我规划这一周。先一个一个地问我这周最重要的事,再给出一个切实可行的安排。' } },
  },
  {
    label: { en: 'Reflect on my life', zh: '回想我的生活' },
    desc: { en: 'A few questions, at your pace', zh: '几个问题,按你的节奏来' },
    icon: IconMoon,
    act: { kind: 'ask', text: { en: 'I would like to reflect on how things are going in my life. Ask me a few questions, one at a time.', zh: '我想回想一下最近的生活状态。请一个一个地问我几个问题。' } },
  },
];

function ThinkingBlock({ reasoning, streaming, hasText, lang }: { reasoning: string; streaming: boolean; hasText: boolean; lang: Lang }) {
  const [open, setOpen] = useState(streaming && !hasText);
  const collapsed = useRef(false);
  useEffect(() => {
    if (hasText && !collapsed.current) {
      collapsed.current = true;
      setOpen(false);
    }
  }, [hasText]);
  return (
    <details className="think" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary className="think-summary">
        {streaming && !hasText ? (
          <span>
            {tr(lang, T.thinking)}
            <span className="think-dots" />
          </span>
        ) : (
          <span>{tr(lang, T.thought)}</span>
        )}
      </summary>
      <div className="think-body">{reasoning}</div>
    </details>
  );
}

interface Exchange {
  user?: { turn: ChatTurn; index: number };
  answers: { turn: ChatTurn; index: number }[];
}
function toExchanges(turns: ChatTurn[]): Exchange[] {
  const out: Exchange[] = [];
  turns.forEach((turn, index) => {
    if (turn.role === 'user') out.push({ user: { turn, index }, answers: [] });
    else {
      if (out.length === 0) out.push({ answers: [] });
      (out[out.length - 1] as Exchange).answers.push({ turn, index });
    }
  });
  return out;
}

function groupByDay(list: Conversation[], lang: Lang, now = new Date()): { label: string; items: Conversation[] }[] {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const bucket = (iso: string) => {
    const t = new Date(iso).getTime();
    if (!(t < start)) return lang === 'zh' ? '今天' : 'Today';
    if (t >= start - 86_400_000) return lang === 'zh' ? '昨天' : 'Yesterday';
    if (t >= start - 6 * 86_400_000) return lang === 'zh' ? '近 7 天' : 'Last 7 days';
    return lang === 'zh' ? '更早' : 'Earlier';
  };
  const groups: { label: string; items: Conversation[] }[] = [];
  for (const c of list) {
    const label = bucket(c.updatedAt);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(c);
    else groups.push({ label, items: [c] });
  }
  return groups;
}

const DOMAIN_TAG: Record<Route['domain'], Text> = { nourish: { en: 'Nourish', zh: '滋养' }, chart: { en: 'Discover', zh: '探索' }, tarot: { en: 'Tarot', zh: '塔罗' }, life: { en: 'Evolve', zh: '成长' } };

interface Answerer {
  label: string;
  /** `ask`: the question's id at the model service (only TaoChronos's default service uses it) */
  stream: (messages: ChatMessage[], signal: AbortSignal, ask: string) => AsyncGenerator<{ text?: string; reasoning?: string; notice?: string }>;
}

export function CoreChat({ active, channel, ask, openRequest, chartLoaded, onNavigate }: CoreChatProps) {
  const lang = useLang();
  const t = (text: Text) => tr(lang, text);
  const snap = useRuntimeSnapshot(active);
  const tao = useTaoAccount();
  const profile = profileStore.use();
  const plans = plansStore.use();
  const log = logStore.use();
  const memory = memoryStore.use();
  const { online } = usePwa();

  const [conv, setConv] = useState<Conversation | null>(() => {
    const running = chatRuntime.runningFor(CORE_KEY);
    return running ?? null;
  });
  const [question, setQuestion] = useState('');
  const [sideOpen, setSideOpen] = useState(() => {
    try {
      return localStorage.getItem(SIDE_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showJump, setShowJump] = useState(false);
  const [historyTick, setHistoryTick] = useState(0);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stickRef = useRef(true);
  const scrollPosRef = useRef(0);
  const coarsePointer = useMemo(() => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches, []);

  // the live copy (while generating) wins over the stored one
  const shown = conv ? (snap.live[conv.id] ?? conv) : null;
  const busy = shown ? snap.running.includes(shown.id) : false;

  // when a run ends, keep the finished conversation
  useEffect(() => {
    if (!conv || busy) return;
    const stored = chatStore.get(conv.id);
    if (stored && stored.updatedAt !== conv.updatedAt) setConv(stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);

  // conversations that came from, or were deleted in, the person's account (lib/history-sync.ts)
  const sync = useHistorySync();
  useEffect(() => {
    if (!conv || busy) return;
    const stored = chatStore.get(conv.id);
    if (!stored) {
      // gone from the device because of the account; one the browser had no room to store stays open
      if (!chatRuntime.get(conv.id)) setConv(null);
    } else if (stored.updatedAt !== conv.updatedAt) setConv(stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sync.rev]);

  const history = useMemo(() => {
    void historyTick;
    void snap.running;
    void snap.lastFinished;
    void sync.rev;
    return chatStore.list(CORE_KEY);
  }, [historyTick, snap.running, snap.lastFinished, sync.rev]);

  const convId = conv?.id ?? null;
  useEffect(() => {
    chatRuntime.setViewing(active ? convId : null);
    return () => chatRuntime.setViewing(null);
  }, [active, convId]);

  const lastTurn = shown ? shown.turns[shown.turns.length - 1] : undefined;
  const progress = (shown?.turns.length ?? 0) * 1e7 + (lastTurn?.content.length ?? 0) + (lastTurn?.reasoning?.length ?? 0);
  useEffect(() => {
    const el = logRef.current;
    if (el && active && stickRef.current) el.scrollTop = progress > 0 ? el.scrollHeight : 0;
  }, [progress, active, convId]);
  useLayoutEffect(() => {
    const el = logRef.current;
    if (el && active && !stickRef.current) el.scrollTop = scrollPosRef.current;
  }, [active]);
  const progressRef = useRef(0);
  progressRef.current = progress;
  useEffect(() => {
    const el = logRef.current;
    if (!el || !active || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (stickRef.current && progressRef.current > 0) el.scrollTop = el.scrollHeight;
    });
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [active]);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el || !active) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [question, active]);

  useEffect(() => {
    if (!active || !(menuOpen || drawerOpen)) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (menuOpen) setMenuOpen(false);
      else setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, menuOpen, drawerOpen]);

  // ---- who answers
  const providers = loadDirectProviders();
  // a copy served with TaoChronos's account service answers with its default service, and has no other model
  const resolved = effectiveChannel(channel, taoIsService(tao.state));
  // today's questions: the line under the box, or above it when they are used up (components/QuotaNote.tsx)
  const quota = useQuota();
  const quotaSpentNow = tao.state === 'in' && quota !== null && quota.limit !== null && (quota.left ?? 0) <= 0;
  const openInvite = () => onNavigate({ view: 'you', anchor: 'invite' });
  const openAccount = () => onNavigate({ view: 'you' });
  const taoAnswerer: Answerer = { label: TAO_LABEL, stream: (messages, signal, ask) => streamTao(messages, signal, lang, ask) };
  const directAnswerer = (i: 0 | 1): Answerer => ({ label: providers[i].label, stream: (messages, signal) => streamDirect(providers[i], messages, signal, lang) });
  // inside the installed app, a signed-in person's everyday questions are asked of the model provider from the phone
  // itself (lib/direct-model.ts): not through the site, and not counted
  const direct = useDirect();
  const taoUser = tao.state === 'in' ? (tao.me?.user ?? null) : null;
  useEffect(() => {
    if (resolved !== 'tao') return;
    if (taoUser) void loadDirect(taoUser);
    else if (tao.state === 'out' || tao.state === 'none') forgetDirect();
  }, [resolved, taoUser, tao.state]);
  const phoneAnswerer: Answerer | null =
    resolved === 'tao' && tao.state === 'in' && direct ? { label: directLabel(direct), stream: (messages, signal) => streamPhone(messages, signal, lang) } : null;
  /** In TaoChronos's service one model answers each question, Tao-R1 or the phone's: each sees the conversation's every answer. */
  const historyLabel = (answerer: Answerer): string | null => (resolved === 'tao' ? null : answerer.label);

  /**
   * Who answers here, or why nobody can yet and where that is put right (`wait`: the account service is still being
   * asked). With the question's route (and whether its prompt carries the person's own nutrition plan), an everyday
   * question in the app is the phone's.
   */
  const answerers = (asked?: { route: Route; personal: boolean; text: string }): { ok: Answerer[] } | { problem: Text; title: Text; action: 'account' | 'settings' | 'wait' | 'none' } => {
    if (resolved === 'tao') {
      if (tao.state === 'in') return { ok: [phoneAnswerer && asked && answeredByPhone(asked.route, asked.personal, asked.text) ? phoneAnswerer : taoAnswerer] };
      if (tao.state === 'unknown') return { problem: T.taoWait, title: T.taoWait, action: 'wait' };
      if (tao.state === 'none') return { problem: T.taoDown, title: T.taoDownTitle, action: 'none' };
      return { problem: T.taoSignIn, title: T.taoSignInTitle, action: 'account' };
    }
    if (resolved === 'compare') {
      if (providerReady(providers[0]) && providerReady(providers[1])) return { ok: [directAnswerer(0), directAnswerer(1)] };
      return { problem: { en: 'Comparing two models needs both set up in Settings.', zh: '双模型对比需要在设置里把两个模型都配置好。' }, title: T.needModelTitle, action: 'settings' };
    }
    // the gateway serves chart readings only: outside them the person's own model answers
    const index: 0 | 1 = resolved === 'directB' ? 1 : 0;
    if (providerReady(providers[index])) return { ok: [directAnswerer(index)] };
    return {
      problem: { en: `Add an API key for ${providers[index].label} under You → Settings to start chatting.`, zh: `请先到「我 → 设置」为 ${providers[index].label} 填写 API Key,即可开始对话。` },
      title: T.needModelTitle,
      action: 'settings',
    };
  };

  const channelText = (() => {
    const a = answerers();
    if ('ok' in a) return [...a.ok, ...(phoneAnswerer ? [phoneAnswerer] : [])].map((x) => x.label).join(' + ');
    return resolved === 'tao' ? TAO_LABEL : lang === 'zh' ? '未配置模型' : 'no model set up';
  })();

  // ---- the prompt for one question
  const systemPromptFor = (text: string): { prompt: string; route: Route; personal: boolean; text: string } => {
    const r = route(text);
    const today = localDate(new Date());
    let nourishPrompt: string | null = null;
    if (r.domain === 'nourish' && profile) {
      const targets = targetsFor(profile);
      const plan = planFor(plans, today)?.day ?? null;
      // the personal plan as the engine built it today: the model explains it and may not change it
      const personal = personalFor(profile, targets, personalStore.get(), today, dailyCard(tarotStore.get(), today)).plan;
      nourishPrompt = buildNourishPrompt({ lang, profile, targets, plan, loggedToday: totalsOn(log, today), personal });
    }
    const kind = r.domain === 'nourish' ? 'nourish' : r.domain === 'chart' ? 'chart' : 'core';
    return { prompt: buildCorePrompt({ lang, route: r, today, nourishPrompt, memory: memoryPrompt(memory, kind, lang), chartLoaded }), route: r, personal: nourishPrompt !== null, text };
  };

  /** `ask`: the question's id at the model service, the same for every request of it (it is counted once) */
  const runnerFor = (answerer: Answerer, prompt: string, hist: ChatMessage[], sent: string, ask: string): RunTarget['run'] => {
    const messages: ChatMessage[] = [{ role: 'system', content: prompt }, ...hist, { role: 'user', content: sent }];
    return (signal, partial) => answerer.stream(partial ? [...messages, { role: 'assistant', content: partial }, { role: 'user', content: CONTINUE_PROMPT }] : messages, signal, ask);
  };

  const send = (override?: string) => {
    const text = (override ?? question).trim();
    if (!text || busy) return;
    const asked = systemPromptFor(text);
    const who = answerers(asked);
    if (!('ok' in who)) {
      const open = who.action === 'account' ? (lang === 'zh' ? '去登录' : 'Sign in') : who.action === 'settings' ? (lang === 'zh' ? '去设置' : 'Open') : null;
      toast(t(who.problem), { tone: 'error', ...(open ? { action: { label: open, run: () => onNavigate({ view: 'you' }) } } : {}) });
      return;
    }
    // the first question of a signed-in person: where their history is kept is asked first, then the question goes
    if (askHistoryFirst(() => send(override))) return;
    const { prompt, route: r } = asked;
    const now = new Date().toISOString();
    const base = shown ? latestCopy(chatStore, shown) : newConversation(CORE_KEY, 'ZiXi', new Date());
    const userTurn: ChatTurn = { role: 'user', content: text, at: now, system: 'zixi', skill: r.domain, ...(r.crisis ? { mode: 'crisis' } : {}) };
    const startIndex = base.turns.length + 1;
    const asks = who.ok.map(() => newTurnId());
    const next: Conversation = {
      ...base,
      title: base.title || conversationTitle(text, 'ZiXi'),
      turns: [...base.turns, userTurn, ...who.ok.map((a, i): ChatTurn => ({ role: 'assistant', content: '', at: now, label: a.label, ask: asks[i] }))],
      updatedAt: laterIso(base.updatedAt, Date.parse(now)),
    };
    const targets: RunTarget[] = who.ok.map((a, i) => ({ turnIndex: startIndex + i, run: runnerFor(a, prompt, historyFor(base, historyLabel(a)), text, asks[i]!), guard: r.domain !== 'nourish' }));
    if (!chatRuntime.start(next, targets)) return;
    stickRef.current = true;
    setShowJump(false);
    setConv(next);
    if (override === undefined) setQuestion('');
  };

  // a question handed over from another tab
  const handledAsk = useRef(0);
  useEffect(() => {
    if (!ask || ask.nonce === handledAsk.current || !active) return;
    handledAsk.current = ask.nonce;
    if (busy) {
      setQuestion(ask.text);
      return;
    }
    // one that only waits to be read over and sent: a new conversation, with the question in the box
    if (ask.draft) {
      setConv(null);
      setQuestion(ask.text);
      return;
    }
    // a handed-over question starts its own conversation
    setConv(null);
    // nobody can answer yet (not signed in, or the service is still being asked): it waits in the box instead of being lost
    if (!('ok' in answerers())) setQuestion(ask.text);
    queueMicrotask(() => sendRef.current(ask.text));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask, active]);
  const sendRef = useRef(send);
  sendRef.current = send;

  const regenerate = (index: number) => {
    const cur = shown && latestCopy(chatStore, shown);
    const turn = cur?.turns[index];
    if (!cur || !turn || turn.role !== 'assistant' || busy) return;
    let u = index - 1;
    while (u >= 0 && cur.turns[u]?.role !== 'user') u--;
    const userTurn = cur.turns[u];
    if (!userTurn) return;
    const asked = systemPromptFor(userTurn.content);
    const who = answerers(asked);
    if (!('ok' in who)) {
      toast(t(who.problem), { tone: 'error' });
      return;
    }
    // an answer is retried by the model that gave it, while it is here (Tao-R1, or the phone's while it may be asked)
    const here = [...who.ok, ...(resolved === 'tao' && tao.state === 'in' ? [taoAnswerer, ...(phoneAnswerer ? [phoneAnswerer] : [])] : [])];
    const answerer = here.find((a) => a.label === turn.label) ?? (who.ok.length === 1 ? who.ok[0] : undefined);
    if (!answerer) {
      toast(lang === 'zh' ? `找不到「${turn.label ?? '原模型'}」的可用配置,请检查设置后重新提问` : `"${turn.label ?? 'That model'}" is not available any more. Check Settings and ask again.`, { tone: 'error' });
      return;
    }
    const { prompt, route: r } = asked;
    stickRef.current = true;
    setShowJump(false);
    // Continue and Retry ask the same question again: under its id, so that it is not counted again today
    const ask = turn.ask ?? newTurnId();
    // an answer first given by a model that is no longer the one here is retried by the one that is, under its own name
    const base = { ...cur, turns: cur.turns.map((x, i) => (i === index ? { ...x, label: answerer.label, ask } : x)) };
    chatRuntime.start(base, [{ turnIndex: index, run: runnerFor(answerer, prompt, historyFor({ ...cur, turns: cur.turns.slice(0, u) }, resolved === 'tao' ? null : (turn.label ?? '')), userTurn.content, ask), guard: r.domain !== 'nourish' }]);
  };

  const stop = () => {
    if (shown) chatRuntime.stop(shown.id);
  };
  const newChat = () => {
    if (busy) toast(lang === 'zh' ? '上一段对话在后台继续生成,完成后可在历史中查看' : 'The previous conversation keeps generating in the background; find it under Conversations.');
    stickRef.current = true;
    setShowJump(false);
    setConv(null);
    setDrawerOpen(false);
    if (!coarsePointer) inputRef.current?.focus();
  };
  const openConv = (c: Conversation) => {
    stickRef.current = true;
    setShowJump(false);
    setConv(chatRuntime.get(c.id) ?? settleStale(c));
    setDrawerOpen(false);
  };
  const handledOpen = useRef(0);
  useEffect(() => {
    if (!openRequest || openRequest.nonce === handledOpen.current) return;
    handledOpen.current = openRequest.nonce;
    const c = chatRuntime.get(openRequest.id) ?? chatStore.get(openRequest.id);
    if (c && c.chartHash === CORE_KEY) openConv(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRequest]);

  const deleteConv = (id: string) => {
    if (snap.running.includes(id) && !window.confirm(lang === 'zh' ? '这段对话还在生成,删除会同时停止生成。确定删除?' : 'This conversation is still generating; deleting it stops that. Delete?')) return;
    chatStore.remove(id);
    chatRuntime.release(id);
    if (conv?.id === id) setConv(null);
    setHistoryTick((n) => n + 1);
  };
  const clearHistory = () => {
    if (!window.confirm(lang === 'zh' ? `确定清空紫析对话历史?(命盘解读的历史不受影响)${sync.available && sync.choice === 'on' && !sync.otherAccount ? '账户中和你其他设备上的这些对话也会一并删除。' : ''}此操作不可恢复。` : `Clear all ZiXi conversations? (Chart readings are kept.)${sync.available && sync.choice === 'on' && !sync.otherAccount ? ' They are deleted from your account and your other devices too.' : ''} This cannot be undone.`)) return;
    const doomed = chatStore.list(CORE_KEY).map((c) => c.id);
    chatStore.clear(CORE_KEY);
    for (const id of doomed) chatRuntime.release(id);
    setConv(null);
    setHistoryTick((n) => n + 1);
  };
  const copy = async (text: string) => {
    const ok = await copyText(text);
    toast(t(ok ? T.copied : T.copyFailed), { tone: ok ? 'success' : 'error' });
  };
  const exportConv = async () => {
    if (!shown) return;
    const name = `zixi-chat-${localDate(new Date())}.md`;
    const result = await saveTextFile(name, conversationToMarkdown(shown, lang), 'text/markdown');
    if (result === 'downloaded') toast(lang === 'zh' ? `已保存:${name}` : `Saved: ${name}`, { tone: 'success' });
    else if (result !== 'shared') void copy(conversationToMarkdown(shown, lang));
  };

  const toggleSide = () => {
    if (!isWide()) {
      setDrawerOpen((v) => !v);
      return;
    }
    setSideOpen((v) => {
      try {
        localStorage.setItem(SIDE_KEY, v ? '0' : '1');
      } catch {
        // this session only
      }
      return !v;
    });
  };
  const jumpToBottom = () => {
    const el = logRef.current;
    if (!el) return;
    stickRef.current = true;
    setShowJump(false);
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  };

  const exchanges = shown ? toExchanges(shown.turns) : [];
  const lastUserIndex = shown ? shown.turns.map((turn) => turn.role).lastIndexOf('user') : -1;
  const turnCount = shown?.turns.length ?? 0;
  const wide = exchanges.some((ex) => ex.answers.length > 1);
  const allergens: readonly AllergenId[] = profile?.constraints.allergens ?? [];
  const who = answerers();
  const pack = profile?.residence ?? 'other';

  const renderAnswer = (turn: ChatTurn, i: number, exchange: Exchange) => {
    const streaming = busy && !!turn.pending;
    const canRegenerate = !busy && i > lastUserIndex;
    const question = exchange.user?.turn;
    const r = question ? route(question.content) : null;
    const hits = !streaming && !turn.error && turn.content && allergens.length ? scanTextForAllergens(turn.content, allergens) : [];
    const agents: AgentId[] = r ? r.agents : [];
    return (
      <div key={i} className={`msg assistant${turn.error ? ' error' : ''}${streaming ? ' streaming' : ''}`}>
        <div className="msg-head">
          <Logo size={18} className="msg-mark" decorative />
          <span className="msg-who">{turn.label || 'ZiXi'}</span>
          {streaming && <span className="msg-live">{t(T.generating)}</span>}
          {turn.stopped && <span className="msg-flag">{t(T.stopped)}</span>}
          {turn.interrupted && <span className="msg-flag warn">{t(T.unfinished)}</span>}
          <span className="msg-time">{formatClock(turn.at)}</span>
        </div>
        {r?.crisis && <div className="msg-notice care">{t(CRISIS_LINES[pack])}</div>}
        {turn.reasoning && <ThinkingBlock reasoning={turn.reasoning} streaming={streaming} hasText={turn.content.length > 0} lang={lang} />}
        {(turn.content || (streaming && !turn.reasoning)) && (
          <div className="msg-body">
            {turn.error ? turn.content : turn.content ? <Markdown text={turn.content} /> : <span className="typing" aria-label={t(T.generating)}><i /><i /><i /></span>}
          </div>
        )}
        {hits.length > 0 && (
          <div className="msg-notice warn" role="note">
            {lang === 'zh'
              ? `这条回答提到了你列为过敏原的:${hits.map((h) => ALLERGEN_LABELS[h.allergen].zh).join('、')}。请在采纳前核对;没有提到并不代表安全。`
              : `This answer mentions something you listed as an allergen: ${hits.map((h) => ALLERGEN_LABELS[h.allergen].en).join(', ')}. Check before you follow it; no mention is not proof of safety.`}
          </div>
        )}
        {turn.notice && <div className="msg-notice">{lang === 'en' ? NOTICE_EN[turn.notice] ?? turn.notice : turn.notice}</div>}
        {!streaming && r?.domain === 'chart' && !turn.error && (
          <div className="msg-notice">
            {t(T.chartHint)}{' '}
            <button type="button" className="link-btn" onClick={() => onNavigate(chartLoaded ? { view: 'chat', chartReading: true } : { view: 'discover' })}>
              {chartLoaded ? t(T.chartHintLink) : lang === 'zh' ? '探索 → 排盘' : 'Discover → enter birth details'}
            </button>
            {lang === 'zh' ? '。' : '.'}
          </div>
        )}
        {!streaming && (
          <div className="msg-actions">
            {turn.content && !turn.error && (
              <button type="button" className="act-btn" onClick={() => void copy(turn.content)} aria-label={t(T.copy)} title={t(T.copy)}>
                <IconCopy size={16} />
                <span>{t(T.copy)}</span>
              </button>
            )}
            {canRegenerate && (turn.interrupted || turn.stopped) && (
              <button type="button" className="act-btn accent" onClick={() => regenerate(i)}>
                <IconContinue size={16} />
                <span>{t(T.continue)}</span>
              </button>
            )}
            {canRegenerate && turn.error && (
              <button type="button" className="act-btn accent" onClick={() => regenerate(i)}>
                <IconRetry size={16} />
                <span>{t(T.retry)}</span>
              </button>
            )}
            {agents.length > 0 && !turn.error && (
              <span className="msg-agents" title={agents.map((id) => `${tr(lang, AGENTS[id].name)}: ${tr(lang, AGENTS[id].role)}`).join('\n')}>
                {agents.map((id) => tr(lang, AGENTS[id].name)).join(' · ')}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  const historyGroups = groupByDay(history, lang);
  const othersRunning = snap.running.some((id) => id !== shown?.id && history.some((c) => c.id === id));
  const othersUnseen = snap.unseen.some((id) => id !== shown?.id && history.some((c) => c.id === id));
  const shellClass = `chat-shell${sideOpen ? '' : ' side-collapsed'}${drawerOpen ? ' drawer-open' : ''}`;

  return (
    <div className={shellClass}>
      <aside className="chat-side" aria-label={t(T.history)}>
        <div className="side-head">
          <button type="button" className="side-new" onClick={newChat}>
            <IconCompose size={18} />
            {t(T.newChat)}
          </button>
          <button type="button" className="icon-btn side-close" onClick={() => setDrawerOpen(false)} aria-label={lang === 'zh' ? '关闭对话历史' : 'Close conversations'}>
            <IconClose size={18} />
          </button>
        </div>
        <div className="side-list">
          {history.length === 0 ? (
            <p className="side-empty">{t(!sync.available || sync.choice === 'off' ? T.empty : sync.choice === 'on' && !sync.otherAccount ? T.emptySynced : T.emptyAsk)}</p>
          ) : (
            historyGroups.map((g) => (
              <div key={g.label} className="side-group">
                <div className="side-group-title">{g.label}</div>
                {g.items.map((c) => {
                  const running = snap.running.includes(c.id);
                  const unseen = snap.unseen.includes(c.id);
                  return (
                    <div key={c.id} className={conv?.id === c.id ? 'side-item active' : 'side-item'}>
                      <button type="button" className="side-item-main" onClick={() => openConv(c)} title={c.title || t(T.untitled)}>
                        <span className="side-item-title">
                          {running && <em className="h-badge live">{t(T.generating)}</em>}
                          {!running && unseen && <em className="h-badge new">{lang === 'zh' ? '新' : 'New'}</em>}
                          {c.title || t(T.untitled)}
                        </span>
                        <span className="side-item-meta">{formatStamp(c.updatedAt)}</span>
                      </button>
                      <button type="button" className="icon-btn sm danger side-item-del" onClick={() => deleteConv(c.id)} aria-label={`${t(T.delete)} ${c.title}`} title={t(T.delete)}>
                        <IconTrash size={16} />
                      </button>
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
        <HistoryPrompt onAccount={() => onNavigate({ view: 'you' })} />
        <div className="side-foot">
          <button type="button" className="chip-btn danger" onClick={clearHistory} disabled={history.length === 0}>
            {t(T.clear)}
          </button>
        </div>
      </aside>
      <div className="chat-scrim" onClick={() => setDrawerOpen(false)} aria-hidden="true" />

      <section className="chat-main" aria-label="ZiXi">
        <header className="chat-top">
          <button type="button" className="icon-btn" onClick={toggleSide} aria-label={t(T.history)} title={t(T.history)}>
            <IconSidebar size={20} />
            {(othersRunning || othersUnseen) && <i className={othersRunning ? 'nav-dot live' : 'nav-dot new'} />}
          </button>
          <div className="chat-heading">
            <span className="chat-title" title={shown?.title || ''}>{shown?.title || t(T.newChat)}</span>
            <span className="chat-sub">ZiXi · {channelText}</span>
          </div>
          <button type="button" className="icon-btn" onClick={newChat} aria-label={t(T.newChat)} title={t(T.newChat)}>
            <IconCompose size={20} />
          </button>
          <div className="menu-wrap">
            <button type="button" className="icon-btn" onClick={() => setMenuOpen((v) => !v)} aria-label={t(T.more)} aria-haspopup="menu" aria-expanded={menuOpen} title={t(T.more)}>
              <IconMore size={20} />
            </button>
            {menuOpen && (
              <>
                <div className="menu-backdrop" onClick={() => setMenuOpen(false)} aria-hidden="true" />
                <div className="menu" role="menu">
                  <button type="button" role="menuitem" disabled={!shown} onClick={() => { setMenuOpen(false); if (shown) void copy(conversationToMarkdown(shown, lang)); }}>
                    <IconCopy size={17} />
                    {t(T.copyAll)}
                  </button>
                  <button type="button" role="menuitem" disabled={!shown} onClick={() => { setMenuOpen(false); void exportConv(); }}>
                    <IconDownload size={17} />
                    {t(T.export)}
                  </button>
                </div>
              </>
            )}
          </div>
        </header>
        {!!shown?.turns.length && <NewYearCard place="line" onNavigate={onNavigate} />}

        <div
          className="chat-scroll"
          ref={logRef}
          onScroll={(e) => {
            if (!active) return;
            const el = e.currentTarget;
            scrollPosRef.current = el.scrollTop;
            const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
            stickRef.current = near;
            setShowJump(!near);
          }}
        >
          <div className={wide ? 'chat-thread wide' : 'chat-thread'}>
            {!shown || shown.turns.length === 0 ? (
              <div className="chat-hero">
                <NewYearCard place="chat" onNavigate={onNavigate} />
                <Logo size={60} />
                <h3>{t(T.title)}</h3>
                <p className="hero-sub">{t(T.sub)}</p>
                {!('ok' in who) && who.action !== 'wait' && (
                  <div className="hero-setup" role="note">
                    <b>{t(who.title)}</b>
                    <span>{t(who.problem)}</span>
                    {who.action !== 'none' && (
                      <button type="button" className="btn ghost" onClick={() => onNavigate({ view: 'you' })}>
                        {who.action === 'account' ? (lang === 'zh' ? '登录 TaoChronos' : 'Sign in to TaoChronos') : lang === 'zh' ? '打开设置' : 'Open settings'}
                      </button>
                    )}
                  </div>
                )}
                <div className="starters six">
                  {CHIPS.map((chip) => (
                    <button
                      key={chip.label.en}
                      type="button"
                      className="starter with-icon"
                      onClick={() => {
                        const act = chip.act;
                        if (act.kind === 'ask') send(t(act.text));
                        else onNavigate({ view: act.view, ...(act.nourish ? { nourish: act.nourish } : {}), ...(act.chartReading ? { chartReading: true } : {}) });
                      }}
                    >
                      <i className="starter-icon" aria-hidden="true">
                        <chip.icon size={19} />
                      </i>
                      <b>{t(chip.label)}</b>
                      <span>{t(chip.desc)}</span>
                    </button>
                  ))}
                </div>
                {'ok' in who && (
                  <p className="hero-note">
                    {lang === 'zh' ? '营养数字来自确定性的营养引擎,命盘来自确定性排盘;模型只负责把它们讲清楚。' : 'Nutrition figures come from a deterministic engine and charts from a deterministic calculation; the model only explains them.'}
                  </p>
                )}
              </div>
            ) : (
              exchanges.map((ex, k) => (
                <div key={k} className="exchange">
                  {ex.user && (
                    <div className="msg user">
                      <div className="msg-bubble">{ex.user.turn.content}</div>
                      <div className="msg-meta">
                        {ex.user.turn.skill && ex.user.turn.skill in DOMAIN_TAG && <span className="msg-tag">{t(DOMAIN_TAG[ex.user.turn.skill as Route['domain']])}</span>}
                        <span>{formatClock(ex.user.turn.at)}</span>
                      </div>
                    </div>
                  )}
                  {ex.answers.length > 0 && <div className={ex.answers.length > 1 ? 'answers dual' : 'answers'}>{ex.answers.map((a) => renderAnswer(a.turn, a.index, ex))}</div>}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="chat-dock">
          <div className={wide ? 'chat-dock-inner wide' : 'chat-dock-inner'}>
            {showJump && turnCount > 0 && (
              <button type="button" className="jump-btn" onClick={jumpToBottom} aria-label={t(T.latest)} title={t(T.latest)}>
                <IconArrowDown size={18} />
              </button>
            )}
            {busy && (
              <div className="run-status" role="status">
                <span className="spinner" aria-hidden="true" />
                <span>{t(T.background)}</span>
              </div>
            )}
            {!online && <p className="composer-note">{t(T.offline)}</p>}
            {resolved === 'tao' && quotaSpentNow && <QuotaNote onInvite={openInvite} onSignIn={openAccount} />}
            <div className="composer-box">
              <textarea
                ref={inputRef}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={t(turnCount ? T.followUp : T.placeholder)}
                rows={1}
                aria-label={t(T.placeholder)}
                enterKeyHint={coarsePointer ? 'enter' : 'send'}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return;
                  if (e.ctrlKey || e.metaKey || (!e.shiftKey && !coarsePointer)) {
                    e.preventDefault();
                    if (!busy) send();
                  }
                }}
              />
              <div className="composer-bar">
                <div className="composer-tools">
                  <button type="button" className="pill" onClick={() => onNavigate({ view: 'nourish', nourish: 'plan' })}>
                    <span className="pill-text">{lang === 'zh' ? '滋养' : 'Nourish'}</span>
                  </button>
                  <button type="button" className="pill" onClick={() => onNavigate(chartLoaded ? { view: 'chat', chartReading: true } : { view: 'discover' })}>
                    <span className="pill-text">{lang === 'zh' ? '命盘解读' : 'Chart reading'}</span>
                  </button>
                </div>
                {busy ? (
                  <button type="button" className="send-btn stop" onClick={stop} aria-label={t(T.stop)} title={t(T.stop)}>
                    <IconStop size={20} />
                  </button>
                ) : (
                  <button type="button" className="send-btn" onClick={() => send()} disabled={!question.trim()} aria-label={t(T.send)} title={t(T.send)}>
                    <IconArrowUp size={20} />
                  </button>
                )}
              </div>
            </div>
            {resolved === 'tao' && !quotaSpentNow && <QuotaNote onInvite={openInvite} onSignIn={openAccount} />}
            <p className="chat-disclaimer">{t(T.disclaimer)}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
