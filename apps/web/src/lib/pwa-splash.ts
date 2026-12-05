/**
 * iOS 启动画面。
 *
 * iOS 不读 manifest 的 background_color / icons 来生成启动画面,只认 <link rel="apple-touch-startup-image">,
 * 而且要求图片尺寸与设备屏幕像素完全一致。与其为每一代 iPhone / iPad 各放一张静态图(十几张、几 MB,
 * 还会被打进原生安装包),这里在用户「添加到主屏幕」之前,按当前设备的屏幕尺寸用 canvas 现画一张:
 * 夜色底 + 居中的应用图标 + 「紫析」字标,以 data URL 写进 <head>。
 * 画不出来(老系统、内存不足)时静默放弃,结果只是启动时短暂显示纯色背景。
 */
import { APP_NAME } from './brand.js';

const BACKGROUND = '#0d0e1e';
const WORDMARK = '#efe2bd';

function render(icon: HTMLImageElement, width: number, height: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, width, height);

  const short = Math.min(width, height);
  const size = Math.round(short * 0.26);
  const centerY = height * 0.44;
  ctx.drawImage(icon, Math.round((width - size) / 2), Math.round(centerY - size / 2), size, size);

  // 字标:逐字绘制以留出字距(canvas 的 letterSpacing 在旧版 Safari 上不可用)
  const fontSize = Math.round(size * 0.3);
  ctx.font = `600 ${fontSize}px "Songti SC", "STSong", "Noto Serif CJK SC", "Noto Serif SC", serif`;
  ctx.fillStyle = WORDMARK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const chars = [...APP_NAME];
  const step = fontSize * 1.5;
  const baseY = Math.round(centerY + size / 2 + fontSize * 0.9);
  chars.forEach((ch, i) => ctx.fillText(ch, width / 2 + (i - (chars.length - 1) / 2) * step, baseY));
  return canvas.toDataURL('image/png');
}

/** 生成并挂上竖屏 / 横屏两张启动图(仅 iOS、且尚未装到主屏幕时调用) */
export async function installIosStartupImage(): Promise<void> {
  if (document.querySelector('link[rel="apple-touch-startup-image"]')) return;
  const icon = new Image();
  icon.src = 'icon-512.png';
  await icon.decode();

  const ratio = window.devicePixelRatio || 1;
  const short = Math.round(Math.min(screen.width, screen.height) * ratio);
  const long = Math.round(Math.max(screen.width, screen.height) * ratio);
  const add = (media: string, href: string) => {
    const link = document.createElement('link');
    link.rel = 'apple-touch-startup-image';
    link.media = media;
    link.href = href;
    document.head.appendChild(link);
  };
  add('screen and (orientation: portrait)', render(icon, short, long));
  add('screen and (orientation: landscape)', render(icon, long, short));
}
