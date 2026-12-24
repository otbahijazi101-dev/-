import type { ReactNode } from 'react';

type IconProps = { size?: number; filled?: boolean };

function Svg({ size = 22, children, fill = 'none', stroke = 'currentColor', width = 2 }: {
  size?: number; children: ReactNode; fill?: string; stroke?: string; width?: number;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

const HEART = 'M12 20.5 4.2 13C2 10.8 2 7.4 4.2 5.4c2-1.8 5-1.6 6.8.4L12 7l1-1.2c1.8-2 4.8-2.2 6.8-.4 2.2 2 2.2 5.4 0 7.6z';

export const HeartIcon = ({ size, filled }: IconProps) => <Svg size={size} fill={filled ? 'currentColor' : 'none'}><path d={HEART} /></Svg>;
export const PlayIcon = ({ size }: IconProps) => <Svg size={size} fill="currentColor" stroke="none"><path d="M8 5v14l11-7z" /></Svg>;
export const PauseIcon = ({ size }: IconProps) => <Svg size={size} fill="currentColor" stroke="none"><rect x="6" y="5" width="4.2" height="14" rx="1.1" /><rect x="13.8" y="5" width="4.2" height="14" rx="1.1" /></Svg>;
export const NextIcon = ({ size }: IconProps) => <Svg size={size} fill="currentColor" stroke="none"><path d="m6 6 10 6-10 6z" /><rect x="16.6" y="6" width="2.4" height="12" rx="1" /></Svg>;
export const PrevIcon = ({ size }: IconProps) => <Svg size={size} fill="currentColor" stroke="none"><path d="M18 6 8 12l10 6z" /><rect x="5" y="6" width="2.4" height="12" rx="1" /></Svg>;
export const MoreIcon = ({ size }: IconProps) => <Svg size={size} fill="currentColor" stroke="none"><circle cx="12" cy="5" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="19" r="1.8" /></Svg>;
export const SearchIcon = ({ size }: IconProps) => <Svg size={size}><circle cx="11" cy="11" r="7" /><path d="m16.5 16.5 4 4" /></Svg>;
export const ShuffleIcon = ({ size }: IconProps) => <Svg size={size}><path d="M3 7h3c5 0 7 10 12 10h3M3 17h3c1.6 0 2.9-1 4-2.4M14 9.4C15.1 8 16.4 7 18 7h3M18 4l3 3-3 3M18 14l3 3-3 3" /></Svg>;
export const RepeatIcon = ({ size }: IconProps) => <Svg size={size}><path d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4" /></Svg>;
export const DownloadIcon = ({ size }: IconProps) => <Svg size={size}><path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14" /></Svg>;
export const CheckIcon = ({ size }: IconProps) => <Svg size={size} width={2.4}><path d="m5 12.5 4.5 4.5L19 7.5" /></Svg>;
export const ListAddIcon = ({ size }: IconProps) => <Svg size={size}><path d="M4 6h12M4 12h8M4 18h8M18 12v8M14 16h8" /></Svg>;
export const ShareIcon = ({ size }: IconProps) => <Svg size={size}><path d="M12 15V4M8 7.5l4-4 4 4M6 12v7h12v-7" /></Svg>;
export const ChevronDownIcon = ({ size }: IconProps) => <Svg size={size} width={2.2}><path d="m6 9 6 6 6-6" /></Svg>;
// Points toward the end of the line in a right-to-left layout.
export const ChevronEndIcon = ({ size }: IconProps) => <Svg size={size}><path d="m14 6-6 6 6 6" /></Svg>;
// Points toward the start of the line in a right-to-left layout.
export const BackIcon = ({ size }: IconProps) => <Svg size={size} width={2.2}><path d="m10 6 6 6-6 6" /></Svg>;
export const PlusIcon = ({ size }: IconProps) => <Svg size={size} width={2.4}><path d="M12 5v14M5 12h14" /></Svg>;
export const ClockIcon = ({ size }: IconProps) => <Svg size={size}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></Svg>;
export const MusicIcon = ({ size }: IconProps) => <Svg size={size}><path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /></Svg>;
export const TrashIcon = ({ size }: IconProps) => <Svg size={size}><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></Svg>;
export const WaveMark = ({ size = 26 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" focusable="false">
    <path d="M5 11v6M10 7v14M15 10v8M20 5v18M25 12v4" />
  </svg>
);
export const ContrastIcon = ({ size }: IconProps) => <Svg size={size}><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" /></Svg>;

// The site's own logo when the admin has set one, otherwise the wave mark.
export const BrandMark = ({ logo, size = 26 }: { logo: boolean; size?: number }) => (logo
  // eslint-disable-next-line @next/next/no-img-element
  ? <img src="/api/branding/icon/192" width={size} height={size} alt="" />
  : <WaveMark size={size} />);
export const BarsIcon = ({ size = 18 }: IconProps) => (
  <svg className="eq" width={size} height={size} viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" focusable="false">
    <path d="M3 7v4" /><path d="M7 4v10" /><path d="M11 6v6" /><path d="M15 8v2" />
  </svg>
);
