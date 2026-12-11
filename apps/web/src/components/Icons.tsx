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

// ---- 对话界面 ----

/** 侧栏(对话历史)开合 */
export const IconSidebar = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
    <path d="M9.5 4.5v15" />
  </Svg>
);

/** 新对话:落笔 */
export const IconCompose = (p: IconProps) => (
  <Svg {...p}>
    <path d="M11.5 5H7.5a3 3 0 0 0-3 3v8.5a3 3 0 0 0 3 3H16a3 3 0 0 0 3-3v-4" />
    <path d="M17.7 3.8a1.8 1.8 0 0 1 2.5 2.5L12.6 14l-3.3.8.8-3.3z" />
  </Svg>
);

export const IconMore = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconClose = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
  </Svg>
);

export const IconArrowUp = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 19V5.5M6 11.5l6-6 6 6" />
  </Svg>
);

export const IconArrowDown = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 5v13.5M6 12.5l6 6 6-6" />
  </Svg>
);

export const IconCopy = (p: IconProps) => (
  <Svg {...p}>
    <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
    <path d="M15.5 8.5V7A2.5 2.5 0 0 0 13 4.5H7A2.5 2.5 0 0 0 4.5 7v6A2.5 2.5 0 0 0 7 15.5h1.5" />
  </Svg>
);

export const IconRetry = (p: IconProps) => (
  <Svg {...p}>
    <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
    <path d="M19.5 4.5v4.2h-4.2" />
  </Svg>
);

/** 继续生成:接着往下写 */
export const IconContinue = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4.5 12h10M10.5 7.5L15 12l-4.5 4.5M19.5 6v12" />
  </Svg>
);

export const IconTrash = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 7h14M9.5 7V5.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V7" />
    <path d="M7 7l.7 10.6a2 2 0 0 0 2 1.9h4.6a2 2 0 0 0 2-1.9L17 7M10.3 11v5M13.7 11v5" />
  </Svg>
);

export const IconPeople = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="9" cy="9" r="3" />
    <path d="M3.5 18.5c.6-2.9 2.8-4.5 5.5-4.5s4.9 1.6 5.5 4.5" />
    <circle cx="16.8" cy="8.2" r="2.3" />
    <path d="M16.8 13c2 0 3.4 1.2 3.9 3.4" />
  </Svg>
);

export const IconDownload = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 4.5v10M7.5 10.5L12 15l4.5-4.5M5 19h14" />
  </Svg>
);

/** 分享(iOS 的「分享」按钮:方框 + 向上箭头) */
export const IconShare = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 14.5V3.5M8 7l4-3.5L16 7" />
    <path d="M8.5 10.5H7a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1.5" />
  </Svg>
);

/** 离线:云 + 斜线 */
export const IconOffline = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8.2 8.2A4.6 4.6 0 0 0 7.5 18h8.8M10.6 6.3a4.6 4.6 0 0 1 5.8 3.5 3.9 3.9 0 0 1 2.4 6.6" />
    <path d="M4.5 4.5l15 15" />
  </Svg>
);

/** 今日:日晷 */
export const IconToday = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" />
  </Svg>
);

/** 滋养:一片叶 */
export const IconNourish = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 19c0-8 5-13.5 14-14 .5 9-5 14-13 14" />
    <path d="M5 19c2.5-4.5 5.5-7.5 9.5-9.5" />
  </Svg>
);

/** 探索:罗盘 */
export const IconDiscover = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M15.2 8.8l-1.7 4.7-4.7 1.7 1.7-4.7z" />
  </Svg>
);

/** 我:人像 */
export const IconYou = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="8.5" r="3.6" />
    <path d="M4.8 20c.9-3.6 3.7-5.6 7.2-5.6s6.3 2 7.2 5.6" />
  </Svg>
);

/** 对话:气泡 */
export const IconChat = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 3.6V16A2.5 2.5 0 0 1 4 13.5z" />
    <path d="M8.5 9.2h7M8.5 12h4.5" />
  </Svg>
);

/** 餐食:一碗热食 */
export const IconBowl = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3.5 11.5h17a8.5 7 0 0 1-17 0z" />
    <path d="M9.5 20.5h5" />
    <path d="M10 8.2c-.8-1-.8-2 0-3M14 8.2c-.8-1-.8-2 0-3" />
  </Svg>
);

/** 记录:本子上的柱状图 */
export const IconLog = (p: IconProps) => (
  <Svg {...p}>
    <rect x="4.5" y="3.5" width="15" height="17" rx="2.5" />
    <path d="M8.5 7.5h7" />
    <path d="M8.5 16.5v-3M12 16.5v-6M15.5 16.5v-4.5" />
  </Svg>
);

/** 一周:日历 */
export const IconCalendar = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M3.5 9.5h17M8 3v4M16 3v4" />
    <path d="M8 13.5h.01M12 13.5h.01M16 13.5h.01M8 17h.01M12 17h.01" />
  </Svg>
);

/** 回想:新月与一颗星 */
export const IconMoon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" />
    <path d="M16.5 3.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" />
  </Svg>
);

/** 茶饮:一只冒着热气的杯子 */
export const IconCup = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 9.5h11v4.5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z" />
    <path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16" />
    <path d="M8.5 3.5c-.6.8-.6 1.7 0 2.5M12 3.5c-.6.8-.6 1.7 0 2.5" />
  </Svg>
);

/** 个人方案:四芒星(取自标志) */
export const IconSpark = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z" />
    <path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" />
  </Svg>
);

/** 塔罗:一张牌 */
export const IconCard = (p: IconProps) => (
  <Svg {...p}>
    <rect x="6" y="3.5" width="12" height="17" rx="2" />
    <path d="M12 8.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z" />
  </Svg>
);
