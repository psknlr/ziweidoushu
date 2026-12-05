/**
 * 构建期使用(vite.config.ts 的 sw-assets 插件):从 dist 的文件清单里挑出 Service Worker 要预缓存的「应用外壳」。
 *
 * 外壳 = 离线打开应用所必需的文件:入口页、带哈希的脚本与样式、manifest、页面内用到的小图标。
 * 不预缓存:sw.js 自身、source map、只在「安装」那一刻由系统读取的大图标与截图(用到时再按需缓存),
 * 这样每次发版用户只多下载真正变化的部分。
 */
const ALWAYS = new Set(['index.html', 'manifest.webmanifest', 'favicon.png', 'icon-192.png']);

export function precacheList(files: readonly string[]): string[] {
  const picked = new Set<string>();
  for (const raw of files) {
    const file = raw.replace(/\\/g, '/').replace(/^\.?\//, '');
    if (!file || file.endsWith('.map') || file.split('/').some((part) => part.startsWith('.'))) continue;
    if (ALWAYS.has(file) || file.startsWith('assets/')) picked.add(file);
  }
  // 入口页排最前,其余按名称排序:同一批文件总是得到同一份清单
  return [...picked].sort((a, b) => (a === 'index.html' ? -1 : b === 'index.html' ? 1 : a < b ? -1 : a > b ? 1 : 0));
}

const BUILD_ID_TOKEN = '__BUILD_ID__';
const PRECACHE_TOKEN = '/*__PRECACHE__*/ []';

/** 把构建号与预缓存清单写进 sw.js 模板;模板里缺少占位符时抛错(宁可构建失败,也不发布一个不会缓存的 SW) */
export function renderServiceWorker(template: string, buildId: string, files: readonly string[]): string {
  if (!template.includes(BUILD_ID_TOKEN) || !template.includes(PRECACHE_TOKEN)) {
    throw new Error('sw.js 模板缺少 __BUILD_ID__ 或 /*__PRECACHE__*/ [] 占位符');
  }
  return template.replaceAll(BUILD_ID_TOKEN, buildId).replace(PRECACHE_TOKEN, JSON.stringify(precacheList(files)));
}
