/**
 * AI 解读网关 HTTP 服务(零外部依赖,node:http)。
 *
 * POST /api/interpret  { chart, members?, label?, topics?, question?, history?, system?, year?, temperature? } → SSE 流
 *   - system: ziwei | bazi | both | astro | all(星座盘由服务端依 chart.meta.location 重算)
 *   - 事件:{delta} 正文增量、{reasoning} 思考增量(推理型模型)、{error}、[DONE]
 *   - features 由服务端重算(不信任客户端分析结果)
 *   - RAG 检索 + 五要素 System Prompt 装配在服务端完成,Prompt 不出服务器
 * GET  /api/health     健康检查
 * GET  /api/providers  环境中已配置的供应商列表
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { analyze, astroFromAstrolabe, astroSignals, baziFromAstrolabe, type Astrolabe } from '@ziwei/core';
import {
  ALL_ENTRIES,
  ALL_SKILLS,
  isYearFocusSkill,
  resolveSkill,
  retrieveForReading,
  READING_MAX_PER_DIMENSION,
  buildSynastryPrompt,
  buildSystemPrompt,
  buildBaZiPrompt,
  buildAstroPrompt,
  buildGroupPrompt,
  analyzeGroup,
  compareCharts,
  MAX_GROUP_MEMBERS,
  PROMPT_VERSION,
  retrieveSignals,
  type GroupMember,
  type Topic,
} from '@ziwei/knowledge';
import { availableProviders, type ProviderConfig } from './providers.js';
import { streamChatDeltas } from './stream.js';
import { InterpretCache } from './cache.js';
import { buildMessages, sanitizeHistory } from './history.js';

export interface GatewayOptions {
  provider: ProviderConfig;
  /** 请求体上限,默认 2MB */
  maxBodyBytes?: number;
  /** 解读缓存;默认启用(500 条 / 24h TTL),传 null 关闭 */
  cache?: InterpretCache | null;
  /** 静态文件目录(工作台构建产物);设置后网关同时托管前端,单进程部署 */
  staticDir?: string;
}

interface InterpretBody {
  chart: Astrolabe;
  /** 传入第二张盘即为合盘模式 */
  chartB?: Astrolabe;
  /** 群盘:主盘 + 若干成员(带称谓),2~6 人任意组合 */
  members?: { label?: string; chart: Astrolabe }[];
  /** 主盘称谓(群盘用) */
  label?: string;
  /** 解读技法(单盘模式),15 技法之一,见 @ziwei/knowledge ALL_SKILLS */
  skill?: string;
  topics?: Topic[];
  question?: string;
  /** 多轮对话历史 [{role:'user'|'assistant', content}],服务端校验并截断 */
  history?: unknown;
  /** 命理体系:紫微(默认)/ 八字 / 紫微+八字 / 星座 / 三系统互参 */
  system?: 'ziwei' | 'bazi' | 'both' | 'astro' | 'all';
  /** 关注的流年(八字流年与大运定位;星座小限与过境) */
  year?: number;
  temperature?: number;
}

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'content-type',
};

export function createGatewayServer(options: GatewayOptions): Server {
  if (options.cache === undefined) options = { ...options, cache: new InterpretCache() };
  return createServer((req, res) => {
    void route(req, res, options).catch((error: unknown) => {
      if (!res.headersSent) {
        res.writeHead(500, { 'content-type': 'application/json', ...CORS_HEADERS });
        res.end(JSON.stringify({ error: String(error) }));
      } else {
        res.end();
      }
    });
  });
}

async function route(req: IncomingMessage, res: ServerResponse, options: GatewayOptions): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');

  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/health') {
    json(res, 200, { ok: true, provider: options.provider.name, model: options.provider.model });
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/providers') {
    json(res, 200, { active: options.provider.name, configured: availableProviders() });
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/cache/stats') {
    json(res, 200, options.cache ? options.cache.stats() : { disabled: true });
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/interpret') {
    await interpret(req, res, options);
    return;
  }
  if (req.method === 'GET' && options.staticDir && !url.pathname.startsWith('/api/')) {
    serveStatic(url.pathname, options.staticDir, res);
    return;
  }
  json(res, 404, { error: 'not found' });
}

// ------------------------------------------------------------ 静态文件托管

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  // PWA:manifest 与安装对话框里的截图
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function serveStatic(pathname: string, staticDir: string, res: ServerResponse): void {
  // normalize 后拒绝越界,防路径穿越
  const safe = normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let filePath = join(staticDir, safe);
  if (!filePath.startsWith(normalize(staticDir))) {
    json(res, 403, { error: 'forbidden' });
    return;
  }
  if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
    // SPA 回退:未知路径交给前端路由
    filePath = join(staticDir, 'index.html');
    if (!existsSync(filePath)) {
      json(res, 404, { error: 'not found' });
      return;
    }
  }
  const type = MIME[extname(filePath)] ?? 'application/octet-stream';
  res.writeHead(200, { 'content-type': type, ...CORS_HEADERS });
  createReadStream(filePath).pipe(res);
}

async function interpret(req: IncomingMessage, res: ServerResponse, options: GatewayOptions): Promise<void> {
  let body: InterpretBody;
  try {
    body = JSON.parse(await readBody(req, options.maxBodyBytes ?? 2 * 1024 * 1024)) as InterpretBody;
  } catch (error) {
    json(res, 400, { error: `请求体解析失败: ${String(error)}` });
    return;
  }
  const chart = body.chart;
  if (!chart?.palaces || chart.palaces.length !== 12 || !chart.meta?.school) {
    json(res, 400, { error: 'chart 字段缺失或不是合法星盘(需 12 宫与 meta.school)' });
    return;
  }

  if (body.chartB && (!body.chartB.palaces || body.chartB.palaces.length !== 12)) {
    json(res, 400, { error: 'chartB 不是合法星盘' });
    return;
  }
  const members = Array.isArray(body.members) ? body.members : [];
  if (members.length > MAX_GROUP_MEMBERS - 1) {
    json(res, 400, { error: `群盘最多 ${MAX_GROUP_MEMBERS} 人(含主盘)` });
    return;
  }
  for (const m of members) {
    if (!m?.chart?.palaces || m.chart.palaces.length !== 12 || !m.chart.meta?.school) {
      json(res, 400, { error: 'members 中含不合法星盘' });
      return;
    }
  }
  const SYSTEMS = ['ziwei', 'bazi', 'both', 'astro', 'all'] as const;
  const mode = (SYSTEMS as readonly string[]).includes(body.system ?? '') ? (body.system as (typeof SYSTEMS)[number]) : 'ziwei';
  // 单盘纯八字/纯星座:专题技法映射为该体系的同题技法(不把紫微宫位看法套到八字/星座盘)
  const single = members.length === 0 && !body.chartB;
  const skill = single ? resolveSkill(body.skill, mode) : body.skill ? ALL_SKILLS[body.skill] : undefined;
  if (body.skill && !skill) {
    json(res, 400, { error: `未知技法: ${body.skill}(可用: ${Object.keys(ALL_SKILLS).join(', ')})` });
    return;
  }

  const question =
    body.question?.trim() ||
    (members.length > 0
      ? '请依照输出结构,为这组人物做群盘分析。'
      : body.chartB
        ? '请依照输出结构,为两张命盘做合盘分析。'
        : '请依照输出结构,为这张命盘做整体解读。');
  const history = sanitizeHistory(body.history);

  // 缓存键用 chart 全量内容计算(不信任客户端 meta.chartHash,防跨用户投毒)
  const cacheKey = options.cache
    ? InterpretCache.key({
        chart: {
          a: chart,
          b: body.chartB,
          members: members.map((m) => ({ label: String(m.label ?? ''), chart: m.chart })),
          label: body.label,
          skill: body.skill,
          system: body.system ?? 'ziwei',
          year: body.year,
        },
        topics: body.topics,
        question,
        history,
        provider: options.provider.name,
        model: options.provider.model,
        promptVersion: PROMPT_VERSION,
      })
    : null;
  const cached = cacheKey && options.cache ? options.cache.get(cacheKey) : undefined;

  const sseHead = (hit: boolean) =>
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
      'x-cache': hit ? 'hit' : 'miss',
      ...CORS_HEADERS,
    });

  if (cached !== undefined) {
    sseHead(true);
    res.write(`data: ${JSON.stringify({ delta: cached, cached: true })}\n\n`);
    res.write('data: [DONE]\n\n');
    res.end();
    return;
  }

  // 服务端重算分析与检索:确定性部分不信任客户端
  let systemPrompt: string;
  const withBazi = mode === 'bazi' || mode === 'both' || mode === 'all';
  const withAstro = mode === 'astro' || mode === 'all';
  const year = typeof body.year === 'number' && Number.isFinite(body.year) ? Math.trunc(body.year) : undefined;
  const topics = body.topics ?? skill?.topics;
  if (members.length > 0) {
    const labelOf = (raw: unknown, fallback: string) => {
      const s = typeof raw === 'string' ? raw.trim().slice(0, 24) : '';
      return s || fallback;
    };
    const enrich = (c: Astrolabe) => ({
      ...(withBazi ? { bazi: baziFromAstrolabe(c) } : {}),
      ...(withAstro ? { astro: astroFromAstrolabe(c) } : {}),
    });
    const group: GroupMember[] = [
      { label: labelOf(body.label, '主盘'), chart, ...enrich(chart) },
      ...members.map((m, i) => ({ label: labelOf(m.label, `成员${i + 1}`), chart: m.chart, ...enrich(m.chart) })),
    ];
    const facts = analyzeGroup(group);
    const extraSignals = withAstro ? group.flatMap((m) => (m.astro ? astroSignals(m.astro) : [])) : [];
    const retrieved = retrieveSignals([...facts.signals, ...extraSignals], ALL_ENTRIES, { topics, limit: withAstro ? 16 : 12, maxPerDimension: READING_MAX_PER_DIMENSION });
    systemPrompt = buildGroupPrompt(facts, retrieved, { skill, withBazi, withAstro, year });
  } else if (body.chartB) {
    systemPrompt = buildSynastryPrompt(chart, body.chartB, compareCharts(chart, body.chartB));
  } else {
    const features = analyze(chart);
    // 检索与前端直连通道同源(retrieveForReading):本命按维度限额,指定流年时另配岁运/小限过境条目
    const reading = { topics, ...(year !== undefined ? { year } : {}), yearFocus: isYearFocusSkill(skill?.id) };
    if (mode === 'bazi') {
      const bazi = baziFromAstrolabe(chart);
      const retrieved = retrieveForReading({ system: 'bazi', bazi, ...reading });
      systemPrompt = buildBaZiPrompt(bazi, retrieved, { skill, year });
    } else if (mode === 'astro') {
      const astro = astroFromAstrolabe(chart);
      const retrieved = retrieveForReading({ system: 'astro', astro, ...reading });
      systemPrompt = buildAstroPrompt(astro, retrieved, { skill, year });
    } else if (mode === 'both' || mode === 'all') {
      const bazi = baziFromAstrolabe(chart);
      const astro = mode === 'all' ? astroFromAstrolabe(chart) : undefined;
      const retrieved = retrieveForReading({ system: mode, features, bazi, ...(astro ? { astro } : {}), ...reading });
      systemPrompt = buildSystemPrompt(chart, features, retrieved, { skill, bazi, year, ...(astro ? { astro } : {}) });
    } else {
      const retrieved = retrieveForReading({ system: 'ziwei', features, topics });
      systemPrompt = buildSystemPrompt(chart, features, retrieved, { skill });
    }
  }
  const messages = buildMessages(systemPrompt, history, question);

  sseHead(false);
  const parts: string[] = [];
  try {
    for await (const d of streamChatDeltas(options.provider, { messages, temperature: body.temperature })) {
      if (d.reasoning) res.write(`data: ${JSON.stringify({ reasoning: d.reasoning })}\n\n`);
      if (d.text) {
        parts.push(d.text);
        res.write(`data: ${JSON.stringify({ delta: d.text })}\n\n`);
      }
    }
    res.write('data: [DONE]\n\n');
    // 仅完整成功的流才入缓存
    if (cacheKey && options.cache && parts.length > 0) {
      options.cache.set(cacheKey, parts.join(''));
    }
  } catch (error) {
    res.write(`data: ${JSON.stringify({ error: String(error) })}\n\n`);
  }
  res.end();
}

function readBody(req: IncomingMessage, limit: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error(`请求体超过 ${limit} 字节上限`));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    req.on('error', reject);
  });
}

function json(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...CORS_HEADERS });
  res.end(JSON.stringify(payload));
}
