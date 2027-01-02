/**
 * 智能体:多轮对话(可携带大限~流时运限上下文;可点选任意档案组合做群盘)
 * + 历史记录(按命盘/组合归档,本地存储)+ 对话/历史导出 + 命盘参数导出。
 * 命理体系:紫微 / 八字 / 星座(西洋占星)/ 紫微+八字 / 三系统互参。
 * 推理型模型的思考过程折叠展示、正文按 Markdown 渲染(表格/列表/标题)。
 *
 * 界面:对话式布局 —— 左侧为对话历史(桌面常驻可收起,窄屏为抽屉),中间是居中的对话流
 * (用户消息靠右成气泡,回答不加框、通栏排版),底部是唯一的输入框:人物 / 体系 / 技法 / 运限
 * 以胶囊排在输入框内,右侧一枚圆形发送(生成中变为停止)。
 *
 * 生成任务由对话运行时(lib/chat-runtime)持有,不属于本组件:切换页面、换盘、
 * 打开别的对话都不会打断它;本组件常驻(切页只隐藏),回来即见最新进度。
 * 与 TaoChronos 账户服务一同提供的站点(zixi.impf.ai)只用它的默认服务 Tao-R1,登录即可,没有可配置的通道;
 * 其他副本的通道与 Key 在「设置」页配置。Prompt 由本地知识库装配,与网关同源同规则。
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  analyze, astroSignals, describeAstro, describeBaZi, exportChartData, zh,
  type Astrolabe, type AstroChart, type BaZiChart, type BirthInput, type ChartFeatures, type HoroscopeSnapshot, type ZiweiEngine,
} from '@ziwei/core';
import {
  ALL_ENTRIES, ALL_SKILLS, analyzeGroup, buildAstroPrompt, buildBaZiPrompt, buildGroupPrompt, buildSystemPrompt, describeChart,
  isYearFocusSkill, MAX_GROUP_MEMBERS, READING_MAX_PER_DIMENSION, resolveSkill, retrieveForReading, retrieveSignals, type GroupMember,
} from '@ziwei/knowledge';
import {
  loadDirectProviders,
  providerReady,
  effectiveChannel,
  streamDirect,
  streamGateway,
  type Channel,
  type ChatMessage,
} from '../lib/ai-channel.js';
import { CONTINUE_PROMPT, type RunTarget } from '../lib/chat-runtime.js';
import {
  conversationTitle,
  conversationToMarkdown,
  formatClock,
  formatStamp,
  groupKey,
  historyFor,
  laterIso,
  latestCopy,
  newConversation,
  settleStale,
  type ChatTurn,
  type Conversation,
  type ConversationMember,
} from '../lib/chat-store.js';
import { copyText } from '../lib/clipboard.js';
import { saveTextFile } from '../lib/export-file.js';
import { deleteGroupPreset, loadGroupPresets, saveGroupPreset, type GroupPreset } from '../lib/groups.js';
import { horoscopeDigest } from '../lib/horoscope-text.js';
import { Markdown } from '../lib/markdown.js';
import type { Profile } from '../lib/profiles.js';
import { usePwa } from '../lib/pwa.js';
import { askHistoryFirst, useHistorySync } from '../lib/history-sync-instance.js';
import { chatRuntime, chatStore, useRuntimeSnapshot } from '../lib/runtime-instance.js';
import { ZIXI_CONSTITUTION } from '../lib/agents.js';
import type { View } from '../lib/nav.js';
import { newTurnId, streamTao, TAO_LABEL, taoIsService, useTaoAccount } from '../lib/taochronos.js';
import { toast } from '../lib/toast.js';
import { localDateKey } from '../lib/usage-limit.js';
import { useQuota } from '../lib/zixi-quota.js';
import {
  IconArrowDown, IconArrowUp, IconChart, IconClose, IconCompose, IconContinue, IconCopy, IconDownload,
  IconMore, IconPeople, IconRetry, IconSidebar, IconStop, IconTrash,
} from './Icons.js';
import { Logo } from './Logo.js';
import { QuotaNote } from './QuotaNote.js';
import { HOUR_NAMES, type HoroscopeMode } from './TimeNav.js';
import { YearField } from './YearField.js';

export type { Channel } from '../lib/ai-channel.js';

interface Props {
  /** open another part of the app (You → Invite friends, You → Account) */
  onNavigate?: (target: { view: View; anchor?: 'invite' }) => void;
  engine: ZiweiEngine;
  chart: Astrolabe;
  bazi: BaZiChart | null;
  astro: AstroChart | null;
  /** 当前盘的出生输入(用于识别其档案名) */
  lastInput: BirthInput | null;
  channel: Channel;
  /** 智能体页当前是否可见(组件常驻,切页只隐藏) */
  active: boolean;
  /** 外部请求打开某段对话(「后台生成完成」提示里的「查看」) */
  openRequest: { id: string; nonce: number } | null;
  /** 本地档案与人物组合选择(与档案页共用) */
  profiles: Profile[];
  groupIds: string[];
  onGroupIdsChange: (ids: string[]) => void;
  /** 当前盘是否参与组合(当前盘本身不是所选档案时) */
  includeCurrent: boolean;
  onIncludeCurrentChange: (v: boolean) => void;
  horoscope: HoroscopeSnapshot | null;
  /** 任意一张盘在当前运限设置下的快照(群盘各成员共用同一目标时刻) */
  horoscopeFor: (chart: Astrolabe) => HoroscopeSnapshot | null;
  mode: HoroscopeMode;
  onModeChange: (mode: HoroscopeMode) => void;
  /** 运限目标时刻(与星盘页共享) */
  year: number;
  month: number;
  day: number;
  hourIndex: number;
  onYearChange: (y: number) => void;
  onMonthChange: (m: number) => void;
  onDayChange: (d: number) => void;
  onHourChange: (h: number) => void;
}

export type SystemMode = 'ziwei' | 'bazi' | 'both' | 'astro' | 'all';
const SYSTEM_OPTIONS: { id: SystemMode; label: string; short: string }[] = [
  { id: 'ziwei', label: '紫微斗数', short: '紫微' },
  { id: 'bazi', label: '八字(四柱)', short: '八字' },
  { id: 'astro', label: '星座(西洋占星)', short: '星座' },
  { id: 'both', label: '紫微 + 八字互参', short: '紫微+八字' },
  { id: 'all', label: '紫微 + 八字 + 星座 三系统互参', short: '三系统' },
];
const systemShort = (id?: string) => SYSTEM_OPTIONS.find((s) => s.id === id)?.short ?? '';
const isSystemMode = (v: unknown): v is SystemMode => SYSTEM_OPTIONS.some((s) => s.id === v);
const usesZiwei = (s: SystemMode) => s === 'ziwei' || s === 'both' || s === 'all';
const usesBazi = (s: SystemMode) => s === 'bazi' || s === 'both' || s === 'all';
const usesAstro = (s: SystemMode) => s === 'astro' || s === 'all';

const GROUP_SKILL_OPTIONS: { id: string; label: string }[] = [
  { id: 'group-couple', label: '伴侣合盘' }, { id: 'group-family', label: '家庭群盘' }, { id: 'group-team', label: '合伙团队' },
];

const SKILL_OPTIONS: { id: string; label: string }[] = [
  { id: '', label: '通用解读' },
  ...GROUP_SKILL_OPTIONS,
  { id: 'bazi', label: '八字命理' }, { id: 'bazi-dayun', label: '八字大运流年' },
  { id: 'astro', label: '星座命盘' }, { id: 'astro-year', label: '星座流年' },
  { id: 'overall', label: '整体命格' }, { id: 'marriage', label: '姻缘婚恋' },
  { id: 'career', label: '事业官禄' }, { id: 'business', label: '生意财运' },
  { id: 'wealth', label: '财帛理财' }, { id: 'education', label: '学业考运' },
  { id: 'health', label: '健康养生' }, { id: 'children', label: '子女亲缘' },
  { id: 'parents', label: '父母孝亲' }, { id: 'siblings', label: '兄弟手足' },
  { id: 'friends', label: '人际贵人' }, { id: 'relocation', label: '迁移发展' },
  { id: 'spirit', label: '福德精神' }, { id: 'decadal', label: '大限十年' },
  { id: 'annual', label: '流年吉凶' },
];
const SINGLE_SKILLS = SKILL_OPTIONS.filter((s) => s.id && !s.id.startsWith('group-'));
const skillLabelOf = (id?: string) => SKILL_OPTIONS.find((s) => s.id === id)?.label ?? '';

const MODE_OPTIONS: { id: HoroscopeMode; label: string }[] = [
  { id: 'origin', label: '本命' }, { id: 'decadal', label: '大限' }, { id: 'yearly', label: '流年' },
  { id: 'monthly', label: '流月' }, { id: 'daily', label: '流日' }, { id: 'hourly', label: '流时' },
];
const modeLabel = (id?: string) => MODE_OPTIONS.find((m) => m.id === id)?.label ?? '';

const GATEWAY_LABEL = '网关';

const sameInput = (a: BirthInput, b: BirthInput) =>
  a.year === b.year && a.month === b.month && a.day === b.day && a.hour === b.hour &&
  (a.minute ?? 0) === (b.minute ?? 0) && a.gender === b.gender && (a.city ?? '') === (b.city ?? '');

async function saveWithFeedback(name: string, text: string, mime: string): Promise<void> {
  const result = await saveTextFile(name, text, mime);
  if (result === 'shared') toast('已打开系统分享,可选「保存到文件」或发送到云盘');
  else if (result === 'downloaded') toast(`已保存:${name}`, { tone: 'success' });
  else {
    const ok = await copyText(text);
    toast(ok ? '设备不支持直接保存,已复制到剪贴板' : '保存失败', { tone: ok ? 'info' : 'error' });
  }
}

async function copyWithFeedback(text: string, okText = '已复制'): Promise<void> {
  const ok = await copyText(text);
  toast(ok ? okText : '复制失败', { tone: ok ? 'success' : 'error' });
}

/**
 * 胶囊下拉:看到的是紧凑的「标签 + 当前值」,真正接收点击的是铺满胶囊的透明原生 select ——
 * 手机上弹系统选择器、键盘可达,且原生控件保持 16px 字号(iOS 聚焦不放大页面)。
 */
function PillSelect({ label, display, value, onChange, children }: {
  label: string;
  display: string;
  value: string | number;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="pill select" title={label}>
      <span className="pill-label">{label}</span>
      <span className="pill-text">{display}</span>
      <svg className="pill-caret" width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2.5 4.5 6 8l3.5-3.5" />
      </svg>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {children}
      </select>
    </label>
  );
}

/** 思考过程折叠块:流式时展开并显示动态省略号,正文开始后自动收起一次 */
function ThinkingBlock({ reasoning, streaming, hasText }: { reasoning: string; streaming: boolean; hasText: boolean }) {
  const [open, setOpen] = useState(streaming && !hasText);
  const collapsedRef = useRef(false);
  useEffect(() => {
    if (hasText && !collapsedRef.current) {
      collapsedRef.current = true;
      setOpen(false);
    }
  }, [hasText]);
  const thinking = streaming && !hasText;
  return (
    <details className="think" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary className="think-summary">
        {thinking ? <span>思考中<span className="think-dots" /></span> : <span>思考过程</span>}
        <small>{reasoning.length} 字</small>
      </summary>
      <div className="think-body">{reasoning}</div>
    </details>
  );
}

interface Member {
  /** 档案 id;当前盘(非档案)为 'current' */
  id: string;
  label: string;
  chart: Astrolabe;
  isCurrent: boolean;
}

/** 一问及其回答(双模型对比时并排展示) */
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
      out[out.length - 1]!.answers.push({ turn, index });
    }
  });
  return out;
}

/** 空状态的「起手式」:点一下即按对应技法提问(q 为空时用该技法的完整解读) */
interface Starter {
  title: string;
  desc: string;
  q: string;
  skill: string;
}
function buildStarters(system: SystemMode, isGroup: boolean, year: number): Starter[] {
  if (isGroup) {
    return [
      { title: '关系总览', desc: '逐人定位、两两关系与群体动力', q: '', skill: '' },
      { title: '伴侣合盘', desc: '吸引、磨合与长期相处', q: '', skill: 'group-couple' },
      { title: '家庭群盘', desc: '家人之间的互动与分工', q: '', skill: 'group-family' },
      { title: '合伙团队', desc: '角色互补、协作与风险点', q: '', skill: 'group-team' },
    ];
  }
  const common: Starter[] = [
    { title: '事业与财运', desc: '适合的方向、节奏与风险', q: '我的事业发展与财运如何?适合往什么方向走?', skill: 'career' },
    { title: '感情婚恋', desc: '相处模式与缘分时机', q: '请分析我的感情与婚恋。', skill: 'marriage' },
  ];
  if (system === 'bazi') {
    return [
      { title: '八字命理', desc: '四柱十神、旺衰、格局与用神', q: '', skill: 'bazi' },
      { title: `${year} 大运流年`, desc: '当前大运与这一年的起伏', q: '', skill: 'bazi-dayun' },
      ...common,
    ];
  }
  if (system === 'astro') {
    return [
      { title: '星座命盘', desc: '日月升、行星落座落宫与相位', q: '', skill: 'astro' },
      { title: `${year} 星座流年`, desc: '小限与行星过境', q: '', skill: 'astro-year' },
      ...common,
    ];
  }
  return [
    { title: '整体命格', desc: '格局、性情与一生主线', q: '', skill: 'overall' },
    { title: `${year} 流年`, desc: '这一年的机会与需要留意之处', q: '', skill: 'annual' },
    ...common,
  ];
}

/** 历史按「今天 / 昨天 / 近 7 天 / 更早」分组(列表本身已按更新时间倒序) */
function groupByDay(list: Conversation[], now = new Date()): { label: string; items: Conversation[] }[] {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const bucket = (iso: string) => {
    const t = new Date(iso).getTime();
    if (!(t < start)) return '今天';
    if (t >= start - 86400000) return '昨天';
    if (t >= start - 6 * 86400000) return '近 7 天';
    return '更早';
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

const SIDE_KEY = 'ziwei.chat.side.v1';
const isWide = () => typeof window !== 'undefined' && !!window.matchMedia?.('(min-width: 921px)').matches;

export function AIPanel({
  engine, chart, bazi, astro, lastInput, channel: storedChannel, active, openRequest, onNavigate,
  profiles, groupIds, onGroupIdsChange, includeCurrent, onIncludeCurrentChange,
  horoscope, horoscopeFor, mode, onModeChange,
  year, month, day, hourIndex, onYearChange, onMonthChange, onDayChange, onHourChange,
}: Props) {
  // 页面隐藏时只跟随任务状态,不随每个字重渲染;回到本页即切回实时快照
  const snap = useRuntimeSnapshot(active);
  // 实际通道:与 TaoChronos 账户服务一同提供的站点只用它的默认服务;其他副本用设置里选的通道
  const tao = useTaoAccount();
  const channel = effectiveChannel(storedChannel, taoIsService(tao.state));
  // 今天的提问次数:输入框下方一行;用完时在输入框上方说明(components/QuotaNote.tsx)
  const quota = useQuota();
  const quotaSpentNow = tao.state === 'in' && quota !== null && quota.limit !== null && (quota.left ?? 0) <= 0;
  const openInvite = () => onNavigate?.({ view: 'you', anchor: 'invite' });
  const openAccount = () => onNavigate?.({ view: 'you' });
  /** 默认服务此刻不能作答的原因(可以作答时为 null) */
  const taoBlocked = (): string | null =>
    tao.state === 'in'
      ? null
      : tao.state === 'unknown'
        ? '正在连接账户服务,请稍后再试'
        : tao.state === 'none'
          ? 'TaoChronos 账户服务还没有接到本站,暂时无法解读'
          : `请先到「我」页登录 TaoChronos 账户(紫析使用 ${TAO_LABEL} 作答,无需其他设置)`;
  const [system, setSystem] = useState<SystemMode>('ziwei');
  const chartHash = chart.meta.chartHash;

  // ---- 人物组合(任意档案点选)与组合方案 ----
  const [presets, setPresets] = useState<GroupPreset[]>(() => loadGroupPresets());
  const [presetName, setPresetName] = useState('');
  const currentProfile = lastInput ? profiles.find((p) => sameInput(p.input, lastInput)) : undefined;
  const currentLabel = currentProfile?.name ?? '当前盘';
  const chartLabel = `${zh(chart.gender)}命 ${chart.solarDate}`;

  /** 组合成员(有序):当前盘(若参与且不在所选档案中)+ 所选档案;去重同一张盘 */
  const members = useMemo((): Member[] => {
    const picked = groupIds
      .map((id) => profiles.find((p) => p.id === id))
      .filter((p): p is Profile => !!p)
      .map((p): Member | null => {
        try {
          const c = engine.fromBirth(p.input);
          return { id: p.id, label: p.name, chart: c, isCurrent: c.meta.chartHash === chartHash };
        } catch {
          return null; // 档案数据损坏(如导入了不完整的备份):跳过,不拖垮整个页面
        }
      })
      .filter((m): m is Member => !!m);
    const currentPicked = picked.some((m) => m.isCurrent);
    const list: Member[] = [];
    if (includeCurrent && !currentPicked) list.push({ id: currentProfile?.id ?? 'current', label: currentLabel, chart, isCurrent: true });
    const seen = new Set(list.map((m) => m.chart.meta.chartHash));
    for (const m of picked) {
      if (seen.has(m.chart.meta.chartHash)) continue;
      seen.add(m.chart.meta.chartHash);
      list.push(m);
    }
    return list;
  }, [groupIds, profiles, engine, chartHash, includeCurrent, currentProfile, currentLabel, chart]);

  const isGroup = members.length >= 2;
  const primary = members[0] ?? { id: 'current', label: currentLabel, chart, isCurrent: true };
  const others = isGroup ? members.slice(1) : [];
  const convKey = isGroup ? groupKey(members.map((m) => m.chart.meta.chartHash)) : chartHash;
  const convLabel = isGroup ? members.map((m) => m.label).join(' × ') : chartLabel;
  const convMembers: ConversationMember[] | undefined = isGroup
    ? members.map((m) => ({ id: m.id, name: m.label, chartHash: m.chart.meta.chartHash }))
    : undefined;
  const currentInPicked = members.some((m) => m.isCurrent && m.id !== 'current' && groupIds.includes(m.id));

  // ---- 当前展示的对话:选中项来自本组件,内容以运行时的实时副本为准 ----
  const [conv, setConv] = useState<Conversation | null>(() => chatRuntime.runningFor(convKey) ?? null);
  const shown: Conversation | null = conv ? snap.live[conv.id] ?? conv : null;
  const busy = !!shown && snap.running.includes(shown.id);
  /** 正在看的对话属于另一张盘 / 另一个组合:只读 */
  const foreign = !!shown && shown.chartHash !== convKey;

  /** 桌面:侧栏是否展开(记住选择);窄屏:历史抽屉是否打开 */
  const [sideOpen, setSideOpen] = useState(() => {
    try {
      return localStorage.getItem(SIDE_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [paramsOpen, setParamsOpen] = useState(false);
  const [showJump, setShowJump] = useState(false);
  const [historyAll, setHistoryAll] = useState(false);
  const [historyTick, setHistoryTick] = useState(0);
  // 账户中的对话历史同步到本机后(lib/history-sync.ts),列表随之刷新
  const sync = useHistorySync();
  // 正在看的那段对话:账户里有了更新的副本就换成它,在别的设备上被删除了就关闭
  useEffect(() => {
    if (!conv || busy) return;
    const stored = chatStore.get(conv.id);
    if (!stored) {
      // gone from the device because of the account; one the browser had no room to store stays open
      if (!chatRuntime.get(conv.id)) setConv(null);
    } else if (stored.updatedAt !== conv.updatedAt) setConv(stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sync.rev]);
  const [skillId, setSkillId] = useState('');
  const [question, setQuestion] = useState('');
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const coarsePointer = useMemo(() => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches, []);
  /** 是否贴底跟随(用户上翻阅读时不强行拉回底部) */
  const stickRef = useRef(true);
  /** 上翻阅读时的滚动位置:切到别的页面再回来时还原(隐藏期间浏览器会把它清零) */
  const scrollPosRef = useRef(0);

  // 换盘/换组合 → 切到该盘正在生成的对话(若有),否则归零;被换走的对话在后台继续,历史里可打开
  const prevKeyRef = useRef(convKey);
  useEffect(() => {
    if (prevKeyRef.current === convKey) return;
    prevKeyRef.current = convKey;
    setConv((cur) => (cur && cur.chartHash === convKey ? cur : chatRuntime.runningFor(convKey) ?? null));
    stickRef.current = true;
  }, [convKey]);

  // 告诉运行时「用户此刻在看哪段对话」:不在看的对话完成时记为未读
  const convId = conv?.id ?? null;
  useEffect(() => {
    chatRuntime.setViewing(active ? convId : null);
    return () => chatRuntime.setViewing(null);
  }, [active, convId]);

  // 流式输出时贴底;切回本页时也回到底部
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
  // 贴底时,版面变化(回答结束后出现操作行、输入框长高、软键盘弹出)也保持在最新一行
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

  // 输入框随内容长高(到上限后内部滚动)
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el || !active) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [question, active]);

  // Esc 依次收起:参数弹窗 → 菜单 → 历史抽屉 → 人物选择
  const overlayOpen = paramsOpen || menuOpen || drawerOpen || peopleOpen;
  useEffect(() => {
    if (!active || !overlayOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (paramsOpen) setParamsOpen(false);
      else if (menuOpen) setMenuOpen(false);
      else if (drawerOpen) setDrawerOpen(false);
      else setPeopleOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, overlayOpen, paramsOpen, menuOpen, drawerOpen]);

  const toggleSide = () => {
    if (!isWide()) {
      setDrawerOpen((v) => !v);
      return;
    }
    setSideOpen((v) => {
      try {
        localStorage.setItem(SIDE_KEY, v ? '0' : '1');
      } catch {
        // 存不下就只在本次会话内生效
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

  const features = useMemo(() => analyze(chart), [chart]);
  const history = useMemo(
    () => chatStore.list(historyAll ? undefined : convKey),
    // 任务开始/结束、对话增删时刷新列表
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [historyAll, convKey, historyTick, snap.running, shown?.id, shown?.turns.length, sync.rev],
  );

  /** 群盘成员(含主盘)与八字/星座 */
  const groupMembers = (sys: SystemMode): GroupMember[] =>
    members.map((m) => ({
      label: m.label,
      chart: m.chart,
      ...(m.chart.meta.chartHash === chartHash ? { features } : {}),
      ...(usesBazi(sys) ? { bazi: m.chart.meta.chartHash === chartHash && bazi ? bazi : engine.bazi(m.chart) } : {}),
      ...(usesAstro(sys) ? { astro: m.chart.meta.chartHash === chartHash && astro ? astro : engine.astro(m.chart) } : {}),
    }));

  /** 运限上下文:单盘为当前盘摘要;群盘为各成员在同一目标时刻的摘要(便于看四化互相引动) */
  const buildContext = (sys: SystemMode): string => {
    if (!usesZiwei(sys) || mode === 'origin') return '';
    if (!isGroup) return horoscope ? horoscopeDigest(chart, horoscope, mode) : '';
    const blocks: string[] = [];
    for (const m of members) {
      const h = horoscopeFor(m.chart);
      if (!h) continue;
      blocks.push(`【${m.label}】\n${horoscopeDigest(m.chart, h, mode).replace(/\n请结合以上运限四化对本命盘的引动作答。$/, '')}`);
    }
    if (blocks.length === 0) return '';
    return `${blocks.join('\n')}\n请结合各人同一时段的运限四化,分析彼此的引动、共振与错位后作答。`;
  };

  /** 本地装配 system prompt(直连通道;与网关同源同规则) */
  const buildLocalPrompt = (sys: SystemMode, skillKey: string): string => {
    if (isGroup) {
      const skill = skillKey ? ALL_SKILLS[skillKey] : undefined;
      const facts = analyzeGroup(groupMembers(sys));
      const extra = usesAstro(sys) ? facts.members.flatMap((m) => (m.astro ? astroSignals(m.astro) : [])) : [];
      const retrieved = retrieveSignals([...facts.signals, ...extra], ALL_ENTRIES, {
        topics: skill?.topics, limit: usesAstro(sys) ? 16 : 12, maxPerDimension: READING_MAX_PER_DIMENSION,
      });
      return buildGroupPrompt(facts, retrieved, { skill, withBazi: usesBazi(sys), withAstro: usesAstro(sys), year });
    }
    // 与网关同源:纯八字/纯星座把专题技法映射为该体系的同题技法;检索走 retrieveForReading
    const skill = resolveSkill(skillKey || undefined, sys);
    const reading = { topics: skill?.topics, year, yearFocus: isYearFocusSkill(skill?.id) };
    const a = usesAstro(sys) ? (astro ?? engine.astro(chart)) : undefined;
    const b = usesBazi(sys) ? (bazi ?? engine.bazi(chart)) : undefined;
    if (sys === 'bazi' && b) return buildBaZiPrompt(b, retrieveForReading({ system: 'bazi', bazi: b, ...reading }), { skill, year });
    if (sys === 'astro' && a) return buildAstroPrompt(a, retrieveForReading({ system: 'astro', astro: a, ...reading }), { skill, year });
    const retrieved = sys === 'ziwei'
      ? retrieveForReading({ system: 'ziwei', features, topics: skill?.topics })
      : retrieveForReading({ system: sys, features, ...(b ? { bazi: b } : {}), ...(a ? { astro: a } : {}), ...reading });
    return buildSystemPrompt(chart, features, retrieved, {
      skill, ...(b ? { bazi: b, year } : {}), ...(a ? { astro: a, year } : {}),
    });
  };

  /**
   * 取流函数工厂:把「这一问」需要的全部上下文在发起时就固化下来,
   * 之后任务完全独立于界面(用户换盘、切页都不影响);partial 非空时为断点续写。
   */
  interface Ask {
    sys: SystemMode;
    skillKey: string;
    hist: ChatMessage[];
    sent: string;
    /** 这一问在模型服务那里的编号(只有 TaoChronos 默认服务用它,同一问当天只计一次) */
    id: string;
  }
  const gatewayRunner = ({ sys, skillKey, hist, sent }: Ask): RunTarget['run'] => {
    const body = {
      chart: primary.chart, skill: skillKey || undefined, system: sys, year,
      ...(isGroup ? { label: primary.label, members: others.map((m) => ({ label: m.label, chart: m.chart })) } : {}),
    };
    return (signal, partial) =>
      streamGateway(
        partial
          ? { ...body, question: CONTINUE_PROMPT, history: [...hist, { role: 'user', content: sent }, { role: 'assistant', content: partial }] }
          : { ...body, question: sent, history: hist },
        signal,
      );
  };
  const directRunner = (index: 0 | 1, { sys, skillKey, hist, sent }: Ask): RunTarget['run'] => {
    const provider = loadDirectProviders()[index];
    const messages: ChatMessage[] = [{ role: 'system', content: buildLocalPrompt(sys, skillKey) }, ...hist, { role: 'user', content: sent }];
    return (signal, partial) =>
      streamDirect(
        provider,
        partial ? [...messages, { role: 'assistant', content: partial }, { role: 'user', content: CONTINUE_PROMPT }] : messages,
        signal,
      );
  };

  /** TaoChronos 模型:提示词与直连同源,前面加上紫析的固定准则(文化解读与健康分开等) */
  const taoRunner = ({ sys, skillKey, hist, sent, id }: Ask): RunTarget['run'] => {
    const messages: ChatMessage[] = [{ role: 'system', content: `${ZIXI_CONSTITUTION}\n\n${buildLocalPrompt(sys, skillKey)}` }, ...hist, { role: 'user', content: sent }];
    return (signal, partial) =>
      streamTao(partial ? [...messages, { role: 'assistant', content: partial }, { role: 'user', content: CONTINUE_PROMPT }] : messages, signal, 'zh', id);
  };

  /** 当前通道下的回答方;直连模型未配置好时提示并返回 null */
  const resolveAnswerers = (): { label: string; make: (ask: Ask) => RunTarget['run'] }[] | null => {
    if (channel === 'tao') {
      const blocked = taoBlocked();
      if (blocked) {
        toast(blocked, { tone: 'error' });
        return null;
      }
      return [{ label: TAO_LABEL, make: taoRunner }];
    }
    if (channel === 'gateway') return [{ label: GATEWAY_LABEL, make: gatewayRunner }];
    const providers = loadDirectProviders();
    const picks: (0 | 1)[] = channel === 'compare' ? [0, 1] : channel === 'directA' ? [0] : [1];
    for (const i of picks) {
      if (!providerReady(providers[i])) {
        toast(`请先到「设置」页为 ${providers[i].label} 填写 API Key(Base URL 与模型已预置)`, { tone: 'error' });
        return null;
      }
    }
    return picks.map((i) => ({ label: providers[i].label, make: (ask: Ask) => directRunner(i, ask) }));
  };

  /** 发送;override 来自空状态的起手式(指定技法与问题,不读输入框) */
  const send = (override?: { q: string; skill: string }) => {
    if (busy || foreign) return;
    const answerers = resolveAnswerers();
    if (!answerers) return;
    // 登录用户的第一个问题:先询问对话历史保存在哪里(可选择不上传),回答后再发送
    if (askHistoryFirst(() => send(override))) return;
    const skillKey = override ? override.skill : skillId;
    const text = override ? override.q : question;
    const skillLabel = skillLabelOf(skillKey) || '通用解读';
    const sys = system;
    const sysText = sys === 'ziwei' ? '命盘' : sys === 'bazi' ? '八字' : sys === 'astro' ? '星座盘' : sys === 'both' ? '紫微与八字' : '紫微、八字与星座';
    const q =
      text.trim() ||
      (isGroup
        ? `请依照输出结构,为 ${convLabel} 这组人物做${skillKey ? skillLabel : '群盘解读'}。`
        : `请依照输出结构,为这张${sysText}做${skillKey ? skillLabel : '解读'}。`);
    const context = buildContext(sys);
    const sent = context ? `${q}\n\n${context}` : q;

    const now = new Date().toISOString();
    const base = shown ? latestCopy(chatStore, shown) : newConversation(convKey, convLabel, new Date(), convMembers);
    const userTurn: ChatTurn = {
      role: 'user', content: q, at: now,
      ...(context ? { context } : {}), ...(skillKey ? { skill: skillKey } : {}), mode, system: sys,
    };
    const startIndex = base.turns.length + 1;
    // each answer's question id at the model service (TaoChronos's default service counts a question once by it)
    const ids = answerers.map(() => newTurnId());
    const next: Conversation = {
      ...base,
      title: base.title || conversationTitle(text, isGroup ? `${convLabel} 群盘` : skillLabel),
      turns: [...base.turns, userTurn, ...answerers.map((a, i): ChatTurn => ({ role: 'assistant', content: '', at: now, label: a.label, ask: ids[i] }))],
      updatedAt: laterIso(base.updatedAt, Date.parse(now)),
    };
    let targets: RunTarget[];
    try {
      targets = answerers.map((a, i) => ({
        turnIndex: startIndex + i,
        guard: true,
        run: a.make({ sys, skillKey, hist: historyFor(base, a.label), sent, id: ids[i]! }),
      }));
    } catch (error) {
      toast(`Prompt 装配失败:${(error as Error).message}`, { tone: 'error' });
      return;
    }
    if (!chatRuntime.start(next, targets)) return;
    stickRef.current = true;
    setShowJump(false);
    setConv(next);
    if (override) setSkillId(override.skill);
    else setQuestion('');
  };

  /** 续写被中断/停止的回答,或重试出错的回答(沿用那一问当时的体系、技法与运限上下文) */
  const regenerate = (index: number) => {
    const cur = shown && latestCopy(chatStore, shown);
    const turn = cur?.turns[index];
    if (!cur || !turn || turn.role !== 'assistant' || busy || foreign) return;
    let u = index - 1;
    while (u >= 0 && cur.turns[u]!.role !== 'user') u--;
    const userTurn = cur.turns[u];
    if (!userTurn) return;
    const label = turn.label ?? '';
    // 默认服务的站点:旧对话里由别的模型作答的那一条,也交给默认服务重试,并改记在它名下
    const viaTao = channel === 'tao';
    if (viaTao) {
      const blocked = taoBlocked();
      if (blocked) {
        toast(blocked, { tone: 'error' });
        return;
      }
    }
    const ask: Ask = {
      sys: isSystemMode(userTurn.system) ? userTurn.system : 'ziwei',
      skillKey: userTurn.skill && ALL_SKILLS[userTurn.skill] ? userTurn.skill : '',
      hist: historyFor({ ...cur, turns: cur.turns.slice(0, u) }, label),
      sent: userTurn.content + (userTurn.context ? `\n\n${userTurn.context}` : ''),
      // 续写与重试是同一问:沿用它的编号,当天不再计一次
      id: turn.ask ?? newTurnId(),
    };
    let run: RunTarget['run'];
    try {
      if (viaTao) run = taoRunner(ask);
      else if (label === GATEWAY_LABEL) run = gatewayRunner(ask);
      else {
        const providers = loadDirectProviders();
        const i = providers.findIndex((p) => p.label === label);
        if (i < 0 || !providerReady(providers[i as 0 | 1])) {
          toast(`找不到「${label || '原模型'}」的可用配置,请到「设置」页检查后重新提问`, { tone: 'error' });
          return;
        }
        run = directRunner(i as 0 | 1, ask);
      }
    } catch (error) {
      toast(`Prompt 装配失败:${(error as Error).message}`, { tone: 'error' });
      return;
    }
    stickRef.current = true;
    setShowJump(false);
    const base = { ...cur, turns: cur.turns.map((x, i) => (i === index ? { ...x, ask: ask.id, ...(viaTao && label !== TAO_LABEL ? { label: TAO_LABEL } : {}) } : x)) };
    chatRuntime.start(base, [{ turnIndex: index, run, guard: true }]);
  };

  const stop = () => {
    if (shown) chatRuntime.stop(shown.id);
  };

  /** 新对话:正在生成的那段不会被打断,在后台继续并留在历史中 */
  const newChat = () => {
    if (busy) toast('上一段对话在后台继续生成,完成后可在「历史」中查看');
    stickRef.current = true;
    setShowJump(false);
    setConv(null);
    setDrawerOpen(false);
    if (!coarsePointer) inputRef.current?.focus();
  };

  const openConv = (c: Conversation) => {
    const live = chatRuntime.get(c.id);
    const target = live ?? settleStale(c);
    // 能还原出同一组合(档案仍在)时恢复人物选择;否则只读查看,不动当前选择
    if (target.members?.length) {
      const mappable = target.members.every((m) => m.chartHash === chartHash || profiles.some((p) => p.id === m.id));
      if (mappable) {
        onGroupIdsChange(target.members.map((m) => m.id).filter((id) => id !== 'current' && profiles.some((p) => p.id === id)));
        onIncludeCurrentChange(target.members.some((m) => m.id === 'current' || m.chartHash === chartHash));
      }
    } else if (target.chartHash === chartHash) {
      onGroupIdsChange([]);
    }
    stickRef.current = true;
    setShowJump(false);
    setConv(target);
    setDrawerOpen(false);
  };

  // 外部请求打开对话(后台完成提示的「查看」)
  const handledOpenRef = useRef(0);
  useEffect(() => {
    if (!openRequest || openRequest.nonce === handledOpenRef.current) return;
    handledOpenRef.current = openRequest.nonce;
    const c = chatRuntime.get(openRequest.id) ?? chatStore.get(openRequest.id);
    if (c) openConv(c);
    // 只响应新的请求;openConv 读取的是当次渲染的最新状态
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRequest]);

  const deleteConv = (id: string) => {
    if (snap.running.includes(id) && !window.confirm('这段对话还在生成,删除会同时停止生成。确定删除?')) return;
    chatStore.remove(id);
    chatRuntime.release(id);
    if (conv?.id === id) setConv(null);
    setHistoryTick((n) => n + 1);
  };

  const clearHistory = () => {
    const scopeText = historyAll ? '全部' : isGroup ? '当前组合的' : '当前命盘的';
    if (!window.confirm(`确定清空${scopeText}对话历史?生成中的对话也会停止。此操作不可恢复。`)) return;
    const doomed = chatStore.list(historyAll ? undefined : convKey).map((c) => c.id);
    chatStore.clear(historyAll ? undefined : convKey);
    for (const id of doomed) chatRuntime.release(id);
    if (conv && doomed.includes(conv.id)) setConv(null);
    setHistoryTick((n) => n + 1);
  };

  const exportConv = () => {
    if (shown) void saveWithFeedback(`ziwei-chat-${localDateKey()}.md`, conversationToMarkdown(shown), 'text/markdown');
  };
  const exportAll = () => {
    chatRuntime.flush();
    void saveWithFeedback(`ziwei-chat-history-${localDateKey()}.json`, chatStore.exportJson(historyAll ? undefined : convKey), 'application/json');
  };
  const copyConv = () => {
    if (shown) void copyWithFeedback(conversationToMarkdown(shown), '已复制本次对话(Markdown)');
  };

  const toggleMember = (id: string) => {
    if (groupIds.includes(id)) {
      onGroupIdsChange(groupIds.filter((x) => x !== id));
      return;
    }
    if (groupIds.length >= MAX_GROUP_MEMBERS) {
      toast(`最多 ${MAX_GROUP_MEMBERS} 人`);
      return;
    }
    onGroupIdsChange([...groupIds, id]);
  };

  const savePreset = () => {
    if (!isGroup) return;
    const memberIds = members.slice(1).map((m) => m.id).filter((id) => id !== 'current');
    setPresets(saveGroupPreset(presetName || convLabel, primary.id, memberIds));
    setPresetName('');
    toast('组合方案已保存', { tone: 'success' });
  };
  const applyPreset = (id: string) => {
    const g = presets.find((p) => p.id === id);
    if (!g) return;
    const ids = [...(g.primaryId !== 'current' ? [g.primaryId] : []), ...g.memberIds]
      .filter((x, i, arr) => arr.indexOf(x) === i)
      .filter((x) => profiles.some((p) => p.id === x))
      .slice(0, MAX_GROUP_MEMBERS);
    if (ids.length === 0) {
      toast('方案中的档案已不存在', { tone: 'error' });
      return;
    }
    onGroupIdsChange(ids);
    onIncludeCurrentChange(g.primaryId === 'current');
    toast(`已载入方案「${g.name}」`, { tone: 'success' });
  };
  const removePreset = (id: string) => setPresets(deleteGroupPreset(id));

  const daysInMonth = new Date(year, month, 0).getDate();
  const withTime = usesZiwei(system);

  const channelText =
    channel === 'tao' ? TAO_LABEL : channel === 'gateway' ? '网关' : channel === 'compare' ? '双模型对比' : `直连 · ${loadDirectProviders()[channel === 'directA' ? 0 : 1].label}`;

  const { online } = usePwa();
  const hints: string[] = [];
  if (isGroup) {
    hints.push(
      `群盘:Prompt 含逐人结构化事实与两两关系矩阵${usesBazi(system) ? '(附各人八字)' : ''}${usesAstro(system) ? '(附各人星座与跨盘相位)' : ''}` +
        (mode !== 'origin' && withTime ? `;各成员 ${horoscope?.solarDate ?? ''} 的${modeLabel(mode)}四化摘要随问题携带` : ''),
    );
  } else {
    if (groupIds.length > 0 && !includeCurrent) hints.push('已点选 1 位档案但当前盘未参与,仍按当前盘单人解读;点亮当前盘或再选一位即可组成群盘');
    if (withTime && mode !== 'origin' && horoscope) hints.push(`随问题携带 ${horoscope.solarDate} 的${modeLabel(mode)}四化上下文`);
    const parts: string[] = [];
    if (usesBazi(system)) parts.push('八字事实(四柱十神、旺衰格局用神、大运)');
    if (usesAstro(system)) parts.push(`星座事实(日月升、行星落座落宫、相位、元素平衡,小限与过境${astro && !astro.ascendant ? ';本盘缺出生地,无上升' : ''})`);
    if (parts.length) hints.push(`${parts.join('与')}随 Prompt 注入,流年定位 ${year} 年`);
  }

  const exchanges = shown ? toExchanges(shown.turns) : [];
  const lastUserIndex = shown ? shown.turns.map((t) => t.role).lastIndexOf('user') : -1;
  const turnCount = shown?.turns.length ?? 0;
  const wide = exchanges.some((ex) => ex.answers.length > 1);
  const sendLabel = turnCount ? '发送' : isGroup ? '生成群盘解读' : channel === 'compare' ? '双模型对比解读' : '生成解读';
  const starters = buildStarters(system, isGroup, year);
  const historyGroups = groupByDay(history);
  const othersRunning = snap.running.some((id) => id !== shown?.id);
  const othersUnseen = snap.unseen.some((id) => id !== shown?.id);

  const renderAnswer = (t: ChatTurn, i: number) => {
    const streaming = busy && !!t.pending;
    const canRegenerate = !busy && !foreign && i > lastUserIndex;
    return (
      <div key={i} className={`msg assistant${t.error ? ' error' : ''}${streaming ? ' streaming' : ''}`}>
        <div className="msg-head">
          <Logo size={18} className="msg-mark" decorative />
          <span className="msg-who">{t.label || '智能体'}</span>
          {streaming && <span className="msg-live">生成中</span>}
          {t.stopped && <span className="msg-flag">已停止</span>}
          {t.interrupted && <span className="msg-flag warn">未完成</span>}
          <span className="msg-time">{formatClock(t.at)}</span>
        </div>
        {t.reasoning && <ThinkingBlock reasoning={t.reasoning} streaming={streaming} hasText={t.content.length > 0} />}
        {(t.content || (streaming && !t.reasoning)) && (
          <div className="msg-body">
            {t.error ? t.content : t.content ? <Markdown text={t.content} /> : <span className="typing" aria-label="正在生成"><i /><i /><i /></span>}
          </div>
        )}
        {t.notice && <div className="msg-notice">{t.notice}</div>}
        {!streaming && (
          <div className="msg-actions">
            {t.content && !t.error && (
              <button type="button" className="act-btn" onClick={() => void copyWithFeedback(t.content)} aria-label="复制" title="复制">
                <IconCopy size={16} /><span>复制</span>
              </button>
            )}
            {canRegenerate && (t.interrupted || t.stopped) && (
              <button type="button" className="act-btn accent" onClick={() => regenerate(i)}>
                <IconContinue size={16} /><span>继续生成</span>
              </button>
            )}
            {canRegenerate && t.error && (
              <button type="button" className="act-btn accent" onClick={() => regenerate(i)}>
                <IconRetry size={16} /><span>重试</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const shellClass = `chat-shell${sideOpen ? '' : ' side-collapsed'}${drawerOpen ? ' drawer-open' : ''}`;

  return (
    <div className={shellClass}>
      {/* ---------------- 侧栏:对话历史(桌面常驻、可收起;窄屏为抽屉) ---------------- */}
      <aside className="chat-side" aria-label="对话历史">
        <div className="side-head">
          <button type="button" className="side-new" onClick={newChat}>
            <IconCompose size={18} />新对话
          </button>
          <button type="button" className="icon-btn side-close" onClick={() => setDrawerOpen(false)} aria-label="关闭对话历史">
            <IconClose size={18} />
          </button>
        </div>
        <div className="side-scope">
          <span className="seg small" role="tablist" aria-label="历史范围">
            <button type="button" role="tab" aria-selected={!historyAll} className={historyAll ? 'seg-btn' : 'seg-btn active'} onClick={() => setHistoryAll(false)}>
              {isGroup ? '当前组合' : '当前盘'}
            </button>
            <button type="button" role="tab" aria-selected={historyAll} className={historyAll ? 'seg-btn active' : 'seg-btn'} onClick={() => setHistoryAll(true)}>全部</button>
          </span>
          <span className="side-count">{history.length} 段</span>
        </div>
        <div className="side-list">
          {history.length === 0 ? (
            <p className="side-empty">暂无记录。发起提问后,对话会自动保存在这里(仅存本机)。</p>
          ) : (
            historyGroups.map((g) => (
              <div key={g.label} className="side-group">
                <div className="side-group-title">{g.label}</div>
                {g.items.map((c) => {
                  const running = snap.running.includes(c.id);
                  const unseen = snap.unseen.includes(c.id);
                  return (
                    <div key={c.id} className={conv?.id === c.id ? 'side-item active' : 'side-item'}>
                      <button type="button" className="side-item-main" onClick={() => openConv(c)} title={c.title || '(无标题)'}>
                        <span className="side-item-title">
                          {running && <em className="h-badge live">生成中</em>}
                          {!running && unseen && <em className="h-badge new">新</em>}
                          {c.title || '(无标题)'}
                        </span>
                        <span className="side-item-meta">
                          {historyAll ? `${c.chartLabel} · ` : ''}{formatStamp(c.updatedAt)} · {c.turns.filter((t) => t.role === 'user').length} 问
                        </span>
                      </button>
                      <button type="button" className="icon-btn sm danger side-item-del" onClick={() => deleteConv(c.id)} aria-label={`删除对话 ${c.title}`} title="删除">
                        <IconTrash size={16} />
                      </button>
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
        <div className="side-foot">
          <button type="button" className="chip-btn" onClick={exportAll} disabled={history.length === 0}>
            导出{historyAll ? '全部' : '本盘'}历史
          </button>
          <button type="button" className="chip-btn danger" onClick={clearHistory} disabled={history.length === 0}>
            清空
          </button>
        </div>
      </aside>
      <div className="chat-scrim" onClick={() => setDrawerOpen(false)} aria-hidden="true" />

      {/* ---------------- 主区:标题栏 / 对话流 / 输入区 ---------------- */}
      <section className="chat-main" aria-label="智能体对话">
        <header className="chat-top">
          <button type="button" className="icon-btn" onClick={toggleSide} aria-label="对话历史" title="对话历史">
            <IconSidebar size={20} />
            {(othersRunning || othersUnseen) && <i className={othersRunning ? 'nav-dot live' : 'nav-dot new'} />}
          </button>
          <div className="chat-heading">
            <span className="chat-title" title={shown?.title || ''}>{shown?.title || '新对话'}</span>
            <span className="chat-sub">{foreign ? shown?.chartLabel : convLabel} · {channelText}</span>
          </div>
          <button type="button" className="icon-btn" onClick={newChat} aria-label="新对话" title="新对话">
            <IconCompose size={20} />
          </button>
          <div className="menu-wrap">
            <button type="button" className="icon-btn" onClick={() => setMenuOpen((v) => !v)} aria-label="更多操作" aria-haspopup="menu" aria-expanded={menuOpen} title="更多操作">
              <IconMore size={20} />
            </button>
            {menuOpen && (
              <>
                <div className="menu-backdrop" onClick={() => setMenuOpen(false)} aria-hidden="true" />
                <div className="menu" role="menu">
                  <button type="button" role="menuitem" disabled={!shown} onClick={() => { setMenuOpen(false); copyConv(); }}>
                    <IconCopy size={17} />复制本次对话
                  </button>
                  <button type="button" role="menuitem" disabled={!shown} onClick={() => { setMenuOpen(false); exportConv(); }}>
                    <IconDownload size={17} />导出本次对话(Markdown)
                  </button>
                  <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); setParamsOpen(true); }}>
                    <IconChart size={17} />命盘参数导出…
                  </button>
                </div>
              </>
            )}
          </div>
        </header>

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
                <Logo size={60} />
                <h3>{isGroup ? `聊聊 ${convLabel}` : '今天想了解什么?'}</h3>
                <p className="hero-sub">
                  {isGroup
                    ? '群盘解读:逐人定位 → 两两关系 → 群体动力 → 经营建议,追问会自动带上前文。'
                    : `基于 ${currentLabel === '当前盘' ? chartLabel : `${currentLabel}(${chartLabel})`} 的命盘作答,追问会自动带上前文。`}
                </p>
                <div className="starters">
                  {starters.map((s) => (
                    <button key={s.title} type="button" className="starter" onClick={() => send({ q: s.q, skill: s.skill })}>
                      <b>{s.title}</b>
                      <span>{s.desc}</span>
                    </button>
                  ))}
                </div>
                <p className="hero-note">生成开始后可以自由切换到其他页面,解读会在后台继续。</p>
              </div>
            ) : (
              exchanges.map((ex, k) => (
                <div key={k} className="exchange">
                  {ex.user && (
                    <div className="msg user">
                      <div className="msg-bubble">{ex.user.turn.content}</div>
                      <div className="msg-meta">
                        {ex.user.turn.system && ex.user.turn.system !== 'ziwei' && <span className="msg-tag">{systemShort(ex.user.turn.system)}</span>}
                        {ex.user.turn.skill && <span className="msg-tag">{skillLabelOf(ex.user.turn.skill)}</span>}
                        {ex.user.turn.mode && ex.user.turn.mode !== 'origin' && ex.user.turn.context && (
                          <span className="msg-tag">{modeLabel(ex.user.turn.mode)}上下文{shown.members ? '·各人' : ''}</span>
                        )}
                        <span>{formatClock(ex.user.turn.at)}</span>
                      </div>
                    </div>
                  )}
                  {ex.answers.length > 0 && (
                    <div className={ex.answers.length > 1 ? 'answers dual' : 'answers'}>
                      {ex.answers.map((a) => renderAnswer(a.turn, a.index))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="chat-dock">
          <div className={wide ? 'chat-dock-inner wide' : 'chat-dock-inner'}>
            {showJump && turnCount > 0 && (
              <button type="button" className="jump-btn" onClick={jumpToBottom} aria-label="回到最新" title="回到最新">
                <IconArrowDown size={18} />
              </button>
            )}
            {busy && (
              <div className="run-status" role="status">
                <span className="spinner" aria-hidden="true" />
                <span>正在生成 · 可切换到其他页面,后台继续</span>
              </div>
            )}

            {peopleOpen && (
              <div className="tray" role="group" aria-label="对话人物">
                <div className="tray-head">
                  <span>对话人物</span>
                  <small>点选任意 2~{MAX_GROUP_MEMBERS} 人组成群盘;只有当前盘时为单人解读</small>
                  <button type="button" className="icon-btn sm" onClick={() => setPeopleOpen(false)} aria-label="收起人物选择"><IconClose size={16} /></button>
                </div>
                <div className="members-row">
                  {!currentInPicked && (
                    <button
                      type="button"
                      className={`member-chip is-current${includeCurrent ? '' : ' off'}`}
                      title={groupIds.length === 0 ? chartLabel : includeCurrent ? `${chartLabel} · 点击从组合中移出当前盘` : `${chartLabel} · 点击让当前盘加入组合`}
                      onClick={() => onIncludeCurrentChange(!includeCurrent)}
                      disabled={groupIds.length === 0}
                      aria-pressed={includeCurrent}
                    >
                      {currentLabel}<small>{chart.solarDate}</small>
                      {groupIds.length > 0 && <i>{includeCurrent ? '✓' : '○'}</i>}
                    </button>
                  )}
                  {members.filter((m) => !(m.isCurrent && !currentInPicked)).map((m) => (
                    <span key={m.id} className={`member-chip${m.isCurrent ? ' is-current' : ''}`} title={`${m.chart.solarDate} ${zh(m.chart.gender)}`}>
                      {m.label}<small>{m.chart.solarDate}</small>
                      <button type="button" onClick={() => toggleMember(m.id)} aria-label={`移除 ${m.label}`}>✕</button>
                    </span>
                  ))}
                  {profiles.length === 0 && <span className="hint inline">到「档案」页保存人物后,可在此点选任意组合做群盘</span>}
                </div>
                {profiles.length > 0 && (
                  <div className="members-picker">
                    {profiles.map((p) => {
                      const order = groupIds.indexOf(p.id);
                      const isCur = lastInput ? sameInput(p.input, lastInput) : false;
                      return (
                        <label key={p.id} className={order >= 0 ? 'picker-item on' : 'picker-item'}>
                          <input type="checkbox" checked={order >= 0} onChange={() => toggleMember(p.id)} disabled={order < 0 && groupIds.length >= MAX_GROUP_MEMBERS} />
                          <span className="picker-name">{p.name}{isCur ? '(当前盘)' : ''}</span>
                          <small>{p.input.year}-{p.input.month}-{p.input.day} {p.input.gender === 'male' ? '男' : '女'}</small>
                          {order >= 0 && <b>{order + 1}</b>}
                        </label>
                      );
                    })}
                  </div>
                )}
                {(isGroup || presets.length > 0 || groupIds.length > 0) && (
                  <div className="members-row presets-row">
                    {presets.length > 0 && (
                      <select className="members-add" value="" onChange={(e) => applyPreset(e.target.value)} aria-label="载入组合方案">
                        <option value="">载入组合方案…</option>
                        {presets.map((g) => (
                          <option key={g.id} value={g.id}>{g.name}({g.memberIds.length + 1}人)</option>
                        ))}
                      </select>
                    )}
                    {isGroup && (
                      <>
                        <input
                          className="preset-name"
                          placeholder={`方案名(默认:${convLabel})`}
                          value={presetName}
                          onChange={(e) => setPresetName(e.target.value)}
                          aria-label="方案名"
                        />
                        <button type="button" className="chip-btn" onClick={savePreset}>存为方案</button>
                      </>
                    )}
                    {presets.length > 0 && (
                      <details className="presets-manage">
                        <summary className="chip-btn">管理方案</summary>
                        <ul>
                          {presets.map((g) => (
                            <li key={g.id}>
                              <span>{g.name}</span>
                              <small>{[g.primaryId, ...g.memberIds].map((id) => (id === 'current' ? '当前盘' : profiles.find((p) => p.id === id)?.name ?? '?')).join('、')}</small>
                              <button type="button" className="chip-btn danger" onClick={() => removePreset(g.id)}>删除</button>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                    <button type="button" className="chip-btn" onClick={() => onGroupIdsChange([])} disabled={groupIds.length === 0}>清空选择</button>
                  </div>
                )}
              </div>
            )}

            {foreign ? (
              <p className="composer-note">
                这段对话属于「{shown?.chartLabel}」,与当前{isGroup ? '组合' : '命盘'}不同,仅供查看与导出。要继续追问,请先在「档案」页载入对应命盘,或点右上角「新对话」就当前{isGroup ? '组合' : '命盘'}提问。
              </p>
            ) : !online ? (
              <p className="composer-note">当前离线:历史对话可以照常查看与导出,新的解读需要联网后再发送。</p>
            ) : (
              hints.length > 0 && <p className="composer-hint" title={hints.join(';')}>{hints.join(';')}</p>
            )}
            {!foreign && channel === 'tao' && quotaSpentNow && <QuotaNote onInvite={openInvite} onSignIn={openAccount} />}

            <div className={`composer-box${foreign ? ' disabled' : ''}`}>
              <textarea
                ref={inputRef}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={foreign ? '只读对话' : turnCount ? '继续追问…' : isGroup ? '问问这组人物…留空则做完整群盘解读' : '问点什么…留空则按所选技法做完整解读'}
                rows={1}
                disabled={foreign}
                aria-label="提问内容"
                enterKeyHint={coarsePointer ? 'enter' : 'send'}
                onKeyDown={(e) => {
                  // 输入法选词中的回车不算发送
                  if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return;
                  // 桌面:Enter 发送、Shift+Enter 换行;触屏:Enter 换行,用按钮发送;Ctrl/⌘+Enter 总是发送
                  if (e.ctrlKey || e.metaKey || (!e.shiftKey && !coarsePointer)) {
                    e.preventDefault();
                    if (!busy) send();
                  }
                }}
              />
              <div className="composer-bar">
                <div className="composer-tools">
                  <button
                    type="button"
                    className={`pill${peopleOpen ? ' active' : ''}${isGroup ? ' on' : ''}`}
                    onClick={() => setPeopleOpen((v) => !v)}
                    aria-expanded={peopleOpen}
                    title="选择对话人物(单人 / 群盘)"
                  >
                    <IconPeople size={16} />
                    <span className="pill-text">{isGroup ? `${members.length} 人群盘` : currentLabel}</span>
                  </button>
                  <PillSelect label="体系" display={systemShort(system)} value={system} onChange={(v) => setSystem(v as SystemMode)}>
                    {SYSTEM_OPTIONS.map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </PillSelect>
                  <PillSelect label="技法" display={skillLabelOf(skillId) || (isGroup ? '通用群盘' : '通用解读')} value={skillId} onChange={setSkillId}>
                    {isGroup ? (
                      <>
                        <option value="">通用群盘解读</option>
                        <optgroup label="群盘技法">
                          {GROUP_SKILL_OPTIONS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                        </optgroup>
                        <optgroup label="单盘技法(逐人套用)">
                          {SINGLE_SKILLS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                        </optgroup>
                      </>
                    ) : (
                      SKILL_OPTIONS.filter((s) => !s.id.startsWith('group-')).map((s) => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))
                    )}
                  </PillSelect>
                  {withTime && (
                    <PillSelect label="运限" display={modeLabel(mode)} value={mode} onChange={(v) => onModeChange(v as HoroscopeMode)}>
                      {MODE_OPTIONS.map((m) => (
                        <option key={m.id} value={m.id}>{m.label}</option>
                      ))}
                    </PillSelect>
                  )}
                  {(!withTime || mode !== 'origin') && (
                    <label className="pill field" title="流年年份">
                      <span className="pill-label">{withTime ? '年' : '流年'}</span>
                      <YearField value={year} onChange={onYearChange} ariaLabel="流年年份" />
                    </label>
                  )}
                  {withTime && (mode === 'monthly' || mode === 'daily' || mode === 'hourly') && (
                    <PillSelect label="月" display={String(month)} value={month} onChange={(v) => onMonthChange(Number(v))}>
                      {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                    </PillSelect>
                  )}
                  {withTime && (mode === 'daily' || mode === 'hourly') && (
                    <PillSelect label="日" display={String(Math.min(day, daysInMonth))} value={Math.min(day, daysInMonth)} onChange={(v) => onDayChange(Number(v))}>
                      {Array.from({ length: daysInMonth }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                    </PillSelect>
                  )}
                  {withTime && mode === 'hourly' && (
                    <PillSelect label="时辰" display={`${HOUR_NAMES[hourIndex] ?? ''}时`} value={hourIndex} onChange={(v) => onHourChange(Number(v))}>
                      {HOUR_NAMES.map((h, i) => <option key={i} value={i}>{h}时</option>)}
                    </PillSelect>
                  )}
                </div>
                {busy ? (
                  <button type="button" className="send-btn stop" onClick={stop} aria-label="停止生成" title="停止生成">
                    <IconStop size={20} />
                  </button>
                ) : (
                  <button type="button" className="send-btn" onClick={() => send()} disabled={foreign} aria-label={sendLabel} title={coarsePointer ? sendLabel : `${sendLabel}(Enter)`}>
                    <IconArrowUp size={20} />
                  </button>
                )}
              </div>
            </div>
            {!foreign && channel === 'tao' && !quotaSpentNow && <QuotaNote onInvite={openInvite} onSignIn={openAccount} />}
            <p className="chat-disclaimer">
              <span title={channel === 'tao' ? 'TaoChronos 的默认服务,登录账户即可使用' : '在「设置」页切换通道'}>通道 · {channelText}</span> · 解读仅供参考,不构成医疗/投资/重大决策建议
            </p>
          </div>
        </div>
      </section>

      {paramsOpen && active && (
        <div className="modal-mask" role="dialog" aria-modal="true" aria-label="命盘参数导出" onClick={() => setParamsOpen(false)}>
          <div className="modal modal-wide" onClick={(e) => e.stopPropagation()}>
            <ExportPanel
              engine={engine} features={features} bazi={bazi} astro={astro} horoscope={horoscope} mode={mode} year={year}
              primary={primary} others={others} isGroup={isGroup} convLabel={convLabel}
              groupFacts={() => analyzeGroup(groupMembers('all'))}
              groupContext={() => buildContext('ziwei')}
              onClose={() => setParamsOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------ 命盘参数导出

interface ExportProps {
  engine: ZiweiEngine;
  features: ChartFeatures;
  bazi: BaZiChart | null;
  astro: AstroChart | null;
  horoscope: HoroscopeSnapshot | null;
  mode: HoroscopeMode;
  year: number;
  primary: Member;
  others: Member[];
  isGroup: boolean;
  convLabel: string;
  groupFacts: () => ReturnType<typeof analyzeGroup>;
  groupContext: () => string;
  onClose: () => void;
}

/** 只在弹窗打开时挂载:逐成员重算八字/星座的开销不落到平时的对话 */
function ExportPanel({ engine, features, bazi, astro, horoscope, mode, year, primary, others, isGroup, convLabel, groupFacts, groupContext, onClose }: ExportProps) {
  const exportJson = useMemo(
    () =>
      JSON.stringify(
        {
          ...exportChartData(primary.chart, primary.isCurrent ? features : analyze(primary.chart), undefined, primary.isCurrent && bazi ? bazi : engine.bazi(primary.chart), primary.isCurrent && astro ? astro : engine.astro(primary.chart)),
          ...(isGroup
            ? {
                group: {
                  primary: primary.label,
                  members: others.map((m) => ({
                    name: m.label,
                    ...exportChartData(m.chart, analyze(m.chart), undefined, engine.bazi(m.chart), engine.astro(m.chart)),
                  })),
                },
              }
            : {}),
        },
        null,
        2,
      ),
    [primary, others, features, bazi, astro, isGroup, engine],
  );
  const exportDigest = useMemo(() => {
    const c = primary.chart;
    const f = primary.isCurrent ? features : analyze(c);
    const b = primary.isCurrent && bazi ? bazi : engine.bazi(c);
    const a = primary.isCurrent && astro ? astro : engine.astro(c);
    const lines = [
      `【紫微斗数命盘 · IMPF-AI】${isGroup ? `${primary.label}:` : ''}${zh(c.gender)}命 ${c.solarDate}(${c.lunarDate})`,
      `五行局:${zh(c.fiveElementsClass)} 命主:${zh(c.soul)} 身主:${zh(c.body)}`,
      ...c.palaces.map((p) => {
        const stars = [...p.majorStars, ...p.minorStars]
          .map((s) => `${zh(s.key)}${s.brightness ? `(${zh(s.brightness)})` : ''}${s.mutagen ? `化${zh(s.mutagen)}` : ''}`)
          .join(' ');
        return `${zh(p.branch)}·${zh(p.name)}${p.isBodyPalace ? '(身)' : ''}:${stars || (p.borrowed ? `借${p.borrowed.stars.map((s) => zh(s.key)).join('/')}` : '空')} | 限${p.decadal.range[0]}-${p.decadal.range[1]}`;
      }),
      `格局:${f.patterns.map((p) => p.name + (p.brokenBy.length > 0 ? '(破)' : '')).join('、') || '无'}`,
    ];
    if (!isGroup && horoscope && mode !== 'origin') lines.push(horoscopeDigest(c, horoscope, mode));
    lines.push('', describeBaZi(b, year));
    lines.push('', describeAstro(a, year));
    if (isGroup) {
      const facts = groupFacts();
      for (const m of others) {
        lines.push('', `【${m.label}】`, describeChart(m.chart, analyze(m.chart)), describeBaZi(engine.bazi(m.chart), year), describeAstro(engine.astro(m.chart), year));
      }
      lines.push('', '【两两关系】');
      for (const p of facts.pairs) {
        lines.push(`${p.a} × ${p.b}:`, ...p.features.notes.map((n) => `  - ${n}`), ...(p.astro ? p.astro.notes.map((n) => `  - 星座:${n}`) : []));
      }
      const ctx = groupContext();
      if (ctx) lines.push('', '【各人运限上下文】', ctx);
    }
    return lines.join('\n');
    // groupFacts / groupContext 依赖的值均在依赖列表中
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primary, others, features, horoscope, mode, bazi, astro, year, isGroup, engine]);

  return (
    <section className="panel">
      <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="关闭"><IconClose size={18} /></button>
      <h2>参数导出{isGroup ? `(${convLabel})` : ''}</h2>
      <div className="btn-row">
        <button type="button" className="btn primary" onClick={() => void copyWithFeedback(exportDigest, '已复制精简文本')}>
          复制精简文本(贴给任意 AI)
        </button>
        <button type="button" className="btn ghost" onClick={() => void copyWithFeedback(exportJson, '已复制完整 JSON')}>
          复制完整 JSON
        </button>
        <button
          type="button"
          className="btn ghost"
          onClick={() => void saveWithFeedback(`ziwei-chart-${isGroup ? 'group-' : ''}${primary.chart.meta.chartHash}.json`, exportJson, 'application/json')}
        >
          保存 JSON 到本地
        </button>
      </div>
      <textarea className="export-preview" readOnly value={exportDigest} rows={9} onFocus={(e) => e.target.select()} aria-label="精简文本预览" />
      <p className="hint">
        精简文本含十二宫全星曜(亮度/四化)、八字与星座事实及当前运限上下文{isGroup ? ',以及各成员盘面与两两关系(含星座比较)' : ''};JSON 为全量结构化参数(含星性能量、格局、亮度汇总、八字、星座{isGroup ? '、群盘成员' : ''})。
      </p>
    </section>
  );
}
