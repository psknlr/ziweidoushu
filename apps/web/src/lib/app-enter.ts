/**
 * The first lines of the app, before anything else of it is loaded (main.tsx), and what the installed apps add
 * to the interface. The rules are in app-shell.ts; here they meet the page: its address, its storage, and where
 * it goes next.
 *
 *   in a browser                 the app is shown
 *   the site, inside the app     what the package handed over is taken; then the app is shown
 *   the copy inside the package  the site is opened; the app is shown here only when a person asked for this
 *                                copy, or the site could not be reached
 */
import { Capacitor } from '@capacitor/core';
import { HANDOFF, MOVED, STAY, appHome, appRemote, arrive, askedOf, depart, kindOf, notSent, shellOf, writeState, type AppKind, type Arrival } from './app-shell.js';

let kind: AppKind | null = null;

function bridge(): { native: boolean; platform: string } {
  try {
    return { native: Capacitor.isNativePlatform(), platform: Capacitor.getPlatform() };
  } catch {
    return { native: false, platform: 'web' };
  }
}

/** Where this page runs: a browser, the site inside the installed app, or the copy inside the package. */
export function appKind(): AppKind {
  if (kind) return kind;
  if (typeof window === 'undefined' || typeof navigator === 'undefined' || typeof location === 'undefined') return 'web';
  kind = kindOf({ userAgent: navigator.userAgent, origin: location.origin, native: bridge().native });
  return kind;
}

/** The installed app this page runs in: its platform, and the package's version where the web view states it. */
export function appShell(): { platform: 'android' | 'ios'; version: string | null } | null {
  if (appKind() === 'web') return null;
  const stated = shellOf(navigator.userAgent);
  if (stated) return stated;
  const { platform } = bridge();
  return platform === 'android' || platform === 'ios' ? { platform, version: null } : null;
}

/** Why the copy inside the package is shown: the site could not be reached, or the person asked for it. */
export function stayReason(): 'offline' | 'chosen' | null {
  if (appKind() !== 'local') return null;
  try {
    const why = sessionStorage.getItem(STAY);
    return why === 'offline' || why === 'chosen' ? why : null;
  } catch {
    return null;
  }
}

/** From the copy inside the package: open the site (what was written here goes with it). */
export function goOnline(): void {
  try {
    sessionStorage.removeItem(STAY);
  } catch {
    /* no session storage: nothing held the page here */
  }
  location.replace('/index.html');
}

/** From the site inside the app: open the copy inside the package. */
export function openLocalCopy(): void {
  const shell = appShell();
  if (!shell || appKind() !== 'hosted') return;
  location.assign(`${appHome(shell.platform)}/index.html?stay=1`);
}

/** How many entries were brought over from the package since this was last asked (once: for one notice). */
export function takeMoved(): number {
  try {
    const n = Number(sessionStorage.getItem(MOVED) ?? 0);
    sessionStorage.removeItem(MOVED);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

const carried = (): boolean => location.hash.startsWith(`#${HANDOFF}`);
/** Take what was asked out of the address, so that loading the page again does not ask it again. */
const strip = (search = location.search): void => {
  try {
    history.replaceState(history.state, '', `${location.pathname}${search}`);
  } catch {
    /* the address stays as it is */
  }
};

/** In the installed app no link opens an address that carries a hand-over: only the package's own first lines do. */
function guardLinks(): void {
  document.addEventListener(
    'click',
    (event) => {
      const target = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (target instanceof HTMLAnchorElement && target.href.includes(HANDOFF)) event.preventDefault();
    },
    true,
  );
}

async function atSite(): Promise<boolean> {
  let arrival: Arrival = { strip: carried(), taken: 0 };
  try {
    arrival = await arrive({
      kind: 'hosted',
      hash: location.hash,
      referrer: document.referrer,
      origin: location.origin,
      home: appHome(appShell()?.platform ?? 'android'),
      storage: localStorage,
      session: sessionStorage,
    });
  } catch {
    /* storage refused: nothing is taken, and the app is shown */
  }
  if (arrival.strip) strip();
  if (arrival.taken > 0) {
    try {
      sessionStorage.setItem(MOVED, String(Number(sessionStorage.getItem(MOVED) ?? 0) + arrival.taken));
    } catch {
      /* no notice then */
    }
  }
  const go = arrival.go;
  if (!go) return true;
  // back to the package with the answer. A web view that will not go there shows the app here after a moment
  return new Promise<boolean>((resolve) => {
    window.setTimeout(() => resolve(true), 2500);
    try {
      location.replace(go);
    } catch {
      resolve(true);
    }
  });
}

/** While the site is being opened: the name, and after a moment a way to the copy inside the package. */
function waitingScreen(): void {
  const root = document.getElementById('root');
  if (!root) return;
  let zh = (navigator.language || '').toLowerCase().startsWith('zh');
  try {
    const stored = localStorage.getItem('ziwei.lang.v1');
    if (stored === 'zh' || stored === 'en') zh = stored === 'zh';
  } catch {
    /* follow the device */
  }
  const box = document.createElement('div');
  box.style.cssText =
    'min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;box-sizing:border-box;' +
    'background:#0d0e1e;color:#d9d7ee;font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;text-align:center';
  const name = document.createElement('div');
  name.textContent = zh ? '紫析' : 'ZiXi';
  name.style.cssText = 'font-size:26px;letter-spacing:.08em';
  const line = document.createElement('div');
  line.textContent = zh ? '正在连接紫析在线服务…' : 'Connecting to ZiXi online…';
  line.style.cssText = 'font-size:14px;opacity:.72';
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = zh ? '改用本机副本(不登录)' : 'Use the on-device copy (no sign-in)';
  button.style.cssText =
    'display:none;margin-top:10px;padding:10px 18px;border-radius:999px;border:1px solid rgba(217,215,238,.35);background:transparent;color:inherit;font-size:14px';
  button.addEventListener('click', () => location.replace('/index.html?stay=1'));
  box.append(name, line, button);
  root.replaceChildren(box);
  window.setTimeout(() => {
    button.style.display = 'inline-block';
  }, 4000);
}

async function atPackage(): Promise<boolean> {
  let url = appRemote();
  try {
    const stay = new URLSearchParams(location.search).get('stay');
    if (stay) {
      // the site could not be reached (app-offline.html sends the page here), or the person asked for this copy:
      // either way what was on its way did not arrive for certain, so that try does not count
      sessionStorage.setItem(STAY, stay === 'offline' ? 'offline' : 'chosen');
      notSent(localStorage);
      strip('');
      return true;
    }
    if (sessionStorage.getItem(STAY)) return true;
    const going = await depart(localStorage, askedOf(location.search));
    writeState(localStorage, going.state);
    url = going.url;
  } catch {
    /* storage refused: the site is opened without anything from here */
  }
  waitingScreen();
  location.replace(url);
  return false;
}

/**
 * Run first. Resolves true when the app is to be shown on this page, false when the page is on its way
 * somewhere else.
 */
export async function enter(): Promise<boolean> {
  const where = appKind();
  if (where === 'web') {
    // a browser takes no hand-over; an address that carries one is only tidied
    if (carried()) strip();
    return true;
  }
  const show = where === 'hosted' ? await atSite() : await atPackage();
  if (show) guardLinks();
  return show;
}
