/** The app itself: loaded by main.tsx once the page is known to be the one that shows it. */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import { initPwa } from './lib/pwa.js';
import './styles.css';
import './zixi.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

// 网页 / PWA:安装入口、离线缓存与更新(Service Worker 只在生产构建里注册);原生 App 内注销 SW 并清除旧缓存
initPwa({ serviceWorker: import.meta.env.PROD });
