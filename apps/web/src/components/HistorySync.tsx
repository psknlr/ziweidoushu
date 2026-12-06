/**
 * Conversation history in the account, as the person sees it:
 *  - HistoryChoiceDialog: the question put to the person with their first question: keep the history in the
 *    account, or opt out and keep it on this device only;
 *  - HistoryPanel, under You → Settings: the same choice as a switch, what is kept where, "sync now" and
 *    "delete from my account";
 *  - HistoryPrompt, in the chat's conversation list: the same question before any question is asked, the case of
 *    a device whose history belongs with another account, and a line of status.
 * The logic is lib/history-sync.ts; nothing here decides what is sent.
 */
import { useState } from 'react';
import { tr, useLang, type Lang, type Text } from '../lib/i18n.js';
import { adoptHistory, answerHistoryAsk, chooseHistory, historySync, syncSoon, useHistoryAsk, useHistorySync } from '../lib/history-sync-instance.js';
import type { SyncProblem, SyncStatus } from '../lib/history-sync.js';
import { chatStore } from '../lib/runtime-instance.js';
import { toast } from '../lib/toast.js';

const T = {
  title: { en: 'Conversation history', zh: '对话历史' },
  switchLabel: { en: 'Keep my conversations in my account', zh: '把我的对话保存在账户中' },
  onHint: {
    en: 'Your conversations are kept in your account on ZiXi’s server as well as on this device, and follow you to the other devices you sign in on. A conversation you delete while signed in is deleted from your account and your other devices too.',
    zh: '你的对话除了保存在这台设备上,也保存在紫析服务器上你的账户里,在你登录的其他设备上同样可见。登录状态下删除的对话,也会从账户和你的其他设备中删除。',
  },
  offHint: { en: 'Your conversations are kept on this device only.', zh: '你的对话只保存在这台设备上。' },
  what: {
    en: 'What is kept: your questions, ZiXi’s answers and thinking, and the chart or plan details attached to a question. Your nutrition profile, food log, memory, saved charts and settings are not: they stay on this device. The account’s copy is stored on Cloudflare for zixi.impf.ai; it is not end-to-end encrypted. A device shows the newest conversations it has room for; the account may hold more.',
    zh: '保存的内容:你的提问、紫析的回答与思考过程,以及随提问附带的命盘或方案信息。营养档案、饮食记录、记忆、已存命盘和设置不在其中,它们只保存在这台设备上。账户中的这一份存放在 zixi.impf.ai 所用的 Cloudflare 上,不是端到端加密。每台设备显示它容纳得下的最近对话,账户中保存的可能更多。',
  },
  ask: {
    en: 'ZiXi can keep your conversations in your account as well as on this device, so they are there on your other devices and after this browser is cleared. You can opt out and keep them on this device only. Nothing is sent until you choose.',
    zh: '紫析可以把你的对话同时保存到账户中,这样在你的其他设备上、以及清空浏览器之后,它们仍然都在。你也可以选择不上传,只保存在这台设备上。在你作出选择之前,不会上传任何内容。',
  },
  askShort: { en: 'Keep your conversations in your account too, so they follow you to your other devices? You can opt out.', zh: '是否把对话同时保存到你的账户中,让它们在你的其他设备上同样可见?你也可以选择不上传。' },
  askTitle: { en: 'Keep your conversation history in your account?', zh: '把对话历史保存到你的账户中?' },
  askChange: { en: 'You can change this at any time under You → Settings → Conversation history.', zh: '之后可随时在「我」→「设置」→「对话历史」中更改。' },
  yes: { en: 'Keep in my account', zh: '保存到账户' },
  no: { en: 'Opt out: this device only', zh: '不上传:只留在本设备' },
  other: {
    en: 'The conversations on this device belong with another account, so nothing is exchanged with the account signed in now.',
    zh: '这台设备上的对话属于另一个账户,因此不会与当前登录的账户同步。',
  },
  existing: { en: 'The conversations already on this device would be kept in your account too', zh: '这台设备上已有的对话也会一并保存到你的账户中' },
  adopt: { en: 'Show this account’s history here', zh: '在这里显示当前账户的历史' },
  adoptConfirm: {
    en: 'This removes the conversations now on this device (they stay in the account they belong with, if they were kept there) and fetches this account’s. From then on, the conversations on this device are kept in this account; you can turn that off here afterwards. Continue?',
    zh: '这会移除这台设备上现有的对话(如果它们已保存在所属账户中,账户里的那一份不受影响),并取回当前账户的对话。此后这台设备上的对话会保存到当前账户中,之后可以在这里关闭。继续吗?',
  },
  syncNow: { en: 'Sync now', zh: '立即同步' },
  syncing: { en: 'Syncing…', zh: '正在同步…' },
  synced: { en: 'In sync with your account', zh: '已与账户同步' },
  never: { en: 'Not synced yet', zh: '尚未同步' },
  remove: { en: 'Delete history from my account', zh: '从账户中删除历史' },
  removeConfirm: {
    en: 'Delete every conversation kept in your account? Your other devices will remove their copies the next time they sync. This device keeps its copy and stops syncing. This cannot be undone.',
    zh: '删除账户中保存的全部对话?你的其他设备在下次同步时会移除各自的副本。这台设备保留自己的那一份,并停止同步。此操作不可恢复。',
  },
  removed: { en: 'Deleted from your account. This device keeps its copy.', zh: '已从账户中删除。这台设备保留自己的那一份。' },
  removeFailed: { en: 'The account could not be reached, so nothing was deleted. Please try again.', zh: '无法连接账户,没有删除任何内容,请重试。' },
  removeUnknown: {
    en: 'The account did not confirm the deletion, so it may or may not have happened. This device keeps its copy and has stopped syncing. Please try again to make sure.',
    zh: '账户没有确认删除,因此无法确定是否已删除。这台设备保留自己的那一份,并已停止同步。请再试一次以确认。',
  },
  removeNoRoom: {
    en: 'This browser’s storage is full, so this device could not note that it stops syncing. Nothing was deleted from your account. Delete a few conversations on this device to make room, then try again.',
    zh: '这个浏览器的存储空间已满,无法记下「这台设备停止同步」,账户中的内容没有被删除。请先删除这台设备上的几段对话腾出空间,然后重试。',
  },
  unsaved: {
    en: 'This browser’s storage is full, so your choice could not be saved: it holds only while this page stays open. Delete a few conversations on this device to make room.',
    zh: '这个浏览器的存储空间已满,你的选择未能保存,只在本页面打开期间有效。请删除这台设备上的几段对话以腾出空间。',
  },
  turnedOff: { en: 'Conversations stay on this device from now on. What your account already holds is still there.', zh: '此后对话只保存在这台设备上。账户中已有的内容仍然保留。' },
  held: { en: 'kept on this device only (too large for the account, or not accepted by it)', zh: '只保存在这台设备上(超出账户的单段大小限制,或未被账户接受)' },
} satisfies Record<string, Text>;

const PROBLEMS: Record<SyncProblem, Text> = {
  offline: { en: 'No connection: your changes will be sent when it is back.', zh: '没有网络:恢复后会继续同步。' },
  sign_in: { en: 'Your sign-in has ended. Sign in again to go on syncing.', zh: '登录已失效,重新登录后继续同步。' },
  unavailable: { en: 'The account’s history could not be reached just now. It will be tried again.', zh: '暂时无法连接账户中的历史,稍后会重试。' },
  rate_limited: { en: 'Too many requests just now. It will be tried again shortly.', zh: '请求过于频繁,稍后会重试。' },
  full: { en: 'Your account’s history is full: delete some conversations to make room. Nothing on this device is lost.', zh: '账户中的历史已满:删除一些对话即可腾出空间。这台设备上的内容不受影响。' },
  clock: {
    en: 'This device’s clock is more than a day ahead, so its history cannot be kept in your account. Set the date and time right; nothing on this device is lost.',
    zh: '这台设备的时钟快了一天以上,因此无法把它的历史保存到账户。请校正日期和时间;这台设备上的内容不受影响。',
  },
};

function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function ago(at: number, lang: Lang): string {
  const minutes = Math.max(0, Math.round((Date.now() - at) / 60_000));
  if (minutes < 1) return lang === 'zh' ? '刚刚' : 'just now';
  if (minutes < 60) return lang === 'zh' ? `${minutes} 分钟前` : `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return lang === 'zh' ? `${hours} 小时前` : `${hours} h ago`;
}

/** One line: is the device in step with the account, and if not, why. */
export function historyLine(s: SyncStatus, lang: Lang): { text: string; tone: '' | 'bad' | 'ok' } {
  if (s.syncing) return { text: tr(lang, T.syncing), tone: '' };
  if (s.problem) return { text: tr(lang, PROBLEMS[s.problem]), tone: 'bad' };
  if (s.lastAt === null) return { text: tr(lang, T.never), tone: '' };
  return { text: `${tr(lang, T.synced)} · ${ago(s.lastAt, lang)}`, tone: 'ok' };
}

const focusOnce = (el: HTMLElement | null): void => el?.focus({ preventScroll: true });

async function removeFromAccount(lang: Lang): Promise<void> {
  if (!window.confirm(tr(lang, T.removeConfirm))) return;
  const outcome = await historySync.deleteFromAccount();
  if (outcome === 'deleted') toast(tr(lang, T.removed), { tone: 'success' });
  // asked, and no answer came back: the account may or may not be empty, and this device has stopped syncing
  else if (outcome === 'unknown') toast(tr(lang, T.removeUnknown), { tone: 'error' });
  // not asked at all: there was no room to note that this device stops syncing
  else if (outcome === 'no_room') toast(tr(lang, T.removeNoRoom), { tone: 'error' });
  // refused because this device's clock is wrong: say that, not that the account could not be reached
  else toast(tr(lang, historySync.getStatus().problem === 'clock' ? PROBLEMS.clock : T.removeFailed), { tone: 'error' });
}

/**
 * The question asked with the person's first question (lib/history-sync-instance.ts: askHistoryFirst). Either
 * answer sends the question; closing the dialog sends nothing and asks again next time.
 */
export function HistoryChoiceDialog() {
  const lang = useLang();
  const asking = useHistoryAsk();
  if (!asking) return null;
  const t = (text: Text) => tr(lang, text);
  const held = chatStore.list().length;
  return (
    <div
      className="modal-mask"
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-ask-title"
      onMouseDown={(e) => e.target === e.currentTarget && answerHistoryAsk(null)}
      onKeyDown={(e) => e.key === 'Escape' && answerHistoryAsk(null)}
    >
      {/* the dialog itself takes the focus, not a button: the Enter that sent the question, held a moment too long
          or pressed twice, must not answer for the person */}
      <div className="modal panel history-dialog" tabIndex={-1} ref={focusOnce}>
        <h2 id="history-ask-title">{t(T.askTitle)}</h2>
        <p className="modal-text">{t(T.ask)}</p>
        {held > 0 && (
          <p className="modal-text">
            {t(T.existing)} ({held}).
          </p>
        )}
        <p className="modal-text dim">{t(T.what)}</p>
        <p className="modal-text dim">{t(T.askChange)}</p>
        <div className="btn-row modal-actions">
          <button type="button" className="btn ghost" onClick={() => answerHistoryAsk('off')}>
            {t(T.no)}
          </button>
          <button type="button" className="btn primary" onClick={() => answerHistoryAsk('on')}>
            {t(T.yes)}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Under You → Settings, for a signed-in person on a site that keeps history. */
export function HistoryPanel() {
  const lang = useLang();
  const s = useHistorySync();
  const [busy, setBusy] = useState(false);
  if (!s.available) return null;
  const t = (text: Text) => tr(lang, text);
  const on = s.choice === 'on' && !s.otherAccount;
  const line = historyLine(s, lang);

  return (
    <div className="panel history-card" id="history-settings">
      <h2>{t(T.title)}</h2>
      <div className="consent-row">
        <div className="z-grow">
          <b>{t(T.switchLabel)}</b>
          <span>{t(s.needsChoice ? T.ask : on ? T.onHint : s.otherAccount ? T.other : T.offHint)}</span>
        </div>
        {!s.needsChoice && !s.otherAccount && (
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={t(T.switchLabel)}
            className="switch"
            onClick={() => {
              chooseHistory(on ? 'off' : 'on');
              if (on) toast(t(T.turnedOff));
            }}
          />
        )}
      </div>
      {s.unsaved && (
        <p className="z-note bad" role="alert">
          {t(T.unsaved)}
        </p>
      )}
      {s.needsChoice && (
        <div className="z-row">
          <button type="button" className="btn primary" onClick={() => chooseHistory('on')}>
            {t(T.yes)}
          </button>
          <button type="button" className="btn" onClick={() => chooseHistory('off')}>
            {t(T.no)}
          </button>
        </div>
      )}
      {s.otherAccount && (
        <>
          <div className="z-row">
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (window.confirm(t(T.adoptConfirm))) adoptHistory();
              }}
            >
              {t(T.adopt)}
            </button>
          </div>
        </>
      )}
      {on && (
        <>
          <p className={`z-note ${line.tone}`} role="status">
            {line.text}
            {s.usage && ` · ${lang === 'zh' ? `账户中 ${s.usage.items} 段对话,${size(s.usage.bytes)}` : `${s.usage.items} ${s.usage.items === 1 ? 'conversation' : 'conversations'} in your account, ${size(s.usage.bytes)}`}`}
            {s.heldBack > 0 && ` · ${s.heldBack} ${t(T.held)}`}
          </p>
          <div className="z-row">
            <button type="button" className="btn" disabled={s.syncing} onClick={() => syncSoon(0)}>
              {t(T.syncNow)}
            </button>
          </div>
        </>
      )}
      {(on || (s.choice === 'off' && !s.otherAccount)) && (
        <div className="z-row">
          <button
            type="button"
            className="btn danger"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void removeFromAccount(lang).finally(() => setBusy(false));
            }}
          >
            {t(T.remove)}
          </button>
        </div>
      )}
      <p className="z-note">{t(T.what)}</p>
    </div>
  );
}

/**
 * In the chat's conversation list: the question a device with earlier conversations asks once, the other-account
 * case, and otherwise one quiet line of status. Nothing when this copy keeps no history in accounts.
 */
export function HistoryPrompt({ onAccount }: { onAccount: () => void }) {
  const lang = useLang();
  const s = useHistorySync();
  if (!s.available) return null;
  const t = (text: Text) => tr(lang, text);
  if (s.needsChoice) {
    return (
      <div className="history-ask" role="group" aria-label={t(T.title)}>
        <p>{t(T.askShort)}</p>
        <div className="z-row">
          <button type="button" className="chip-btn accent" onClick={() => chooseHistory('on')}>
            {t(T.yes)}
          </button>
          <button type="button" className="chip-btn" onClick={() => chooseHistory('off')}>
            {t(T.no)}
          </button>
        </div>
        <button type="button" className="link-btn" onClick={onAccount}>
          {lang === 'zh' ? '了解保存的内容' : 'What is kept'}
        </button>
      </div>
    );
  }
  if (s.otherAccount) {
    return (
      <div className="history-ask" role="group" aria-label={t(T.title)}>
        <p>{t(T.other)}</p>
        <button type="button" className="link-btn" onClick={onAccount}>
          {lang === 'zh' ? '到「我」→「设置」处理' : 'Sort it out under You → Settings'}
        </button>
      </div>
    );
  }
  if (s.choice !== 'on') return null;
  const line = historyLine(s, lang);
  return (
    <button type="button" className={`history-line ${line.tone}`} onClick={onAccount} title={t(T.title)}>
      <i aria-hidden="true" />
      {line.text}
    </button>
  );
}
