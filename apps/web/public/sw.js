/**
 * Service Worker(仅网页 / PWA 使用;原生 App 内由 lib/pwa.ts 注销,资源本就在安装包里)。
 *
 * 构建时 vite.config.ts 的 sw-assets 插件把 __BUILD_ID__ 换成本次构建号、把预缓存清单换成 dist 里的实际文件,
 * 因此 sw.js 的内容随版本变化 → 浏览器检测到更新 → 安装新 SW。
 *
 * 安装:把整套应用外壳(index.html、脚本、样式、图标、manifest)一次性写入本版本的缓存。
 *   首次访问结束后就能完全离线打开,不必「先在线用过第二次」。
 * 更新:新 SW 装好后**等待**,不抢占正在使用的页面(页面里可能有正在生成的解读、没存档的命盘)。
 *   页面(lib/pwa.ts)发现有等待中的版本后:构建号与自己相同 → 让它静默接管;不同 → 提示用户「更新」,
 *   用户点了才 skipWaiting 并刷新。全部页面关闭后重新打开,新版本也会自然生效。
 * 取数策略:
 *   页面导航      网络优先(在线时总能看到最新部署),4 秒无响应或离线 → 本版本预缓存的外壳;
 *   /assets/      带内容哈希、永不变化 → 缓存优先;
 *   其余同源资源  先用缓存、后台更新;
 *   /api/、跨域、非 GET、/screenshots/ 一律不接管。
 * 原生 App 内(见下方 NATIVE_SHELL):不缓存、不接管,只做一件事——把自己和旧缓存清掉。
 */
const BUILD_ID = '__BUILD_ID__';
const CACHE = `ziwei-${BUILD_ID}`;
const PRECACHE = /*__PRECACHE__*/ [];
const NAV_TIMEOUT_MS = 4000;

const SCOPE = new URL(self.registration.scope);
const SHELL_URL = new URL('index.html', SCOPE).href;

/**
 * Capacitor Android 的 WebView 以 https://localhost 提供安装包里的页面,那里本不该有 Service Worker。
 * 会在这个源下装上本文件的,只有 0.1.0.12 及以前的旧版 App:它们注册过「缓存优先」的 SW,覆盖安装后仍拿旧缓存顶替新界面。
 * 这种情况下不走「等待 → 提示更新」的流程(旧页面不懂这套约定),而是立即接管、删缓存、注销自己,并把旧页面刷新成安装包里的新版本。
 */
const NATIVE_SHELL = SCOPE.protocol === 'https:' && SCOPE.hostname === 'localhost' && SCOPE.port === '';

self.addEventListener('install', (event) => {
  if (NATIVE_SHELL) {
    self.skipWaiting();
    return;
  }
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // 带哈希的文件内容不可变,可以走 HTTP 缓存;其余(index.html、图标等)绕过 HTTP 缓存,确保取到这一版
      await cache.addAll(
        PRECACHE.map((path) => new Request(new URL(path, SCOPE).href, { cache: path.startsWith('assets/') ? 'default' : 'reload' })),
      );
    })(),
  );
});

self.addEventListener('activate', (event) => {
  if (NATIVE_SHELL) {
    const cleanup = (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('ziwei')).map((k) => caches.delete(k)));
      await self.clients.claim();
      await self.registration.unregister();
    })();
    event.waitUntil(cleanup);
    // 刷新旧页面必须在 waitUntil 之外:导航请求要等激活结束才会派发,在里面等待 navigate 会互相等待
    cleanup
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((windows) => windows.forEach((client) => client.navigate(client.url).catch(() => undefined)))
      .catch(() => undefined);
    return;
  }
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('ziwei') && k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (type === 'GET_BUILD_ID') {
    const port = event.ports && event.ports[0];
    if (port) port.postMessage({ buildId: BUILD_ID });
  }
});

/** 只缓存完整、同源、成功的响应 */
const cacheable = (response) => response.ok && response.status === 200 && response.type === 'basic';
/** 有的服务器把不存在的文件回退成入口页(SPA fallback,状态码仍是 200):别把一页 HTML 当成脚本或样式存下来 */
const isHtml = (response) => (response.headers.get('content-type') || '').includes('text/html');

async function navigate(request) {
  const cache = await caches.open(CACHE);
  const shell = await cache.match(SHELL_URL);
  // 没有外壳可回退(理论上只出现在预缓存清单为空的开发构建):老老实实走网络
  if (!shell) return fetch(request);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NAV_TIMEOUT_MS);
  try {
    const response = await fetch(request, { cache: 'no-store', signal: controller.signal });
    // 服务器错误(5xx)时外壳比错误页有用;404 等照常返回
    return response.status >= 500 ? shell : response;
  } catch {
    return shell;
  } finally {
    clearTimeout(timer);
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (cacheable(response) && !isHtml(response)) await cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(event) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(event.request);
  const refresh = fetch(event.request).then(async (response) => {
    if (cacheable(response)) await cache.put(event.request, response.clone());
    return response;
  });
  if (!cached) return refresh;
  event.waitUntil(refresh.catch(() => undefined));
  return cached;
}

self.addEventListener('fetch', (event) => {
  if (NATIVE_SHELL) return;
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;
  const path = url.pathname.slice(SCOPE.pathname.length);
  if (path.startsWith('api/') || path.includes('/api/') || path.startsWith('screenshots/') || path === 'sw.js') return;
  // 账户接口(zixi.impf.ai 上由站点 Worker 转给 TaoChronos 账户服务):登录状态绝不能进缓存,
  // 否则退出登录后页面仍会读到旧的「已登录」回答
  if (path.startsWith('auth/') || path === 'account' || path.startsWith('account/')) return;

  if (request.mode === 'navigate') {
    // 只有应用入口算「页面」;直接打开某张图片之类的导航原样放行
    if (path === '' || path === 'index.html') event.respondWith(navigate(request));
    return;
  }
  if (path.startsWith('assets/')) {
    event.respondWith(cacheFirst(request));
    return;
  }
  event.respondWith(staleWhileRevalidate(event));
});
