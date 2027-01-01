/**
 * Vibe Pay (即刻收), merchant direct access, public-key mode. OpenAPI v2 signs the original
 * form values on the way out and the exact JSON response object on the way back.
 * https://aipay.alipay.com/docs/vibe-pay/nowpay/direct/nowpay-direct.html
 */
export interface AlipayConfig {
  ALIPAY_APP_ID: string;
  ALIPAY_PRIVATE_KEY: string; // application's PKCS#8 private key, Worker secret
  ALIPAY_PUBLIC_KEY: string; // Alipay's SPKI public key, not the application's
}

const ACTIONS = ['charge.query', 'purchase.create', 'quota.query', 'quota.verify', 'quota.refresh'] as const;
export type AlipayAction = (typeof ACTIONS)[number];
const GATEWAY = 'https://openapi.alipay.com/gateway.do';
// Only fixed, non-sensitive diagnostics may leave the gateway adapter.
export class GatewayError extends Error {
  readonly stage: string;
  constructor(stage: string) { super('alipay_unconfirmed'); this.stage = stage; }
}

const RSA2 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
const utf8 = new TextEncoder();
const MAX_BYTES = 256 * 1024;

function decode(s: string) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

/** Accept a one-line Base64 value or the corresponding PEM, including escaped line breaks. */
async function importKey(value: string, privateKey: boolean): Promise<CryptoKey> {
  const label = privateKey ? 'PRIVATE KEY' : 'PUBLIC KEY';
  const der = value.replace(/\\n/g, '').replace(`-----BEGIN ${label}-----`, '').replace(`-----END ${label}-----`, '').replace(/\s/g, '');
  const key = await crypto.subtle.importKey(privateKey ? 'pkcs8' : 'spki', decode(der), RSA2, false, [privateKey ? 'sign' : 'verify']);
  if ((key.algorithm as RsaKeyAlgorithm).modulusLength < 2048) throw new Error();
  return key;
}

/** Bound the decoded response even when Content-Length is absent or only counts compressed bytes. */
async function responseText(response: Response): Promise<string> {
  if (response.status !== 200 || !response.body) throw new GatewayError('http_' + response.status);
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let raw = '';
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) return raw + decoder.decode();
    bytes += chunk.value.byteLength;
    if (bytes > MAX_BYTES) {
      await reader.cancel();
      throw new Error();
    }
    raw += decoder.decode(chunk.value, { stream: true });
  }
}

/**
 * JSON.parse checks the syntax. Split only at top-level commas outside strings to preserve
 * whitespace, number formatting, escapes and nested data in the signed value. Reject duplicate
 * envelope keys, including escaped equivalents, so there is only one possible signed body.
 */
function splitEnvelope(raw: string): Map<string, string> {
  const source = raw.trim();
  if (!source.startsWith('{')) throw new Error();
  JSON.parse(source);
  const fields = new Map<string, string>();
  let start = 1;
  let depth = 0;
  let quoted = false;
  for (let i = start; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c === '\\') i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (depth === 0 && (c === ',' || c === '}')) {
      const member = source.slice(start, i);
      const colon = member.indexOf(':');
      const key: string = JSON.parse(member.slice(0, colon));
      if (fields.has(key)) throw new Error();
      fields.set(key, member.slice(colon + 1).trim());
      start = i + 1;
    } else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') depth--;
  }
  return fields;
}

// Public gateway rejects can arrive without a signature. Discard the reply regardless
// of its contents. Only classify well-known error codes for the read-only tester.
function unsignedFailure(payload: string | undefined) {
  if (!payload?.startsWith('{')) return new GatewayError('unsigned');
  const { code, sub_code } = JSON.parse(payload);
  const codes = ['20000', '20001', '40001', '40002', '40004', '40006'];
  if (!codes.includes(code)) return new GatewayError('unsigned');
  const hints = [
    'isv.invalid-signature', 'isv.missing-signature', 'isv.invalid-app-id', 'isv.app-id-not-exist',
    'isv.insufficient-isv-permissions', 'isv.insufficient-user-permissions', 'isv.invalid-method',
    'isv.missing-method', 'isv.invalid-timestamp', 'isv.invalid-charset', 'isv.invalid-parameter',
    'isv.invalid-sign-type', 'isv.app-not-online', 'isv.invalid-app-status', 'isv.invalid-version',
    'isv.invalid-format', 'isv.app-key-not-found', 'isv.invalid-request', 'isv.invalid-app-auth-token',
    'isv.invalid-biz-content', 'isv.missing-biz-content', 'isv.invalid-alipay-public-key',
    'isv.app-id-not-exists', 'isv.invalid-app-private-key', 'isp.unknow-error', 'isp.unknown-error',
  ];
  return new GatewayError('unsigned_' + code + (hints.includes(sub_code) ? '_' + sub_code : ''));
}

async function verify(raw: string, method: string, publicKey: CryptoKey): Promise<Record<string, unknown>> {
  const fields = splitEnvelope(raw);
  const name = method.replaceAll('.', '_') + '_response';
  const isError = fields.has('error_response');
  if (fields.has(name) === isError) throw new Error();
  const payload = fields.get(isError ? 'error_response' : name);
  const signature: unknown = JSON.parse(fields.get('sign') ?? 'null');
  if (!payload?.startsWith('{') || typeof signature !== 'string') throw unsignedFailure(payload);
  if (!await crypto.subtle.verify(RSA2.name, publicKey, decode(signature), utf8.encode(payload))) throw new GatewayError('reply_signature');
  const data: Record<string, unknown> = JSON.parse(payload);
  if (typeof data.code !== 'string' || !/^\d{5}$/.test(data.code) || (isError && data.code === '10000')) throw new Error();
  return data;
}

/** Return signed business errors as well as successes. An exception never proves a debit failed.
 * The caller records request IDs before sending; this layer never retries a write. */
export async function callAlipay(
  config: AlipayConfig,
  action: AlipayAction,
  biz: Record<string, unknown>,
  send: typeof fetch = fetch,
): Promise<Record<string, unknown>> {
  let stage = 'app';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    if (!ACTIONS.includes(action) || !/^\d{1,32}$/.test(config.ALIPAY_APP_ID)) throw new Error();
    // Check both keys before submitting even a single request to Alipay.
    stage = 'key_private';
    const privateKey = await importKey(config.ALIPAY_PRIVATE_KEY, true);
    stage = 'key_public';
    const publicKey = await importKey(config.ALIPAY_PUBLIC_KEY, false);
    stage = 'sign';
    const method = 'alipay.aipay.nowpaydirect.' + action;
    const params: Record<string, string> = {
      app_id: config.ALIPAY_APP_ID,
      biz_content: JSON.stringify(biz),
      charset: 'UTF-8',
      format: 'json',
      method,
      sign_type: 'RSA2',
      timestamp: new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 19).replace('T', ' '),
      version: '1.0',
    };
    const canonical = Object.keys(params).sort().map((key) => `${key}=${params[key]}`).join('&');
    const signature = await crypto.subtle.sign(RSA2.name, privateKey, utf8.encode(canonical));
    params.sign = btoa(String.fromCharCode(...new Uint8Array(signature)));
    if (controller.signal.aborted) throw new Error();
    const timeout = new Promise<never>((_, reject) => {
      controller.signal.addEventListener('abort', () => reject(new Error()), { once: true });
    });
    stage = 'network';
    const reply = send(GATEWAY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8', Accept: 'application/json' },
      body: new URLSearchParams(params).toString(),
      signal: controller.signal,
      // Workers support manual/follow. Reject all non-200 responses before decoding.
      redirect: 'manual',
    }).then(r => { stage = 'read'; return responseText(r); });
    const raw = await Promise.race([reply, timeout]);
    stage = 'envelope';
    return await verify(raw, method, publicKey);
  } catch (e) {
    // Upstream errors and parser messages may contain signed parameters, user IDs or purchase URLs.
    throw new GatewayError(controller.signal.aborted ? 'timeout' : e instanceof GatewayError ? e.stage : stage);
  } finally {
    clearTimeout(timer);
  }
}
