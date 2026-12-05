import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Android / iOS 封装配置(Capacitor)。
 * 排盘/档案/合盘全部离线运行于 WebView;AI 走直连(App 内置入 Key)或远程网关。
 * 构建步骤见 docs/android.md 与 docs/ios.md。
 */
const config: CapacitorConfig = {
  appId: 'com.ziwei.workbench',
  // 桌面显示名;appId 保持不变,旧版(紫微斗数工作台)可直接覆盖升级
  appName: '紫析',
  webDir: 'dist',
  // WebView 底色与页面一致:启动与回弹(overscroll)时不闪白
  backgroundColor: '#0d0e1e',
  android: {
    allowMixedContent: false,
  },
  ios: {
    // 页面自行用 env(safe-area-inset-*) 避让刘海与底部横条
    contentInset: 'never',
  },
};

export default config;
