/**
 * You → Invite friends: today's questions, this month's invitations, the person's own invitation
 * link to copy or share, and the rules in full (lib/zixi-quota.ts; the site decides: cloud/zixi/src/promo.ts).
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import logo from '../assets/logo.webp';
import { APP_MARK } from '../lib/app-shell.js';
import { copyText } from '../lib/clipboard.js';
import { tr, useLang, type Text } from '../lib/i18n.js';
import { refreshQuota, useTaoAccount } from '../lib/taochronos.js';
import { canShareFiles, cardWords, downloadBlob, qrCard, qrModules, qrPath, qrSide, saveWay } from '../lib/qr-card.js';
import type { DiscoverSection, View } from '../lib/nav.js';
import { useNewYear } from '../lib/newyear-status.js';
import { toast } from '../lib/toast.js';
import { T as NY, creditsLine } from './newyear/words.js';
import { QUOTA_RULES, inviteHeldSaid, inviteLink, inviteTerms, newYearTerms, quotaLine, quotaMonth, quotaRule, quotaSignedOut, useHeldInvite, useQuota } from '../lib/zixi-quota.js';

const T = {
  title: { en: 'Invite friends', zh: '邀请好友' },
  today: { en: 'Today', zh: '今天' },
  month: { en: 'This month', zh: '本月' },
  link: { en: 'Your invitation link', zh: '你的邀请链接' },
  copy: { en: 'Copy link', zh: '复制链接' },
  share: { en: 'Share link', zh: '分享链接' },
  copied: { en: 'Invitation link copied. Send it to friends who have not joined ZiXi yet.', zh: '邀请链接已复制,发给还没有注册紫析的朋友吧。' },
  copyFailed: { en: 'Could not copy. Select the link and copy it yourself.', zh: '复制没有成功,请选中链接手动复制。' },
  loading: { en: 'Getting your invitation link…', zh: '正在获取你的邀请链接…' },
  failed: { en: 'Your invitation link could not be fetched just now.', zh: '暂时没能获取你的邀请链接。' },
  retry: { en: 'Try again', zh: '重试' },
  shareText: {
    en: `I use ZiXi, a personal life companion: charts, nutrition and planning. Join through my link and ask ${QUOTA_RULES.base} questions a day for free:`,
    zh: `我在用紫析:命盘、饮食与规划的个人生活智能体。用我的邀请链接注册,每天可免费提问 ${QUOTA_RULES.base} 次:`,
  },
  shareNewYear: {
    en: 'I’ve just read my ZiXi outlook for 2027. You can get your own free report and pick what you want to focus on this year. If you join as a new user through my invite, I’ll get two in-depth readings and two extra questions a day for the rest of this month.',
    zh: '我刚读完自己的紫析 2027 年度报告。你也可以免费领取一份，选一个今年最想关注的方面。如果你作为新用户通过我的邀请注册，我会得到两次深度解读，本月每天还多两次提问。',
  },
  credits: { en: 'Reading credits', zh: '解读次数' },
  design: { en: 'Card', zh: '卡片' },
  designNew: { en: 'New Year', zh: '新年版' },
  designOld: { en: 'Everyday', zh: '日常版' },
  readings: { en: 'My readings', zh: '我的解读' },
  qrLabel: { en: 'QR code of your invitation link', zh: '你的邀请链接二维码' },
  qrHint: {
    en: 'A friend scans this code with their phone to open your invitation. Save or share it as a picture with ZiXi’s slogan.',
    zh: '朋友用手机扫这个二维码,即可打开你的邀请链接。可保存或分享为带紫析口号的图片。',
  },
  qrOpen: { en: 'See the picture', zh: '查看分享图' },
  saveImage: { en: 'Save image', zh: '保存图片' },
  shareImage: { en: 'Share image', zh: '分享图片' },
  saved: { en: 'Image saved.', zh: '图片已保存。' },
  making: { en: 'The picture is still being made. Try again in a moment.', zh: '图片还在生成,请稍候再试。' },
  qrFailed: { en: 'The QR code could not be made just now. Copy the link instead.', zh: '暂时没能生成二维码,请先复制链接发给朋友。' },
  previewTitle: { en: 'Your invitation picture', zh: '你的邀请图片' },
  previewAlt: { en: 'ZiXi invitation picture with the QR code of your link', zh: '紫析邀请图片,含你的邀请链接二维码' },
  previewHint: { en: 'Take a screenshot to keep this picture, then send it to friends.', zh: '截屏即可保存这张图片,再发给朋友。' },
  close: { en: 'Close', zh: '关闭' },
} satisfies Record<string, Text>;

export function InviteCard({ onNavigate }: { onNavigate: (target: { view: View; discover?: DiscoverSection }) => void }) {
  const lang = useLang();
  const t = (text: Text) => tr(lang, text);
  const tao = useTaoAccount();
  const q = useQuota();
  const held = useHeldInvite();
  const { balance } = useNewYear();
  const campaign = !!balance?.campaignOn && balance.perReferral > 0;
  const [everyday, setEveryday] = useState(false);
  const newYear = campaign && !everyday;
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const signedIn = tao.state === 'in';
  const code = q?.invite ?? null;
  const link = code ? inviteLink(code) : '';
  const base = q?.base ?? QUOTA_RULES.base;

  // the QR code of the link, and the picture made from it ahead of the click (a phone shares a file only within the
  // click that asked for it, and drawing takes a moment)
  const [modules, setModules] = useState<boolean[][] | null>(null);
  const [qrBroken, setQrBroken] = useState(false);
  const [card, setCard] = useState<File | null>(null);
  const [preview, setPreview] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    setModules(null);
    setQrBroken(false);
    if (!link) return;
    let live = true;
    qrModules(link).then(
      (m) => live && setModules(m),
      () => live && setQrBroken(true),
    );
    return () => {
      live = false;
    };
  }, [link]);
  useEffect(() => {
    setCard(null);
    if (!modules || !code) return;
    let live = true;
    qrCard(modules, cardWords(lang, base, link, newYear), logo).then(
      (blob) => live && setCard(new File([blob], `zixi-invite-${code}.png`, { type: 'image/png' })),
      () => live && setQrBroken(true),
    );
    return () => {
      live = false;
    };
  }, [modules, lang, base, link, code, newYear]);
  useEffect(() => {
    if (!preview || !card) return void setPreviewUrl(null);
    const url = URL.createObjectURL(card);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [preview, card]);
  useEffect(() => {
    if (previewUrl) closeRef.current?.focus();
  }, [previewUrl]);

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

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const shareFiles = typeof navigator !== 'undefined' && canShareFiles();
  const inApp = typeof navigator !== 'undefined' && navigator.userAgent.includes(APP_MARK);
  const phone = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|HarmonyOS/i.test(navigator.userAgent);
  const copy = async () => {
    const ok = await copyText(link);
    toast(t(ok ? T.copied : T.copyFailed), { tone: ok ? 'success' : 'error' });
  };
  const share = async () => {
    try {
      await navigator.share({ title: lang === 'zh' ? '紫析' : 'ZiXi 紫析', text: t(campaign ? T.shareNewYear : T.shareText), url: link });
    } catch {
      /* the person closed the share sheet */
    }
  };
  const saveImage = async () => {
    if (!card) return void toast(t(T.making));
    const way = saveWay({ inApp, phone, shareFiles });
    if (way === 'preview') return void setPreview(true);
    if (way === 'download') {
      downloadBlob(card, card.name);
      return void toast(t(T.saved), { tone: 'success' });
    }
    try {
      await navigator.share({ files: [card], title: card.name });
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setPreview(true);
    }
  };
  const shareImage = async () => {
    if (!card) return void toast(t(T.making));
    try {
      await navigator.share({ files: [card], title: lang === 'zh' ? '紫析' : 'ZiXi 紫析', text: `${t(campaign ? T.shareNewYear : T.shareText)} ${link}` });
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setPreview(true);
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
          {balance && (campaign || balance.earned > 0) && (
            <div>
              <span>{t(T.credits)}</span>
              <b>{balance.unlimited ? `${t(NY.svip)} · ${creditsLine(balance.available, lang)}` : creditsLine(balance.available, lang)}</b>
            </div>
          )}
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
          {campaign && (
            <div className="z-row">
              <div className="seg small" role="group" aria-label={t(T.design)}>
                <button type="button" className={newYear ? 'seg-btn active' : 'seg-btn'} aria-pressed={newYear} onClick={() => setEveryday(false)}>{t(T.designNew)}</button>
                <button type="button" className={newYear ? 'seg-btn' : 'seg-btn active'} aria-pressed={!newYear} onClick={() => setEveryday(true)}>{t(T.designOld)}</button>
              </div>
              {q && q.referrals === 0 && <span className="z-note">{t(NY.waitFriend)}</span>}
            </div>
          )}
          {qrBroken ? (
            <p className="z-note">{t(T.qrFailed)}</p>
          ) : (
            <div className="invite-qr">
              <button type="button" className="invite-qr-code" onClick={() => card && setPreview(true)} disabled={!card} title={t(T.qrOpen)}>
                {modules ? (
                  <svg viewBox={`0 0 ${qrSide(modules)} ${qrSide(modules)}`} role="img" aria-label={t(T.qrLabel)} shapeRendering="crispEdges">
                    <rect width={qrSide(modules)} height={qrSide(modules)} fill="#fff" />
                    <path d={qrPath(modules)} fill="#000" />
                  </svg>
                ) : (
                  <span className="invite-qr-wait" aria-hidden="true" />
                )}
              </button>
              <div className="invite-qr-side">
                <p className="z-note">{t(T.qrHint)}</p>
                <div className="z-row">
                  <button type="button" className="btn" onClick={() => void saveImage()} disabled={!card}>
                    {t(T.saveImage)}
                  </button>
                  {shareFiles && (
                    <button type="button" className="btn ghost" onClick={() => void shareImage()} disabled={!card}>
                      {t(T.shareImage)}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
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
      {campaign && <p className="z-note">{newYearTerms(balance.perReferral, lang)}</p>}
      {balance && (balance.hasReport || balance.earned > 0) && (
        <div className="z-row">
          <button type="button" className="chip-btn accent" onClick={() => onNavigate({ view: 'discover', discover: 'newyear' })}>{t(T.readings)}</button>
          <button type="button" className="chip-btn" disabled={busy} onClick={() => void load()}>{t(NY.refresh)}</button>
        </div>
      )}
      {previewUrl &&
        createPortal(
          <div
            className="modal-mask"
            role="dialog"
            aria-modal="true"
            aria-labelledby="invite-preview-title"
            onMouseDown={(e) => e.target === e.currentTarget && setPreview(false)}
            onKeyDown={(e) => e.key === 'Escape' && setPreview(false)}
          >
            <div className="modal panel invite-preview">
              <h2 id="invite-preview-title">{t(T.previewTitle)}</h2>
              <img src={previewUrl} alt={t(T.previewAlt)} />
              <p className="modal-text dim">{t(T.previewHint)}</p>
              <div className="btn-row modal-actions">
                {!inApp && (
                  <button type="button" className="btn" onClick={() => card && downloadBlob(card, card.name)}>
                    {t(T.saveImage)}
                  </button>
                )}
                <button type="button" className="btn ghost" ref={closeRef} onClick={() => setPreview(false)}>
                  {t(T.close)}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}
