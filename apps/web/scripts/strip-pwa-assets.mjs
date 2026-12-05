/**
 * Capacitor 钩子:`cap copy` / `cap sync` 把 dist 拷进原生工程之后运行(package.json 的 capacitor:copy:after)。
 *
 * 删掉只有网页版(PWA)才用得到的文件,免得白白打进 APK / IPA:
 * 安装对话框的预览截图、manifest 专用的 maskable 图标与快捷方式图标。
 *
 * 保留 sw.js 与 manifest:0.1.0.12 及以前的旧版 App 覆盖升级时,要靠安装包里这份新的 sw.js 清掉旧缓存(见 docs/android.md)。
 */
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const root = process.env.CAPACITOR_ROOT_DIR ?? process.cwd();
const platform = process.env.CAPACITOR_PLATFORM_NAME ?? '';
const publicDirs = { android: 'android/app/src/main/assets/public', ios: 'ios/App/App/public' };
const publicDir = publicDirs[platform] ? join(root, publicDirs[platform]) : null;

const PWA_ONLY = [/^screenshots$/, /^icon-maskable-\d+\.png$/, /^shortcut-[\w-]+\.png$/];

if (publicDir && existsSync(publicDir)) {
  const removed = readdirSync(publicDir).filter((name) => PWA_ONLY.some((pattern) => pattern.test(name)));
  for (const name of removed) rmSync(join(publicDir, name), { recursive: true, force: true });
  if (removed.length) console.log(`[strip-pwa-assets] ${platform}: removed ${removed.join(', ')}`);
}
