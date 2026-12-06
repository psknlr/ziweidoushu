/**
 * The app's one history exchange (history-sync.ts), wired to the page: who is signed in, the conversations on the
 * device, and when an exchange runs.
 *
 * Nothing is exchanged before the person has chosen: they are asked with their first question (askHistoryFirst).
 * After that an exchange runs when the person signs in or changes the choice, a few seconds after a conversation here was
 * changed or deleted, when the page comes back into view or the network comes back, and every few minutes while
 * the page is open and in view.
 */
import { useSyncExternalStore } from 'react';
import { HistorySync, SYNC_KEY, type SyncStatus } from './history-sync.js';
import { chatRuntime, chatStore } from './runtime-instance.js';
import { getTaoAccount, onTaoAccount, probeTao, taoHere } from './taochronos.js';

const AFTER_CHANGE_MS = 4000;
const EVERY_MS = 5 * 60_000;
const BACK_IN_VIEW_MS = 30_000;
const TRY_AGAIN_MS = [20_000, 60_000, 180_000];

const browser = typeof window !== 'undefined' && typeof localStorage !== 'undefined';

export const historySync = new HistorySync({
  store: chatStore,
  storage: browser ? localStorage : { getItem: () => null, setItem: () => undefined, removeItem: () => undefined },
  fetch: (...args) => fetch(...args),
  busy: (id) => chatRuntime.getSnapshot().running.includes(id),
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  onSession: () => void probeTao(),
  // the chat keeps its own copy of a conversation it has just written: the account's newer one takes its place
  onApplied: (id, gone) => chatRuntime.drop(id, gone),
});

export const useHistorySync = (): SyncStatus => useSyncExternalStore(historySync.subscribe, historySync.getStatus, historySync.getStatus);

let timer: ReturnType<typeof setTimeout> | null = null;
/** An exchange a little later: changes that come in a burst (an answer being written) make one exchange, not many. */
export function syncSoon(ms = AFTER_CHANGE_MS): void {
  if (!browser) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return; // the `online` event starts it again
    void historySync.sync();
  }, ms);
}

/** The person's choice, and the exchange that follows it. */
export function chooseHistory(choice: 'on' | 'off'): void {
  historySync.choose(choice);
  if (choice === 'on') syncSoon(0);
  // opted out: what the person deleted while the history was on, and the account has yet to hear of, is still told
  else void historySync.flush();
}

/** Conversations were put back from a backup file: they are kept, in the account too when the history is on. */
export function historyRestored(): void {
  historySync.restored();
  syncSoon();
}

// ---- the question asked with the person's first question

let waiting: (() => void) | null = null;
const askListeners = new Set<() => void>();
const tellAsk = () => {
  for (const fn of askListeners) fn();
};
const subscribeAsk = (fn: () => void) => {
  askListeners.add(fn);
  return () => void askListeners.delete(fn);
};
const isAsking = () => waiting !== null;

/**
 * Called as a question is about to be sent. When the person has yet to choose where their history is kept, the
 * choice is put to them first and `then` (sending the question) runs once they have answered; true is returned
 * and the caller sends nothing itself. False: there is nothing to ask, send as usual.
 */
export function askHistoryFirst(then: () => void): boolean {
  if (!historySync.getStatus().needsChoice) return false;
  waiting = then;
  tellAsk();
  return true;
}

/** The person's answer to that question; null when they closed it without answering (the question is not sent). */
export function answerHistoryAsk(choice: 'on' | 'off' | null): void {
  const then = waiting;
  waiting = null;
  tellAsk();
  if (choice === null) return;
  chooseHistory(choice);
  then?.();
}

/** Whether that question is being asked right now. */
export const useHistoryAsk = (): boolean => useSyncExternalStore(subscribeAsk, isAsking, isAsking);

/** This account's history instead of the device's (see HistorySync.adopt). */
export function adoptHistory(): void {
  historySync.adopt();
  syncSoon(0);
}

if (browser) {
  let was: string | null | undefined;
  const account = () => {
    const tao = getTaoAccount();
    const user = tao.state === 'in' && tao.me ? tao.me.user : null;
    historySync.setAccount(user, taoHere());
    const changed = user !== was;
    was = user;
    // deletions that are still to be told although no exchange runs (opted out since, or the device is another
    // account's now)
    if (!historySync.ready()) void historySync.flush();
    // an exchange starts when who is signed in changed. Not when a look found the same person: the exchange asks
    // for that look itself when the history API refuses the session, and would be started again without end
    else if (changed) syncSoon(0);
  };
  onTaoAccount(account);
  account();

  // another tab of this browser changed the choice (or whose history this is): it holds here too, and shows
  window.addEventListener('storage', (event) => {
    if (event.key !== null && event.key !== SYNC_KEY) return;
    historySync.reload();
    if (historySync.ready()) syncSoon();
  });

  chatStore.subscribe(() => {
    if (historySync.ready()) syncSoon();
  });
  // an answer finished: the conversation is whole now, and may be sent
  let running = chatRuntime.getSnapshot().running;
  chatRuntime.subscribe(() => {
    const now = chatRuntime.getSnapshot().running;
    if (now !== running) {
      running = now;
      if (historySync.ready()) syncSoon();
    }
  });

  // an exchange stopped by something that passes (too many requests, the site not answering) is tried again by
  // itself, a little later each time; after the third the regular look every few minutes takes over
  let tries = 0;
  let again: ReturnType<typeof setTimeout> | null = null;
  historySync.subscribe(() => {
    const s = historySync.getStatus();
    if (s.syncing) return;
    // (a refused session, when the account service still says the person is signed in, passes too)
    if (s.problem !== 'rate_limited' && s.problem !== 'unavailable' && s.problem !== 'sign_in') {
      if (!s.problem) tries = 0;
      return;
    }
    if (again || tries >= TRY_AGAIN_MS.length) return;
    again = setTimeout(() => {
      again = null;
      if (historySync.ready()) syncSoon(0);
    }, TRY_AGAIN_MS[tries++]);
  });

  let lastLook = 0;
  const look = () => {
    if (document.visibilityState !== 'visible') return;
    // the account service could not be reached when it was last asked who is signed in (the page was opened
    // without a network): the person counts as signed out until it is asked again
    if (getTaoAccount().trouble) return void probeTao();
    // opted out with deletions the account has yet to hear of (there was no network when they were made)
    if (!historySync.ready()) return void historySync.flush();
    lastLook = Date.now();
    syncSoon(0);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastLook > BACK_IN_VIEW_MS) look();
  });
  window.addEventListener('online', look);
  setInterval(look, EVERY_MS);
}
