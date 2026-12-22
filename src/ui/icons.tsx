import type { ReactNode } from "react";

const S = ({ children, size = 22, stroke = "currentColor", sw = 1.6 }: { children: ReactNode; size?: number; stroke?: string; sw?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);

export const I = {
  build: (p: { size?: number }) => <S {...p}><path d="M12 2 3 7v10l9 5 9-5V7z" /><path d="m3 7 9 5 9-5M12 12v10" /></S>,
  ops: (p: { size?: number }) => <S {...p}><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M8 21h8M12 17v4M7 13l3-3 2 2 4-4" /></S>,
  research: (p: { size?: number }) => <S {...p}><path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21.5h11.6a2 2 0 0 0 1.7-3L14 9V3" /><path d="M7 15h10" /></S>,
  museum: (p: { size?: number }) => <S {...p}><path d="M3 21h18M4 10h16M12 3 3 8h18zM6 10v8M10 10v8M14 10v8M18 10v8" /></S>,
  award: (p: { size?: number }) => <S {...p}><circle cx="12" cy="9" r="6" /><path d="m8.5 14-1.5 8 5-3 5 3-1.5-8" /></S>,
  settings: (p: { size?: number }) => <S {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z" /></S>,
  cash: (p: { size?: number }) => <S {...p} stroke="#6dff9c"><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" /></S>,
  compute: (p: { size?: number }) => <S {...p} stroke="#4fd8ff"><rect x="6" y="6" width="12" height="12" rx="1.5" /><rect x="9.5" y="9.5" width="5" height="5" /><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" /></S>,
  power: (p: { size?: number }) => <S {...p} stroke="#ff7a1a"><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></S>,
  temp: (p: { size?: number; color?: string }) => <S size={p.size} stroke={p.color ?? "#ff6a4a"}><path d="M14 14.8V4a2 2 0 1 0-4 0v10.8a4 4 0 1 0 4 0z" /><path d="M12 10v7" /></S>,
  pause: (p: { size?: number }) => <S {...p}><path d="M8 5v14M16 5v14" /></S>,
  select: (p: { size?: number }) => <S {...p} size={p.size ?? 16}><path d="m4 3 7 17 2.5-7.5L21 10z" /></S>,
  cablePower: (p: { size?: number }) => <S {...p} size={p.size ?? 16}><path d="M4 18c4 0 4-12 8-12s4 12 8 12" /><path d="M13 3 10 9h4l-3 6" /></S>,
  cableData: (p: { size?: number }) => <S {...p} size={p.size ?? 16}><path d="M4 18c4 0 4-12 8-12s4 12 8 12" /><circle cx="4" cy="18" r="1.5" /><circle cx="20" cy="18" r="1.5" /></S>,
  trash: (p: { size?: number }) => <S {...p} size={p.size ?? 16}><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" /></S>,
  rotate: (p: { size?: number }) => <S {...p} size={p.size ?? 16}><path d="M21 12a9 9 0 1 1-3-6.7L21 8" /><path d="M21 3v5h-5" /></S>,
  route: (p: { size?: number }) => <S {...p} size={p.size ?? 16}><circle cx="5" cy="6" r="2" /><circle cx="19" cy="18" r="2" /><path d="M7 6h6a3 3 0 0 1 0 6h-2a3 3 0 0 0 0 6h6" /></S>,
  undo: (p: { size?: number }) => <S {...p} size={p.size ?? 16}><path d="M9 14 4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" /></S>,
  redo: (p: { size?: number }) => <S {...p} size={p.size ?? 16}><path d="m15 14 5-5-5-5" /><path d="M20 9H9a5 5 0 0 0 0 10h3" /></S>,
  heat: (p: { size?: number }) => <S {...p} size={p.size ?? 18}><path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-5 5-5 8 0 4 3 7 7 7z" /></S>,
  pulse: (p: { size?: number }) => <S {...p} size={p.size ?? 18}><path d="M2 12h4l3-8 4 16 3-8h6" /></S>,
  blueprint: (p: { size?: number }) => <S {...p} size={p.size ?? 16}><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M9 21V9" /></S>,
  fit: (p: { size?: number }) => <S {...p} size={p.size ?? 18}><path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6" /></S>,
  check: (p: { size?: number }) => <S {...p} size={p.size ?? 14}><path d="m5 12 5 5L20 7" /></S>,
  x: (p: { size?: number }) => <S {...p} size={p.size ?? 14}><path d="M6 6l12 12M18 6 6 18" /></S>,
  warn: (p: { size?: number }) => <S {...p} size={p.size ?? 14}><path d="M12 3 2 21h20z" /><path d="M12 10v5M12 18h.01" /></S>,
  lock: (p: { size?: number }) => <S {...p} size={p.size ?? 12}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></S>,
  info: (p: { size?: number }) => <S {...p} size={p.size ?? 14}><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5h.01" /></S>,
  star: (p: { size?: number }) => <S {...p} size={p.size ?? 20}><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></S>,
  fullscreen: (p: { size?: number }) => <S {...p} size={p.size ?? 18}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></S>,
  log: (p: { size?: number }) => <S {...p} size={p.size ?? 14}><path d="M4 6h16M4 12h16M4 18h10" /></S>,
  task: (p: { size?: number; color?: string }) => <S size={p.size ?? 18} stroke={p.color}><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></S>,
  service: (p: { size?: number; color?: string }) => <S size={p.size ?? 18} stroke={p.color}><circle cx="12" cy="12" r="8" /><path d="M12 7v5l3 2" /></S>,
  flask: (p: { size?: number; color?: string }) => <S size={p.size ?? 18} stroke={p.color}><path d="M9 3h6M10 3v6L5 19a1.5 1.5 0 0 0 1.3 2h11.4a1.5 1.5 0 0 0 1.3-2L14 9V3" /></S>,
};
