import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderServiceWorker } from './src/lib/sw-precache';

const PKG_VERSION = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version: string }).version;
/** 版本号:CI 注入(如 0.4.0.15),否则取 package.json */
const APP_VERSION = process.env.VITE_APP_VERSION ?? PKG_VERSION;
const BUILD_TIME = new Date().toISOString();
/** 构建号:版本号 + 时间戳,保证每次构建唯一 */
const BUILD_ID = `${APP_VERSION}-${Date.now().toString(36)}`;

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));

/**
 * 构建结束后改写 dist/sw.js:
 * - __BUILD_ID__ → 本次构建号:sw.js 内容随版本变化,浏览器才会安装新 SW 并清理旧缓存;
 * - 预缓存清单 → dist 里的应用外壳文件:SW 安装时一次缓存齐,首次访问后即可完全离线。
 */
function swAssets(): Plugin {
  let outDir = 'dist';
  return {
    name: 'sw-assets',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const file = join(outDir, 'sw.js');
      if (!existsSync(file)) return;
      const files = walk(outDir).map((f) => relative(outDir, f));
      writeFileSync(file, renderServiceWorker(readFileSync(file, 'utf-8'), BUILD_ID, files));
    },
  };
}

/**
 * main.tsx 先判断这一页该不该显示应用(安装包里可能要先转去在线版,见 src/lib/app-enter.ts),再用 import() 载入应用本体。
 * 这样构建出的 index.html 就不再点名应用的脚本与样式,浏览器要等 main 跑完才去取。这里把它们作为预加载写回页面:
 * 与 main 同时取回,首屏不多等一个来回。
 */
function preloadApp(): Plugin {
  let base = '/';
  return {
    name: 'preload-app',
    apply: 'build',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const boot = Object.values(ctx.bundle ?? {}).find((c) => c.type === 'chunk' && c.isDynamicEntry && /\/src\/boot\.tsx$/.test(c.facadeModuleId ?? ''));
        if (!boot || boot.type !== 'chunk') return html;
        const scripts = [boot.fileName, ...boot.imports].filter((file) => !html.includes(file));
        const styles = [...((boot as { viteMetadata?: { importedCss?: Set<string> } }).viteMetadata?.importedCss ?? [])].filter((file) => !html.includes(file));
        return {
          html,
          tags: [
            ...scripts.map((file) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: base + file }, injectTo: 'head' as const })),
            ...styles.map((file) => ({ tag: 'link', attrs: { rel: 'stylesheet', crossorigin: true, href: base + file }, injectTo: 'head' as const })),
          ],
        };
      },
    },
  };
}

export default defineConfig({
  // GitHub Pages 等子路径部署时由 CI 注入 VITE_BASE(如 /ziweidoushu/)
  base: process.env.VITE_BASE ?? '/',
  plugins: [react(), preloadApp(), swAssets()],
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __BUILD_ID__: JSON.stringify(BUILD_ID),
    __BUILD_TIME__: JSON.stringify(BUILD_TIME),
  },
  resolve: {
    alias: {
      '@ziwei/core': fileURLToPath(new URL('../../packages/core/src/index.ts', import.meta.url)),
      '@ziwei/knowledge': fileURLToPath(new URL('../../packages/knowledge/src/index.ts', import.meta.url)),
      '@ziwei/nutrition': fileURLToPath(new URL('../../packages/nutrition/src/index.ts', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: {
      // AI 解读走本地网关(npm run gateway),Key 永不进前端
      '/api': 'http://127.0.0.1:8787',
    },
  },
});
