/**
 * 构建信息:由 vite.config.ts 的 define 注入;单元测试等没有注入的环境下回退到占位值。
 * BUILD_ID 与 sw.js 里的构建号是同一个值,页面据此判断「等待中的 Service Worker 是不是我这一版」。
 */
declare const __APP_VERSION__: string | undefined;
declare const __BUILD_ID__: string | undefined;
declare const __BUILD_TIME__: string | undefined;

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0-dev';
export const BUILD_ID: string = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';
export const BUILD_TIME: string = typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : '';
