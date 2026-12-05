/**
 * 智能体:多轮对话(可携带大限~流时运限上下文;可点选任意档案组合做群盘)
 * + 历史记录(按命盘/组合归档,本地存储)+ 对话/历史导出 + 命盘参数导出。
 * 命理体系:紫微 / 八字 / 星座(西洋占星)/ 紫微+八字 / 三系统互参。
 * 推理型模型的思考过程折叠展示、正文按 Markdown 渲染(表格/列表/标题)。
 *
 * 生成任务由对话运行时(lib/chat-runtime)持有,不属于本组件:切换页面、换盘、
 * 打开别的对话都不会打断它;本组件常驻(切页只隐藏),回来即见最新进度。
 * 通道与 Key 在「设置」页配置;Prompt 由本地知识库装配,与网关同源同规则。
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  analyze, astroSignals, baziSignals, describeAstro, describeBaZi, exportChartData, zh,
  type Astrolabe, type AstroChart, type BaZiChart, type BirthInput, type ChartFeatures, type HoroscopeSnapshot, type ZiweiEngine,
} from '@ziwei/core';
import {
  ALL_ENTRIES, ALL_SKILLS, analyzeGroup, buildAstroPrompt, buildBaZiPrompt, buildGroupPrompt, buildSystemPrompt, describeChart,
  MAX_GROUP_MEMBERS, retrieveSignals, type GroupMember,
} from '@ziwei/knowledge';
import {
  loadDirectProviders,
  providerReady,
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
import { chatRuntime, chatStore, useRuntimeSnapshot } from '../lib/runtime-instance.js';
import { toast } from '../lib/toast.js';
import { localDateKey } from '../lib/usage-limit.js';
import { IconSend, IconStop } from './Icons.js';
import { HOUR_NAMES, type HoroscopeMode } from './TimeNav.js';
import { YearField } from './YearField.js';

export type { Channel } from '../lib/ai-channel.js';

interface Props {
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

export function AIPanel({
  engine, chart, bazi, astro, lastInput, channel, active, openRequest,
  profiles, groupIds, onGroupIdsChange, includeCurrent, onIncludeCurrentChange,
  horoscope, horoscopeFor, mode, onModeChange,
  year, month, day, hourIndex, onYearChange, onMonthChange, onDayChange, onHourChange,
}: Props) {
  // 页面隐藏时只跟随任务状态,不随每个字重渲染;回到本页即切回实时快照
  const snap = useRuntimeSnapshot(active);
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

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyAll, setHistoryAll] = useState(false);
  const [historyTick, setHistoryTick] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [skillId, setSkillId] = useState('');
  const [question, setQuestion] = useState('');
  const logRef = useRef<HTMLDivElement>(null);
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
    if (el && active && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [progress, active, convId]);
  useLayoutEffect(() => {
    const el = logRef.current;
    if (el && active && !stickRef.current) el.scrollTop = scrollPosRef.current;
  }, [active]);

  const features = useMemo(() => analyze(chart), [chart]);
  const history = useMemo(
    () => chatStore.list(historyAll ? undefined : convKey),
    // 任务开始/结束、对话增删时刷新列表
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [historyAll, convKey, historyTick, snap.running, shown?.id, shown?.turns.length],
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
    const skill = skillKey ? ALL_SKILLS[skillKey] : undefined;
    if (isGroup) {
      const facts = analyzeGroup(groupMembers(sys));
      const extra = usesAstro(sys) ? facts.members.flatMap((m) => (m.astro ? astroSignals(m.astro) : [])) : [];
      const retrieved = retrieveSignals([...facts.signals, ...extra], ALL_ENTRIES, { topics: skill?.topics, limit: usesAstro(sys) ? 16 : 12 });
      return buildGroupPrompt(facts, retrieved, { skill, withBazi: usesBazi(sys), withAstro: usesAstro(sys), year });
    }
    const a = astro ?? engine.astro(chart);
    const b = bazi ?? engine.bazi(chart);
    if (sys === 'bazi') return buildBaZiPrompt(b, retrieveSignals(baziSignals(b), ALL_ENTRIES, { topics: skill?.topics }), { skill, year });
    if (sys === 'astro') return buildAstroPrompt(a, retrieveSignals(astroSignals(a), ALL_ENTRIES, { topics: skill?.topics, limit: 10 }), { skill, year });
    const signals = [...features.signals, ...(usesBazi(sys) ? baziSignals(b) : []), ...(usesAstro(sys) ? astroSignals(a) : [])];
    const retrieved = retrieveSignals(signals, ALL_ENTRIES, { topics: skill?.topics, limit: sys === 'ziwei' ? 8 : sys === 'both' ? 12 : 16 });
    return buildSystemPrompt(chart, features, retrieved, {
      skill, ...(usesBazi(sys) ? { bazi: b, year } : {}), ...(usesAstro(sys) ? { astro: a, year } : {}),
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

  /** 当前通道下的回答方;直连模型未配置好时提示并返回 null */
  const resolveAnswerers = (): { label: string; make: (ask: Ask) => RunTarget['run'] }[] | null => {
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

  const send = () => {
    if (busy || foreign) return;
    const answerers = resolveAnswerers();
    if (!answerers) return;
    const skillLabel = skillLabelOf(skillId) || '通用解读';
    const sys = system;
    const sysText = sys === 'ziwei' ? '命盘' : sys === 'bazi' ? '八字' : sys === 'astro' ? '星座盘' : sys === 'both' ? '紫微与八字' : '紫微、八字与星座';
    const q =
      question.trim() ||
      (isGroup
        ? `请依照输出结构,为 ${convLabel} 这组人物做${skillId ? skillLabel : '群盘解读'}。`
        : `请依照输出结构,为这张${sysText}做${skillId ? skillLabel : '解读'}。`);
    const context = buildContext(sys);
    const sent = context ? `${q}\n\n${context}` : q;

    const now = new Date().toISOString();
    const base = shown ?? newConversation(convKey, convLabel, new Date(), convMembers);
    const userTurn: ChatTurn = {
      role: 'user', content: q, at: now,
      ...(context ? { context } : {}), ...(skillId ? { skill: skillId } : {}), mode, system: sys,
    };
    const startIndex = base.turns.length + 1;
    const next: Conversation = {
      ...base,
      title: base.title || conversationTitle(question, isGroup ? `${convLabel} 群盘` : skillLabel),
      turns: [...base.turns, userTurn, ...answerers.map((a): ChatTurn => ({ role: 'assistant', content: '', at: now, label: a.label }))],
      updatedAt: now,
    };
    let targets: RunTarget[];
    try {
      targets = answerers.map((a, i) => ({
        turnIndex: startIndex + i,
        run: a.make({ sys, skillKey: skillId, hist: historyFor(base, a.label), sent }),
      }));
    } catch (error) {
      toast(`Prompt 装配失败:${(error as Error).message}`, { tone: 'error' });
      return;
    }
    if (!chatRuntime.start(next, targets)) return;
    stickRef.current = true;
    setConv(next);
    setQuestion('');
  };

  /** 续写被中断/停止的回答,或重试出错的回答(沿用那一问当时的体系、技法与运限上下文) */
  const regenerate = (index: number) => {
    const cur = shown;
    const turn = cur?.turns[index];
    if (!cur || !turn || turn.role !== 'assistant' || busy || foreign) return;
    let u = index - 1;
    while (u >= 0 && cur.turns[u]!.role !== 'user') u--;
    const userTurn = cur.turns[u];
    if (!userTurn) return;
    const label = turn.label ?? '';
    const ask: Ask = {
      sys: isSystemMode(userTurn.system) ? userTurn.system : 'ziwei',
      skillKey: userTurn.skill && ALL_SKILLS[userTurn.skill] ? userTurn.skill : '',
      hist: historyFor({ ...cur, turns: cur.turns.slice(0, u) }, label),
      sent: userTurn.content + (userTurn.context ? `\n\n${userTurn.context}` : ''),
    };
    let run: RunTarget['run'];
    try {
      if (label === GATEWAY_LABEL) run = gatewayRunner(ask);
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
    chatRuntime.start(cur, [{ turnIndex: index, run }]);
  };

  const stop = () => {
    if (shown) chatRuntime.stop(shown.id);
  };

  /** 新对话:正在生成的那段不会被打断,在后台继续并留在历史中 */
  const newChat = () => {
    if (busy) toast('上一段对话在后台继续生成,完成后可在「历史」中查看');
    stickRef.current = true;
    setConv(null);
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
    setConv(target);
    setHistoryOpen(false);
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
    channel === 'gateway' ? '网关' : channel === 'compare' ? '双模型对比' : `直连 · ${loadDirectProviders()[channel === 'directA' ? 0 : 1].label}`;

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
  const sendLabel = turnCount ? '发送' : isGroup ? '生成群盘解读' : channel === 'compare' ? '双模型对比解读' : '生成解读';

  const renderAnswer = (t: ChatTurn, i: number) => {
    const streaming = busy && !!t.pending;
    const canRegenerate = !busy && !foreign && i > lastUserIndex;
    return (
      <div key={i} className={`msg assistant${t.error ? ' error' : ''}${streaming ? ' streaming' : ''}`}>
        <div className="msg-meta">
          <span className="msg-who">{t.label || '智能体'}</span>
          <span>{formatClock(t.at)}</span>
          {streaming && <span className="msg-live">生成中</span>}
          {t.stopped && <span className="msg-flag">已停止</span>}
          {t.interrupted && <span className="msg-flag warn">未完成</span>}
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
              <button type="button" className="chip-btn" onClick={() => void copyWithFeedback(t.content)}>复制</button>
            )}
            {canRegenerate && (t.interrupted || t.stopped) && (
              <button type="button" className="chip-btn accent" onClick={() => regenerate(i)}>继续生成</button>
            )}
            {canRegenerate && t.error && (
              <button type="button" className="chip-btn accent" onClick={() => regenerate(i)}>重试</button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="view-stack">
      <section className="panel ai-panel">
        <h2>智能体对话</h2>

        <div className="chat-toolbar">
          <button type="button" className="chip-btn" onClick={newChat}>＋ 新对话</button>
          <button type="button" className={historyOpen ? 'chip-btn active' : 'chip-btn'} onClick={() => setHistoryOpen((v) => !v)} aria-expanded={historyOpen}>
            历史 {history.length}
          </button>
          <span className="chat-title" title={shown?.title || ''}>{shown?.title || `${convLabel} · ${channelText}`}</span>
          <button type="button" className="chip-btn" onClick={exportConv} disabled={!shown}>导出</button>
          <button type="button" className="chip-btn" onClick={copyConv} disabled={!shown}>复制</button>
        </div>

        <div className="members-row">
          <span className="members-label">人物</span>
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
          {profiles.length > 0 && (
            <button type="button" className={pickerOpen ? 'members-add active' : 'members-add'} onClick={() => setPickerOpen((v) => !v)} aria-expanded={pickerOpen}>
              {pickerOpen ? '收起' : `＋ 点选档案组合 ${groupIds.length}/${MAX_GROUP_MEMBERS}`}
            </button>
          )}
          {profiles.length === 0 && <span className="hint inline">到「档案」页保存人物后,可在此点选任意组合做群盘</span>}
        </div>
        {pickerOpen && profiles.length > 0 && (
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
            <div className="picker-foot">
              <span className="hint inline">勾选任意 2~{MAX_GROUP_MEMBERS} 人;当前盘可点芯片切换是否参与。</span>
              <button type="button" className="chip-btn" onClick={() => onGroupIdsChange([])} disabled={groupIds.length === 0}>清空</button>
            </div>
          </div>
        )}
        {(isGroup || presets.length > 0) && (
          <div className="members-row presets-row">
            <span className="members-label">方案</span>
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
                <summary className="chip-btn">管理</summary>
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
          </div>
        )}

        {historyOpen && (
          <div className="history-panel">
            <div className="history-head">
              <span>对话历史 · 仅存本机</span>
              <span className="seg small" role="tablist">
                <button type="button" role="tab" aria-selected={!historyAll} className={historyAll ? 'seg-btn' : 'seg-btn active'} onClick={() => setHistoryAll(false)}>
                  {isGroup ? '当前组合' : '当前盘'}
                </button>
                <button type="button" role="tab" aria-selected={historyAll} className={historyAll ? 'seg-btn active' : 'seg-btn'} onClick={() => setHistoryAll(true)}>全部</button>
              </span>
            </div>
            {history.length === 0 ? (
              <p className="hint">暂无记录。发起提问后,对话会自动保存在这里。</p>
            ) : (
              <div className="history-list">
                {history.map((c) => {
                  const running = snap.running.includes(c.id);
                  const unseen = snap.unseen.includes(c.id);
                  return (
                    <div key={c.id} className={conv?.id === c.id ? 'history-item active' : 'history-item'}>
                      <button type="button" className="h-main" onClick={() => openConv(c)} title="打开对话">
                        <span className="h-title">
                          {running && <em className="h-badge live">生成中</em>}
                          {!running && unseen && <em className="h-badge new">新</em>}
                          {c.title || '(无标题)'}
                        </span>
                        <span className="h-meta">
                          {historyAll ? `${c.chartLabel} · ` : ''}{formatStamp(c.updatedAt)} · {c.turns.filter((t) => t.role === 'user').length} 问
                        </span>
                      </button>
                      <button type="button" className="chip-btn danger" onClick={() => deleteConv(c.id)} aria-label={`删除对话 ${c.title}`}>删除</button>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="history-foot">
              <button type="button" className="chip-btn" onClick={exportAll} disabled={history.length === 0}>
                导出{historyAll ? '全部' : '本盘'}历史(JSON)
              </button>
              <button type="button" className="chip-btn danger" onClick={clearHistory} disabled={history.length === 0}>
                清空{historyAll ? '全部' : '本盘'}历史
              </button>
            </div>
          </div>
        )}

        <div
          className="chat-log"
          ref={logRef}
          onScroll={(e) => {
            if (!active) return;
            const el = e.currentTarget;
            scrollPosRef.current = el.scrollTop;
            stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          }}
        >
          {!shown || shown.turns.length === 0 ? (
            <div className="chat-empty">
              <div className="chat-empty-glyph" aria-hidden="true">✦</div>
              {isGroup ? (
                <>
                  <p>基于 <b>{convLabel}</b> 的群盘开始多轮对话</p>
                  <p className="dim">逐人定位 → 两两关系矩阵 → 群体动力 → 经营建议;追问会自动带上前文。</p>
                </>
              ) : (
                <>
                  <p>基于这张命盘开始多轮对话</p>
                  <p className="dim">可选命理体系与技法聚焦主题,选择运限上下文让 AI 结合流年/流月/流日/流时四化作答;追问会自动带上前文。</p>
                </>
              )}
              <p className="dim">生成开始后可以自由切换到其他页面,解读会在后台继续。</p>
            </div>
          ) : (
            exchanges.map((ex, k) => (
              <div key={k} className="exchange">
                {ex.user && (
                  <div className="msg user">
                    <div className="msg-meta">
                      <span>{formatClock(ex.user.turn.at)}</span>
                      {ex.user.turn.system && ex.user.turn.system !== 'ziwei' && <span className="msg-tag">{systemShort(ex.user.turn.system)}</span>}
                      {ex.user.turn.skill && <span className="msg-tag">{skillLabelOf(ex.user.turn.skill)}</span>}
                      {ex.user.turn.mode && ex.user.turn.mode !== 'origin' && ex.user.turn.context && (
                        <span className="msg-tag">{modeLabel(ex.user.turn.mode)}上下文{shown.members ? '·各人' : ''}</span>
                      )}
                    </div>
                    <div className="msg-body">{ex.user.turn.content}</div>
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

        {busy && (
          <div className="run-status" role="status">
            <span className="spinner" aria-hidden="true" />
            <span>正在生成 · 可切换到其他页面,后台继续</span>
          </div>
        )}

        <div className="composer">
          <div className="composer-opts">
            <label className="opt">
              <span>体系</span>
              <select value={system} onChange={(e) => setSystem(e.target.value as SystemMode)}>
                {SYSTEM_OPTIONS.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </label>
            <label className="opt">
              <span>技法</span>
              <select value={skillId} onChange={(e) => setSkillId(e.target.value)}>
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
              </select>
            </label>
            {withTime && (
              <label className="opt">
                <span>运限</span>
                <select value={mode} onChange={(e) => onModeChange(e.target.value as HoroscopeMode)}>
                  {MODE_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
              </label>
            )}
            {(!withTime || mode !== 'origin') && (
              <label className="opt narrow">
                <span>{withTime ? '年' : '流年'}</span>
                <YearField value={year} onChange={onYearChange} ariaLabel="流年年份" />
              </label>
            )}
            {withTime && (mode === 'monthly' || mode === 'daily' || mode === 'hourly') && (
              <label className="opt narrow">
                <span>月</span>
                <select value={month} onChange={(e) => onMonthChange(Number(e.target.value))}>
                  {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                </select>
              </label>
            )}
            {withTime && (mode === 'daily' || mode === 'hourly') && (
              <label className="opt narrow">
                <span>日</span>
                <select value={Math.min(day, daysInMonth)} onChange={(e) => onDayChange(Number(e.target.value))}>
                  {Array.from({ length: daysInMonth }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                </select>
              </label>
            )}
            {withTime && mode === 'hourly' && (
              <label className="opt narrow">
                <span>时辰</span>
                <select value={hourIndex} onChange={(e) => onHourChange(Number(e.target.value))}>
                  {HOUR_NAMES.map((h, i) => <option key={i} value={i}>{h}时</option>)}
                </select>
              </label>
            )}
          </div>

          {foreign ? (
            <p className="composer-note">
              这段对话属于「{shown?.chartLabel}」,与当前{isGroup ? '组合' : '命盘'}不同,仅供查看与导出。要继续追问,请先在「档案」页载入对应命盘,或点「＋ 新对话」就当前{isGroup ? '组合' : '命盘'}提问。
            </p>
          ) : (
            hints.length > 0 && <p className="composer-note">{hints.join(';')}。</p>
          )}

          <div className={`composer-box${foreign ? ' disabled' : ''}`}>
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={foreign ? '只读对话' : turnCount ? '继续追问…' : isGroup ? '想问这组人物什么?留空做完整群盘解读' : '想问什么?留空按所选体系与技法做完整解读'}
              rows={2}
              disabled={foreign}
              aria-label="提问内容"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <div className="composer-bar">
              <span className="composer-channel" title="在「设置」页切换通道">通道 · {channelText}</span>
              <span className="composer-key">Ctrl / ⌘ + Enter 发送</span>
              {busy ? (
                <button type="button" className="btn stop" onClick={stop}>
                  <IconStop size={16} />停止
                </button>
              ) : (
                <button type="button" className="btn primary send" onClick={send} disabled={foreign}>
                  {sendLabel}<IconSend size={16} />
                </button>
              )}
            </div>
          </div>
          <p className="hint">解读仅供参考,不构成医疗/投资/重大决策建议。</p>
        </div>
      </section>

      {active && (
        <ExportPanel
          engine={engine} features={features} bazi={bazi} astro={astro} horoscope={horoscope} mode={mode} year={year}
          primary={primary} others={others} isGroup={isGroup} convLabel={convLabel}
          groupFacts={() => analyzeGroup(groupMembers('all'))}
          groupContext={() => buildContext('ziwei')}
        />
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
}

/** 仅在智能体页可见时挂载:逐成员重算八字/星座的开销不落到其他页面 */
function ExportPanel({ engine, features, bazi, astro, horoscope, mode, year, primary, others, isGroup, convLabel, groupFacts, groupContext }: ExportProps) {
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
