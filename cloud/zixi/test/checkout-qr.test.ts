import { expect, test, vi } from 'vitest';
import { checkoutImage, withCheckoutImage } from '../src/checkout-qr.js';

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

test('send the verified checkout before image delivery and retry only the original image request', async () => {
  let resume!: (response: Response) => void;
  const delayed = new Promise<Response>(resolve => { resume = resolve; });
  const send = vi.fn<typeof fetch>().mockReturnValueOnce(delayed)
    .mockResolvedValueOnce(new Response(png, { headers: { 'Content-Type': 'image/jpeg' } }));
  const order = { qrCode: issued, purchaseUrl: 'https://alipay.com/mock', expiresAt: Date.now() + 60000 };
  const response = await withCheckoutImage(Response.json(order), true, send);
  expect(response.headers.get('Cache-Control')).toContain('no-store');
  const reader = response.body!.getReader();
  const decode = async () => JSON.parse(new TextDecoder().decode((await reader.read()).value));
  expect(await decode()).toEqual(order);
  resume(new Response(null, { status: 503 }));
  expect((await decode()).qrImage).toMatch(/^data:image\/png;base64,/);
  expect((await reader.read()).done).toBe(true);
  expect(send.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([[issued, 'GET'], [issued, 'GET']]);
});

test('image failure gives a fixed category without exposing upstream messages or a new order', async () => {
  const order = { qrCode: issued, purchaseUrl: 'https://alipay.com/mock', expiresAt: Date.now() + 60_000 };
  const send = vi.fn(async () => { throw new Error('private'); });
  const response = await withCheckoutImage(Response.json(order), true, send);
  expect((await response.text()).trim().split('\n').map(v => JSON.parse(v))).toEqual([order, { issue: 'network' }]);
  expect(send).toHaveBeenCalledTimes(2);
  const disabled = new Response(null, { status: 404 });
  expect(await withCheckoutImage(disabled, true, send)).toBe(disabled);
  expect(send).toHaveBeenCalledTimes(2);
});
