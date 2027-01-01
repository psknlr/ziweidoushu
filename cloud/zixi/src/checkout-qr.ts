/**
 * Fetch only the QR issued with this verified checkout. No public image proxy, query
 * parameters, cookies, analytics or persistent cache. The app link remains usable if the
 * image service times out. The browser can also try the original image independently.
 */
const limit = 160 * 1024;
const signatures = [
  ['image/png', [137, 80, 78, 71, 13, 10, 26, 10]],
  ['image/jpeg', [255, 216, 255]],
  ['image/gif', [71, 73, 70, 56]],
  ['image/webp', [82, 73, 70, 70]],
] as const;

export async function checkoutImage(value: unknown, send: typeof fetch = fetch): Promise<string | undefined> {
  if (typeof value !== 'string' || value.length > 512 || !value.startsWith('https://mobilecodec.alipay.com/') || /[\s\\]/.test(value)) return;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 3500);
  try {
    const url = new URL(value);
    if (url.origin !== 'https://mobilecodec.alipay.com' || url.username || url.password || url.hash) return;
    const res = await send(value, {
      method: 'GET', redirect: 'manual', signal: ctl.signal, cache: 'no-store',
      headers: { Accept: 'image/png,image/jpeg,image/gif,image/webp' },
    });
    if (res.status !== 200 || !res.body || Number(res.headers.get('Content-Length')) > limit) return;
    const reader = res.body.getReader();
    const bytes = new Uint8Array(limit);
    let n = 0;
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      if (n + part.value.length > limit) { await reader.cancel(); return; }
      bytes.set(part.value, n);
      n += part.value.length;
    }
    const format = signatures.find(([, prefix]) => prefix.every((b, i) => bytes[i] === b))?.[0];
    if (n < 32 || !format || (format === 'image/webp' && String.fromCharCode(...bytes.subarray(8, 12)) !== 'WEBP')) return;
    const declared = res.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase();
    if (declared && declared !== format && declared !== 'application/octet-stream') return;
    let binary = '';
    for (let i = 0; i < n; i += 4096) binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + 4096, n)));
    return 'data:' + format + ';base64,' + btoa(binary);
  } catch { return; }
  finally { clearTimeout(timer); ctl.abort(); }
}

/** Called only on the signed-in purchase path, after the wallet has verified the gateway response. */
export async function withCheckoutImage(res: Response): Promise<Response> {
  if (res.status !== 200) return res;
  const body = await res.json() as Record<string, unknown>;
  const qrImage = await checkoutImage(body.qrCode);
  return Response.json({ ...body, ...(qrImage && { qrImage }) }, {
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}
