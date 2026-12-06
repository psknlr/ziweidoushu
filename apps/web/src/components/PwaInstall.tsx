/**
 * PWA 相关界面:
 * - InstallSheet:安装说明弹窗(有一键安装就给按钮;iOS / 其他浏览器给出对应步骤);
 * - PwaPanel:设置页的「应用与离线」——安装状态、离线资源、版本与更新、数据持久存储。
 * 状态与动作都在 lib/pwa.ts;原生 App 里不渲染这些内容。
 */
import { useState, type ReactNode } from 'react';
import { APP_NAME } from '../lib/brand.js';
import { APP_VERSION, BUILD_TIME } from '../lib/build-info.js';
import { copyText } from '../lib/clipboard.js';
import { getLang, tr, useLang, type Lang, type Text } from '../lib/i18n.js';
import {
  applyUpdate,
  checkForUpdate,
  dismissInstallHint,
  promptInstall,
  requestPersistence,
  usePwa,
  type InstallPlatform,
  type PwaState,
} from '../lib/pwa.js';
import { toast } from '../lib/toast.js';
import { IconClose, IconDownload, IconShare } from './Icons.js';

const T = {
  close: { en: 'Close', zh: '关闭' },
  installTitle: { en: 'Install ZiXi', zh: `安装${APP_NAME}` },
  installLead: {
    en: 'Once it is on your home screen or desktop, ZiXi runs in its own window and starts faster. Charts, profiles and past conversations work offline too. Installing changes nothing about where your data is kept.',
    zh: `装到主屏幕 / 桌面后,${APP_NAME}以独立窗口运行,启动更快;排盘、档案与历史对话离线也能用。安装不会改变数据的保存位置。`,
  },
  installHere: { en: 'Install on this device', zh: '安装到本设备' },
  linkCopied: { en: 'Link copied. Paste it into your browser to open this page.', zh: '链接已复制,到浏览器里粘贴打开' },
  linkFailed: { en: 'Could not copy. Please copy the link from the address bar yourself.', zh: '复制失败,请手动复制地址栏里的链接' },
  copyLink: { en: 'Copy the link to this page', zh: '复制本页链接' },
  noHint: { en: 'Do not show again', zh: '不再提示' },
  installLater: { en: 'To install later, go to You → Settings → App and offline', zh: '之后可在「设置 → 应用与离线」里安装' },
  statusStandalone: { en: 'Installed, running as a standalone app', zh: '已安装,正以独立应用运行' },
  statusInstalled: { en: 'Installed: open it from your home screen or desktop', zh: '已安装,可从主屏幕 / 桌面打开' },
  statusCanPrompt: { en: 'Can be installed on this device', zh: '可以安装到本设备' },
  statusInApp: { en: 'This is an app’s built-in browser: switch to the system browser to install', zh: '当前在 App 内置浏览器中,需换到系统浏览器安装' },
  statusManual: { en: 'Can be added to your home screen or desktop in a few steps', zh: '可按步骤添加到主屏幕 / 桌面' },
  upToDate: { en: 'You have the latest version', zh: '已是最新版本' },
  updateOffline: { en: 'Could not reach the server. Connect to the internet and try again.', zh: '无法连接服务器,请联网后再试' },
  noCache: {
    en: 'Offline caching is not active here (development mode, or the browser does not support it). Reload the page to get the latest version.',
    zh: '当前环境没有启用离线缓存(开发模式或浏览器不支持),刷新页面即可得到最新版本',
  },
  persistDenied: {
    en: 'The browser has not granted this yet. Try again after installing the app on your device or using it a few more times, and export a backup of important data regularly.',
    zh: '浏览器暂未批准。把应用安装到设备、或多使用几次后再试;重要数据请定期导出备份。',
  },
  panelTitle: { en: 'App and offline', zh: '应用与离线' },
  rowInstall: { en: 'Installation', zh: '安装' },
  installApp: { en: 'Install app', zh: '安装应用' },
  showSteps: { en: 'Show install steps', zh: '查看安装步骤' },
  rowOffline: { en: 'Offline use', zh: '离线使用' },
  offlineReady: { en: 'Ready', zh: '已就绪' },
  offlinePending: { en: 'Preparing offline resources…', zh: '正在准备离线资源…' },
  offlineOff: { en: 'Not active here', zh: '当前环境未启用' },
  offlineNote: {
    en: 'Charts, profiles and past conversations work offline; new answers need a connection',
    zh: '排盘、档案、历史对话可离线使用;AI 解读需要联网',
  },
  offlineNow: {
    en: 'You are offline: charts, profiles and past conversations are available; new answers need a connection',
    zh: '当前处于离线状态:排盘、档案、历史对话可用,AI 解读需联网',
  },
  rowVersion: { en: 'Version', zh: '版本' },
  busyUpdate: { en: 'An answer is being written: update once it finishes, so it is not interrupted.', zh: '解读正在生成,完成后再更新,以免中断' },
  updateNow: { en: 'New version ready · Update now', zh: '新版本已就绪 · 立即更新' },
  checkingUpdate: { en: 'Checking…', zh: '检查中…' },
  checkUpdate: { en: 'Check for updates', zh: '检查更新' },
  rowStorage: { en: 'Data storage', zh: '数据存储' },
  storageBrowser: { en: 'Managed by the browser', zh: '由浏览器管理' },
  storagePersisted: { en: 'Persistent storage is on', zh: '已设为持久保存' },
  storageNotPersisted: { en: 'Persistent storage is off', zh: '未设为持久保存' },
  requestPersist: { en: 'Request persistent storage', zh: '申请持久保存' },
  persistedNote: {
    en: 'The browser will not clear this site’s data when space runs low. Still export a backup before changing device or reinstalling.',
    zh: '浏览器不会在空间紧张时自动清理本站数据;换机或重装前仍请导出备份',
  },
  notPersistedNote: {
    en: 'Without persistent storage, the browser may clear this site’s data when space runs low or after a long time without use. Export a backup regularly.',
    zh: '未持久保存时,浏览器可能在存储空间紧张或长期不使用后清理本站数据,请定期导出备份',
  },
} satisfies Record<string, Text>;

/** 各平台「手动安装」的步骤(浏览器没有提供一键安装时显示) */
function manualSteps(platform: InstallPlatform, lang: Lang): ReactNode[] {
  switch (platform) {
    case 'ios-safari':
      return lang === 'zh'
        ? [
            <>点 Safari 工具栏上的「分享」按钮 <IconShare size={15} className="inline-icon" />(iPhone 在底部,iPad 在右上角)</>,
            <>在弹出的菜单里向下找到「添加到主屏幕」</>,
            <>点右上角「添加」,主屏幕上就会出现「{APP_NAME}」图标</>,
          ]
        : [
            <>Tap the “Share” button <IconShare size={15} className="inline-icon" /> in the Safari toolbar (at the bottom on iPhone, in the top right on iPad)</>,
            <>Scroll down the menu to “Add to Home Screen”</>,
            <>Tap “Add” in the top right, and the ZiXi icon appears on your home screen</>,
          ];
    case 'ios-browser':
      return lang === 'zh'
        ? [
            <>点地址栏旁的「分享」按钮 <IconShare size={15} className="inline-icon" /></>,
            <>选择「添加到主屏幕」,再点「添加」</>,
            <>菜单里没有这一项时,请改用 Safari 打开本页再操作</>,
          ]
        : [
            <>Next to the address bar, tap the “Share” button <IconShare size={15} className="inline-icon" /></>,
            <>Choose “Add to Home Screen”, then tap “Add”</>,
            <>If the menu has no such item, open this page in Safari and add it from there</>,
          ];
    case 'android':
      return lang === 'zh'
        ? [
            <>点浏览器右上角的菜单「⋮」</>,
            <>选择「安装应用」或「添加到主屏幕」</>,
            <>确认后,桌面上就会出现「{APP_NAME}」图标</>,
          ]
        : [
            <>Open the browser menu “⋮” in the top right</>,
            <>Choose “Install app” or “Add to Home screen”</>,
            <>Once you confirm, the ZiXi icon appears on your home screen</>,
          ];
    case 'in-app':
      return lang === 'zh'
        ? [
            <>当前是在 App 的内置浏览器里打开的,这里无法安装</>,
            <>点右上角「…」选择「在浏览器中打开」(iPhone 用 Safari,安卓用 Chrome / Edge)</>,
            <>在浏览器里回到本页,再点「安装」</>,
          ]
        : [
            <>This page is open in an app’s built-in browser, which cannot install ZiXi</>,
            <>Tap “…” in the top right and choose “Open in browser” (Safari on iPhone, Chrome or Edge on Android)</>,
            <>Back on this page in the browser, tap “Install”</>,
          ];
    default:
      return lang === 'zh'
        ? [
            <>Chrome / Edge:点地址栏右侧的安装图标,或菜单 →「安装 {APP_NAME}」</>,
            <>Safari(macOS 14 及以上):菜单栏「文件」→「添加到程序坞」</>,
            <>其他浏览器(如 Firefox)的支持因系统与版本而异,建议换用上述浏览器</>,
          ]
        : [
            <>Chrome / Edge: click the install icon at the right of the address bar, or choose “Install ZiXi” in the menu</>,
            <>Safari (macOS 14 or later): in the menu bar, choose “File” → “Add to Dock”</>,
            <>Support in other browsers (such as Firefox) varies by system and version, so one of the browsers above is the safer choice</>,
          ];
  }
}

/** 触发一键安装,并把结果告诉用户;返回是否已交给浏览器处理 */
export async function runInstallPrompt(): Promise<boolean> {
  const outcome = await promptInstall();
  if (outcome === 'unavailable') return false;
  // 用户在系统对话框里点了取消:不再在页头提示(设置页仍可安装)
  if (outcome === 'dismissed') dismissInstallHint();
  return true;
}

export function InstallSheet({ onClose }: { onClose: () => void }) {
  const pwa = usePwa();
  const lang = useLang();
  const t = (text: Text) => tr(lang, text);
  const steps = manualSteps(pwa.platform, lang);
  return (
    <div
      className="modal-mask"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-title"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div className="modal panel install-sheet">
        <button type="button" className="icon-btn modal-close" aria-label={t(T.close)} onClick={onClose}>
          <IconClose size={18} />
        </button>
        <h2 id="install-title">{t(T.installTitle)}</h2>
        <p className="modal-text">{t(T.installLead)}</p>
        {pwa.canPrompt ? (
          <div className="btn-row modal-actions">
            <button
              type="button"
              className="btn primary"
              autoFocus
              onClick={() => {
                void runInstallPrompt();
                onClose();
              }}
            >
              <IconDownload size={16} /> {t(T.installHere)}
            </button>
          </div>
        ) : (
          <ol className="install-steps">
            {steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        )}
        {pwa.platform === 'in-app' && (
          <div className="btn-row modal-actions">
            <button
              type="button"
              className="btn ghost"
              onClick={async () => toast(tr(getLang(), (await copyText(location.href)) ? T.linkCopied : T.linkFailed))}
            >
              {t(T.copyLink)}
            </button>
          </div>
        )}
        <div className="install-foot">
          <button
            type="button"
            className="chip-btn"
            onClick={() => {
              dismissInstallHint();
              onClose();
            }}
          >
            {t(T.noHint)}
          </button>
          <span className="hint inline">{t(T.installLater)}</span>
        </div>
      </div>
    </div>
  );
}

const buildDate = (): string => {
  if (!BUILD_TIME) return '';
  const d = new Date(BUILD_TIME);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function installStatus(pwa: PwaState): Text {
  if (pwa.standalone) return T.statusStandalone;
  if (pwa.justInstalled) return T.statusInstalled;
  if (pwa.canPrompt) return T.statusCanPrompt;
  if (pwa.platform === 'in-app') return T.statusInApp;
  return T.statusManual;
}

interface PanelProps {
  /** 有解读正在生成:此时刷新页面会打断它 */
  busy: boolean;
}

export function PwaPanel({ busy }: PanelProps) {
  const pwa = usePwa();
  const lang = useLang();
  const t = (text: Text) => tr(lang, text);
  const [sheet, setSheet] = useState(false);
  const [checking, setChecking] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<Text | null>(null);
  const [storageMsg, setStorageMsg] = useState<Text | null>(null);
  if (!pwa.web) return null;

  const check = async () => {
    setChecking(true);
    setUpdateMsg(null);
    const result = await checkForUpdate();
    setChecking(false);
    setUpdateMsg(
      result === 'update'
        ? null
        : result === 'current'
          ? T.upToDate
          : result === 'offline'
            ? T.updateOffline
            : T.noCache,
    );
  };

  const persist = async () => {
    const ok = await requestPersistence();
    setStorageMsg(ok ? null : T.persistDenied);
  };

  const installed = pwa.standalone || pwa.justInstalled;
  const built = buildDate();

  return (
    <div className="panel">
      <h2>{t(T.panelTitle)}</h2>
      <dl className="pwa-rows">
        <div className="pwa-row">
          <dt>{t(T.rowInstall)}</dt>
          <dd>
            <span className={installed ? 'state ok' : 'state'}>{t(installStatus(pwa))}</span>
            {!installed && (
              <button
                type="button"
                className="chip-btn accent"
                onClick={() => {
                  if (pwa.canPrompt) void runInstallPrompt();
                  else setSheet(true);
                }}
              >
                {pwa.canPrompt ? t(T.installApp) : t(T.showSteps)}
              </button>
            )}
          </dd>
        </div>
        <div className="pwa-row">
          <dt>{t(T.rowOffline)}</dt>
          <dd>
            <span className={pwa.offline === 'ready' ? 'state ok' : 'state'}>
              {pwa.offline === 'ready' ? t(T.offlineReady) : pwa.offline === 'pending' ? t(T.offlinePending) : t(T.offlineOff)}
            </span>
            <span className="pwa-note">{pwa.online ? t(T.offlineNote) : t(T.offlineNow)}</span>
          </dd>
        </div>
        <div className="pwa-row">
          <dt>{t(T.rowVersion)}</dt>
          <dd>
            <span className="state">
              v{APP_VERSION}
              {built && (lang === 'zh' ? ` · 构建于 ${built}` : ` · built ${built}`)}
            </span>
            {pwa.updateReady ? (
              <button
                type="button"
                className="chip-btn accent"
                onClick={() => (busy ? toast(t(T.busyUpdate)) : applyUpdate())}
              >
                {t(T.updateNow)}
              </button>
            ) : (
              <button type="button" className="chip-btn" disabled={checking} onClick={() => void check()}>
                {checking ? t(T.checkingUpdate) : t(T.checkUpdate)}
              </button>
            )}
            {updateMsg && <span className="pwa-note">{t(updateMsg)}</span>}
          </dd>
        </div>
        <div className="pwa-row">
          <dt>{t(T.rowStorage)}</dt>
          <dd>
            <span className={pwa.persisted ? 'state ok' : 'state'}>
              {pwa.persisted === null ? t(T.storageBrowser) : pwa.persisted ? t(T.storagePersisted) : t(T.storageNotPersisted)}
            </span>
            {pwa.persisted === false && (
              <button type="button" className="chip-btn" onClick={() => void persist()}>
                {t(T.requestPersist)}
              </button>
            )}
            <span className="pwa-note">{pwa.persisted ? t(T.persistedNote) : t(T.notPersistedNote)}</span>
            {storageMsg && <span className="pwa-note">{t(storageMsg)}</span>}
          </dd>
        </div>
      </dl>
      {sheet && <InstallSheet onClose={() => setSheet(false)} />}
    </div>
  );
}
