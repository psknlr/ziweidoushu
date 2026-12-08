/**
 * 品牌 Logo:紫色玉环,一道银环斜绕而过,环心一颗粉色四芒星 —— 居中不动的紫微星。
 * 一张透明底的图(assets/logo.webp,192 px,够 60 px 在三倍屏上显示),随应用一起打包,离线也在;
 * PWA / App 图标与启动图由同一张原图导出。
 * 页头、对话页的空状态,以及每条回答前的小标记(decorative:旁边已写着回答方的名字,读屏不再念一遍)都用它。
 */
import logo from '../assets/logo.webp';

export function Logo({ size = 34, className = 'logo', decorative = false }: { size?: number; className?: string; decorative?: boolean }) {
  return (
    <img
      className={className}
      src={logo}
      width={size}
      height={size}
      alt={decorative ? '' : '紫析'}
      aria-hidden={decorative || undefined}
      draggable={false}
      decoding="async"
    />
  );
}
