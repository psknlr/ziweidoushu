/**
 * The line under the message box that says, every time, how many questions are left today and how to have more
 * (lib/zixi-quota.ts). When today's are used up it says so plainly, with when they start again and the way to
 * invite friends. Signed out, it says what signing in gives; with a friend's invitation held, that it is waiting.
 */
import { useDirect } from '../lib/direct-model.js';
import { useLang } from '../lib/i18n.js';
import { useTaoAccount } from '../lib/taochronos.js';
import { QUOTA_RULES, inviteHeldSaid, quotaHint, quotaLine, quotaRule, quotaSignedOut, quotaSpentShort, useHeldInvite, useQuota } from '../lib/zixi-quota.js';

interface Props {
  /** open You → Invite friends */
  onInvite: () => void;
  /** open You → Account */
  onSignIn: () => void;
}

export function QuotaNote({ onInvite, onSignIn }: Props) {
  const lang = useLang();
  const tao = useTaoAccount();
  const q = useQuota();
  const held = useHeldInvite();
  // in the app, everyday questions are asked from the phone and not counted (lib/direct-model.ts)
  const phone = useDirect() !== null;
  const zh = lang === 'zh';
  const free = zh ? '日常问题由手机直连作答,不计次数。' : 'Everyday questions are answered from the phone and not counted.';
  const invite = (
    <button type="button" className="link-btn" onClick={onInvite}>
      {zh ? '邀请好友' : 'Invite friends'}
    </button>
  );

  if (tao.state === 'out') {
    return (
      <p className={held ? 'quota-line held' : 'quota-line'}>
        <span>{held ? inviteHeldSaid(lang) : quotaSignedOut(lang)}</span>
        <button type="button" className="link-btn" onClick={onSignIn}>
          {zh ? '登录' : 'Sign in'}
        </button>
      </p>
    );
  }
  if (tao.state !== 'in') return null;
  // before the site has said: the rule, so that it is never a surprise
  if (!q) return <p className="quota-line">{quotaRule(QUOTA_RULES, lang)}</p>;
  if (q.limit === null) return null;
  if ((q.left ?? 0) <= 0) {
    return (
      <div className="quota-spent" role="status">
        <p>
          {quotaSpentShort(q, lang)}
          {phone ? ` ${free}` : ''}
        </p>
        <button type="button" className="btn small" onClick={onInvite}>
          {zh ? '邀请好友' : 'Invite friends'}
        </button>
      </div>
    );
  }
  return (
    <p className="quota-line" title={phone ? `${quotaRule(q, lang)} ${free}` : quotaRule(q, lang)}>
      <b className={(q.left ?? 0) <= 1 ? 'low' : undefined}>{quotaLine(q, lang)}</b>
      <span aria-hidden="true">·</span>
      <span>{quotaHint(q, lang)}</span>
      {invite}
    </p>
  );
}
