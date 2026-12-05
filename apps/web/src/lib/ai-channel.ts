/**
 * AI 通道:网关模式(Key 在服务端)与直连模式(用户自带 Key)。
 *
 * 直连模式说明:
 * - Key 仅存于本设备 localStorage,请求由浏览器直发 OpenAI 兼容端点;
 *   公网页面上自担 Key 泄露与端点 CORS 限制的风险(App/自部署场景推荐)。
 * - Prompt 在本地用 @ziwei/knowledge 装配,与网关同一套技法与知识库,
 *   便于对不同智能体(模型)做同题对比。
 * - 默认预置 MiniMax 国内版(api.minimaxi.com)+ MiniMax-M3,用户只需填 Key。
 */

import { deltasFromJson, ThinkTagSplitter, type StreamDelta } from './reasoning.js';

export interface DirectProvider {
  label: string;
  baseUrl: string;
  model: string;
  apiKey: string;
}

/** tao:TaoChronos 账户的默认模型(仅在提供账户服务的站点可用,见 lib/taochronos.ts) */
export type Channel = 'gateway' | 'directA' | 'directB' | 'compare' | 'tao';

const PROVIDERS_KEY = 'ziwei.direct-providers.v1';
const CHANNEL_KEY = 'ziwei.channel.v1';

/** 默认直连配置:模型A = MiniMax 国内版 M3(Key 留空);模型B 留待用户自配 */
export const DEFAULT_PROVIDERS: readonly [DirectProvider, DirectProvider] = [
  { label: 'MiniMax', baseUrl: 'https://api.minimaxi.com/v1', model: 'MiniMax-M3', apiKey: '' },
  { label: '模型B', baseUrl: '', model: '', apiKey: '' },
];

function mergeProvider(stored: Partial<DirectProvider> | undefined, fallback: DirectProvider): DirectProvider {
  if (!stored) return { ...fallback };
  // 旧版本的空占位配置 → 迁移到新的默认值
  const blank = !stored.baseUrl && !stored.model && !stored.apiKey;
  if (blank) return { ...fallback };
  return {
    label: stored.label || fallback.label,
    baseUrl: stored.baseUrl ?? '',
    model: stored.model ?? '',
    apiKey: stored.apiKey ?? '',
  };
}

export function loadDirectProviders(): [DirectProvider, DirectProvider] {
  try {
    const arr = JSON.parse(localStorage.getItem(PROVIDERS_KEY) ?? '[]') as Partial<DirectProvider>[];
    return [mergeProvider(arr[0], DEFAULT_PROVIDERS[0]), mergeProvider(arr[1], DEFAULT_PROVIDERS[1])];
  } catch {
    return [{ ...DEFAULT_PROVIDERS[0] }, { ...DEFAULT_PROVIDERS[1] }];
  }
}

export function saveDirectProviders(providers: [DirectProvider, DirectProvider]): void {
  localStorage.setItem(PROVIDERS_KEY, JSON.stringify(providers));
}

export function providerReady(p: DirectProvider): boolean {
  return !!(p.baseUrl && p.model && p.apiKey);
}

/** 默认通道:直连 · 模型A(MiniMax) */
export function loadChannel(): Channel {
  const v = localStorage.getItem(CHANNEL_KEY);
  return v === 'gateway' || v === 'directB' || v === 'compare' || v === 'tao' ? v : 'directA';
}

/** 用户是否明确选过通道(没选过时,有 TaoChronos 账户的站点默认走 tao) */
export function channelChosen(): boolean {
  return localStorage.getItem(CHANNEL_KEY) !== null;
}

/**
 * 实际使用的通道:选了 tao 而本站没有账户服务时退回直连;
 * 从未选过通道、本站有 TaoChronos 账户服务、自己又没配好模型时,默认用 tao(未登录则提示登录)。
 */
export function effectiveChannel(stored: Channel, chosen: boolean, tao: 'unknown' | 'none' | 'out' | 'in', ownModelReady: boolean): Channel {
  if (stored === 'tao') return tao === 'none' ? 'directA' : 'tao';
  if (!chosen && (tao === 'in' || tao === 'out') && !ownModelReady) return 'tao';
  return stored;
}

export function saveChannel(channel: Channel): void {
  localStorage.setItem(CHANNEL_KEY, channel);
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export type { StreamDelta } from './reasoning.js';

/** 浏览器直连 OpenAI 兼容端点的流式调用(SSE);产出 { text } / { reasoning } 结构化增量 */
export async function* streamDirect(
  provider: DirectProvider,
  messages: ChatMessage[],
  signal?: AbortSignal,
): AsyncGenerator<StreamDelta> {
  const splitter = new ThinkTagSplitter();
  const response = await fetch(`${provider.baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { authorization: `Bearer ${provider.apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model: provider.model, messages, stream: true }),
    signal,
  });
  if (!response.ok || !response.body) {
    const detail = await response.text().catch(() => '');
    throw new Error(`${provider.label} 返回 ${response.status}:${detail.slice(0, 300) || '(可能是端点不允许浏览器 CORS 直连)'}`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    // CRLF → LF,避免以 \r\n 分行的端点永不切分事件
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
    let sep: number;
    while ((sep = buffer.indexOf('\n\n')) !== -1) {
      const event = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      for (const line of event.split('\n')) {
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') {
          yield* splitter.flush();
          return;
        }
        try {
          yield* deltasFromJson(data, splitter);
        } catch {
          /* 心跳行忽略 */
        }
      }
    }
  }
  yield* splitter.flush();
}

/** 网关流式调用;产出 { text } / { reasoning } 结构化增量 */
export async function* streamGateway(body: unknown, signal?: AbortSignal): AsyncGenerator<StreamDelta> {
  const base = (import.meta.env.VITE_GATEWAY_URL as string | undefined)?.replace(/\/$/, '') ?? '';
  const response = await fetch(`${base}/api/interpret`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok || !response.body) {
    throw new Error(`网关返回 ${response.status}(网关模式需先启动 npm run gateway,或切换到直连模式自带 Key)`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
    let sep: number;
    while ((sep = buffer.indexOf('\n\n')) !== -1) {
      const event = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      const data = event.replace(/^data: /, '').trim();
      if (data === '[DONE]') return;
      const parsed = JSON.parse(data) as { delta?: string; reasoning?: string; error?: string };
      if (parsed.error) throw new Error(parsed.error);
      if (parsed.reasoning) yield { reasoning: parsed.reasoning };
      if (parsed.delta) yield { text: parsed.delta };
    }
  }
}
