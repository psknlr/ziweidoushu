import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReportLang } from '@ziwei/core';
import { appKind } from '../../lib/app-enter.js';
import { isNativeApp } from '../../lib/sw-lifecycle.js';
import { getTaoAccount, useTaoAccount } from '../../lib/taochronos.js';
import { shelf } from '../../lib/newyear.js';
import { useNewYear } from '../../lib/newyear-status.js';
import { READING_PRICES, readingStatus, purchaseReading, intentKey, readingIntent, reserveReading, updateIntent, type ReadingIntent, type ReadingStatus } from '../../lib/newyear-pay.js';
import type { Checkout } from '../../lib/count-pack.js';
import './reading-prices.css';

export { READING_PRICES };
type Props = { lang: ReportLang; shop?: boolean };
const web = () => appKind() === 'web' && !isNativeApp();
const current = (user: string) => getTaoAccount().state === 'in' && getTaoAccount().me?.user === user;

export function ReadingPrices({ lang, shop }: Props) {
  const { state, me } = useTaoAccount();
  const { balance } = useNewYear();
  if (!web()) return null;
  if (state === 'in' && balance?.unlimited) return <Prices lang={lang} vip />;
  if (shop && state === 'in' && me?.user && balance?.hasReport) return <WalletEntry key={me.user} user={me.user} lang={lang} />;
  return <Prices lang={lang} />;
}

// A visit to the account page alone does not send a buyer ID to the provider.
const remembered = (user: string) => {
  try { return sessionStorage.getItem('ny-wallet') === user || !!readingIntent(user); }
  catch { return false; }
};
type WalletProps = { user: string; lang: ReportLang; redeem?: { disabled: boolean; onUse: () => void } };
function WalletEntry({ user, lang, redeem }: WalletProps) {
  const [opened, setOpened] = useState(() => remembered(user));
  const reports = shelf.use().reports;
  const { balance } = useNewYear();
  const ready = reports.some(r => r.user === user && r.chart && r.id === balance?.report);
  const zh = lang === 'zh';
  if (opened && ready) return <Wallet user={user} lang={lang} redeem={redeem} />;
  const prompt = ready ? <>
    <p>{zh ? '查询时会向支付宝发送商品编号和你的站内用户 ID，不含生日或解读内容。'
      : 'Alipay receives the product IDs and your account ID. Your birth details and readings stay private.'}</p>
    <button type="button" className="chip-btn" onClick={() => {
      if (!current(user)) return;
      try { sessionStorage.setItem('ny-wallet', user); } catch { /* optional */ }
      setOpened(true);
    }}>{zh ? '查看支付宝次数包与余额' : 'View Alipay packs and balance'}</button>
  </> : <p>{zh ? '请先在本机打开年报并确认对应档案，再购买解读。' : 'Open your report and select the matching profile on this device before purchasing.'}</p>;
  return redeem ? <div className="ny-fine">{prompt}</div> : <Prices lang={lang} eligible>{prompt}</Prices>;
}

function Prices({ lang, status, busy, buy, children, vip, closed, eligible }: Props & {
  vip?: boolean; closed?: boolean; eligible?: boolean;
  status?: ReadingStatus | null; busy?: boolean; buy?: (n: number) => void; children?: React.ReactNode;
}) {
  const zh = lang === 'zh';
  const title = zh ? '2027 新年运势 · 深度解读' : '2027 New Year · In-depth readings';
  return (
    <section className="ny-prices" aria-label={title} aria-busy={busy}>
      <div className="ny-prices-head">
        <h3>{title}</h3>
        {!eligible && !status?.sale && <span>{vip ? (zh ? 'SVIP 不限次数，无需购买' : 'Unlimited with SVIP. No purchase needed.')
          : closed || status ? (zh ? '暂不可购买' : 'Purchases temporarily unavailable')
          : (zh ? '领取免费年报后可查看可购档位' : 'Get your free annual report to see available packs.')}</span>}
      </div>
      <p>{zh ? '每个账号可免费领取一份年度报告。每次深度解读聚焦一个主题、一个月份或报告中的一段话。重读不扣次数。'
        : 'Each account gets one free annual report. Each in-depth reading explores one theme, month or passage. Rereading is free.'}</p>
      <dl aria-label={zh ? '解读次数与总价' : 'Number of readings and total price'}>
        {READING_PRICES.map(({ readings, price }) => (
          <div key={readings}>
            <dt>{zh ? `${readings} 次` : readings === 1 ? '1 reading' : `${readings} readings`}</dt>
            <dd>¥{price}</dd>
            {buy && status?.sale && status.options.some(o => o.amount === readings) &&
              <dd><button type="button" className="chip-btn" disabled={busy} onClick={() => buy(readings)}
                aria-label={zh ? `购买 ${readings} 次，¥${price}` : `Buy × ${readings}, ¥${price}`}>{zh ? '购买' : 'Buy'}</button></dd>}
          </div>
        ))}
      </dl>
      {children}
    </section>
  );
}

function Wallet({ user, lang, redeem }: WalletProps) {
  const zh = lang === 'zh';
  const [status, setStatus] = useState<ReadingStatus | null>(null);
  const [held, setHeld] = useState<ReadingIntent | null>(null);
  const [returning, setReturning] = useState(() => typeof location !== 'undefined' && new URLSearchParams(location.search).get('ny_pay') === 'return');
  const [link, setLink] = useState<Checkout | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const active = useRef<AbortController | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const anchor = useRef<HTMLDivElement>(null);

  // The return URL is only a reason to recheck. Never create, retry or fulfill an order from a URL.
  const run = useCallback(async (order?: { amount: number; retry?: string } | 'close') => {
    if (active.current || !current(user)) return;
    const ctl = new AbortController();
    active.current = ctl;
    const valid = () => !ctl.signal.aborted && current(user);
    setBusy(true);
    try {
      const fresh = await readingStatus(user, ctl.signal);
      if (!valid()) return;
      setStatus(fresh);
      if (!fresh) { setLink(null); return; }
      const prior = readingIntent(user);
      setHeld(prior);
      if (!fresh.sale) setLink(null);
      if (order === 'close' || (prior && fresh.total >= prior.initialTotal + prior.amount)) {
        if (prior) await updateIntent(user, prior.requestId);
        if (valid()) { setHeld(readingIntent(user)); setLink(null); setReturning(false); setError(false); }
        return;
      }
      if (!order) return;
      const intent = await reserveReading(user, fresh, order.amount, order.retry);
      if (!valid()) return;
      setHeld(intent);
      const next = await purchaseReading(user, ctl.signal, intent);
      if (!valid() || !await updateIntent(user, intent.requestId, next.expiresAt) || !valid()) return;
      setHeld({ ...intent, expiresAt: next.expiresAt });
      setError(false);
      setLink(next);
    } catch {
      if (!valid()) return;
      setLink(null);
      setError(true);
      try { setHeld(readingIntent(user)); } catch { setStatus(null); }
    } finally {
      if (active.current === ctl) { active.current = null; setBusy(false); }
    }
  }, [user]);

  useEffect(() => {
    const refresh = () => {
      if (document.hidden) setLink(null);
      else void run();
    };
    const sync = (event: StorageEvent) => {
      if (event.key === intentKey(user) || event.key === null) { setLink(null); void run(); }
    };
    void run();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('storage', sync);
    return () => {
      active.current?.abort(); active.current = null;
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('storage', sync);
    };
  }, [run, user]);

  useEffect(() => {
    if (!returning || !anchor.current) return;
    const url = new URL(location.href);
    if (url.searchParams.get('ny_pay') !== 'return') return;
    url.searchParams.delete('ny_pay');
    history.replaceState(history.state, '', url);
    anchor.current.scrollIntoView?.({ block: 'center' });
  }, [returning, status]);

  const checking = !!held || returning;
  useEffect(() => {
    if (!checking) return;
    const timers = [2500, 6000, 12000, 23000, 45000].map(delay => window.setTimeout(() => { if (!document.hidden) void run(); }, delay));
    return () => timers.forEach(t => clearTimeout(t));
  }, [checking, run, link]);

  useEffect(() => {
    if (!link || !dialog.current) return;
    const dlg = dialog.current;
    dlg.showModal();
    const timer = setTimeout(() => { setLink(null); void run(); }, Math.max(0, link.expiresAt - Date.now()));
    return () => { clearTimeout(timer); dlg.close(); };
  }, [link, run]);

  if (!status) return <Prices lang={lang} closed>
    <button type="button" className="chip-btn" disabled={busy} onClick={() => void run()}>
      {busy ? (zh ? '查询中…' : 'Checking…') : (zh ? '重新查询' : 'Check again')}
    </button>
  </Prices>;
  if (redeem && status.remaining > 0 && !checking && !link) {
    return <button type="button" className="ny-gold" disabled={busy || redeem.disabled} onClick={() => {
      if (!current(user)) return;
      if (window.confirm(zh ? '确认使用 1 次已购解读？交付后服务器保留结果 24 小时。' : 'Use 1 paid reading? The result is kept on the server for 24 hours after delivery.')) redeem.onUse();
    }}>{zh ? `使用 1 次已购解读（剩余 ${status.remaining} 次）` : `Use 1 paid reading (${status.remaining} left)`}</button>;
  }
  const buy = (amount: number, retry?: string) => {
    const price = READING_PRICES.find(p => p.readings === amount)?.price;
    if (!price || !status.sale || !current(user)) return;
    if (window.confirm(zh ? `新年运势深度解读 × ${amount}，合计 ¥${price}。次数归当前登录账号。解读依赖本机年报，请先备份。删除年报后无法继续使用剩余次数。确认前往支付宝结账？`
      : `New Year readings × ${amount} for ¥${price}, credited to this account. Back up the report on this device first. If you delete it, you can no longer use your remaining readings. Continue to Alipay checkout?`)) void run({ amount, retry });
  };
  const retry = held && (!held.expiresAt || held.expiresAt > Date.now()) && held.initialTotal === status.total && status.sale;
  return (
    <Prices lang={lang} status={status} busy={busy} buy={!checking && typeof navigator.locks?.request === 'function' && typeof crypto.randomUUID === 'function' ? buy : undefined}>
      <div ref={anchor} className="ny-wallet">
        <strong aria-live="polite">{zh ? `已购解读剩余 ${status.remaining} 次` : `Paid readings left · ${status.remaining}`}</strong>
        <button type="button" className="chip-btn" disabled={busy} onClick={() => void run()}>{zh ? '刷新余额' : 'Check balance'}</button>
      </div>
      <p>{zh ? '优先使用赠送次数。已购次数仅在你单独确认解读后使用。交付后服务器保留结果 24 小时，请及时保存。'
        : 'Gift credits are used first. Each paid reading needs your confirmation. Save your result within 24 hours of delivery.'}</p>
      {error && <p role="alert">{zh ? '未取得付款入口，请先核对余额。' : 'Checkout unavailable. Check your balance first.'}</p>}
      {checking && <>
        <p role="status">{zh ? '如已付款，请等待余额更新，勿重复支付。' : 'If you already paid, wait for the balance to update. Do not pay again.'}</p>
        <div className="ny-wallet">
          {retry && held && !returning && !link && <button type="button" className="chip-btn" disabled={busy} onClick={() => buy(held.amount, held.requestId)}>{zh ? '取回原付款入口' : 'Recover checkout'}</button>}
          <button type="button" className="chip-btn" disabled={busy} onClick={() => void run('close')}>{zh ? '已核对余额，结束本次结账' : 'I checked my balance. Close checkout'}</button>
        </div>
      </>}
      {link && held && status.sale && <dialog className="ny-checkout" ref={dialog} aria-label={zh ? '支付宝结账' : 'Alipay checkout'} onCancel={() => setLink(null)}>
        <h3>{zh ? '新年运势深度解读' : 'New Year readings'} × {held.amount} · ¥{READING_PRICES.find(p => p.readings === held.amount)?.price}</h3>
        <img src={link.qrCode} referrerPolicy="no-referrer" alt={zh ? '支付宝扫码支付' : 'Scan with Alipay'} />
        <p>{zh ? '请用支付宝扫码，或点击下方按钮。付款前请核对金额和档位。' : 'Scan or open Alipay. Check the price and number of readings before paying.'}</p>
        <a className="btn" href={link.purchaseUrl} rel="noreferrer noopener" onClick={e => {
          if (!current(user) || link.expiresAt <= Date.now()) { e.preventDefault(); setLink(null); }
        }}>{zh ? '打开支付宝' : 'Open Alipay'}</a>
        <button type="button" className="chip-btn" onClick={() => { setLink(null); void run(); }}>{zh ? '关闭并核对余额' : 'Close and check balance'}</button>
      </dialog>}
    </Prices>
  );
}

// No form submission, return URL, draft, or automatic retry may opt in to this action.
export function PaidReading({ lang, user, disabled, onUse }: { lang: ReportLang; user: string; disabled: boolean; onUse: () => void }) {
  if (!web() || !current(user)) return null;
  return <WalletEntry key={user} user={user} lang={lang} redeem={{ disabled, onUse }} />;
}
