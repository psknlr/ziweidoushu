import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ZiweiEngine, type Astrolabe, type BirthInput } from '@ziwei/core';
import { MAX_GROUP_MEMBERS } from '@ziwei/knowledge';
import { ChartForm } from './components/ChartForm.js';
import { BrightnessLegend, ChartBoard } from './components/ChartBoard.js';
import { BaZiBoard } from './components/BaZiBoard.js';
import { AstroBoard } from './components/AstroBoard.js';
import { TimeNav, type HoroscopeMode } from './components/TimeNav.js';
import { AIPanel } from './components/AIPanel.js';
import { CORE_KEY, CoreChat } from './components/CoreChat.js';
import { NourishView } from './components/NourishView.js';
import { TarotView } from './components/TarotView.js';
import { TodayView, type NavigateTarget } from './components/TodayView.js';
import { YouView } from './components/YouView.js';
import { loadChannel, saveChannel, type Channel } from './lib/ai-channel.js';
import { ProfilesPanel } from './components/ProfilesPanel.js';
import { SynastryPanel } from './components/SynastryPanel.js';
import { UnlockDialog } from './components/UnlockDialog.js';
import { HistoryChoiceDialog } from './components/HistorySync.js';
import { Logo } from './components/Logo.js';
import { Toaster } from './components/Toaster.js';
import { IconChat, IconDiscover, IconDownload, IconNourish, IconOffline, IconRetry, IconToday, IconYou } from './components/Icons.js';
import { InstallSheet, runInstallPrompt } from './components/PwaInstall.js';
import { createKeepAlive } from './lib/keep-alive.js';
import { loadPreset, savePreset } from './lib/prefs.js';
import { APP_NAME, APP_SLOGAN } from './lib/brand.js';
import { getLang, setLang, tr, useLang, type Text } from './lib/i18n.js';
import { historyRestored } from './lib/history-sync-instance.js';
import { reloadLocalStores } from './lib/local-store.js';
import type { ChatDomain, DiscoverSection, NourishSection, SectionRequest, View } from './lib/nav.js';
import { appKind, goOnline, stayReason, takeMoved } from './lib/app-enter.js';
import { loadProfiles, type Profile } from './lib/profiles.js';
import { applyUpdate, parseLaunchView, usePwa } from './lib/pwa.js';
import { chatRuntime, chatStore, useRuntimeSnapshot } from './lib/runtime-instance.js';
import { isNativeApp } from './lib/sw-lifecycle.js';
import { loadTaoConfig, probeTao, taoHere } from './lib/taochronos.js';
import { CastleGame } from './components/newyear/CastleGame.js';
import { NewYearView } from './components/newyear/NewYearView.js';
import { watchQuota } from './lib/quota-watch.js';
import { toast } from './lib/toast.js';
import { consumeUsage, isUnlocked, remainingToday } from './lib/usage-limit.js';

const NOW = new Date();
const CONTACT_EMAIL = '21110860035@m.fudan.edu.cn';

type BoardView = 'ziwei' | 'bazi' | 'astro';

const NAV_ITEMS: { id: View; label: Text; icon: (size: number) => ReactNode }[] = [
  { id: 'chat', label: { en: 'Chat', zh: '对话' }, icon: (size) => <IconChat size={size} /> },
  { id: 'today', label: { en: 'Today', zh: '今日' }, icon: (size) => <IconToday size={size} /> },
  { id: 'nourish', label: { en: 'Nourish', zh: '滋养' }, icon: (size) => <IconNourish size={size} /> },
  { id: 'discover', label: { en: 'Discover', zh: '探索' }, icon: (size) => <IconDiscover size={size} /> },
  { id: 'you', label: { en: 'You', zh: '我' }, icon: (size) => <IconYou size={size} /> },
];
const DISCOVER_ITEMS: { id: DiscoverSection; label: Text }[] = [
  { id: 'newyear', label: { en: '2027', zh: '2027 年报' } },
  { id: 'profile', label: { en: 'Birth details', zh: '排盘与档案' } },
  { id: 'chart', label: { en: 'Chart', zh: '星盘' } },
  { id: 'tarot', label: { en: 'Tarot', zh: '塔罗' } },
];
const CHAT_ITEMS: { id: ChatDomain; label: Text }[] = [
  { id: 'core', label: { en: 'ZiXi', zh: '紫析' } },
  { id: 'chart', label: { en: 'Chart reading', zh: '命盘解读' } },
];

/** Shell text in both interface languages. */
const S = {
  generating: { en: 'Generating…', zh: '生成中…' },
  finishedTitle: { en: 'answer ready', zh: '解读已完成' },
  busyUpdate: { en: 'An answer is being written: update once it finishes, so it is not interrupted.', zh: '解读正在生成,完成后再更新,以免中断' },
  newVersion: { en: 'A new version of ZiXi is ready', zh: `${APP_NAME}有新版本` },
  update: { en: 'Update', zh: '更新' },
  installed: { en: 'ZiXi is installed: open it from your home screen or desktop.', zh: `${APP_NAME}已安装,可从主屏幕 / 桌面打开` },
  view: { en: 'View', zh: '查看' },
  agentRunning: { en: 'ZiXi is answering', zh: '智能体生成中' },
  offline: { en: 'Offline', zh: '离线' },
  offlineHint: { en: 'Charts, profiles, Nourish and past conversations work offline; new answers need a connection.', zh: '排盘、档案、滋养与历史对话可离线使用;AI 解读需要联网' },
  install: { en: 'Install', zh: '安装' },
  mainNav: { en: 'Main', zh: '主导航' },
  contact: { en: 'Contact us', zh: '联系邮箱' },
  brandSub: { en: APP_SLOGAN.en, zh: '医哲未来人工智能研究院 · IMPF-AI' },
  footNote: {
    en: 'Chart readings are for cultural interest and self-reflection. Nutrition information is general and is not medical advice. Neither is a basis for medical, investment or other major decisions.',
    zh: '命理内容仅供文化研究与自我认知参考;营养信息为一般性信息,不是医疗建议。两者均不构成医疗/投资/重大决策依据',
  },
  langSwitch: { en: '切换到中文', zh: 'Switch to English' },
  // the chat tab's second workspace, before any chart is open
  noChart: { en: 'No chart open', zh: '还没有命盘' },
  noChartHint: {
    en: 'Cast a chart from your birth details in Discover, or open a saved profile, then come back here for a reading.',
    zh: '先在「探索」里输入出生信息排盘,或打开一份已保存的档案,再回到这里请智能体解读',
  },
  castChart: { en: 'Enter birth details', zh: '去排盘' },
  // the installed app (lib/app-enter.ts)
  copyOffline: {
    en: 'On-device copy: ZiXi online could not be opened just now. Only what is stored on this device is here, without your account.',
    zh: '本机副本:紫析在线版暂时打不开。这里只有存在这台设备上的内容,没有登录账号',
  },
  copyChosen: {
    en: 'On-device copy: only what is stored on this device is here, without your account.',
    zh: '本机副本:这里只有存在这台设备上的内容,没有登录账号',
  },
  goOnline: { en: 'Go online', zh: '连接在线版' },
  busyLeave: { en: 'An answer is being written: switch once it finishes, so it is not interrupted.', zh: '解读正在生成,完成后再切换,以免中断' },
} satisfies Record<string, Text>;
const BOARD_ITEMS: { id: BoardView; label: string }[] = [
  { id: 'ziwei', label: '紫微盘' },
  { id: 'bazi', label: '八字盘' },
  { id: 'astro', label: '星座盘' },
];

/** 生成期间尽量保持页面活跃(Web Lock + 屏幕常亮) */
const keepAlive = createKeepAlive();

/** 主屏幕快捷方式(manifest shortcuts)用 ?view= 指定打开哪一页;默认是对话首页 */
function annualLaunch(url: string) {
  try {
    const key = new URL(url, 'https://app.invalid/').searchParams.get('view');
    return key === 'castle' || key === 'newyear' ? key : null;
  } catch {
    return null;
  }
}
const urlAtLaunch = typeof location === 'undefined' ? '' : location.href;
const ANNUAL = annualLaunch(urlAtLaunch);
const LAUNCH_VIEW: View = ANNUAL ? 'discover' : parseLaunchView(urlAtLaunch) ?? 'chat';

interface LaunchQueue {
  setConsumer(consumer: (params: { targetURL?: string }) => void): void;
}

export function App() {
  const [view, setViewState] = useState<View>(LAUNCH_VIEW);
  // 每个页面各自记住滚动位置:切走再回来停在原处,新打开的页面从顶部开始
  const viewRef = useRef<View>(LAUNCH_VIEW);
  const scrollMemo = useRef<Partial<Record<View, number>>>({});
  const setView = useCallback((next: View) => {
    if (viewRef.current !== next) scrollMemo.current[viewRef.current] = window.scrollY;
    viewRef.current = next;
    setViewState(next);
  }, []);
  useLayoutEffect(() => {
    window.scrollTo(0, scrollMemo.current[view] ?? 0);
  }, [view]);
  const lang = useLang();
  const t = (text: Text) => tr(lang, text);
  const contact = taoHere() && (
    <a className="site-contact" href={`mailto:${CONTACT_EMAIL}`}>
      <span>{t(S.contact)}</span>
      <bdi>{CONTACT_EMAIL}</bdi>
    </a>
  );
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  }, [lang]);
  /** 对话页的两个工作区:紫析(通用)与命盘解读(需要先排盘) */
  const [chatDomain, setChatDomain] = useState<ChatDomain>('core');
  const [castle, setCastle] = useState(ANNUAL === 'castle');
  const [discoverSection, setDiscoverSectionState] = useState<DiscoverSection>(ANNUAL ? 'newyear' : 'profile');
  const setDiscoverSection = useCallback((next: DiscoverSection) => {
    setDiscoverSectionState(next);
    scrollMemo.current.discover = 0;
    if (viewRef.current === 'discover') window.scrollTo(0, 0);
  }, []);
  const [nourishRequest, setNourishRequest] = useState<SectionRequest<NourishSection> | null>(null);
  /** 滋养页第一次打开后常驻(保留未保存的输入),此前不渲染 */
  const [nourishSeen, setNourishSeen] = useState(LAUNCH_VIEW === 'nourish');
  useEffect(() => {
    if (view === 'nourish') setNourishSeen(true);
  }, [view]);
  /** 从别的页面交给紫析的一问(今日页的回想、滋养页的「问问紫析」) */
  const [coreAsk, setCoreAsk] = useState<{ text: string; nonce: number; draft?: boolean } | null>(null);
  const [coreRequest, setCoreRequest] = useState<{ id: string; nonce: number } | null>(null);

  // TaoChronos 账户:本站有账户服务时(zixi.impf.ai)看一眼是否已登录,并取登录页需要的配置
  useEffect(() => {
    void probeTao().then((state) => {
      if (state !== 'none') void loadTaoConfig();
    });
  }, []);
  // 每日提问次数与邀请:登录后告知站点本机收到的邀请,并读取今天的次数(lib/quota-watch.ts)
  useEffect(() => watchQuota(), []);
  const [preset, setPreset] = useState<string>(() => loadPreset());
  const [channel, setChannel] = useState<Channel>(() => loadChannel());
  const [chart, setChart] = useState<Astrolabe | null>(null);
  const [lastInput, setLastInput] = useState<BirthInput | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [mode, setMode] = useState<HoroscopeMode>('origin');
  const [year, setYear] = useState<number>(NOW.getFullYear());
  const [month, setMonth] = useState<number>(NOW.getMonth() + 1);
  const [day, setDay] = useState<number>(NOW.getDate());
  const [hourIndex, setHourIndex] = useState<number>(6);
  const [synastry, setSynastry] = useState<{ a: Profile; b: Profile } | null>(null);
  const [limitOpen, setLimitOpen] = useState(false);
  const [usageTick, setUsageTick] = useState(0);
  const [boardView, setBoardView] = useState<BoardView>('ziwei');
  // 档案与人物组合选择:档案页与智能体页共用(点选任意组合)
  const [profiles, setProfiles] = useState<Profile[]>(() => loadProfiles());
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [includeCurrent, setIncludeCurrent] = useState(true);
  /** 请智能体页打开某段对话(后台完成提示的「查看」) */
  const [agentRequest, setAgentRequest] = useState<{ id: string; nonce: number } | null>(null);

  // ---- 后台生成:任务由运行时持有,这里只负责全局提示 ----
  const snap = useRuntimeSnapshot(false);
  const generating = snap.running.length > 0;
  const unseenCount = snap.unseen.length;

  useEffect(() => keepAlive.set(generating), [generating]);
  useEffect(() => () => keepAlive.set(false), []);

  // 浏览器标签页标题同步进度(切到别的标签页也能看到是否完成)
  useEffect(() => {
    const base = lang === 'zh' ? APP_NAME : `ZiXi ${APP_NAME}`;
    document.title = generating ? `${tr(lang, S.generating)} · ${base}` : unseenCount > 0 ? `(${unseenCount}) ${tr(lang, S.finishedTitle)} · ${base}` : base;
  }, [generating, unseenCount, lang]);

  // 网页端:生成中关闭/刷新页面前提醒(App 内无此对话框)
  useEffect(() => {
    if (!generating || isNativeApp() || appKind() !== 'web') return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [generating]);

  // ---- PWA:快捷方式、安装入口、更新提示 ----
  const pwa = usePwa();
  const [installOpen, setInstallOpen] = useState(false);

  useEffect(() => {
    // 地址栏里的 ?view= 用完即去掉,刷新时不再被它带着走
    const url = new URL(location.href);
    if (url.searchParams.has('view')) {
      url.searchParams.delete('view');
      history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
    }
    // 应用已经开着时再点快捷方式:系统只把窗口切到前台(manifest 的 launch_handler),由这里切换页面,不重载
    const queue = (window as Window & { launchQueue?: LaunchQueue }).launchQueue;
    queue?.setConsumer((params) => {
      const annual = annualLaunch(params.targetURL ?? '');
      if (annual) {
        setCastle(annual === 'castle');
        setDiscoverSection('newyear');
        setView('discover');
      } else {
        const target = params.targetURL ? parseLaunchView(params.targetURL) : null;
        if (target) {
          setCastle(false);
          setView(target);
        }
      }
    });
  }, [setView, setDiscoverSection]);

  /** 启用新版本会刷新页面:有解读在生成时先不动,免得打断 */
  const updateNow = useCallback(() => {
    if (chatRuntime.getSnapshot().running.length > 0) {
      toast(tr(getLang(), S.busyUpdate));
      return;
    }
    applyUpdate();
  }, []);

  useEffect(() => {
    if (pwa.updateReady) toast(tr(getLang(), S.newVersion), { action: { label: tr(getLang(), S.update), run: updateNow }, duration: 15000 });
  }, [pwa.updateReady, updateNow]);

  useEffect(() => {
    if (pwa.justInstalled) toast(tr(getLang(), S.installed), { tone: 'success' });
  }, [pwa.justInstalled]);

  // ---- 安装包(Android / iOS):在线版里提示一次从本机副本带过来了多少内容;本机副本里给出回到在线版的入口 ----
  useEffect(() => {
    const n = takeMoved();
    if (n > 0) {
      toast(getLang() === 'zh' ? `已把这台设备上原有的 ${n} 项内容带过来(档案、对话等)` : `Brought over ${n} ${n === 1 ? 'item' : 'items'} kept on this device (profiles, conversations and more).`, { tone: 'success', duration: 9000 });
    }
  }, []);
  const localCopy = appKind() === 'local';
  const leaveForSite = useCallback(() => {
    if (chatRuntime.getSnapshot().running.length > 0) {
      toast(tr(getLang(), S.busyLeave));
      return;
    }
    goOnline();
  }, []);

  const canOfferInstall =
    pwa.web &&
    !pwa.standalone &&
    !pwa.justInstalled &&
    !pwa.hintDismissed &&
    (pwa.canPrompt || pwa.platform === 'ios-safari' || pwa.platform === 'ios-browser');

  const openConversation = useCallback(
    (id: string) => {
      const conv = chatRuntime.get(id) ?? chatStore.get(id);
      if (conv?.chartHash === CORE_KEY) {
        setChatDomain('core');
        setCoreRequest({ id, nonce: Date.now() });
      } else {
        setChatDomain('chart');
        setAgentRequest({ id, nonce: Date.now() });
      }
      setView('chat');
    },
    [setView],
  );

  /** 页面之间的跳转:滋养页的某一栏、对话页的命盘解读等 */
  const navigate = useCallback(
    (target: NavigateTarget) => {
      if (target.castle) {
        setCastle(true);
        return;
      }
      if (target.nourish) setNourishRequest({ section: target.nourish, nonce: Date.now() });
      if (target.discover) setDiscoverSection(target.discover);
      if (target.view === 'chat') setChatDomain(target.chartReading ? 'chart' : 'core');
      setView(target.view);
      // after the view's own scroll position is put back (a layout effect), the part asked for is brought into sight
      const anchor = target.anchor;
      if (anchor) window.setTimeout(() => document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    },
    [setView, setDiscoverSection],
  );

  /** 打开「探索 → 塔罗」(个人方案里"今日一牌"的入口) */
  const openTarot = useCallback(() => {
    setDiscoverSection('tarot');
    setView('discover');
  }, [setDiscoverSection, setView]);

  /** 把一个问题交给紫析(通用对话)并切到对话页 */
  const askCore = useCallback(
    (text: string) => {
      setChatDomain('core');
      setCoreAsk({ text, nonce: Date.now() });
      setView('chat');
    },
    [setView],
  );

  /** 把问题放进对话框,由用户自己发送(年报的"接着问":不替人花掉当天的提问次数) */
  const draftCore = useCallback(
    (text: string) => {
      setChatDomain('core');
      setCoreAsk({ text, nonce: Date.now(), draft: true });
      setView('chat');
    },
    [setView],
  );

  // 用户没在看的对话生成完毕 → 轻提示,可一键跳回;页面在后台时等回到前台再提示
  const finishedRef = useRef(snap.lastFinished);
  useEffect(() => {
    const f = snap.lastFinished;
    if (!f || f === finishedRef.current) return;
    finishedRef.current = f;
    const notify = () => {
      if (!chatRuntime.getSnapshot().unseen.includes(f.convId)) return;
      const name = f.title || f.chartLabel;
      const zh = getLang() === 'zh';
      toast(f.ok ? (zh ? `「${name}」解读已生成` : `"${name}" is ready`) : zh ? `「${name}」生成未完成` : `"${name}" did not finish`, {
        tone: f.ok ? 'success' : 'error',
        action: { label: tr(getLang(), S.view), run: () => openConversation(f.convId) },
      });
    };
    if (document.visibilityState !== 'hidden') {
      notify();
      return;
    }
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', onVisible);
      window.setTimeout(notify, 60);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [snap.lastFinished, openConversation]);

  const engine = useMemo(() => new ZiweiEngine(preset), [preset]);
  const features = useMemo(() => (chart ? engine.features(chart) : null), [engine, chart]);
  const bazi = useMemo(() => (chart ? engine.bazi(chart) : null), [engine, chart]);
  const astro = useMemo(() => (chart ? engine.astro(chart) : null), [engine, chart]);
  // 运限目标时刻:大限/流年取该年 12-31(虚岁按「当年所达之岁」计,生日分界流派下不受生日前后影响,
  // 且 12-31 必在该流年之内);流月/流日/流时取具体日期
  const horoscopeTarget = useMemo(() => {
    const safeDay = Math.min(day, new Date(year, month, 0).getDate());
    return mode === 'monthly' || mode === 'daily' || mode === 'hourly'
      ? `${year}-${month}-${safeDay} 12:00`
      : `${year}-12-31 12:00`;
  }, [mode, year, month, day]);
  /** 任意一张盘在当前运限设置下的快照(群盘各成员共用同一目标时刻) */
  const horoscopeFor = useCallback(
    (c: Astrolabe) => (mode === 'origin' ? null : engine.horoscope(c, horoscopeTarget, mode === 'hourly' ? hourIndex : undefined)),
    [engine, mode, horoscopeTarget, hourIndex],
  );
  const horoscope = useMemo(() => (chart ? horoscopeFor(chart) : null), [chart, horoscopeFor]);

  const synastryCharts = useMemo(() => {
    if (!synastry) return null;
    return { a: engine.fromBirth(synastry.a.input), b: engine.fromBirth(synastry.b.input) };
  }, [engine, synastry]);

  /** 排一张盘;出生信息异常时提示而不是让页面崩溃 */
  const computeChart = (input: BirthInput, withEngine: ZiweiEngine = engine): Astrolabe | null => {
    try {
      return withEngine.fromBirth(input);
    } catch (error) {
      toast(`排盘失败:${(error as Error).message}`, { tone: 'error' });
      return null;
    }
  };

  /** 打开一张盘(不计防沉迷次数:档案重开/合盘属回看) */
  const openChart = (input: BirthInput): boolean => {
    const next = computeChart(input);
    if (!next) return false;
    setChart(next);
    setLastInput(input);
    setSelected(null);
    setDiscoverSection('chart');
    setView('discover');
    return true;
  };

  /** 新排盘:排成功才计入每日次数 */
  const handleSubmit = (input: BirthInput) => {
    if (!isUnlocked() && remainingToday() <= 0) {
      setLimitOpen(true);
      return;
    }
    if (!openChart(input)) return;
    consumeUsage();
    setUsageTick((t) => t + 1);
  };
  void usageTick;

  /** 切换流派:记住选择,并按新流派重排当前盘(否则盘面与设置不一致) */
  const changePreset = (next: string) => {
    if (next === preset) return;
    setPreset(next);
    savePreset(next);
    if (lastInput) {
      const rebuilt = computeChart(lastInput, new ZiweiEngine(next));
      if (rebuilt) {
        setChart(rebuilt);
        setSelected(null);
        toast('已按新流派重排当前命盘', { tone: 'success' });
      }
    }
  };

  const toggleGroupId = (id: string) =>
    setGroupIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : ids.length >= MAX_GROUP_MEMBERS ? ids : [...ids, id]));

  /** 档案页「→ 智能体」:没有当前盘时以组合中第一位为当前盘 */
  const enterGroupAgent = (ids: string[] = groupIds) => {
    if (!chart) {
      const first = ids.map((id) => profiles.find((p) => p.id === id)).find((p): p is Profile => !!p);
      const next = first ? computeChart(first.input) : null;
      if (!first || !next) return;
      setChart(next);
      setLastInput(first.input);
      setSelected(null);
    }
    setChatDomain('chart');
    setView('chat');
  };

  /** 合盘面板「到智能体深入解读」:以这两人组成群盘 */
  const askAgentAboutPair = (a: Profile, b: Profile) => {
    setGroupIds([a.id, b.id]);
    setIncludeCurrent(false);
    enterGroupAgent([a.id, b.id]);
  };

  const needChart = (label: string) => (
    <div className="empty-state">
      <div className="empty-glyph">☯</div>
      <p>{label}</p>
      <p className="hint">{lang === 'zh' ? '先输入出生信息排盘' : 'Enter your birth details first to cast a chart.'}</p>
      <button type="button" className="btn ghost" onClick={() => setDiscoverSection('profile')}>
        {lang === 'zh' ? '去排盘' : 'Enter birth details'}
      </button>
    </div>
  );

  const navButton = (item: (typeof NAV_ITEMS)[number], iconSize: number) => {
    const isAgent = item.id === 'chat';
    const status = isAgent ? (generating ? (lang === 'zh' ? '(生成中)' : ' (answering)') : unseenCount > 0 ? (lang === 'zh' ? '(有新解读)' : ' (new answer)') : '') : '';
    return (
      <button
        key={item.id}
        type="button"
        className={view === item.id ? 'nav-item active' : 'nav-item'}
        aria-current={view === item.id ? 'page' : undefined}
        aria-label={`${t(item.label)}${status}`}
        onClick={() => setView(item.id)}
      >
        <span className="nav-icon">
          {item.icon(iconSize)}
          {isAgent && generating && <i className="nav-dot live" />}
          {isAgent && !generating && unseenCount > 0 && <i className="nav-dot new" />}
        </span>
        <span className="nav-label">{t(item.label)}</span>
      </button>
    );
  };

  /** 对话页当前的工作区:紫析与命盘解读始终并列;还没有命盘时,命盘解读一栏说明要先排盘 */
  const domain: ChatDomain = chatDomain;

  const chartBoards =
    chart && features ? (
      <>
        <div className="seg seg-tabs" role="tablist">
          {BOARD_ITEMS.map((b) => (
            <button key={b.id} type="button" role="tab" aria-selected={boardView === b.id} className={boardView === b.id ? 'seg-btn active' : 'seg-btn'} onClick={() => setBoardView(b.id)}>
              {b.label}
            </button>
          ))}
        </div>
        {boardView === 'bazi' && bazi ? (
          <BaZiBoard bazi={bazi} year={year} onYearChange={setYear} />
        ) : boardView === 'astro' && astro ? (
          <AstroBoard astro={astro} year={year} onYearChange={setYear} />
        ) : (
          <>
            <TimeNav
              mode={mode} year={year} month={month} day={day} hourIndex={hourIndex}
              horoscope={horoscope} chart={chart}
              onModeChange={setMode} onYearChange={setYear} onMonthChange={setMonth}
              onDayChange={setDay} onHourChange={setHourIndex}
            />
            <ChartBoard
              chart={chart} features={features} selected={selected}
              onSelect={(i) => setSelected((cur) => (cur === i ? null : i))}
              mode={mode} horoscope={horoscope} bazi={bazi}
            />
            <BrightnessLegend />
          </>
        )}
        {synastry && synastryCharts && (
          <SynastryPanel
            nameA={synastry.a.name} nameB={synastry.b.name}
            chartA={synastryCharts.a} chartB={synastryCharts.b}
            onClose={() => setSynastry(null)}
            onAskAgent={() => askAgentAboutPair(synastry.a, synastry.b)}
          />
        )}
        <div className="z-row">
          <button type="button" className="btn ghost" onClick={() => navigate({ view: 'chat', chartReading: true })}>
            {lang === 'zh' ? '请智能体解读这张盘' : 'Ask for a reading of this chart'}
          </button>
        </div>
      </>
    ) : (
      needChart(lang === 'zh' ? '尚未排盘' : 'No chart yet')
    );

  return (
    <div className={view === 'chat' ? 'app chat-mode' : 'app'}>
      <header className="app-header">
        <div className="app-header-inner">
          <div className="brand">
            <Logo size={36} />
            <div className="brand-text">
              <h1>
                {lang === 'zh' ? APP_NAME : 'ZiXi'}
                {lang !== 'zh' && <small>{APP_NAME}</small>}
              </h1>
              <span className="brand-sub">{t(S.brandSub)}</span>
            </div>
          </div>
          {/* 页头只放一个状态入口,按紧要程度取其一:后台生成 > 新版本 > 离线 > 安装 */}
          {view !== 'chat' && (generating || unseenCount > 0) ? (
            <button
              type="button"
              className={generating ? 'run-chip live' : 'run-chip'}
              onClick={() => {
                const target = generating ? snap.running[0] : snap.unseen[0];
                if (target) openConversation(target);
              }}
            >
              {generating ? <span className="spinner" aria-hidden="true" /> : <i className="nav-dot new" />}
              {generating ? t(S.agentRunning) : lang === 'zh' ? `${unseenCount} 条新解读` : `${unseenCount} new`}
            </button>
          ) : pwa.updateReady ? (
            <button type="button" className="run-chip" onClick={updateNow}>
              <IconRetry size={14} />
              {t(S.update)}
            </button>
          ) : !pwa.online ? (
            <span className="run-chip muted" role="status" title={t(S.offlineHint)}>
              <IconOffline size={14} />
              {t(S.offline)}
            </span>
          ) : canOfferInstall ? (
            <button
              type="button"
              className="run-chip quiet"
              onClick={() => {
                if (pwa.canPrompt) void runInstallPrompt();
                else setInstallOpen(true);
              }}
            >
              <IconDownload size={14} />
              {t(S.install)}
            </button>
          ) : null}
          <button type="button" className="lang-btn" aria-label={t(S.langSwitch)} title={t(S.langSwitch)} onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}>
            {lang === 'zh' ? 'EN' : '中'}
          </button>
          <nav className="nav-top" aria-label={t(S.mainNav)}>
            {NAV_ITEMS.map((item) => navButton(item, 17))}
          </nav>
        </div>
      </header>

      {localCopy && (
        <div className="app-copy" role="status">
          <span>{t(stayReason() === 'offline' ? S.copyOffline : S.copyChosen)}</span>
          <button type="button" className="btn ghost" onClick={leaveForSite}>
            {t(S.goOnline)}
          </button>
        </div>
      )}

      <main className="view-area">
        {/* 对话页常驻:切到别的页面只是隐藏,正在生成的对话、输入中的草稿都保留 */}
        <div className="view-keep" hidden={view !== 'chat'}>
          <div className="chat-domain">
            <div className="seg small" role="tablist" aria-label={lang === 'zh' ? '对话类型' : 'Conversation'}>
              {CHAT_ITEMS.map((c) => (
                <button key={c.id} type="button" role="tab" aria-selected={domain === c.id} className={domain === c.id ? 'seg-btn active' : 'seg-btn'} onClick={() => setChatDomain(c.id)}>
                  {t(c.label)}
                </button>
              ))}
            </div>
            <small>
              {domain === 'chart'
                ? lang === 'zh'
                  ? `${chart ? '基于当前命盘的解读' : '命盘解读'};属文化参考,与健康、营养无关`
                  : `${chart ? 'Readings of the loaded chart' : 'Chart readings'}: cultural reflection, kept apart from health and nutrition`
                : lang === 'zh'
                  ? '饮食、生活与规划;命盘解读请切到右侧'
                  : 'Food, life and planning; switch to Chart reading for the chart'}
            </small>
            {view === 'chat' && contact}
          </div>
          <div className="chat-pane" hidden={domain !== 'core'}>
            <CoreChat active={view === 'chat' && domain === 'core'} channel={channel} ask={coreAsk} openRequest={coreRequest} chartLoaded={!!chart} onNavigate={navigate} />
          </div>
          {chart ? (
            <div className="chat-pane" hidden={domain !== 'chart'}>
              <AIPanel
                engine={engine} chart={chart} bazi={bazi} astro={astro} channel={channel} lastInput={lastInput}
                active={view === 'chat' && domain === 'chart'} openRequest={agentRequest}
                profiles={profiles} groupIds={groupIds} onGroupIdsChange={setGroupIds}
                includeCurrent={includeCurrent} onIncludeCurrentChange={setIncludeCurrent}
                horoscope={horoscope} horoscopeFor={horoscopeFor}
                mode={mode} onModeChange={setMode}
                year={year} month={month} day={day} hourIndex={hourIndex}
                onYearChange={setYear} onMonthChange={setMonth} onDayChange={setDay} onHourChange={setHourIndex}
                onNavigate={navigate}
              />
            </div>
          ) : (
            <div className="chat-pane" hidden={domain !== 'chart'}>
              <div className="empty-state">
                <div className="empty-glyph">☯</div>
                <p>{t(S.noChart)}</p>
                <p className="hint">{t(S.noChartHint)}</p>
                <button type="button" className="btn ghost" onClick={() => navigate({ view: 'discover', discover: 'profile' })}>
                  {t(S.castChart)}
                </button>
              </div>
            </div>
          )}
        </div>

        {view === 'today' && <TodayView chartLoaded={!!chart} onNavigate={navigate} onAsk={askCore} />}

        {nourishSeen && (
          <div hidden={view !== 'nourish'}>
            <NourishView active={view === 'nourish'} request={nourishRequest} onAsk={askCore} onTarot={openTarot} />
          </div>
        )}

        {view === 'discover' && (
          <div className="view-stack">
            <div className="seg" role="tablist" aria-label={t(NAV_ITEMS[3]!.label)}>
              {DISCOVER_ITEMS.map((d) => (
                <button key={d.id} type="button" role="tab" aria-selected={discoverSection === d.id} className={discoverSection === d.id ? 'seg-btn active' : 'seg-btn'} onClick={() => setDiscoverSection(d.id)}>
                  {t(d.label)}
                </button>
              ))}
            </div>
            {discoverSection === 'profile' ? (
              <div className="view-stack profile-view">
                <ChartForm onSubmit={handleSubmit} remaining={isUnlocked() ? null : remainingToday()} />
                <ProfilesPanel
                  profiles={profiles}
                  onProfilesChange={setProfiles}
                  currentInput={lastInput}
                  onLoad={openChart}
                  selectedIds={groupIds}
                  onToggleSelect={toggleGroupId}
                  onClearSelect={() => setGroupIds([])}
                  onSynastry={(a, b) => {
                    setSynastry({ a, b });
                    if (!chart) openChart(a.input);
                    else setDiscoverSection('chart');
                  }}
                  onGroup={() => enterGroupAgent()}
                  maxGroup={MAX_GROUP_MEMBERS}
                />
              </div>
            ) : discoverSection === 'newyear' ? (
              <NewYearView profiles={profiles} lastInput={lastInput} preset={preset} contact={CONTACT_EMAIL} onNavigate={navigate} onAsk={draftCore} />
            ) : discoverSection === 'tarot' ? (
              <TarotView active={view === 'discover'} onAsk={askCore} />
            ) : (
              chartBoards
            )}
          </div>
        )}

        {view === 'you' && (
          <YouView
            busy={generating}
            preset={preset}
            onPresetChange={changePreset}
            channel={channel}
            onChannelChange={(c) => {
              setChannel(c);
              saveChannel(c);
            }}
            onDataRestored={(fromBackup) => {
              setProfiles(loadProfiles());
              setChannel(loadChannel());
              changePreset(loadPreset());
              reloadLocalStores();
              // restored conversations are kept: in the account too, when the person keeps their history there
              if (fromBackup) historyRestored();
            }}
            onNavigate={navigate}
          />
        )}
      </main>

      <footer className="app-footer">
        <span className="footer-brand">
          医哲未来人工智能研究院<small>IMPF-AI · Institute of Medical-Philosophy Future AI</small>
        </span>
        {view !== 'chat' && contact}
        <span className="footer-note">{t(S.footNote)}</span>
      </footer>

      <nav className="nav-bottom" aria-label={t(S.mainNav)}>
        {NAV_ITEMS.map((item) => navButton(item, 22))}
      </nav>

      <HistoryChoiceDialog />
      {limitOpen && (
        <UnlockDialog
          onClose={() => setLimitOpen(false)}
          onUnlocked={() => {
            setLimitOpen(false);
            setUsageTick((t) => t + 1);
          }}
        />
      )}
      {installOpen && <InstallSheet onClose={() => setInstallOpen(false)} />}
      <Toaster />
      {castle && (
        <CastleGame lang={lang} onExit={() => setCastle(false)} onRead={() => {
          setCastle(false);
          navigate({ view: 'discover', discover: 'newyear' });
        }} />
      )}
    </div>
  );
}
