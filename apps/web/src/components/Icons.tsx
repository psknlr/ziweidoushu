/** 线性图标(24×24,描边随文字颜色);导航与按钮共用 */
import type { ReactNode, SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 22, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}
    >
      {children}
    </svg>
  );
}

/** 档案:名帖 */
export const IconProfile = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
    <circle cx="9" cy="10.5" r="2.2" />
    <path d="M5.8 16.2c.6-1.7 1.8-2.6 3.2-2.6s2.6.9 3.2 2.6" />
    <path d="M14.5 9.5h3.5M14.5 13h3.5" />
  </Svg>
);

/** 星盘:十二宫格(外圈 + 中宫) */
export const IconChart = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
    <rect x="8.5" y="8.5" width="7" height="7" rx="1" />
    <path d="M8.5 3.5v5M15.5 3.5v5M8.5 15.5v5M15.5 15.5v5M3.5 8.5h5M3.5 15.5h5M15.5 8.5h5M15.5 15.5h5" />
  </Svg>
);

/** 智能体:对话气泡 + 星芒 */
export const IconAgent = (p: IconProps) => (
  <Svg {...p}>
    <path d="M20 11.5c0 3.9-3.6 7-8 7-1 0-2-.2-2.9-.5L5 19.5l.9-3.3C4.7 14.9 4 13.3 4 11.5c0-3.9 3.6-7 8-7" />
    <path d="M17.5 2.8l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />
  </Svg>
);

/** 设置:滑杆 */
export const IconSettings = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="12" r="2" />
    <circle cx="17" cy="17" r="2" />
  </Svg>
);

export const IconSend = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12h13M12.5 6.5L18 12l-5.5 5.5" />
  </Svg>
);

export const IconStop = (p: IconProps) => (
  <Svg {...p}>
    <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none" />
  </Svg>
);
