/**
 * Fetch only the QR issued with this verified checkout. No public image proxy, forwarded
 * cookies, analytics or persistent cache. The app link remains usable if the
 * image service times out. The browser can also try the original image independently.
 */
const limit = 160 * 1024;
const signatures = [
  ['image/png', [137, 80, 78, 71, 13, 10, 26, 10]],
  ['image/jpeg', [255, 216, 255]],
  ['image/gif', [71, 73, 70, 56]],
  ['image/webp', [82, 73, 70, 70]],
] as const;

type Picture = { qrImage: string } | { issue: 'timeout' | 'network' | 'http' | 'format' | 'size' | 'source' };

async function fetchPicture(value: unknown, send: typeof fetch, ms: number): Promise<Picture> {
  if (typeof value !== 'string' || value.length > 512 || !value.startsWith('https://mobilecodec.alipay.com/') || /[\s\\]/.test(value)) return { issue: 'source' };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const url = new URL(value);
    if (url.origin !== 'https://mobilecodec.alipay.com' || url.username || url.password || url.hash) return { issue: 'source' };
    const getImage = (target: string) => send(target, {
      method: 'GET', redirect: 'manual', signal: ctl.signal, cache: 'no-store',
      headers: { Accept: 'image/png,image/jpeg,image/gif,image/webp' },
    });
    let res = await getImage(value);
    // Alipay's QR service redirects to its image CDN. Trust that host only
    // as the first redirect from a verified link, never as a checkout input.
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const location = res.headers.get('Location');
      await res.body?.cancel();
      if (!location || location.length > 2048 || /[\s\\]/.test(location)) return { issue: 'source' };
      const cdn = new URL(location, url);
      if (cdn.origin !== 'https://tfsimg.alipay.com' || cdn.username || cdn.password || cdn.hash)
        return { issue: 'source' };
      res = await getImage(cdn.href);
    }
    if (res.status !== 200 || !res.body) return { issue: 'http' };
    if (Number(res.headers.get('Content-Length')) > limit) return { issue: 'size' };
    const reader = res.body.getReader();
    const bytes = new Uint8Array(limit);
    let n = 0;
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      if (n + part.value.length > limit) { await reader.cancel(); return { issue: 'size' }; }
      bytes.set(part.value, n);
      n += part.value.length;
    }
    const format = signatures.find(([, prefix]) => prefix.every((b, i) => bytes[i] === b))?.[0];
    if (n < 32 || !format || (format === 'image/webp' && String.fromCharCode(...bytes.subarray(8, 12)) !== 'WEBP')) return { issue: 'format' };
    const declared = res.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase();
    // Image servers can label a PNG as JPEG. Always use the binary signature to
    // choose the output type. Reject documents and scripts even with a valid prefix.
    if (declared && !/^(?:image\/(?:png|x-png|jpeg|jpg|gif|webp)|(?:application|binary)\/octet-stream)$/.test(declared))
      return { issue: 'format' };
    let binary = '';
    for (let i = 0; i < n; i += 4096) binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + 4096, n)));
    return { qrImage: 'data:' + format + ';base64,' + btoa(binary) };
  } catch { return { issue: ctl.signal.aborted ? 'timeout' : 'network' }; }
  finally { clearTimeout(timer); ctl.abort(); }
}

export async function checkoutImage(value: unknown, send: typeof fetch = fetch): Promise<string | undefined> {
  const result = await fetchPicture(value, send, 3500);
  return 'qrImage' in result ? result.qrImage : undefined;
}

/** The optional second frame is independent of payment. Send the verified links
 * first so a slow image host cannot delay or invalidate the mobile checkout.
 * Only the image GET is retried. There is no browser-supplied URL or new order.
 */
export async function withCheckoutImage(res: Response, stream = false, send: typeof fetch = fetch): Promise<Response> {
  if (res.status !== 200) return res;
  const body = await res.json() as Record<string, unknown>;
  const headers = { 'Cache-Control': 'private, no-store, no-transform', 'X-Content-Type-Options': 'nosniff', Vary: 'Accept' };
  if (!stream) {
    const qrImage = await checkoutImage(body.qrCode, send);
    return Response.json({ ...body, ...(qrImage && { qrImage }) }, { headers });
  }
  const line = (data: unknown) => new TextEncoder().encode(JSON.stringify(data) + '\n');
  let cancelled = false;
  const result = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(line(body));
      void (async () => {
        let picture = await fetchPicture(body.qrCode, send, 5000);
        if (!cancelled && 'issue' in picture && ['timeout', 'network', 'http'].includes(picture.issue) &&
            Number(body.expiresAt) > Date.now()) {
          picture = await fetchPicture(body.qrCode, send, 8500);
        }
        if (cancelled) return;
        controller.enqueue(line(picture));
        controller.close();
      })().catch(() => { if (!cancelled) controller.close(); });
    },
    cancel() { cancelled = true; },
  });
  return new Response(result, { headers: { ...headers, 'Content-Type': 'application/x-ndjson; charset=utf-8' } });
}
