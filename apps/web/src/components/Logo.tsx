/**
 * 品牌 Logo「紫玉璧」:
 * 一枚紫玉(紫罗兰翡翠)玉璧 —— 璧以礼天,圆环即周天;璧孔正中一点暖光,是居中不动的紫微星。
 * 质感只用渐变与少量柔化:左上乳白的透光区、右下深紫的色根、几缕棉絮纹理、一道弧形高光。
 * 纯 SVG,随处内嵌;PWA / App 图标与启动图由同一设计导出。
 */
import { useId } from 'react';

const RING =
  'M 7 32 a 25 25 0 1 0 50 0 a 25 25 0 1 0 -50 0 Z M 19.8 32 a 12.2 12.2 0 1 1 24.4 0 a 12.2 12.2 0 1 1 -24.4 0 Z';
const STAR = 'M 32 23.7 Q 33.17 30.83 40.3 32 Q 33.17 33.17 32 40.3 Q 30.83 33.17 23.7 32 Q 30.83 30.83 32 23.7 Z';

export function Logo({ size = 34 }: { size?: number }) {
  // 同页可能出现多个 Logo(页头、对话空状态):渐变 / 滤镜 id 逐实例唯一
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const u = (name: string) => `url(#${id}${name})`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label="紫析" role="img">
      <defs>
        <linearGradient id={`${id}body`} x1="0.14" y1="0.06" x2="0.88" y2="0.96">
          <stop offset="0" stopColor="#f4ecff" />
          <stop offset="0.24" stopColor="#d9c8f8" />
          <stop offset="0.54" stopColor="#b094ea" />
          <stop offset="0.82" stopColor="#7d5dcf" />
          <stop offset="1" stopColor="#5f41b4" />
        </linearGradient>
        <radialGradient id={`${id}glow`} cx="0.72" cy="0.76" r="0.36">
          <stop offset="0" stopColor="#fbe6ff" stopOpacity="0.7" />
          <stop offset="0.6" stopColor="#e7c8ff" stopOpacity="0.18" />
          <stop offset="1" stopColor="#e7c8ff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}milk`} cx="0.24" cy="0.3" r="0.4">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.56" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}rim`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.8" stopColor="#3b2385" stopOpacity="0" />
          <stop offset="1" stopColor="#3b2385" stopOpacity="0.34" />
        </radialGradient>
        <radialGradient id={`${id}hole`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.55" stopColor="#3b2385" stopOpacity="0.4" />
          <stop offset="1" stopColor="#3b2385" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}star`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fffef8" />
          <stop offset="0.6" stopColor="#fdf0cf" />
          <stop offset="1" stopColor="#ecd29a" />
        </radialGradient>
        <filter id={`${id}b1`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.2" /></filter>
        <filter id={`${id}b2`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="0.7" /></filter>
        <filter id={`${id}b3`} x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="2.6" /></filter>
        <clipPath id={`${id}clip`}><path d={RING} clipRule="evenodd" /></clipPath>
      </defs>
      <g clipPath={u('clip')}>
        <rect width="64" height="64" fill={u('body')} />
        <rect width="64" height="64" fill={u('milk')} />
        {/* 棉絮与色带 */}
        <g filter={u('b1')} fill="none" strokeLinecap="round">
          <path d="M5 33 C 13 24, 21 30, 29 15 S 49 5, 60 13" stroke="#ffffff" strokeWidth="2" opacity="0.5" />
          <path d="M8 45 C 17 39, 25 51, 39 45 S 55 34, 61 37" stroke="#5a37b4" strokeWidth="3.4" opacity="0.34" />
          <path d="M24 61 C 32 53, 45 57, 57 46" stroke="#f3d6ff" strokeWidth="2" opacity="0.5" />
          <path d="M44 9 C 50 16, 55 20, 57 30" stroke="#c9d2ff" strokeWidth="2.4" opacity="0.4" />
        </g>
        <rect width="64" height="64" fill={u('glow')} />
        <circle cx="32" cy="32" r="25" fill={u('rim')} />
        <circle cx="32" cy="32" r="15.6" fill={u('hole')} />
        <circle cx="32" cy="32" r="24.6" fill="none" stroke="#ffffff" strokeOpacity="0.38" strokeWidth="0.8" />
        <circle cx="32" cy="32" r="12.6" fill="none" stroke="#f6ecff" strokeOpacity="0.5" strokeWidth="0.8" />
      </g>
      {/* 弧形高光与内缘反光 */}
      <path d="M 13.08 26.15 A 19.8 19.8 0 0 1 24.09 13.85" fill="none" stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" opacity="0.8" filter={u('b2')} />
      <path d="M 47.35 41.41 A 18 18 0 0 1 42.03 46.95" fill="none" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" opacity="0.34" filter={u('b2')} />
      {/* 紫微星 */}
      <circle cx="32" cy="32" r="6.1" fill="#f6e2b4" opacity="0.55" filter={u('b3')} />
      <path d={STAR} fill={u('star')} />
    </svg>
  );
}
