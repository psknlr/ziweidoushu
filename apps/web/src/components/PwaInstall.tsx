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

/** 各平台「手动安装」的步骤(浏览器没有提供一键安装时显示) */
function manualSteps(platform: InstallPlatform): ReactNode[] {
  switch (platform) {
    case 'ios-safari':
      return [
        <>点 Safari 工具栏上的「分享」按钮 <IconShare size={15} className="inline-icon" />(iPhone 在底部,iPad 在右上角)</>,
        <>在弹出的菜单里向下找到「添加到主屏幕」</>,
        <>点右上角「添加」,主屏幕上就会出现「{APP_NAME}」图标</>,
      ];
    case 'ios-browser':
      return [
        <>点地址栏旁的「分享」按钮 <IconShare size={15} className="inline-icon" /></>,
        <>选择「添加到主屏幕」,再点「添加」</>,
        <>菜单里没有这一项时,请改用 Safari 打开本页再操作</>,
      ];
    case 'android':
      return [
        <>点浏览器右上角的菜单「⋮」</>,
        <>选择「安装应用」或「添加到主屏幕」</>,
        <>确认后,桌面上就会出现「{APP_NAME}」图标</>,
      ];
    case 'in-app':
      return [
        <>当前是在 App 的内置浏览器里打开的,这里无法安装</>,
        <>点右上角「…」选择「在浏览器中打开」(iPhone 用 Safari,安卓用 Chrome / Edge)</>,
        <>在浏览器里回到本页,再点「安装」</>,
      ];
    default:
      return [
        <>Chrome / Edge:点地址栏右侧的安装图标,或菜单 →「安装 {APP_NAME}」</>,
        <>Safari(macOS 14 及以上):菜单栏「文件」→「添加到程序坞」</>,
        <>其他浏览器(如 Firefox)的支持因系统与版本而异,建议换用上述浏览器</>,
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
  const steps = manualSteps(pwa.platform);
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
        <button type="button" className="icon-btn modal-close" aria-label="关闭" onClick={onClose}>
          <IconClose size={18} />
        </button>
        <h2 id="install-title">安装{APP_NAME}</h2>
        <p className="modal-text">
          装到主屏幕 / 桌面后,{APP_NAME}以独立窗口运行,启动更快;排盘、档案与历史对话离线也能用,数据仍只保存在本机。
        </p>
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
              <IconDownload size={16} /> 安装到本设备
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
              onClick={async () => toast((await copyText(location.href)) ? '链接已复制,到浏览器里粘贴打开' : '复制失败,请手动复制地址栏里的链接')}
            >
              复制本页链接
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
            不再提示
          </button>
          <span className="hint inline">之后可在「设置 → 应用与离线」里安装</span>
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

function installStatus(pwa: PwaState): string {
  if (pwa.standalone) return '已安装,正以独立应用运行';
  if (pwa.justInstalled) return '已安装,可从主屏幕 / 桌面打开';
  if (pwa.canPrompt) return '可以安装到本设备';
  if (pwa.platform === 'in-app') return '当前在 App 内置浏览器中,需换到系统浏览器安装';
  return '可按步骤添加到主屏幕 / 桌面';
}

interface PanelProps {
  /** 有解读正在生成:此时刷新页面会打断它 */
  busy: boolean;
}

export function PwaPanel({ busy }: PanelProps) {
  const pwa = usePwa();
  const [sheet, setSheet] = useState(false);
  const [checking, setChecking] = useState(false);
  const [updateMsg, setUpdateMsg] = useState('');
  const [storageMsg, setStorageMsg] = useState('');
  if (!pwa.web) return null;

  const check = async () => {
    setChecking(true);
    setUpdateMsg('');
    const result = await checkForUpdate();
    setChecking(false);
    setUpdateMsg(
      result === 'update'
        ? ''
        : result === 'current'
          ? '已是最新版本'
          : result === 'offline'
            ? '无法连接服务器,请联网后再试'
            : '当前环境没有启用离线缓存(开发模式或浏览器不支持),刷新页面即可得到最新版本',
    );
  };

  const persist = async () => {
    const ok = await requestPersistence();
    setStorageMsg(ok ? '' : '浏览器暂未批准。把应用安装到设备、或多使用几次后再试;重要数据请定期导出备份。');
  };

  const installed = pwa.standalone || pwa.justInstalled;
  const built = buildDate();

  return (
    <div className="panel">
      <h2>应用与离线</h2>
      <dl className="pwa-rows">
        <div className="pwa-row">
          <dt>安装</dt>
          <dd>
            <span className={installed ? 'state ok' : 'state'}>{installStatus(pwa)}</span>
            {!installed && (
              <button
                type="button"
                className="chip-btn accent"
                onClick={() => {
                  if (pwa.canPrompt) void runInstallPrompt();
                  else setSheet(true);
                }}
              >
                {pwa.canPrompt ? '安装应用' : '查看安装步骤'}
              </button>
            )}
          </dd>
        </div>
        <div className="pwa-row">
          <dt>离线使用</dt>
          <dd>
            <span className={pwa.offline === 'ready' ? 'state ok' : 'state'}>
              {pwa.offline === 'ready' ? '已就绪' : pwa.offline === 'pending' ? '正在准备离线资源…' : '当前环境未启用'}
            </span>
            <span className="pwa-note">
              {pwa.online ? '排盘、档案、历史对话可离线使用;AI 解读需要联网' : '当前处于离线状态:排盘、档案、历史对话可用,AI 解读需联网'}
            </span>
          </dd>
        </div>
        <div className="pwa-row">
          <dt>版本</dt>
          <dd>
            <span className="state">
              v{APP_VERSION}
              {built && ` · 构建于 ${built}`}
            </span>
            {pwa.updateReady ? (
              <button
                type="button"
                className="chip-btn accent"
                onClick={() => (busy ? toast('解读正在生成,完成后再更新,以免中断') : applyUpdate())}
              >
                新版本已就绪 · 立即更新
              </button>
            ) : (
              <button type="button" className="chip-btn" disabled={checking} onClick={() => void check()}>
                {checking ? '检查中…' : '检查更新'}
              </button>
            )}
            {updateMsg && <span className="pwa-note">{updateMsg}</span>}
          </dd>
        </div>
        <div className="pwa-row">
          <dt>数据存储</dt>
          <dd>
            <span className={pwa.persisted ? 'state ok' : 'state'}>
              {pwa.persisted === null ? '由浏览器管理' : pwa.persisted ? '已设为持久保存' : '未设为持久保存'}
            </span>
            {pwa.persisted === false && (
              <button type="button" className="chip-btn" onClick={() => void persist()}>
                申请持久保存
              </button>
            )}
            <span className="pwa-note">
              {pwa.persisted
                ? '浏览器不会在空间紧张时自动清理本站数据;换机或重装前仍请导出备份'
                : '未持久保存时,浏览器可能在存储空间紧张或长期不使用后清理本站数据,请定期导出备份'}
            </span>
            {storageMsg && <span className="pwa-note">{storageMsg}</span>}
          </dd>
        </div>
      </dl>
      {sheet && <InstallSheet onClose={() => setSheet(false)} />}
    </div>
  );
}
