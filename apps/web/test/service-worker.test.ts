/**
 * Service Worker 的缓存规则:把真实的 public/sw.js(经过与构建相同的改写)放进一个最小的假环境里运行。
 * 真实浏览器里的安装 / 离线 / 更新流程另有端到端验证;这里守住的是「哪些请求怎么取」这张规则表。
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { renderServiceWorker } from '../src/lib/sw-precache.js';

const SCOPE = 'https://example.org/app/';
const BUILD = 'test-1';
const DIST = ['index.html', 'assets/app-1a2b.js', 'assets/app-3c4d.css', 'manifest.webmanifest', 'favicon.png', 'icon-192.png', 'icon-512.png', 'sw.js'];
const TEMPLATE = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf-8');

interface FakeResponse {
  ok: boolean;
  status: number;
  type: string;
  body: string;
  headers: { get(name: string): string | null };
  clone(): FakeResponse;
}
const respond = (body: string, status = 200, type = 'basic', contentType = 'application/octet-stream'): FakeResponse => ({
  ok: status >= 200 && status < 300,
  status,
  type,
  body,
  headers: { get: (name) => (name.toLowerCase() === 'content-type' ? contentType : null) },
  clone() {
    return respond(body, status, type, contentType);
  },
});

interface FakeRequest {
  url: string;
  method?: string;
  mode?: string;
  cache?: string;
}
type Input = string | FakeRequest;
const urlOf = (input: Input) => (typeof input === 'string' ? input : input.url);

type Handler = (url: string, init: { cache?: string; signal?: AbortSignal }) => FakeResponse | Promise<FakeResponse>;

function boot(options: { handler?: Handler; caches?: Record<string, Record<string, string>>; scope?: string; windows?: string[] } = {}) {
  const scope = options.scope ?? SCOPE;
  const calls: { url: string; cache?: string }[] = [];
  let handler: Handler = options.handler ?? ((url) => respond(`net:${url}`));
  const fetchFake = async (input: Input, init: { cache?: string; signal?: AbortSignal } = {}) => {
    const url = urlOf(input);
    const cache = init.cache ?? (typeof input === 'string' ? undefined : input.cache);
    calls.push({ url, cache });
    return handler(url, { cache, signal: init.signal });
  };

  const stores = new Map<string, Map<string, FakeResponse>>();
  for (const [name, entries] of Object.entries(options.caches ?? {})) {
    stores.set(name, new Map(Object.entries(entries).map(([url, body]) => [url, respond(body)])));
  }
  const open = async (name: string) => {
    let store = stores.get(name);
    if (!store) stores.set(name, (store = new Map()));
    const s = store;
    return {
      match: async (input: Input) => s.get(urlOf(input)),
      put: async (input: Input, response: FakeResponse) => void s.set(urlOf(input), response),
      addAll: async (inputs: Input[]) => {
        const fetched = await Promise.all(
          inputs.map(async (input) => {
            const response = await fetchFake(input);
            if (!response.ok) throw new TypeError(`precache failed: ${urlOf(input)}`);
            return [urlOf(input), response] as const;
          }),
        );
        for (const [url, response] of fetched) s.set(url, response);
      },
    };
  };
  const cachesFake = { open, keys: async () => [...stores.keys()], delete: async (name: string) => stores.delete(name) };

  const listeners = new Map<string, (event: never) => void>();
  const navigated: string[] = [];
  const windows = (options.windows ?? []).map((url) => ({ url, navigate: async (to: string) => void navigated.push(to) }));
  const self = {
    registration: { scope, unregister: vi.fn(async () => true) },
    addEventListener: (type: string, fn: (event: never) => void) => void listeners.set(type, fn),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn(async () => undefined), matchAll: vi.fn(async () => windows) },
  };
  // sw.js 只通过这三个名字接触宿主环境;其余(URL、Request、AbortController、定时器)用运行时自带的
  new Function('self', 'caches', 'fetch', renderServiceWorker(TEMPLATE, BUILD, DIST))(self, cachesFake, fetchFake);

  const lifecycle = async (type: 'install' | 'activate') => {
    const pending: Promise<unknown>[] = [];
    listeners.get(type)?.({ waitUntil: (p: Promise<unknown>) => void pending.push(p) } as never);
    await Promise.all(pending);
  };

  /** 派发一次 fetch 事件;handled=false 表示 SW 没有接管(交还给浏览器) */
  const request = (path: string, init: { method?: string; mode?: string } = {}) => {
    let response: Promise<FakeResponse> | undefined;
    const background: Promise<unknown>[] = [];
    const req: FakeRequest = { url: new URL(path, scope).href, method: init.method ?? 'GET', mode: init.mode ?? 'no-cors' };
    listeners.get('fetch')?.({
      request: req,
      respondWith: (p: Promise<FakeResponse>) => void (response = p),
      waitUntil: (p: Promise<unknown>) => void background.push(p),
    } as never);
    return { handled: response !== undefined, response, background };
  };

  return {
    self,
    calls,
    stores,
    navigated,
    lifecycle,
    request,
    message: (data: unknown, ports: { postMessage: (m: unknown) => void }[] = []) => listeners.get('message')?.({ data, ports } as never),
    setHandler: (h: Handler) => void (handler = h),
    cache: () => stores.get(`ziwei-${BUILD}`),
  };
}

const offline: Handler = () => {
  throw new TypeError('Failed to fetch');
};
const at = (path: string) => new URL(path, SCOPE).href;

afterEach(() => {
  vi.useRealTimers();
});

describe('安装与激活', () => {
  test('安装时一次缓存齐应用外壳,不抢占正在使用的页面', async () => {
    const sw = boot();
    await sw.lifecycle('install');
    expect([...(sw.cache()?.keys() ?? [])]).toEqual(
      ['index.html', 'assets/app-1a2b.js', 'assets/app-3c4d.css', 'favicon.png', 'icon-192.png', 'manifest.webmanifest'].map(at),
    );
    expect(sw.self.skipWaiting).not.toHaveBeenCalled();
  });

  test('入口页等不带哈希的文件绕过 HTTP 缓存;带哈希的文件可以复用', async () => {
    const sw = boot();
    await sw.lifecycle('install');
    const mode = (path: string) => sw.calls.find((c) => c.url === at(path))?.cache;
    expect(mode('index.html')).toBe('reload');
    expect(mode('manifest.webmanifest')).toBe('reload');
    expect(mode('assets/app-1a2b.js')).toBe('default');
  });

  test('任何一个文件取不到 → 安装失败,旧版本继续服务(不会留下半套缓存的新版本)', async () => {
    const sw = boot({ handler: (url) => (url.endsWith('app-3c4d.css') ? respond('', 404) : respond('ok')) });
    await expect(sw.lifecycle('install')).rejects.toThrow(/precache failed/);
    expect(sw.cache()?.size ?? 0).toBe(0);
  });

  test('激活时清掉旧版本的缓存,不碰别人的缓存,并接管已打开的页面', async () => {
    const sw = boot({ caches: { 'ziwei-0.3.0-old': { [at('index.html')]: 'old' }, 'ziwei-v2': {}, 'other-app': { x: 'y' } } });
    await sw.lifecycle('install');
    await sw.lifecycle('activate');
    expect([...sw.stores.keys()].sort()).toEqual(['other-app', `ziwei-${BUILD}`]);
    expect(sw.self.clients.claim).toHaveBeenCalledTimes(1);
  });
});

describe('与页面的约定', () => {
  test('GET_BUILD_ID 返回构建号;SKIP_WAITING 才让新版本接管', () => {
    const sw = boot();
    const port = { postMessage: vi.fn() };
    sw.message({ type: 'GET_BUILD_ID' }, [port]);
    expect(port.postMessage).toHaveBeenCalledWith({ buildId: BUILD });
    expect(sw.self.skipWaiting).not.toHaveBeenCalled();

    sw.message({ type: 'SKIP_WAITING' });
    expect(sw.self.skipWaiting).toHaveBeenCalledTimes(1);
  });

  test('忽略不认识的消息', () => {
    const sw = boot();
    sw.message(null);
    sw.message({ type: 'SOMETHING_ELSE' });
    sw.message('SKIP_WAITING');
    expect(sw.self.skipWaiting).not.toHaveBeenCalled();
  });
});

describe('页面导航:网络优先,离线回退到外壳', () => {
  const installed = async (handler?: Handler) => {
    const sw = boot({ handler: (url) => respond(`precached:${url}`) });
    await sw.lifecycle('install');
    sw.calls.length = 0;
    if (handler) sw.setHandler(handler);
    return sw;
  };

  test('在线:返回服务器上的最新页面,且不经过 HTTP 缓存', async () => {
    const sw = await installed(() => respond('fresh'));
    const { handled, response } = sw.request('', { mode: 'navigate' });
    expect(handled).toBe(true);
    expect((await response)?.body).toBe('fresh');
    expect(sw.calls).toEqual([{ url: SCOPE, cache: 'no-store' }]);
  });

  test('离线:返回预缓存的外壳(带查询参数的入口同样)', async () => {
    const sw = await installed(offline);
    expect((await sw.request('', { mode: 'navigate' }).response)?.body).toBe(`precached:${at('index.html')}`);
    expect((await sw.request('?view=agent', { mode: 'navigate' }).response)?.body).toBe(`precached:${at('index.html')}`);
    expect((await sw.request('index.html', { mode: 'navigate' }).response)?.body).toBe(`precached:${at('index.html')}`);
  });

  test('服务器出错(5xx)时用外壳;404 照常返回', async () => {
    const sw = await installed(() => respond('bad gateway', 502));
    expect((await sw.request('', { mode: 'navigate' }).response)?.body).toBe(`precached:${at('index.html')}`);
    sw.setHandler(() => respond('not found', 404));
    expect((await sw.request('', { mode: 'navigate' }).response)?.body).toBe('not found');
  });

  test('网络 4 秒没有响应:不让用户对着白屏等,先给外壳', async () => {
    vi.useFakeTimers();
    const sw = await installed(
      (_url, { signal }) =>
        new Promise<FakeResponse>((_resolve, reject) => {
          signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        }),
    );
    const { response } = sw.request('', { mode: 'navigate' });
    let settled = false;
    void response?.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(3900);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect((await response)?.body).toBe(`precached:${at('index.html')}`);
  });

  test('在线拿到的页面不会覆盖预缓存的外壳(外壳必须与同一版本的脚本配套)', async () => {
    const sw = await installed(() => respond('newer deploy'));
    await sw.request('', { mode: 'navigate' }).response;
    expect(sw.cache()?.get(at('index.html'))?.body).toBe(`precached:${at('index.html')}`);
  });

  test('没有外壳可回退时(未安装完成)老实走网络', async () => {
    const sw = boot({ handler: () => respond('plain') });
    expect((await sw.request('', { mode: 'navigate' }).response)?.body).toBe('plain');
  });

  test('只有应用入口算页面:直接打开某个文件的导航不接管', async () => {
    const sw = await installed();
    expect(sw.request('icon-512.png', { mode: 'navigate' }).handled).toBe(false);
    expect(sw.request('docs/readme.html', { mode: 'navigate' }).handled).toBe(false);
  });
});

describe('静态资源', () => {
  test('带哈希的文件缓存优先:预缓存过的不再请求网络', async () => {
    const sw = boot({ handler: (url) => respond(`precached:${url}`) });
    await sw.lifecycle('install');
    sw.calls.length = 0;
    sw.setHandler(offline);
    expect((await sw.request('assets/app-1a2b.js').response)?.body).toBe(`precached:${at('assets/app-1a2b.js')}`);
    expect(sw.calls).toEqual([]);
  });

  test('没缓存过的哈希文件取一次后入库;失败的响应不入库', async () => {
    const sw = boot();
    await sw.lifecycle('install');
    sw.setHandler(() => respond('chunk'));
    expect((await sw.request('assets/lazy-9z.js').response)?.body).toBe('chunk');
    expect(sw.cache()?.get(at('assets/lazy-9z.js'))?.body).toBe('chunk');

    sw.setHandler(() => respond('gone', 404));
    expect((await sw.request('assets/missing-0.js').response)?.status).toBe(404);
    expect(sw.cache()?.has(at('assets/missing-0.js'))).toBe(false);
  });

  test('服务器把缺失的哈希文件回退成入口页(200 的 HTML)时,不把它当脚本存下来', async () => {
    const sw = boot();
    await sw.lifecycle('install');
    sw.setHandler(() => respond('<html>入口页</html>', 200, 'basic', 'text/html; charset=utf-8'));
    expect((await sw.request('assets/old-build-7x.js').response)?.body).toBe('<html>入口页</html>');
    expect(sw.cache()?.has(at('assets/old-build-7x.js'))).toBe(false);
  });

  test('其余同源文件先用缓存、后台更新', async () => {
    const sw = boot({ handler: () => respond('v1') });
    await sw.lifecycle('install');
    sw.setHandler(() => respond('v2'));
    const first = sw.request('icon-192.png');
    expect((await first.response)?.body).toBe('v1');
    expect(first.background).toHaveLength(1);
    await Promise.all(first.background);
    expect((await sw.request('icon-192.png').response)?.body).toBe('v2');
  });

  test('先用缓存时,后台更新失败不影响这次返回', async () => {
    const sw = boot({ handler: () => respond('v1') });
    await sw.lifecycle('install');
    sw.setHandler(offline);
    const hit = sw.request('favicon.png');
    expect((await hit.response)?.body).toBe('v1');
    await expect(Promise.all(hit.background)).resolves.toBeDefined();
  });

  test('没缓存过的同源文件走网络并入库(如安装时系统读取的大图标)', async () => {
    const sw = boot();
    await sw.lifecycle('install');
    sw.setHandler(() => respond('big icon'));
    expect((await sw.request('icon-512.png').response)?.body).toBe('big icon');
    expect(sw.cache()?.get(at('icon-512.png'))?.body).toBe('big icon');
  });
});

describe('不接管的请求', () => {
  test('接口、非 GET、跨域、作用域之外、截图与 sw.js 自身', async () => {
    const sw = boot();
    await sw.lifecycle('install');
    sw.calls.length = 0;
    expect(sw.request('api/chat').handled).toBe(false);
    expect(sw.request('v1/api/models').handled).toBe(false);
    expect(sw.request('assets/app-1a2b.js', { method: 'POST' }).handled).toBe(false);
    expect(sw.request('https://api.example.com/v1/chat/completions').handled).toBe(false);
    expect(sw.request('https://example.org/other/index.html', { mode: 'navigate' }).handled).toBe(false);
    expect(sw.request('screenshots/phone-chart.jpg').handled).toBe(false);
    expect(sw.request('sw.js').handled).toBe(false);
    // 账户接口:登录状态不能被缓存后重放
    expect(sw.request('auth/me').handled).toBe(false);
    expect(sw.request('auth/config').handled).toBe(false);
    expect(sw.request('account').handled).toBe(false);
    expect(sw.request('account/passkeys').handled).toBe(false);
    expect(sw.calls).toEqual([]);
  });
});

describe('原生 App 内(https://localhost):只负责把自己清掉', () => {
  const APP = 'https://localhost/';
  const legacy = () =>
    boot({
      scope: APP,
      windows: [APP],
      caches: { 'ziwei-v1': { [APP]: 'old page', [`${APP}assets/old.js`]: 'old script' }, 'other-app': { x: 'y' } },
    });

  test('安装时立即接管,不预缓存任何东西', async () => {
    const sw = legacy();
    await sw.lifecycle('install');
    expect(sw.self.skipWaiting).toHaveBeenCalledTimes(1);
    expect(sw.calls).toEqual([]);
    expect([...sw.stores.keys()].sort()).toEqual(['other-app', 'ziwei-v1']);
  });

  test('激活时删掉全部旧缓存、注销自己,并把旧页面刷新一次', async () => {
    const sw = legacy();
    await sw.lifecycle('install');
    await sw.lifecycle('activate');
    expect([...sw.stores.keys()]).toEqual(['other-app']);
    expect(sw.self.registration.unregister).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(sw.navigated).toEqual([APP]));
  });

  test('不接管任何请求:页面与脚本都直接来自安装包', async () => {
    const sw = legacy();
    await sw.lifecycle('install');
    await sw.lifecycle('activate');
    expect(sw.request('', { mode: 'navigate' }).handled).toBe(false);
    expect(sw.request('assets/app-1a2b.js').handled).toBe(false);
    expect(sw.request('icon-192.png').handled).toBe(false);
  });

  test('只认 Capacitor 的源:本机开发与预览(带端口或 http)仍按网页处理', async () => {
    for (const scope of ['http://localhost/', 'https://localhost:5173/', 'http://localhost:4173/app/', 'https://localhost.example.org/']) {
      const sw = boot({ scope });
      await sw.lifecycle('install');
      expect(sw.self.skipWaiting, scope).not.toHaveBeenCalled();
      expect(sw.stores.get(`ziwei-${BUILD}`)?.size, scope).toBe(6);
      await sw.lifecycle('activate');
      expect(sw.self.registration.unregister, scope).not.toHaveBeenCalled();
    }
  });
});
