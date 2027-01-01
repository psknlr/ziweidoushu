/**
 * Keeps the person's questions a day current while the app is open: when someone signs in, an invitation this
 * browser holds is told to the site (and what became of it is said), and their day is read; it is read again when
 * the page comes back into view after a while, and when the day starts again (midnight, Beijing time).
 */
import { getLang } from './i18n.js';
import { claimInvite, getTaoAccount, onTaoAccount, refreshQuota } from './taochronos.js';
import { toast } from './toast.js';
import { claimSaid, getQuota } from './zixi-quota.js';
import { creditsCame } from '../components/newyear/words.js';
import { getNewYear } from './newyear-status.js';
import { kick, newCredits } from './newyear.js';

/** the page reads the day again when it comes back into view at least this long after it last did */
const STALE_MS = 5 * 60_000;

export function watchQuota(): () => void {
  let user: string | null = null;
  let readAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const read = async () => {
    readAt = Date.now();
    await refreshQuota();
    const credits = getNewYear().balance;
    if (user && credits) {
      const came = newCredits(user, credits.earned);
      const people = came / Math.max(credits.perReferral, 1);
      if (came) toast(creditsCame(came, people * (getQuota()?.perReferral ?? 0), getLang()), { tone: 'success', duration: 9000 });
      if (credits.pending.length) kick(0);
    }
    schedule();
  };

  // when today's questions start again, the page says so without waiting for the next question
  const schedule = () => {
    clearTimeout(timer);
    const at = getQuota()?.resetsAt;
    if (!user || !at) return;
    const wait = Math.min(Math.max(at - Date.now(), 0) + 5_000, 86_400_000);
    timer = setTimeout(() => void read(), wait);
  };

  const signedIn = () => {
    const a = getTaoAccount();
    const now = a.state === 'in' ? (a.me?.user ?? null) : null;
    if (now === user) return;
    user = now;
    clearTimeout(timer);
    if (!user) return;
    void (async () => {
      const said = await claimInvite();
      const text = said ? claimSaid(said, getLang()) : null;
      if (text) toast(text, { tone: said === 'ok' ? 'success' : 'info', duration: 8000 });
      await read();
    })();
  };

  const seen = () => {
    if (document.visibilityState === 'visible' && user && Date.now() - readAt > STALE_MS) void read();
  };

  signedIn();
  const stop = onTaoAccount(signedIn);
  document.addEventListener('visibilitychange', seen);
  return () => {
    stop();
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', seen);
  };
}
