import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ZiweiEngine, type Astrolabe, type BirthInput } from '@ziwei/core';
import { MAX_GROUP_MEMBERS } from '@ziwei/knowledge';
import { ChartForm } from './components/ChartForm.js';
import { BrightnessLegend, ChartBoard } from './components/ChartBoard.js';
import { BaZiBoard } from './components/BaZiBoard.js';
import { AstroBoard } from './components/AstroBoard.js';
import { TimeNav, type HoroscopeMode } from './components/TimeNav.js';
import { AIPanel } from './components/AIPanel.js';
import { loadChannel, saveChannel, type Channel } from './lib/ai-channel.js';
import { ProfilesPanel } from './components/ProfilesPanel.js';
import { SynastryPanel } from './components/SynastryPanel.js';
import { SettingsView } from './components/SettingsView.js';
import { UnlockDialog } from './components/UnlockDialog.js';
import { Logo } from './components/Logo.js';
import { Toaster } from './components/Toaster.js';
import { IconAgent, IconChart, IconDownload, IconOffline, IconProfile, IconRetry, IconSettings } from './components/Icons.js';
import { InstallSheet, runInstallPrompt } from './components/PwaInstall.js';
import { createKeepAlive } from './lib/keep-alive.js';
import { loadPreset, savePreset } from './lib/prefs.js';
import { APP_NAME } from './lib/brand.js';
import { loadProfiles, type Profile } from './lib/profiles.js';
import { applyUpdate, parseLaunchView, usePwa } from './lib/pwa.js';
import { chatRuntime, useRuntimeSnapshot } from './lib/runtime-instance.js';
import { isNativeApp } from './lib/sw-lifecycle.js';
import { toast } from './lib/toast.js';
import { consumeUsage, isUnlocked, remainingToday } from './lib/usage-limit.js';

const NOW = new Date();
const BASE_TITLE = APP_NAME;

type View = 'profile' | 'chart' | 'agent' | 'settings';
type BoardView = 'ziwei' | 'bazi' | 'astro';

const NAV_ITEMS: { id: View; label: string; icon: (size: number) => ReactNode }[] = [
  { id: 'profile', label: '档案', icon: (size) => <IconProfile size={size} /> },
  { id: 'chart', label: '星盘', icon: (size) => <IconChart size={size} /> },
  { id: 'agent', label: '智能体', icon: (size) => <IconAgent size={size} /> },
  { id: 'settings', label: '设置', icon: (size) => <IconSettings size={size} /> },
];
const BOARD_ITEMS: { id: BoardView; label: string }[] = [
  { id: 'ziwei', label: '紫微盘' },
  { id: 'bazi', label: '八字盘' },
  { id: 'astro', label: '星座盘' },
];

/** 生成期间尽量保持页面活跃(Web Lock + 屏幕常亮) */
const keepAlive = createKeepAlive();

/** 主屏幕快捷方式(manifest shortcuts)用 ?view= 指定打开哪一页 */
const LAUNCH_VIEW: View = parseLaunchView(typeof location === 'undefined' ? '' : location.href) ?? 'profile';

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
    document.title = generating ? `生成中… · ${BASE_TITLE}` : unseenCount > 0 ? `(${unseenCount}) 解读已完成 · ${BASE_TITLE}` : BASE_TITLE;
  }, [generating, unseenCount]);

  // 网页端:生成中关闭/刷新页面前提醒(App 内无此对话框)
  useEffect(() => {
    if (!generating || isNativeApp()) return;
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
      const target = params.targetURL ? parseLaunchView(params.targetURL) : null;
      if (target) setView(target);
    });
  }, [setView]);

  /** 启用新版本会刷新页面:有解读在生成时先不动,免得打断 */
  const updateNow = useCallback(() => {
    if (chatRuntime.getSnapshot().running.length > 0) {
      toast('解读正在生成,完成后再更新,以免中断');
      return;
    }
    applyUpdate();
  }, []);

  useEffect(() => {
    if (pwa.updateReady) toast(`${APP_NAME}有新版本`, { action: { label: '更新', run: updateNow }, duration: 15000 });
  }, [pwa.updateReady, updateNow]);

  useEffect(() => {
    if (pwa.justInstalled) toast(`${APP_NAME}已安装,可从主屏幕 / 桌面打开`, { tone: 'success' });
  }, [pwa.justInstalled]);

  const canOfferInstall =
    pwa.web &&
    !pwa.standalone &&
    !pwa.justInstalled &&
    !pwa.hintDismissed &&
    (pwa.canPrompt || pwa.platform === 'ios-safari' || pwa.platform === 'ios-browser');

  const openConversation = useCallback(
    (id: string) => {
      setView('agent');
      setAgentRequest({ id, nonce: Date.now() });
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
      toast(f.ok ? `「${name}」解读已生成` : `「${name}」生成未完成`, {
        tone: f.ok ? 'success' : 'error',
        action: { label: '查看', run: () => openConversation(f.convId) },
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
    scrollMemo.current.chart = 0;
    setView('chart');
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
    setView('agent');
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
      <p className="hint">先到「档案」页输入出生信息排盘</p>
      <button type="button" className="btn ghost" onClick={() => setView('profile')}>
        去排盘
      </button>
    </div>
  );

  const navButton = (item: (typeof NAV_ITEMS)[number], iconSize: number) => {
    const isAgent = item.id === 'agent';
    const status = isAgent ? (generating ? '(生成中)' : unseenCount > 0 ? '(有新解读)' : '') : '';
    return (
      <button
        key={item.id}
        type="button"
        className={view === item.id ? 'nav-item active' : 'nav-item'}
        aria-current={view === item.id ? 'page' : undefined}
        aria-label={`${item.label}${status}`}
        onClick={() => setView(item.id)}
      >
        <span className="nav-icon">
          {item.icon(iconSize)}
          {isAgent && generating && <i className="nav-dot live" />}
          {isAgent && !generating && unseenCount > 0 && <i className="nav-dot new" />}
        </span>
        <span className="nav-label">{item.label}</span>
      </button>
    );
  };

  return (
    <div className={view === 'agent' && chart ? 'app chat-mode' : 'app'}>
      <header className="app-header">
        <div className="app-header-inner">
          <div className="brand">
            <Logo size={36} />
            <div className="brand-text">
              <h1>{APP_NAME}</h1>
              <span className="brand-sub">医哲未来人工智能研究院 · IMPF-AI</span>
            </div>
          </div>
          {/* 页头只放一个状态入口,按紧要程度取其一:后台生成 > 新版本 > 离线 > 安装 */}
          {view !== 'agent' && (generating || unseenCount > 0) ? (
            <button
              type="button"
              className={generating ? 'run-chip live' : 'run-chip'}
              onClick={() => {
                const target = generating ? snap.running[0] : snap.unseen[0];
                if (target) openConversation(target);
              }}
            >
              {generating ? <span className="spinner" aria-hidden="true" /> : <i className="nav-dot new" />}
              {generating ? '智能体生成中' : `${unseenCount} 条新解读`}
            </button>
          ) : pwa.updateReady ? (
            <button type="button" className="run-chip" onClick={updateNow}>
              <IconRetry size={14} />
              更新
            </button>
          ) : !pwa.online ? (
            <span className="run-chip muted" role="status" title="排盘、档案、历史对话可离线使用;AI 解读需要联网">
              <IconOffline size={14} />
              离线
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
              安装
            </button>
          ) : null}
          <nav className="nav-top" aria-label="主导航">
            {NAV_ITEMS.map((item) => navButton(item, 17))}
          </nav>
        </div>
      </header>

      <main className="view-area">
        {view === 'profile' && (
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
                else setView('chart');
              }}
              onGroup={() => enterGroupAgent()}
              maxGroup={MAX_GROUP_MEMBERS}
            />
          </div>
        )}

        {view === 'chart' &&
          (chart && features ? (
            <div className="view-stack">
              <div className="seg" role="tablist">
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
            </div>
          ) : (
            needChart('尚未排盘')
          ))}

        {/* 智能体页常驻:切到别的页面只是隐藏,正在生成的对话、输入中的草稿都保留 */}
        {chart ? (
          <div className="view-keep" hidden={view !== 'agent'}>
            <AIPanel
              engine={engine} chart={chart} bazi={bazi} astro={astro} channel={channel} lastInput={lastInput}
              active={view === 'agent'} openRequest={agentRequest}
              profiles={profiles} groupIds={groupIds} onGroupIdsChange={setGroupIds}
              includeCurrent={includeCurrent} onIncludeCurrentChange={setIncludeCurrent}
              horoscope={horoscope} horoscopeFor={horoscopeFor}
              mode={mode} onModeChange={setMode}
              year={year} month={month} day={day} hourIndex={hourIndex}
              onYearChange={setYear} onMonthChange={setMonth} onDayChange={setDay} onHourChange={setHourIndex}
            />
          </div>
        ) : (
          view === 'agent' && needChart('智能体需要一张命盘')
        )}

        {view === 'settings' && (
          <SettingsView
            busy={generating}
            preset={preset}
            onPresetChange={changePreset}
            channel={channel}
            onChannelChange={(c) => {
              setChannel(c);
              saveChannel(c);
            }}
            onDataRestored={() => {
              setProfiles(loadProfiles());
              setChannel(loadChannel());
              changePreset(loadPreset());
            }}
          />
        )}
      </main>

      <footer className="app-footer">
        <span className="footer-brand">
          医哲未来人工智能研究院<small>IMPF-AI · Institute of Medical-Philosophy Future AI</small>
        </span>
        <span className="footer-note">命理内容仅供文化研究与自我认知参考,不构成医疗/投资/重大决策建议</span>
      </footer>

      <nav className="nav-bottom" aria-label="主导航">
        {NAV_ITEMS.map((item) => navButton(item, 22))}
      </nav>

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
    </div>
  );
}
