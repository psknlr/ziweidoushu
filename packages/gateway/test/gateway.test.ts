/**
 * 网关测试:mock 上游(OpenAI 兼容 SSE)驱动,无需真实 API Key。
 * 覆盖:URL/鉴权构造、SSE 解析、端到端 /api/interpret(服务端 RAG+Prompt 装配)。
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { ZiweiEngine } from '@ziwei/core';
import { DISCLAIMER } from '@ziwei/knowledge';
import { createGatewayServer } from '../src/server.js';
import { resolveProvider, upstreamRequest, type ProviderConfig } from '../src/providers.js';
import { streamChat } from '../src/stream.js';

// ---------------------------------------------------------------- mock 上游

interface CapturedRequest {
  auth?: string;
  apiKey?: string;
  url?: string;
  body?: { model: string; stream: boolean; messages: { role: string; content: string }[] };
}

const captured: CapturedRequest = {};
let upstreamCalls = 0;
let upstream: Server;
let upstreamPort = 0;

const SSE_CHUNKS = ['命宫廉贞破军,', '主开创与变革,', '行运喜化禄引动。'];

beforeAll(async () => {
  upstream = createServer((req, res) => {
    upstreamCalls += 1;
    captured.auth = req.headers.authorization;
    captured.apiKey = req.headers['api-key'] as string | undefined;
    captured.url = req.url;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      captured.body = JSON.parse(Buffer.concat(chunks).toString('utf-8'));
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      for (const text of SSE_CHUNKS) {
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`);
      }
      res.write('data: [DONE]\n\n');
      res.end();
    });
  });
  await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  upstreamPort = (upstream.address() as AddressInfo).port;
});

afterAll(() => {
  upstream.close();
});

const mockProvider = (): ProviderConfig => ({
  name: 'mock',
  kind: 'openai-compatible',
  baseUrl: `http://127.0.0.1:${upstreamPort}/v1`,
  apiKey: 'test-key-123',
  model: 'mock-model',
});

// ------------------------------------------------------------------- 单元

describe('供应商配置', () => {
  test('minimax/poe/litellm/custom 走 OpenAI 兼容,Bearer 鉴权', () => {
    const p = resolveProvider('minimax', { MINIMAX_API_KEY: 'k1' });
    expect(p.baseUrl).toBe('https://api.minimaxi.com/v1');
    const { url, headers } = upstreamRequest(p);
    expect(url).toBe('https://api.minimaxi.com/v1/chat/completions');
    expect(headers.authorization).toBe('Bearer k1');

    const poe = resolveProvider('poe', { POE_API_KEY: 'k2', POE_MODEL: 'GPT-5' });
    expect(upstreamRequest(poe).url).toBe('https://api.poe.com/v1/chat/completions');
    expect(poe.model).toBe('GPT-5');

    const lite = resolveProvider('litellm', { LITELLM_API_KEY: 'k3', LITELLM_BASE_URL: 'http://gw:4000/v1' });
    expect(upstreamRequest(lite).url).toBe('http://gw:4000/v1/chat/completions');
  });

  test('azure:deployments URL + api-version + api-key 头', () => {
    const p = resolveProvider('azure', {
      AZURE_OPENAI_ENDPOINT: 'https://res.openai.azure.com/',
      AZURE_OPENAI_API_KEY: 'ak',
      AZURE_OPENAI_DEPLOYMENT: 'gpt-4o-prod',
    });
    const { url, headers } = upstreamRequest(p);
    expect(url).toBe(
      'https://res.openai.azure.com/openai/deployments/gpt-4o-prod/chat/completions?api-version=2024-10-21',
    );
    expect(headers['api-key']).toBe('ak');
    expect(headers.authorization).toBeUndefined();
  });

  test('缺 Key 抛出明确错误', () => {
    expect(() => resolveProvider('minimax', {})).toThrow(/MINIMAX_API_KEY/);
  });
});

describe('流式适配', () => {
  test('SSE 增量完整还原,鉴权头正确送达上游', async () => {
    const parts: string[] = [];
    for await (const delta of streamChat(mockProvider(), {
      messages: [{ role: 'user', content: 'hi' }],
    })) {
      parts.push(delta);
    }
    expect(parts).toEqual(SSE_CHUNKS);
    expect(captured.auth).toBe('Bearer test-key-123');
    expect(captured.url).toBe('/v1/chat/completions');
    expect(captured.body?.stream).toBe(true);
    expect(captured.body?.model).toBe('mock-model');
  });
});

// ---------------------------------------------------------------- 端到端

describe('端到端 /api/interpret', () => {
  test('真实命盘 → 服务端装配 Prompt → SSE 输出', async () => {
    const gateway = createGatewayServer({ provider: mockProvider() });
    await new Promise<void>((resolve) => gateway.listen(0, '127.0.0.1', resolve));
    const port = (gateway.address() as AddressInfo).port;

    try {
      const chart = new ZiweiEngine().bySolar('2000-8-16', 2, 'female');
      const response = await fetch(`http://127.0.0.1:${port}/api/interpret`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chart, topics: ['career'], question: '事业方向如何?' }),
      });
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('text/event-stream');

      const raw = await response.text();
      const deltas = [...raw.matchAll(/data: (\{.*\})\n/g)].map(
        (m) => (JSON.parse(m[1]!) as { delta?: string }).delta ?? '',
      );
      expect(deltas.join('')).toBe(SSE_CHUNKS.join(''));
      expect(raw).toContain('data: [DONE]');

      // 服务端装配的 system prompt 送达上游:含免责声明与盘面事实;用户问题在 user 消息
      const system = captured.body?.messages.find((m) => m.role === 'system')?.content ?? '';
      expect(system).toContain(DISCLAIMER);
      expect(system).toContain('命宫在午');
      expect(captured.body?.messages.find((m) => m.role === 'user')?.content).toBe('事业方向如何?');
    } finally {
      gateway.close();
    }
  });

  test('system=bazi / both:服务端排八字并切换 Prompt;缓存键区分体系', async () => {
    const gateway = createGatewayServer({ provider: mockProvider() });
    await new Promise<void>((resolve) => gateway.listen(0, '127.0.0.1', resolve));
    const port = (gateway.address() as AddressInfo).port;
    try {
      const chart = new ZiweiEngine().bySolar('1990-1-15', 4, 'male');
      const post = (body: Record<string, unknown>) =>
        fetch(`http://127.0.0.1:${port}/api/interpret`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ chart, question: '日主旺衰如何?', ...body }),
        });

      const r1 = await post({ system: 'bazi', year: 2026, skill: 'bazi' });
      await r1.text();
      expect(r1.headers.get('x-cache')).toBe('miss');
      const sysBazi = captured.body?.messages.find((m) => m.role === 'system')?.content ?? '';
      expect(sysBazi).toContain('子平八字命理师');
      expect(sysBazi).toContain('八字:己巳 丁丑 庚辰 庚辰');
      expect(sysBazi).toContain('2026 流年丙午');
      expect(sysBazi).toContain('本次解读技法:八字命理');
      expect(sysBazi).not.toContain('命宫在');

      const r2 = await post({ system: 'both', year: 2026 });
      await r2.text();
      expect(r2.headers.get('x-cache')).toBe('miss'); // 体系不同 → 不共享缓存
      const sysBoth = captured.body?.messages.find((m) => m.role === 'system')?.content ?? '';
      expect(sysBoth).toContain('双系统互参');
      expect(sysBoth).toContain('八字(四柱)结构化事实');
      expect(sysBoth).toContain('命宫在');

      const r3 = await post({ system: 'both', year: 2026 });
      await r3.text();
      expect(r3.headers.get('x-cache')).toBe('hit');
    } finally {
      gateway.close();
    }
  });

  test('system=astro / all:服务端依 chart.meta.location 排星座盘;群盘附星座', async () => {
    const gateway = createGatewayServer({ provider: mockProvider() });
    await new Promise<void>((resolve) => gateway.listen(0, '127.0.0.1', resolve));
    const port = (gateway.address() as AddressInfo).port;
    try {
      const engine = new ZiweiEngine();
      const chart = engine.fromBirth({ year: 1990, month: 1, day: 15, hour: 8, minute: 30, gender: 'male', city: '北京' });
      const post = (body: Record<string, unknown>) =>
        fetch(`http://127.0.0.1:${port}/api/interpret`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ chart, question: '我的性格底色?', ...body }),
        });
      const sys = () => captured.body?.messages.find((m) => m.role === 'system')?.content ?? '';

      const r1 = await post({ system: 'astro', year: 2026, skill: 'astro' });
      await r1.text();
      expect(r1.status).toBe(200);
      expect(sys()).toContain('西洋占星师');
      expect(sys()).toContain('太阳摩羯座');
      expect(sys()).toContain('上升'); // 城市库给出纬度 → 有上升
      expect(sys()).toContain('2026 流年:小限');
      expect(sys()).not.toContain('命宫在');

      const r2 = await post({ system: 'all', year: 2026 });
      await r2.text();
      expect(r2.headers.get('x-cache')).toBe('miss');
      expect(sys()).toContain('兼通子平八字、兼通西洋占星');
      expect(sys()).toContain('# 星座(西洋占星)结构化事实');
      expect(sys()).toContain('# 八字(四柱)结构化事实');
      expect(sys()).toContain('命宫在');

      const other = engine.fromBirth({ year: 1992, month: 8, day: 16, hour: 11, gender: 'female', city: '上海' });
      const r3 = await post({ system: 'astro', label: '我', members: [{ label: '她', chart: other }] });
      await r3.text();
      expect(sys()).toContain('兼通西洋占星');
      expect(sys()).toContain('- 星座:太阳:我摩羯座 × 她狮子座');
      expect(sys()).not.toContain('八字:');

      // 未知 system 回退紫微
      await post({ system: 'nope' }).then((r) => r.text());
      expect(sys()).toContain('紫微斗数命理师');
      expect(sys()).not.toContain('星座(西洋占星)');
    } finally {
      gateway.close();
    }
  });

  test('members:服务端装配群盘 Prompt(称谓、关系矩阵),超员拒绝', async () => {
    const gateway = createGatewayServer({ provider: mockProvider() });
    await new Promise<void>((resolve) => gateway.listen(0, '127.0.0.1', resolve));
    const port = (gateway.address() as AddressInfo).port;
    try {
      const engine = new ZiweiEngine();
      const me = engine.bySolar('1990-1-15', 4, 'male');
      const dad = engine.bySolar('1962-5-20', 3, 'male');
      const mom = engine.bySolar('1965-9-8', 7, 'female');
      const post = (body: Record<string, unknown>) =>
        fetch(`http://127.0.0.1:${port}/api/interpret`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
      const r = await post({ chart: me, label: '我', members: [{ label: '父亲', chart: dad }, { label: '母亲', chart: mom }], question: '家庭关系?', skill: 'parents' });
      await r.text();
      expect(r.status).toBe(200);
      const system = captured.body?.messages.find((m) => m.role === 'system')?.content ?? '';
      expect(system).toContain('3 人群盘分析(我、父亲、母亲)');
      expect(system).toContain('| | 我 | 父亲 | 母亲 |');
      expect(system).toContain('### 我 × 父亲');
      expect(system).toContain('本次解读技法:父母孝亲');

      const tooMany = await post({ chart: me, members: Array.from({ length: 6 }, () => ({ chart: dad })) });
      expect(tooMany.status).toBe(400);
      const bad = await post({ chart: me, members: [{ chart: { palaces: [] } }] });
      expect(bad.status).toBe(400);
    } finally {
      gateway.close();
    }
  });

  test('解读缓存:同盘同问命中缓存,不再请求上游', async () => {
    const gateway = createGatewayServer({ provider: mockProvider() });
    await new Promise<void>((resolve) => gateway.listen(0, '127.0.0.1', resolve));
    const port = (gateway.address() as AddressInfo).port;
    try {
      const chart = new ZiweiEngine().bySolar('1988-4-12', 5, 'male');
      const post = () =>
        fetch(`http://127.0.0.1:${port}/api/interpret`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ chart, question: '整体如何?' }),
        });

      const callsBefore = upstreamCalls;
      const first = await post();
      const firstText = await first.text();
      expect(first.headers.get('x-cache')).toBe('miss');
      expect(upstreamCalls).toBe(callsBefore + 1);

      const second = await post();
      const secondText = await second.text();
      expect(second.headers.get('x-cache')).toBe('hit');
      expect(upstreamCalls).toBe(callsBefore + 1); // 未再打上游

      const textOf = (raw: string) =>
        [...raw.matchAll(/data: (\{.*\})\n/g)]
          .map((m) => (JSON.parse(m[1]!) as { delta?: string }).delta ?? '')
          .join('');
      expect(textOf(secondText)).toBe(textOf(firstText));

      // 不同问题 → 不同缓存键 → 再次回源
      await fetch(`http://127.0.0.1:${port}/api/interpret`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chart, question: '换个问题呢?' }),
      }).then((r) => r.text());
      expect(upstreamCalls).toBe(callsBefore + 2);

      const stats = (await (await fetch(`http://127.0.0.1:${port}/api/cache/stats`)).json()) as {
        entries: number;
        hits: number;
      };
      expect(stats.entries).toBe(2);
      expect(stats.hits).toBe(1);
    } finally {
      gateway.close();
    }
  });

  test('静态托管:工作台文件 + SPA 回退 + 路径穿越防护', async () => {
    const { mkdtempSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'ziwei-static-'));
    writeFileSync(join(dir, 'index.html'), '<html>工作台</html>');
    writeFileSync(join(dir, 'app.js'), 'console.log(1)');
    writeFileSync(join(dir, 'manifest.webmanifest'), '{"name":"紫析"}');
    writeFileSync(join(dir, 'shot.jpg'), 'jpeg');

    const gateway = createGatewayServer({ provider: mockProvider(), staticDir: dir });
    await new Promise<void>((resolve) => gateway.listen(0, '127.0.0.1', resolve));
    const port = (gateway.address() as AddressInfo).port;
    try {
      const index = await fetch(`http://127.0.0.1:${port}/`);
      expect(index.headers.get('content-type')).toContain('text/html');
      expect(await index.text()).toContain('工作台');

      const js = await fetch(`http://127.0.0.1:${port}/app.js`);
      expect(js.headers.get('content-type')).toContain('javascript');

      // PWA 文件带正确的类型(安装对话框要读 manifest 与截图)
      const manifest = await fetch(`http://127.0.0.1:${port}/manifest.webmanifest`);
      expect(manifest.headers.get('content-type')).toContain('application/manifest+json');
      expect(((await manifest.json()) as { name: string }).name).toBe('紫析');
      const shot = await fetch(`http://127.0.0.1:${port}/shot.jpg`);
      expect(shot.headers.get('content-type')).toBe('image/jpeg');

      // SPA 回退:未知深路径返回 index
      const deep = await fetch(`http://127.0.0.1:${port}/some/route`);
      expect(await deep.text()).toContain('工作台');

      // 穿越尝试不得逃出静态目录(命中回退而非系统文件)
      const traversal = await fetch(`http://127.0.0.1:${port}/..%2F..%2Fetc%2Fpasswd`);
      expect(await traversal.text()).toContain('工作台');

      // /api 前缀不受静态托管影响
      const health = await fetch(`http://127.0.0.1:${port}/api/health`);
      expect(((await health.json()) as { ok: boolean }).ok).toBe(true);
    } finally {
      gateway.close();
    }
  });

  test('技法与合盘:skill 注入方法论;chartB 触发合盘 Prompt', async () => {
    const gateway = createGatewayServer({ provider: mockProvider(), cache: null });
    await new Promise<void>((resolve) => gateway.listen(0, '127.0.0.1', resolve));
    const port = (gateway.address() as AddressInfo).port;
    try {
      const chart = new ZiweiEngine().bySolar('2000-8-16', 2, 'female');
      const chartB = new ZiweiEngine().bySolar('1998-3-16', 6, 'male');

      await fetch(`http://127.0.0.1:${port}/api/interpret`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chart, skill: 'marriage' }),
      }).then((r) => r.text());
      let system = captured.body?.messages.find((m) => m.role === 'system')?.content ?? '';
      expect(system).toContain('本次解读技法:姻缘婚恋');

      await fetch(`http://127.0.0.1:${port}/api/interpret`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chart, chartB }),
      }).then((r) => r.text());
      system = captured.body?.messages.find((m) => m.role === 'system')?.content ?? '';
      expect(system).toContain('双人合盘');
      expect(system).toContain('四化互飞明细');

      const bad = await fetch(`http://127.0.0.1:${port}/api/interpret`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chart, skill: 'no-such' }),
      });
      expect(bad.status).toBe(400);
    } finally {
      gateway.close();
    }
  });

  test('非法请求体返回 400', async () => {
    const gateway = createGatewayServer({ provider: mockProvider() });
    await new Promise<void>((resolve) => gateway.listen(0, '127.0.0.1', resolve));
    const port = (gateway.address() as AddressInfo).port;
    try {
      const bad = await fetch(`http://127.0.0.1:${port}/api/interpret`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chart: { palaces: [] } }),
      });
      expect(bad.status).toBe(400);
      const health = await fetch(`http://127.0.0.1:${port}/api/health`);
      expect(((await health.json()) as { ok: boolean }).ok).toBe(true);
    } finally {
      gateway.close();
    }
  });
});
