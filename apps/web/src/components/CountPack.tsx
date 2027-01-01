import { useCallback, useEffect, useRef, useState } from 'react';
import { appKind } from '../lib/app-enter.js';
import { isNativeApp } from '../lib/sw-lifecycle.js';
import { probeTao, useTaoAccount } from '../lib/taochronos.js';
import { useLang } from '../lib/i18n.js';
import { PACK_TIERS, packClient, PackError, pendingPack, type Balance, type Checkout, type Inspection, type Intent, type PackCatalog } from '../lib/count-pack.js';
import './count-pack.css';

export function CountPack() {
  const { state, me } = useTaoAccount();
  if (state !== 'in' || !me?.user || appKind() !== 'web' || isNativeApp()) return null;
  // Switching account unmounts the old purchase link and aborts its requests.
  return <Wallet key={me.user} user={me.user} />;
}

type Action = 'load' | 'refresh' | 'close' | 'purchase';
type Notice = 'updated' | 'retry' | 'unavailable' | 'balance' | 'catalog' | null;

function Wallet({ user }: { user: string }) {
  const zh = useLang() === 'zh';
  const [catalog, setCatalog] = useState<PackCatalog | null>(null);
  const [quota, setQuota] = useState<Balance | null>(null);
  const [intent, setIntent] = useState(() => pendingPack(user));
  const [link, setLink] = useState<Checkout | null>(null);
  const [qrError, setQrError] = useState(false);
  const [inspectionError, setInspectionError] = useState('');
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState<false | 'off' | 'session'>(false);
  const [returning, setReturning] = useState(() => new URLSearchParams(location.search).get('zixi_pay') === 'return');
  const active = useRef<AbortController | null>(null);
  const pending = useRef(intent);
  const section = useRef<HTMLElement>(null);

  const run = useCallback(async (action: Action, purchase?: Intent) => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    const api = packClient(user, signal);
    const remember = (p: Intent | null) => {
      pending.current = p;
      setIntent(p);
      pendingPack(user, p);
    };
    setBusy(true);
    setInspectionError('');
    let stage: Notice = 'catalog';
    try {
      if (purchase) {
        remember(purchase);
        setNotice(null);
        stage = 'retry';
        const result = await api.purchase(purchase);
        if (signal.aborted) return;
        remember({ ...purchase, expiresAt: result.expiresAt });
        setQrError(false);
        setLink(result);
        return;
      }
      if (action === 'load' || action === 'close') {
        const data = await api.catalog();
        if (signal.aborted) return;
        setCatalog(data);
      }
      stage = 'balance';
      const balance = await api.quota();
      if (signal.aborted) return;
      setQuota(balance);
      const p = pending.current;
      // An increase is evidence of a changed balance only. Client state never fulfils an order.
      const increased = p && balance.total >= p.initialTotal + p.amount;
      if (increased || action === 'close') {
        remember(null);
        setLink(null);
        setReturning(false);
        setNotice(increased ? 'updated' : null);
      } else {
        setNotice(old => old === 'balance' || old === 'catalog' ? null : old);
      }
    } catch (error) {
      if (signal.aborted) return;
      const code = error instanceof PackError ? error.message : '';
      if (code.startsWith('inspect:')) setInspectionError(code.slice(8));
      if (code === 'off' || code === 'session') {
        setHidden(code);
        setLink(null);
        if (code === 'session') void probeTao();
        return;
      }
      if (stage === 'balance') setQuota(null);
      if (stage === 'catalog') setCatalog(null);
      setNotice(code === 'unavailable' ? 'unavailable' : stage);
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }, [user]);

  useEffect(() => {
    void run('load');
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [run]);

  useEffect(() => {
    if (!returning || !catalog || !section.current) return;
    const url = new URL(location.href);
    if (url.searchParams.get('zixi_pay') !== 'return') return;
    url.searchParams.delete('zixi_pay');
    history.replaceState(history.state, '', url);
    section.current.scrollIntoView?.({ block: 'center' });
  }, [returning, catalog]);

  const checking = !!intent || returning;
  useEffect(() => {
    if (!checking || hidden || !catalog) return;
    const check = () => { if (!document.hidden) void run('refresh'); };
    const timers = [2500, 6000, 12_000, 23_000, 45_000].map(ms => window.setTimeout(check, ms));
    document.addEventListener('visibilitychange', check);
    return () => {
      timers.forEach(id => clearTimeout(id));
      document.removeEventListener('visibilitychange', check);
    };
  }, [checking, hidden, catalog, run, link]);

  useEffect(() => {
    if (!intent?.expiresAt || hidden) return;
    const expire = () => {
      setLink(null);
      setNotice('unavailable');
      void run('refresh');
    };
    const timer = window.setTimeout(expire, Math.max(0, intent.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [intent, hidden, run]);

  const title = zh ? '道乃久提问包' : 'TaoChronos question packs';
  const about = zh
    ? '提问包用于道乃久（chat.impf.ai）的 Tao-R1 模型，在每天的免费提问用完之后使用。它不是紫析会员：不增加紫析的提问次数、新年解读次数，也不包含 SVIP。'
    : 'These questions are for the Tao-R1 model on TaoChronos (chat.impf.ai), used once your free questions there run out. They are not a ZiXi membership: they add no ZiXi questions or New Year readings, and SVIP is not included.';
  if (hidden === 'session') return null;
  if (hidden) {
    return (
      <section className="panel count-pack" id="count-pack">
        <h2>{title}</h2>
        <p className="z-sub pack-info">{about}</p>
        <ul className="pack-tiers">
          {PACK_TIERS.map(o => <li key={o.amount}><span>{zh ? `${o.amount} 次提问` : `${o.amount} questions`}</span><strong>¥{o.price}</strong></li>)}
        </ul>
        <p className="z-note">{zh ? '尚未开售。开售后可在这里用支付宝购买。' : 'Not on sale yet. When they are, you can buy them here with Alipay.'}</p>
      </section>
    );
  }
  if (!catalog && notice !== 'catalog') return null;
  const sale = catalog?.sale && catalog.options.length > 0;
  const chosen = catalog?.options.find(o => o.skuId === intent?.skuId);
  const visible = !returning && link && link.expiresAt > Date.now() && sale;
  const text = {
    balance: zh ? '暂时查不到余额，请稍后刷新。' : 'Balance unavailable. Check again shortly.',
    catalog: zh ? '暂时查不到商品，请稍后重试。' : 'Could not load the packs. Try again shortly.',
    retry: zh ? '暂时未取得付款入口，可重试原请求。' : 'The payment link is not ready. Retry the same request.',
    updated: zh ? '次数已更新，请核对余额。' : 'Your balance has changed. Check the questions available.',
    unavailable: zh ? '此付款入口已失效，请先核对余额。' : 'This checkout is unavailable. Check your balance first.',
  };
  return (
    <section className="panel count-pack" id="count-pack" ref={section} aria-busy={busy}>
      <h2>{title}</h2>
      <p className="z-sub pack-info">{about}</p>
      {catalog?.inspection && <p className="z-note">{zh ? '只读核对' : 'Read-only inspection'} · {catalog.inspection}</p>}
      <div className="z-row">
        <div className="z-grow" aria-live="polite">
          <span>{catalog?.productName}</span>
          <div className="pack-balance">
            <b>{quota?.remaining ?? '—'}</b>{zh ? '次提问可用' : 'questions available'}
          </div>
          {quota && <small className="z-note">{zh ? '截至北京时间 ' : 'As of (UTC+8) '}{quota.asOf}</small>}
        </div>
        <button type="button" className="chip-btn" disabled={busy} onClick={() => void run(catalog ? 'refresh' : 'load')}>
          {busy ? (zh ? '请稍候…' : 'Please wait…') : (zh ? '刷新余额' : 'Check balance')}
        </button>
      </div>
      <div role="status">
        {notice && <p className={notice === 'updated' ? 'z-note ok' : 'z-note bad'}>{text[notice]}</p>}
        {inspectionError && <p className="z-note">{zh ? '只读核对' : 'Read-only inspection'} · {inspectionError}</p>}
        {checking && <p className="z-note">{zh ? '若已付款，请等待次数到账，勿重复付款。' : 'If you have paid, allow time for your balance to update. Do not pay again.'}</p>}
      </div>
      {catalog && !sale && <p className="z-note">{zh ? '暂不开放购买。' : 'Purchases are currently closed.'}</p>}
      {catalog && !sale && catalog.options.length > 0 && (
        <ul className="z-list">
          {catalog.options.map(o => <li key={o.skuId}>{o.amount}{zh ? ' 次提问' : ' questions'} · ¥{o.price}</li>)}
        </ul>
      )}
      {!checking && sale && quota && catalog && (
        <>
          <div className="pack-options">
            {catalog.options.map(o => (
              <button type="button" key={o.skuId} disabled={busy} onClick={() => void run('purchase', {
                requestId: crypto.randomUUID(), skuId: o.skuId, initialTotal: quota.total, amount: o.amount,
              })}>
                <span>{zh ? o.amount + ' 次提问' : o.amount + ' questions'}</span><strong>¥{o.price}</strong><small>{o.name}</small>
              </button>
            ))}
          </div>
          <p className="z-note">{zh ? '选择档位后在支付宝确认付款，次数计入当前登录账号。' : 'Choose a pack and confirm in Alipay. The questions go to the signed-in account.'}</p>
        </>
      )}
      {visible && link && (
        <div className="pack-checkout">
          {!qrError && <img src={link.qrCode} alt={zh ? '支付宝购买二维码' : 'Scan with Alipay'} referrerPolicy="no-referrer" onError={() => setQrError(true)} />}
          <div>
            {chosen && <strong>{chosen.name} · ¥{chosen.price}</strong>}
            <p>{qrError ? (zh ? '二维码加载失败，请用手机打开支付宝。' : 'QR unavailable. Open Alipay on your phone.')
              : (zh ? '扫码或打开支付宝，请在确认付款前核对档位与金额。' : 'Scan or open Alipay and check the pack and price before paying.')}</p>
            <a className="btn" href={link.purchaseUrl} rel="noreferrer noopener">{zh ? '打开支付宝' : 'Open Alipay'}</a>
            <p className="z-note">{zh ? '有效至 ' : 'Valid until '}{new Date(link.expiresAt).toLocaleTimeString(zh ? 'zh-CN' : 'en')}</p>
          </div>
        </div>
      )}
      {checking && (
        <div className="z-row pack-actions">
          {intent && !returning && !link && sale && quota && notice !== 'unavailable' && (!intent.expiresAt || intent.expiresAt > Date.now()) && (
            <button type="button" className="chip-btn" disabled={busy} onClick={() => void run('purchase', intent)}>
              {zh ? '重新获取原付款入口' : 'Recover original checkout'}
            </button>
          )}
          <button type="button" className="chip-btn" disabled={busy || !quota} onClick={() => void run('close')}>
            {zh ? '已核对余额，关闭付款页' : 'I checked the balance. Close checkout'}
          </button>
        </div>
      )}
      {catalog?.inspectOthers && <ProductCheck user={user} zh={zh} />}
    </section>
  );
}

// Shown only to the designated web tester. Results never become wallet options.
function ProductCheck({ user, zh }: { user: string; zh: boolean }) {
  const [rows, setRows] = useState<Inspection[] | null>(null);
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => { active.current?.abort(); }, []);
  const inspect = async () => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setRows(null);
    setBusy(true);
    try {
      const result = await packClient(user, controller.signal).inspectProducts();
      if (!controller.signal.aborted) setRows(result);
    } catch {
      if (!controller.signal.aborted) setRows([]);
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  return (
    <aside className="pack-actions">
      <button type="button" className="chip-btn" disabled={busy} onClick={() => void inspect()}>
        {busy ? (zh ? '核对中…' : 'Checking…') : (zh ? '只读核对其他商品' : 'Inspect other products')}
      </button>
      <div role="status">
        {rows && !rows.length && <p className="z-note">{zh ? '未配置或暂时无法核对。' : 'Not configured or unavailable.'}</p>}
        {rows?.map(row => (
          <p className="z-note" key={row.alias}>
            <b>{row.alias} · {row.name}</b> · {[row.status, row.mode, row.unit].filter(Boolean).join(' · ')}
            {row.options.map((o, i) => <span key={i}> · {o.amount}{zh ? ' 次' : ' uses'} ¥{o.price}</span>)}
            {row.unit === 'COUNT' && <span> · {zh ? '剩余 ' : 'Remaining '}{row.remaining ?? '—'}</span>}
          </p>
        ))}
      </div>
    </aside>
  );
}
