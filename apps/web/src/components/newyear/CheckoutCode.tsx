import { useEffect, useState } from 'react';
import type { Picture, ReadingCheckout } from '../../lib/newyear-pay.js';
import { qrModules, qrPath, qrSide } from '../../lib/qr-card.js';

type Source = 'provider' | 'edge';

/** Use the first decodable Alipay image. While both routes are slow, encode
 * the unchanged verified link locally. Never send it to a QR service. */
export function CheckoutCode({ link, zh }: { link: ReadingCheckout; zh: boolean }) {
  const [attempt, setAttempt] = useState(0);
  const [source, setSource] = useState<Source | null>(null);
  const [result, setResult] = useState<Picture | null>(() => link.qrImage ? { qrImage: link.qrImage } : null);
  const [failed, setFailed] = useState<Partial<Record<Source, boolean>>>({});
  const [fallback, setFallback] = useState<{ size: number; path: string } | 'error' | null>(null);
  const edge = result && 'qrImage' in result ? result.qrImage : null;
  const issue = result && 'issue' in result ? result.issue : undefined;
  const pending = !failed.provider || (!result && !!link.picture) || (!!edge && !failed.edge);
  useEffect(() => {
    let active = true;
    void link.picture?.then(picture => { if (active) setResult(picture); });
    return () => { active = false; };
  }, [link]);
  useEffect(() => {
    if (source || failed.provider) return;
    const timer = setTimeout(() => setFailed(f => ({ ...f, provider: true })), 16_000);
    return () => clearTimeout(timer);
  }, [source, failed.provider, attempt]);
  useEffect(() => {
    if (source || fallback) return;
    let active = true;
    const timer = setTimeout(() => {
      qrModules(link.purchaseUrl).then(modules => {
        if (active) setFallback({ size: qrSide(modules), path: qrPath(modules) });
      }).catch(() => { if (active) setFallback('error'); });
    }, pending ? 1200 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [source, link, fallback, pending, attempt]);
  const reset = () => {
    if (fallback === 'error') setFallback(null);
    setAttempt(n => n + 1);
    setFailed({});
  };
  const image = (route: Source, url: string | null) => {
    if (!url || failed[route] || (source && source !== route)) return null;
    const fail = () => setFailed(f => ({ ...f, [route]: true }));
    return <img key={route + attempt} data-source={route} referrerPolicy="no-referrer"
      className={source === route ? 'ready' : 'pending'} alt={zh ? '支付宝扫码支付' : 'Scan with Alipay'} src={url}
      onLoad={e => {
        const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
        if (w < 80 || h < 80 || Math.abs(w - h) > Math.max(w, h) * 0.2) fail();
        else setSource(previous => previous ?? route);
      }} onError={fail} />;
  };
  return <div className="ny-code" aria-live="polite">
    {!source && !fallback && <span role="status">{zh ? '正在加载支付宝二维码…' : 'Loading Alipay code…'}</span>}
    {image('provider', link.qrCode)}
    {image('edge', edge)}
    {!source && fallback && <>
      {fallback !== 'error' && <svg role="img" aria-label={zh ? '支付宝手机链接备用码' : 'Backup code for the Alipay link'}
        viewBox={'0 0 ' + fallback.size + ' ' + fallback.size} shapeRendering="crispEdges">
        <rect width="100%" height="100%" fill="white" /><path d={fallback.path} fill="black" />
      </svg>}
      <p data-image-status={pending ? 'pending' : issue ?? 'unavailable'}>
        {pending ? (zh ? '正在尝试加载支付宝原图。' : 'Still loading the original Alipay image. ')
          : issue === 'timeout' ? (zh ? '支付宝原图响应超时。' : 'Alipay image timed out. ')
          : (zh ? '支付宝原图暂不可用。' : 'Original image unavailable. ')}
        {fallback === 'error' ? (zh ? '请在手机上打开支付宝。' : 'Open Alipay on your phone.')
          : (zh ? '当前为原手机链接备用码。如无法扫描，请在手机上点击「打开支付宝」。' : 'This backup code carries the original mobile link. If scanning fails, open Alipay on your phone.')}
      </p>
      {!pending && <button className="chip-btn" type="button" onClick={reset}>{zh ? '重试原二维码' : 'Retry original image'}</button>}
    </>}
  </div>;
}
