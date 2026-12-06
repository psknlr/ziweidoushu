import { readFileSync } from 'node:fs';
import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Android / iOS 封装配置(Capacitor)。
 *
 * 安装包里带着整套应用;启动后它打开在线版 https://zixi.impf.ai(账号登录、真人验证、Tao-R1 服务与云端对话历史
 * 都只在这个地址下工作),连不上时改用包内的本机副本(见 src/lib/app-shell.ts 与 docs/android.md、docs/ios.md)。
 *
 * - server.allowNavigation:在线版在 App 的 WebView 里打开;别的网址仍交给系统浏览器。
 * - server.errorPath:在线版打不开时显示包内的 app-offline.html,它转到本机副本。
 * - appendUserAgent:在线版据此知道自己运行在 App 里(ZiXiApp/<版本> <平台>),并显示安装包的版本。
 *
 * 构建步骤见 docs/android.md 与 docs/ios.md。
 */

/** 安装包版本:CI 注入(如 0.8.0.31),否则取 package.json(cap 命令在 apps/web 下运行) */
const version = (): string => {
  if (process.env.VITE_APP_VERSION) return process.env.VITE_APP_VERSION;
  try {
    return (JSON.parse(readFileSync('package.json', 'utf-8')) as { version: string }).version;
  } catch {
    return '0';
  }
};
const mark = (platform: 'android' | 'ios'): string => `ZiXiApp/${version().replace(/[^\w.-]/g, '')} ${platform}`;

const config: CapacitorConfig = {
  appId: 'com.ziwei.workbench',
  // 桌面显示名;appId 保持不变,旧版(紫微斗数工作台)可直接覆盖升级
  appName: '紫析',
  webDir: 'dist',
  // WebView 底色与页面一致:启动与回弹(overscroll)时不闪白
  backgroundColor: '#0d0e1e',
  server: {
    allowNavigation: ['zixi.impf.ai'],
    errorPath: 'app-offline.html',
  },
  android: {
    allowMixedContent: false,
    appendUserAgent: mark('android'),
  },
  ios: {
    // 页面自行用 env(safe-area-inset-*) 避让刘海与底部横条
    contentInset: 'never',
    appendUserAgent: mark('ios'),
  },
};

export default config;
