import { useEffect, useState } from 'react';
import type { ReadingCheckout } from '../../lib/newyear-pay.js';
import { qrModules, qrPath, qrSide } from '../../lib/qr-card.js';

/** Prefer the provider's own image. If both the edge and browser cannot load it,
 * encode the unchanged, verified mobile link locally. Never send links to a QR service. */
export function CheckoutCode({ link, zh }: { link: ReadingCheckout; zh: boolean }) {
  const [stage, setStage] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [fallback, setFallback] = useState<{ size: number; path: string } | 'error' | null>(null);
  const src = (link.qrImage ? [link.qrImage, link.qrCode] : [link.qrCode])[stage];
  const advance = () => { setLoaded(false); setStage(stage + 1); };
  useEffect(() => {
    if (loaded) return;
    if (src) {
      const timer = setTimeout(() => setStage(stage + 1), 4500);
      return () => clearTimeout(timer);
    }
    let active = true;
    qrModules(link.purchaseUrl).then(modules => {
      if (active) setFallback({ size: qrSide(modules), path: qrPath(modules) });
    }).catch(() => { if (active) setFallback('error'); });
    return () => { active = false; };
  }, [loaded, src, link, stage]);
  const reset = () => { setFallback(null); setLoaded(false); setStage(0); };
  return <div className="ny-code" aria-live="polite">
    {!loaded && !fallback && <span role="status">{zh ? '正在加载支付宝二维码…' : 'Loading Alipay code…'}</span>}
    {src && <img key={stage} data-source={src === link.qrImage ? 'edge' : 'provider'} referrerPolicy="no-referrer"
      className={loaded ? 'ready' : 'pending'} alt={zh ? '支付宝扫码支付' : 'Scan with Alipay'} src={src}
      onLoad={e => {
        const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
        if (w < 80 || h < 80 || Math.abs(w - h) > Math.max(w, h) * 0.2) advance();
        else setLoaded(true);
      }} onError={advance} />}
    {!src && fallback && <>
      {fallback !== 'error' && <svg role="img" aria-label={zh ? '支付宝手机链接备用码' : 'Backup code for the Alipay link'}
        viewBox={'0 0 ' + fallback.size + ' ' + fallback.size} shapeRendering="crispEdges">
        <rect width="100%" height="100%" fill="white" /><path d={fallback.path} fill="black" />
      </svg>}
      <p>{fallback === 'error' ? (zh ? '二维码加载失败，请用手机打开支付宝。' : 'Code unavailable. Open Alipay on your phone.')
        : (zh ? '备用码使用原支付宝链接。如无法识别，请在手机浏览器中打开支付宝。' : 'This backup code carries the original link. If scanning fails, open Alipay on your phone.')}</p>
      <button className="chip-btn" type="button" onClick={reset}>{zh ? '重试原二维码' : 'Retry original image'}</button>
    </>}
  </div>;
}
