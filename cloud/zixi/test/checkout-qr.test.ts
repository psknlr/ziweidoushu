import { expect, test, vi } from 'vitest';
import { checkoutImage } from '../src/checkout-qr.js';

const issued = 'https://mobilecodec.alipay.com/sample';
const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...new Array<number>(32).fill(0)]);

test('only retrieve a bounded provider image with no redirects, cookies or persistent cache', async () => {
  const send = vi.fn(async () => new Response(png, { headers: { 'Content-Type': 'image/png' } }));
  for (const url of ['http://mobilecodec.alipay.com/sample', 'https://mobilecodec.alipay.com.other.invalid/sample',
    'https://mobilecodec.alipay.com@other.invalid/sample', issued + '#bad', 'data:image/png;base64,AAAB']) {
    expect(await checkoutImage(url, send)).toBeUndefined();
  }
  expect(send).not.toHaveBeenCalled();
  expect(await checkoutImage(issued, send)).toMatch(/^data:image\/png;base64,iVBOR/);
  expect(send).toHaveBeenCalledWith(issued, expect.objectContaining({ redirect: 'manual', cache: 'no-store' }));
});

test('corrupt images, redirects, oversized bodies and gateway downtime degrade to the original checkout', async () => {
  for (const res of [
    Response.redirect('https://other.invalid'), new Response('<html>error</html>'),
    new Response(png, { headers: { 'Content-Type': 'text/html' } }),
    new Response(new Uint8Array(160 * 1024 + 1)), new Response(null, { status: 503 }),
  ]) expect(await checkoutImage(issued, async () => res)).toBeUndefined();
  expect(await checkoutImage(issued, async () => { throw new Error('network'); })).toBeUndefined();
});
