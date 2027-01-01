/** No credentials or live requests. Node's native signer plays the merchant's and Alipay's two roles. */
import { generateKeyPairSync, sign, verify } from 'node:crypto';
import { afterEach, expect, test, vi } from 'vitest';
import { callAlipay, type AlipayAction, type AlipayConfig } from '../src/alipay.js';

const merchant = generateKeyPairSync('rsa', { modulusLength: 2048 });
const provider = generateKeyPairSync('rsa', { modulusLength: 2048 });
const config: AlipayConfig = {
  ALIPAY_APP_ID: '2026000000000001',
  ALIPAY_PRIVATE_KEY: merchant.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString().replaceAll('\n', '\\n'),
  ALIPAY_PUBLIC_KEY: provider.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
};
const QUOTA = 'alipay_aipay_nowpaydirect_quota_query_response';
const BIZ = { out_product_id: 'test_product', external_buyer_id: 'test_123', consume_reason: '导出 A+B & C = 100%' };
const RAW = '{ "msg" : "成\\u529f,\\\"sign\\\":{},中", "code":"10000", "data": [{"price":1.00,"note":"\\\\}"}] }';

function signed(payload = RAW, key = QUOTA): string {
  const signature = sign('RSA-SHA256', Buffer.from(payload), provider.privateKey).toString('base64');
  return '{\n  "' + key + '": ' + payload + ', \n "sign": "' + signature + '"\n}';
}

afterEach(() => { vi.useRealTimers(); });

test.each<AlipayAction>(['charge.query', 'purchase.create', 'quota.query', 'quota.verify', 'quota.refresh'])(
  'signs the decoded UTF-8 fields and authenticates the exact %s payload',
  async (action) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-31T16:01:02Z'));
    const method = 'alipay.aipay.nowpaydirect.' + action;
    const key = method.replaceAll('.', '_') + '_response';
    const send = vi.fn(async (_url: unknown, _options?: RequestInit) => new Response(signed(RAW, key)));
    const data = await callAlipay(config, action, BIZ, send);
    expect(data).toEqual(JSON.parse(RAW));
    expect(send).toHaveBeenCalledTimes(1);
    const [url, options] = send.mock.calls[0]!;
    expect(url).toBe('https://openapi.alipay.com/gateway.do');
    expect(options).toMatchObject({ method: 'POST', redirect: 'manual' });
    const form = new URLSearchParams(String(options?.body));
    const signature = form.get('sign')!;
    form.delete('sign');
    const canonical = [
      'app_id=' + config.ALIPAY_APP_ID,
      'biz_content=' + JSON.stringify(BIZ),
      'charset=UTF-8',
      'format=json',
      'method=' + method,
      'sign_type=RSA2',
      'timestamp=2027-01-01 00:01:02',
      'version=1.0',
    ].join('&');
    expect(Array.from(form, ([name, value]) => name + '=' + value).sort().join('&')).toBe(canonical);
    expect(verify('RSA-SHA256', Buffer.from(canonical), merchant.publicKey, Buffer.from(signature, 'base64'))).toBe(true);
  },
);

test('returns signed business errors with sign first or last', async () => {
  const error = { code: '40004', sub_code: 'NOW_PAY_QUOTA_INSUFFICIENT' };
  const payload = JSON.stringify(error);
  const envelope = JSON.parse(signed(payload));
  const first = JSON.stringify({ sign: envelope.sign, [QUOTA]: error });
  for (const raw of [first, signed(payload, 'error_response')]) {
    expect(await callAlipay(config, 'quota.query', BIZ, async () => new Response(raw))).toEqual(error);
  }
});

test('rejects unsigned, malformed, ambiguous, tampered and oversized responses', async () => {
  for (const raw of [
    '{}', 'not valid JSON', '{"error_response":{"code":"40001"}}',
    signed().replace('1.00', '1.0'), signed().replace('10000', '40004'),
    signed().replace(QUOTA, 'alipay_aipay_nowpaydirect_quota_refresh_response'),
    signed().replace('{', '{"\\u0073ign":"unused",'),
    signed().replace('{', '{"' + QUOTA + '":{"remaining":999},'),
    signed().replace('{', '{"error_response":{},'),
    signed('{}'), signed('[]'), signed(RAW, 'error_response'),
    signed() + ' '.repeat(256 * 1024),
  ]) {
    await expect(callAlipay(config, 'quota.query', BIZ, async () => new Response(raw))).rejects.toThrow('alipay_unconfirmed');
  }
});

test('invalid key configuration or unexpected methods stop the request before transmission', async () => {
  const send = vi.fn(async () => new Response(signed()));
  for (const field of ['ALIPAY_APP_ID', 'ALIPAY_PRIVATE_KEY', 'ALIPAY_PUBLIC_KEY']) {
    await expect(callAlipay({ ...config, [field]: 'invalid#' }, 'quota.query', BIZ, send)).rejects.toThrow('alipay_unconfirmed');
  }
  await expect(callAlipay(config, 'unknown' as AlipayAction, BIZ, send)).rejects.toThrow('alipay_unconfirmed');
  expect(send).not.toHaveBeenCalled();
});

test('never exposes raw network or HTTP errors, and never replays a debit', async () => {
  const network = vi.fn(async (): Promise<Response> => { throw new Error(BIZ.external_buyer_id); });
  const http = vi.fn(async () => new Response(signed(RAW, 'alipay_aipay_nowpaydirect_quota_verify_response'), { status: 503 }));
  for (const send of [network, http]) {
    await expect(callAlipay(config, 'quota.verify', BIZ, send)).rejects.toThrow(/^alipay_unconfirmed$/);
    expect(send).toHaveBeenCalledTimes(1);
  }
});

test('a stalled debit times out with a pending outcome even if the transport ignores abort', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  let start!: () => void;
  const inFlight = new Promise<void>((resolve) => { start = resolve; });
  const send = vi.fn((_url: unknown, _options?: RequestInit) => {
    start();
    return new Promise<Response>(() => {});
  });
  const result = expect(callAlipay(config, 'quota.verify', BIZ, send)).rejects.toThrow('alipay_unconfirmed');
  await inFlight;
  await vi.advanceTimersByTimeAsync(5000);
  await result;
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]![1]?.signal?.aborted).toBe(true);
});

test('the gateway does not follow or accept a redirect carrying a signed body', async () => {
  const send = vi.fn(async () => new Response(signed(), { status: 307, headers: { Location: 'https://example.invalid' } }));
  await expect(callAlipay(config, 'quota.query', BIZ, send)).rejects.toThrow('alipay_unconfirmed');
  expect(send).toHaveBeenCalledTimes(1);
});

test('inspection stages never echo the response body or change the generic message', async () => {
  for (const [stage, response] of [
    ['http_403', new Response('private text', { status: 403 })],
    ['unsigned_40001', new Response('{"error_response":{"code":"40001","sub_msg":"private text"}}')],
    ['unsigned_40002_isv.invalid-method', new Response('{"error_response":{"code":"40002","sub_code":"isv.invalid-method"}}')],
    ['unsigned_40002', new Response('{"error_response":{"code":"40002","sub_code":"isv.private","sub_msg":"private"}}')],
    ['unsigned', new Response('{"error_response":{"code":"10000","sub_code":"isv.invalid-method"}}')],
    ['envelope', new Response('private text')],
    ['reply_signature', new Response(signed().replace('10000', '40001'))],
  ] as const) {
    await expect(callAlipay(config, 'quota.query', BIZ, async () => response))
      .rejects.toMatchObject({ message: 'alipay_unconfirmed', stage });
  }
});
