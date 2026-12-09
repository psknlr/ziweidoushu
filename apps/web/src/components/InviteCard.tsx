/**
 * You → Invite friends: today's questions, this month's invitations, the person's own invitation
 * link to copy or share, and the rules in full (lib/zixi-quota.ts; the site decides: cloud/zixi/src/promo.ts).
 */
import { useEffect, useState } from 'react';
import { copyText } from '../lib/clipboard.js';
import { tr, useLang, type Text } from '../lib/i18n.js';
import { refreshQuota, useTaoAccount } from '../lib/taochronos.js';
import { toast } from '../lib/toast.js';
import { QUOTA_RULES, inviteHeldSaid, inviteLink, inviteTerms, quotaLine, quotaMonth, quotaRule, quotaSignedOut, useHeldInvite, useQuota } from '../lib/zixi-quota.js';

const T = {
  title: { en: 'Invite friends', zh: '邀请好友' },
  today: { en: 'Today', zh: '今天' },
  month: { en: 'This month', zh: '本月' },
  link: { en: 'Your invitation link', zh: '你的邀请链接' },
  copy: { en: 'Copy link', zh: '复制链接' },
  share: { en: 'Share', zh: '分享' },
  copied: { en: 'Invitation link copied. Send it to friends who have not joined ZiXi yet.', zh: '邀请链接已复制,发给还没有注册紫析的朋友吧。' },
  copyFailed: { en: 'Could not copy. Select the link and copy it yourself.', zh: '复制没有成功,请选中链接手动复制。' },
  loading: { en: 'Getting your invitation link…', zh: '正在获取你的邀请链接…' },
  failed: { en: 'Your invitation link could not be fetched just now.', zh: '暂时没能获取你的邀请链接。' },
  retry: { en: 'Try again', zh: '重试' },
  shareText: {
    en: `I use ZiXi, a personal life companion: charts, nutrition and planning. Join through my link and ask ${QUOTA_RULES.base} questions a day for free:`,
    zh: `我在用紫析:命盘、饮食与规划的个人生活智能体。用我的邀请链接注册,每天可免费提问 ${QUOTA_RULES.base} 次:`,
  },
} satisfies Record<string, Text>;

export function InviteCard() {
  const lang = useLang();
  const t = (text: Text) => tr(lang, text);
  const tao = useTaoAccount();
  const q = useQuota();
  const held = useHeldInvite();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const signedIn = tao.state === 'in';
  const code = q?.invite ?? null;

  const load = async () => {
    setBusy(true);
    setFailed(!(await refreshQuota()));
    setBusy(false);
  };
  useEffect(() => {
    if (signedIn && !code) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, code]);

  if (tao.state !== 'in' && tao.state !== 'out') return null;

  if (tao.state === 'out') {
    return (
      <section className="panel invite-card" id="invite">
        <h2>{t(T.title)}</h2>
        <p className="z-sub">{quotaSignedOut(lang)}</p>
        {held && <p className="z-note ok">{inviteHeldSaid(lang)}</p>}
        <p className="z-note">{inviteTerms(lang)}</p>
      </section>
    );
  }

  const link = code ? inviteLink(code) : '';
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const copy = async () => {
    const ok = await copyText(link);
    toast(t(ok ? T.copied : T.copyFailed), { tone: ok ? 'success' : 'error' });
  };
  const share = async () => {
    try {
      await navigator.share({ title: lang === 'zh' ? '紫析' : 'ZiXi 紫析', text: t(T.shareText), url: link });
    } catch {
      /* the person closed the share sheet */
    }
  };

  return (
    <section className="panel invite-card" id="invite">
      <h2>{t(T.title)}</h2>
      <p className="z-sub">{quotaRule(q ?? QUOTA_RULES, lang)}</p>
      {q && (
        <div className="invite-stats">
          <div>
            <span>{t(T.today)}</span>
            <b className={q.limit !== null && (q.left ?? 0) <= 0 ? 'low' : undefined}>{quotaLine(q, lang)}</b>
          </div>
          <div>
            <span>{t(T.month)}</span>
            <b>{quotaMonth(q, lang)}</b>
          </div>
        </div>
      )}
      {code ? (
        <div className="invite-link">
          <label>
            {t(T.link)}
            <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
          </label>
          <div className="z-row">
            <button type="button" className="btn" onClick={() => void copy()}>
              {t(T.copy)}
            </button>
            {canShare && (
              <button type="button" className="btn ghost" onClick={() => void share()}>
                {t(T.share)}
              </button>
            )}
          </div>
        </div>
      ) : failed && !busy ? (
        <p className="z-note bad">
          {t(T.failed)}
          <button type="button" className="link-btn" onClick={() => void load()}>
            {t(T.retry)}
          </button>
        </p>
      ) : (
        <p className="z-note">{t(T.loading)}</p>
      )}
      <p className="z-note">{inviteTerms(lang)}</p>
    </section>
  );
}
