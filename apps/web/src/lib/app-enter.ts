/**
 * The first lines of the app, before anything else of it is loaded (main.tsx), and what the installed apps add
 * to the interface. The rules are in app-shell.ts; here they meet the page: its address, its storage, and where
 * it goes next.
 *
 *   in a browser                 the app is shown
 *   the site, inside the app     what the package handed over is taken; then the app is shown
 *   the copy inside the package  the site is opened; the app is shown here only when a person asked for this
 *                                copy, or the site could not be opened
 *
 * What the two native shells do with a page that fails decides several lines below (Capacitor 7, read from its
 * source; none of it could be run on a device here):
 *   Android  shows app-offline.html when the site does not answer and also when it answers with an error status
 *   iOS      shows app-offline.html whenever a page load fails, a load that was only cut short by the next one
 *            included; an error status is not a failure there, so the site's error page would simply be shown
 */
import { Capacitor } from '@capacitor/core';
import { HANDOFF, MOVED, STAY, appHome, appRemote, arrive, askedOf, depart, kindOf, notSent, shellOf, writeState, type AppKind, type Arrival } from './app-shell.js';
import { dismissSplash } from './splash.js';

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

/**
 * From the copy inside the package: open the site (what was written here goes with it). A person asked, so the
 * site is opened without first asking whether it answers (`reachable`).
 */
export function goOnline(): void {
  try {
    sessionStorage.removeItem(STAY);
  } catch {
    /* no session storage: nothing held the page here */
  }
  location.replace('/index.html?go=1');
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

/**
 * Links, in the installed app. No link opens an address that carries a hand-over, or a page of the package: only
 * the first lines of the two sides send the page to each other. In the copy inside the package a link to the site
 * goes the way "Go online" does, so that what was written here goes with it.
 */
function guardLinks(where: AppKind): void {
  const home = `${appHome(appShell()?.platform ?? 'android')}/`;
  let site = '';
  try {
    site = new URL(appRemote()).origin;
  } catch {
    /* no site to lead to */
  }
  document.addEventListener(
    'click',
    (event) => {
      const target = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(target instanceof HTMLAnchorElement)) return;
      const to = target.href;
      if (to.includes(HANDOFF) || (where === 'hosted' && to.startsWith(home))) {
        event.preventDefault();
      } else if (where === 'local' && site && (to === site || to.startsWith(`${site}/`))) {
        event.preventDefault();
        goOnline();
      }
    },
    true,
  );
}

/** Whether to speak Chinese on the screens shown before the app is: the choice made in the app, else the device. */
function chinese(): boolean {
  try {
    const stored = localStorage.getItem('ziwei.lang.v1');
    if (stored === 'zh' || stored === 'en') return stored === 'zh';
  } catch {
    /* follow the device */
  }
  return (navigator.language || '').toLowerCase().startsWith('zh');
}

interface Choice {
  label: string;
  act: () => void;
  /** shown only after this many milliseconds */
  after?: number;
}

/** A screen before the app: the name, one line, and what a person can do. Styles are set from script (the site's policy allows no injected stylesheet). */
function screen(text: string, choices: Choice[] = []): void {
  const root = document.getElementById('root');
  if (!root) return;
  dismissSplash(true);
  const box = document.createElement('div');
  box.style.cssText =
    'min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;box-sizing:border-box;' +
    'background:#0d0e1e;color:#d9d7ee;font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;text-align:center';
  const name = document.createElement('div');
  name.textContent = chinese() ? '紫析' : 'ZiXi';
  name.style.cssText = 'font-size:26px;letter-spacing:.08em';
  const line = document.createElement('div');
  line.textContent = text;
  line.setAttribute('role', 'status');
  line.style.cssText = 'font-size:14px;opacity:.72;max-width:30em;line-height:1.6';
  box.append(name, line);
  for (const choice of choices) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = choice.label;
    button.style.cssText =
      'margin-top:6px;padding:10px 18px;border-radius:999px;border:1px solid rgba(217,215,238,.35);background:transparent;color:inherit;font-size:14px';
    button.addEventListener('click', choice.act);
    if (choice.after) {
      button.style.display = 'none';
      window.setTimeout(() => {
        button.style.display = 'inline-block';
      }, choice.after);
    }
    box.append(button);
  }
  root.replaceChildren(box);
}

const clearScreen = (): void => document.getElementById('root')?.replaceChildren();

/**
 * Once this page has finished loading, or after `cap` milliseconds. iOS reports a page left while it is still
 * loading as a failed page, and the app answers a failed page with app-offline.html: leaving at once could end in
 * the copy inside the package, saying that the site could not be opened, when nothing was wrong.
 */
function loaded(cap: number): Promise<void> {
  if (document.readyState === 'complete') return Promise.resolve();
  return new Promise<void>((resolve) => {
    window.addEventListener('load', () => resolve(), { once: true });
    window.setTimeout(resolve, cap);
  });
}

/**
 * Whether the site answers, asked with one of its small images. Only iOS asks: it would show the site's error page
 * as it comes, with no way from there to the copy inside the package. Android shows that copy by itself, and
 * there the site also opens without a connection, which this question would get wrong.
 */
function reachable(site: string, cap = 8000): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const image = new Image();
    const answer = (yes: boolean): void => {
      window.clearTimeout(timer);
      image.onload = image.onerror = null;
      resolve(yes);
    };
    const timer = window.setTimeout(() => answer(false), cap);
    image.onload = () => answer(true);
    image.onerror = () => answer(false);
    try {
      image.referrerPolicy = 'no-referrer';
      image.src = `${new URL('favicon.png', site).href}?probe=${Date.now()}`;
    } catch {
      answer(false);
    }
  });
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
  // back to the package with the answer, once this page has loaded (`loaded`). A web view that will not go there
  // shows the app here after a moment
  if (document.readyState !== 'complete') screen(chinese() ? '正在带入这台设备上的内容…' : 'Bringing over what is kept on this device…');
  await loaded(20000);
  return new Promise<boolean>((resolve) => {
    const show = (): void => {
      clearScreen();
      resolve(true);
    };
    window.setTimeout(show, 2500);
    try {
      location.replace(go);
    } catch {
      show();
    }
  });
}

/** While the site is being opened: after a moment, a way to the copy inside the package. */
function waitingScreen(): void {
  const zh = chinese();
  screen(zh ? '正在连接紫析在线服务…' : 'Connecting to ZiXi online…', [
    { label: zh ? '改用本机副本(不登录)' : 'Use the on-device copy (no sign-in)', act: () => location.replace('/index.html?stay=1'), after: 4000 },
  ]);
}

async function atPackage(): Promise<boolean> {
  const asked = new URLSearchParams(location.search);
  const stay = asked.get('stay');
  if (stay) {
    // the site could not be opened (app-offline.html sends the page here), or the person asked for this copy:
    // either way what was on its way did not arrive for certain, so that try does not count
    try {
      sessionStorage.setItem(STAY, stay === 'offline' ? 'offline' : 'chosen');
      notSent(localStorage);
    } catch {
      /* storage refused: this copy is shown all the same */
    }
    strip('');
    return true;
  }
  try {
    if (sessionStorage.getItem(STAY)) return true;
  } catch {
    /* nothing holds the page here */
  }
  waitingScreen();
  const answer = askedOf(location.search);
  // a start by itself, on iOS: is the site there? (not when a person asked to go online, and not in the middle of
  // an exchange, where the site has just answered)
  const byItself = !asked.get('go') && answer.ack === undefined && answer.next === undefined;
  if (byItself && bridge().platform === 'ios' && !(await reachable(appRemote()))) {
    try {
      sessionStorage.setItem(STAY, 'offline');
    } catch {
      /* shown without the reason */
    }
    strip('');
    clearScreen();
    return true;
  }
  let url = appRemote();
  try {
    const going = await depart(localStorage, answer);
    writeState(localStorage, going.state);
    url = going.url;
  } catch {
    /* storage refused: the site is opened without anything from here */
  }
  await loaded(3000);
  location.replace(url);
  return false;
}

/** The app's own files did not load (main.tsx): say so, and offer what can be done from here. */
export function bootFailed(): void {
  const zh = chinese();
  const choices: Choice[] = [{ label: zh ? '重试' : 'Try again', act: () => location.reload() }];
  if (appKind() === 'hosted') choices.push({ label: zh ? '改用本机副本(不登录)' : 'Use the on-device copy (no sign-in)', act: openLocalCopy });
  screen(zh ? '紫析没有加载完成,可能是网络中断了。' : 'ZiXi did not finish loading. The connection may have dropped.', choices);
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
  if (show) guardLinks(where);
  return show;
}
