/**
 * iOS 启动画面。
 *
 * iOS 不读 manifest 的 background_color / icons 来生成启动画面,只认 <link rel="apple-touch-startup-image">,
 * 而且要求图片尺寸与设备屏幕像素完全一致。与其为每一代 iPhone / iPad 各放一张静态图(十几张、几 MB,
 * 还会被打进原生安装包),这里在用户「添加到主屏幕」之前,按当前设备的屏幕尺寸用 canvas 现画一张,
 * 与页面的启动画面(index.html #splash、splash.css)和 App 的启动图同一个样子:
 * 夜色渐变与紫色光晕、标志、「紫析」字标、一道金线、口号「知己，悦活」与英文、底部的出品方。
 * 画不出来(老系统、内存不足)时静默放弃,结果只是启动时短暂显示纯色背景。
 */
import logoUrl from '../assets/logo-splash.webp';
import { APP_NAME, APP_PUBLISHER_SHORT, APP_SLOGAN } from './brand.js';

const SERIF = '"Songti SC", "STSong", "Noto Serif CJK SC", "Noto Serif SC", serif';
const SANS = '-apple-system, "PingFang SC", "Helvetica Neue", sans-serif';

/** 逐字绘制以留出字距(canvas 的 letterSpacing 在旧版 Safari 上不可用),整行居中于 cx */
function spaced(ctx: CanvasRenderingContext2D, text: string, cx: number, y: number, gap: number): void {
  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + gap * (chars.length - 1);
  let x = cx - total / 2;
  ctx.textAlign = 'left';
  chars.forEach((ch, i) => {
    ctx.fillText(ch, x, y);
    x += widths[i]! + gap;
  });
}

export function render(icon: HTMLImageElement, width: number, height: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');

  // 夜色:自上而下的渐变,标志后方一团紫色光晕
  const ground = ctx.createLinearGradient(0, 0, width * 0.09, height);
  ground.addColorStop(0, '#15122f');
  ground.addColorStop(0.46, '#0d0e1e');
  ground.addColorStop(1, '#090a17');
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, width, height);
  const short = Math.min(width, height);
  const long = Math.max(width, height);
  const glow = ctx.createRadialGradient(width / 2, height * 0.38, 0, width / 2, height * 0.38, long * 0.7);
  glow.addColorStop(0, 'rgba(120, 92, 224, 0.24)');
  glow.addColorStop(0.66, 'rgba(120, 92, 224, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // 标志与它的光环
  const size = Math.round(short * 0.3);
  const markY = Math.round(height * 0.45 - size * 1.05);
  const aura = ctx.createRadialGradient(width / 2, markY + size / 2, 0, width / 2, markY + size / 2, size * 0.92);
  aura.addColorStop(0, 'rgba(190, 120, 255, 0.34)');
  aura.addColorStop(0.55, 'rgba(190, 120, 255, 0.08)');
  aura.addColorStop(0.74, 'rgba(190, 120, 255, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, markY - size, width, size * 3);
  ctx.drawImage(icon, Math.round((width - size) / 2), markY, size, size);

  ctx.textBaseline = 'top';
  // 字标
  const name = Math.round(size * 0.34);
  ctx.font = `700 ${name}px ${SERIF}`;
  ctx.fillStyle = '#efe2bd';
  let y = markY + size + Math.round(size * 0.24);
  spaced(ctx, APP_NAME, width / 2, y, name * 0.44);
  // 金线
  y += Math.round(name * 1.1 + size * 0.17);
  const rule = ctx.createLinearGradient(width / 2 - size * 0.2, 0, width / 2 + size * 0.2, 0);
  rule.addColorStop(0, 'rgba(212, 185, 130, 0)');
  rule.addColorStop(0.5, '#ecd9a8');
  rule.addColorStop(1, 'rgba(212, 185, 130, 0)');
  ctx.fillStyle = rule;
  ctx.fillRect(Math.round(width / 2 - size * 0.2), y, Math.round(size * 0.4), Math.max(1, Math.round(short / 400)));
  // 口号与英文
  y += Math.round(size * 0.15);
  const slogan = Math.round(size * 0.18);
  ctx.font = `400 ${slogan}px ${SERIF}`;
  ctx.fillStyle = '#e9e7f2';
  spaced(ctx, APP_SLOGAN.zh, width / 2, y, slogan * 0.24);
  y += Math.round(slogan * 1.3 + size * 0.09);
  const en = Math.round(size * 0.085);
  ctx.font = `500 ${en}px ${SANS}`;
  ctx.fillStyle = '#8f90c0';
  spaced(ctx, APP_SLOGAN.en.replace('. ', ' · ').replace(/\.$/, '').toUpperCase(), width / 2, y, en * 0.3);
  // 出品方
  const foot = Math.round(short * 0.028);
  ctx.font = `400 ${foot}px ${SANS}`;
  ctx.fillStyle = '#5f6190';
  spaced(ctx, APP_PUBLISHER_SHORT, width / 2, height - Math.round(short * 0.07) - foot, foot * 0.24);
  return canvas.toDataURL('image/png');
}

/** 生成并挂上竖屏 / 横屏两张启动图(仅 iOS、且尚未装到主屏幕时调用) */
export async function installIosStartupImage(): Promise<void> {
  if (document.querySelector('link[rel="apple-touch-startup-image"]')) return;
  const icon = new Image();
  icon.src = logoUrl;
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
