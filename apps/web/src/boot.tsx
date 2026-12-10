/** The app itself: loaded by main.tsx once the page is known to be the one that shows it. */
import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import { initPwa } from './lib/pwa.js';
import { dismissSplash } from './lib/splash.js';
import { captureInvite } from './lib/zixi-quota.js';
import './styles.css';
import './zixi.css';

// 好友的邀请链接(?invite=…):先记下,登录后再告知站点;并从地址栏中去掉
try {
  captureInvite();
} catch {
  /* the invitation is lost, the app is not */
}

/** Mounted after the app (and its error screen, if it fails): its effect runs once the app is on screen. */
function Drawn() {
  useEffect(() => dismissSplash(), []);
  return null;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
    <Drawn />
  </StrictMode>,
);

// 网页 / PWA:安装入口、离线缓存与更新(Service Worker 只在生产构建里注册);原生 App 内注销 SW 并清除旧缓存
initPwa({ serviceWorker: import.meta.env.PROD });
