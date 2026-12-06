/**
 * PWA 运行时(仅网页;安装包里的本机副本只做一件事:注销 Service Worker。安装包里打开的在线版照常注册 SW,但没有安装入口)。
 *
 * - 安装:接住浏览器的 beforeinstallprompt,由界面上的按钮触发;iOS 没有这个事件,给出「添加到主屏幕」的步骤。
 * - 离线:注册 sw.js;SW 激活即代表整套应用外壳已缓存,可离线打开。
 * - 更新:新版本的 SW 装好后处于等待状态,不打断正在使用的页面。
 *     等待中的版本 == 页面这一版(在线打开时页面已经是新的) → 让它静默接管,不刷新;
 *     等待中的版本 != 页面这一版 → updateReady,界面提示,用户点「更新」才接管并刷新。
 * - 存储:查询 / 申请「持久存储」,降低浏览器在空间紧张时清掉档案与对话的概率。
 *
 * 状态通过 usePwa() 订阅;与 toast.ts 同样的外部 store 写法。
 */
import { useSyncExternalStore } from 'react';
import { BUILD_ID } from './build-info.js';
import { installIosStartupImage } from './pwa-splash.js';
import { appKind } from './app-enter.js';
import { isNativeApp, purgeServiceWorkers } from './sw-lifecycle.js';

export type InstallPlatform = 'ios-safari' | 'ios-browser' | 'android' | 'desktop' | 'in-app';

/** App 内置浏览器(微信、QQ、微博、支付宝、钉钉、飞书、抖音、Facebook、Instagram、Line、Android WebView):不能安装 PWA */
const IN_APP = /MicroMessenger|\bQQ\/|Weibo|AlipayClient|DingTalk|Lark\/|Feishu|BytedanceWebview|aweme|FBAN|FBAV|Instagram|\bLine\/|; wv\)/i;

/** 判断当前浏览器的安装方式(纯函数,便于测试) */
export function detectInstallPlatform(ua: string, maxTouchPoints = 0): InstallPlatform {
  if (IN_APP.test(ua)) return 'in-app';
  // iPadOS 默认使用桌面版 UA(Macintosh),靠触点数区分
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
  if (ios) return /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|YaBrowser|Brave/i.test(ua) ? 'ios-browser' : 'ios-safari';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

export type LaunchView = 'chat' | 'today' | 'nourish' | 'discover' | 'you';
const LAUNCH_VIEWS: readonly LaunchView[] = ['chat', 'today', 'nourish', 'discover', 'you'];
/** 五个标签页之前的页面名:旧版本安装时写进系统的快捷方式仍然带着它们 */
const LEGACY_VIEWS: Readonly<Record<string, LaunchView>> = { profile: 'discover', chart: 'discover', agent: 'chat', settings: 'you' };

/** 主屏幕快捷方式(manifest shortcuts)带的 ?view= 参数 → 要打开的页面 */
export function parseLaunchView(url: string): LaunchView | null {
  try {
    const view = new URL(url, 'https://app.invalid/').searchParams.get('view') ?? '';
    return LAUNCH_VIEWS.find((v) => v === view) ?? (Object.hasOwn(LEGACY_VIEWS, view) ? (LEGACY_VIEWS[view] ?? null) : null);
  } catch {
    return null;
  }
}

export interface PwaState {
  /** 运行在网页里(不是原生 App) */
  web: boolean;
  platform: InstallPlatform;
  /** 已作为独立应用运行(从主屏幕 / 应用窗口打开) */
  standalone: boolean;
  /** 浏览器提供了一键安装(beforeinstallprompt 已就绪) */
  canPrompt: boolean;
  /** 本次会话里刚装好 */
  justInstalled: boolean;
  /** 用户关掉了页头的「安装」入口(设置页里仍可安装) */
  hintDismissed: boolean;
  /** 离线资源:不支持 / 准备中 / 已就绪 */
  offline: 'unsupported' | 'pending' | 'ready';
  /** 有新版本等待启用 */
  updateReady: boolean;
  online: boolean;
  /** 本站数据是否已标记为持久存储;null = 浏览器不支持查询 */
  persisted: boolean | null;
}

let state: PwaState = {
  web: true,
  platform: 'desktop',
  standalone: false,
  canPrompt: false,
  justInstalled: false,
  hintDismissed: false,
  offline: 'unsupported',
  updateReady: false,
  online: true,
  persisted: null,
};
const listeners = new Set<() => void>();
const set = (patch: Partial<PwaState>) => {
  const next = { ...state, ...patch };
  if ((Object.keys(patch) as (keyof PwaState)[]).every((k) => state[k] === next[k])) return;
  state = next;
  for (const l of [...listeners]) l();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const getSnapshot = () => state;

export function usePwa(): PwaState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
export const getPwaState = getSnapshot;

// ---------- 安装 ----------

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
let deferredPrompt: BeforeInstallPromptEvent | null = null;

/** 弹出浏览器的安装对话框(必须由用户点击触发) */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = deferredPrompt;
  if (!event) return 'unavailable';
  // 同一个事件只能 prompt 一次
  deferredPrompt = null;
  set({ canPrompt: false });
  try {
    await event.prompt();
    return (await event.userChoice).outcome;
  } catch {
    return 'unavailable';
  }
}

/** 「安装」入口的显隐记在本机(不带 ziwei. 前缀:不进备份,换设备后照常提示) */
const HINT_KEY = 'zixi-pwa.install-hint.v1';
const readHintDismissed = (): boolean => {
  try {
    return localStorage.getItem(HINT_KEY) === 'off';
  } catch {
    return false;
  }
};
export function dismissInstallHint(): void {
  try {
    localStorage.setItem(HINT_KEY, 'off');
  } catch {
    /* 隐私模式下写不进去也无妨:本次会话内仍然生效 */
  }
  set({ hintDismissed: true });
}

const DISPLAY_MODES = ['standalone', 'minimal-ui', 'window-controls-overlay'] as const;
const readStandalone = (): boolean =>
  DISPLAY_MODES.some((mode) => window.matchMedia(`(display-mode: ${mode})`).matches) ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

// ---------- 更新 ----------

let registration: ServiceWorkerRegistration | null = null;
let reloadOnTakeover = false;

/** 问 Service Worker 它是哪一版;旧版 SW 不认识这条消息 → 超时 → null */
function askBuildId(worker: ServiceWorker): Promise<string | null> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => resolve(null), 1500);
    channel.port1.onmessage = (event: MessageEvent<{ buildId?: string }>) => {
      window.clearTimeout(timer);
      resolve(event.data?.buildId ?? null);
    };
    try {
      worker.postMessage({ type: 'GET_BUILD_ID' }, [channel.port2]);
    } catch {
      window.clearTimeout(timer);
      resolve(null);
    }
  });
}

/** 有一个装好、在等待的新 SW:与页面同版则静默接管,否则提示更新。返回是否需要用户更新 */
async function handleWaiting(worker: ServiceWorker): Promise<boolean> {
  const id = await askBuildId(worker);
  if (id === BUILD_ID) {
    worker.postMessage({ type: 'SKIP_WAITING' });
    return false;
  }
  set({ updateReady: true });
  return true;
}

function track(reg: ServiceWorkerRegistration): void {
  if (reg.waiting) void handleWaiting(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const worker = reg.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      // 已有旧版本在服务时,新版本装好后进入等待;首次安装(还没有 active)则直接激活
      if (worker.state === 'installed' && reg.active) void handleWaiting(worker);
      if (worker.state === 'activated') set({ offline: 'ready' });
    });
  });
}

/** 启用等待中的新版本并刷新页面(由用户点击「更新」触发) */
export function applyUpdate(): void {
  const waiting = registration?.waiting;
  if (!waiting) {
    // 别的标签页已经让新版本接管了:这一页只需要重新载入
    location.reload();
    return;
  }
  reloadOnTakeover = true;
  waiting.postMessage({ type: 'SKIP_WAITING' });
  // 兜底:接管事件迟迟不来也要刷新,不能让按钮点了没反应
  window.setTimeout(() => {
    if (!reloadOnTakeover) return;
    reloadOnTakeover = false;
    location.reload();
  }, 4000);
}

export type UpdateCheck = 'update' | 'current' | 'offline' | 'unsupported';

/** 主动检查一次更新(设置页的「检查更新」) */
export async function checkForUpdate(): Promise<UpdateCheck> {
  const reg = registration;
  if (!reg) return 'unsupported';
  try {
    await reg.update();
  } catch {
    return 'offline';
  }
  const installing = reg.installing;
  if (installing) {
    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(resolve, 30000);
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installing') return;
        window.clearTimeout(timer);
        resolve();
      });
    });
  }
  if (state.updateReady) return 'update';
  return reg.waiting && (await handleWaiting(reg.waiting)) ? 'update' : 'current';
}

const UPDATE_INTERVAL_MS = 30 * 60 * 1000;

async function registerServiceWorker(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  set({ offline: 'pending' });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadOnTakeover) {
      reloadOnTakeover = false;
      location.reload();
      return;
    }
    // 不是这一页发起的接管(例如另一个窗口先更新了):这一页还是旧代码,提示刷新
    const controller = navigator.serviceWorker.controller;
    if (!controller) return;
    void askBuildId(controller).then((id) => {
      if (id && id !== BUILD_ID) set({ updateReady: true });
    });
  });
  try {
    // updateViaCache: 'none' —— 检查更新时 sw.js 不走 HTTP 缓存
    registration = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  } catch {
    set({ offline: 'unsupported' });
    return;
  }
  track(registration);
  void navigator.serviceWorker.ready.then(() => set({ offline: 'ready' }));
  // 已注册过时 register() 不会去比对新脚本,浏览器自己的检查又有延迟:每次启动主动查一次,新版本当场就能发现
  if (navigator.onLine) registration.update().catch(() => undefined);

  // 装成应用后页面可能几天不关:回到前台时、以及每隔一段时间,顺手查一次更新
  let lastCheck = Date.now();
  const recheck = () => {
    if (document.visibilityState !== 'visible' || !navigator.onLine || Date.now() - lastCheck < UPDATE_INTERVAL_MS) return;
    lastCheck = Date.now();
    registration?.update().catch(() => undefined);
  };
  document.addEventListener('visibilitychange', recheck);
  window.setInterval(recheck, UPDATE_INTERVAL_MS);
}

// ---------- 存储 ----------

/** 申请持久存储(Chromium 对已安装 / 常用站点静默批准;Firefox 会询问用户) */
export async function requestPersistence(): Promise<boolean> {
  try {
    const ok = (await navigator.storage?.persist?.()) ?? false;
    set({ persisted: ok });
    return ok;
  } catch {
    return false;
  }
}

// ---------- 启动 ----------

let started = false;

/**
 * 应用启动时调用一次。
 * @param serviceWorker 是否注册 Service Worker(只在生产构建里开;开发服务器下 SW 会缓存住热更新的模块)
 */
export function initPwa({ serviceWorker }: { serviceWorker: boolean }): void {
  if (started || typeof window === 'undefined') return;
  started = true;

  // 联网状态:网页与原生 App 都用得上(离线时提示「AI 解读需联网」)
  set({ online: navigator.onLine });
  window.addEventListener('online', () => set({ online: true }));
  window.addEventListener('offline', () => set({ online: false }));

  const register = () => {
    if (!serviceWorker) return;
    if (document.readyState === 'complete') void registerServiceWorker();
    else window.addEventListener('load', () => void registerServiceWorker(), { once: true });
  };

  if (appKind() === 'hosted') {
    // 安装包里打开的在线版:没有「安装」这回事,但照常注册 SW——Android 的 WebView 支持它,离线时还能打开上次的界面;
    // iOS 的 WebView 没有 SW(registerServiceWorker 自己会跳过),离线时由安装包里的本机副本顶上
    set({ web: false });
    register();
    return;
  }

  if (isNativeApp()) {
    // 安装包里的本机副本:资源在安装包里,不需要 SW;顺手清掉旧版本遗留的 SW 与缓存
    set({ web: false });
    if (serviceWorker) void purgeServiceWorkers().catch(() => false);
    return;
  }

  const platform = detectInstallPlatform(navigator.userAgent, navigator.maxTouchPoints);
  set({ platform, standalone: readStandalone(), hintDismissed: readHintDismissed() });

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    set({ canPrompt: true });
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    set({ canPrompt: false, justInstalled: true });
  });
  for (const mode of DISPLAY_MODES) {
    window.matchMedia(`(display-mode: ${mode})`).addEventListener?.('change', () => set({ standalone: readStandalone() }));
  }

  // iOS 的启动画面只能在「添加到主屏幕」之前准备好
  if ((platform === 'ios-safari' || platform === 'ios-browser') && !state.standalone) {
    window.setTimeout(() => void installIosStartupImage().catch(() => undefined), 1200);
  }

  void navigator.storage
    ?.persisted?.()
    .then((persisted) => {
      set({ persisted });
      // 已装成应用、且浏览器不会为此弹窗(Chromium)时,直接申请
      if (!persisted && state.standalone && 'onbeforeinstallprompt' in window) void requestPersistence();
    })
    .catch(() => undefined);

  register();
}
