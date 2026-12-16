/** Design-system icon wrappers used across the workbench. */
import type { ReactNode } from 'react'

function Svg({ children, size = 16, className }: { children: ReactNode; size?: number | undefined; className?: string | undefined }) {
  return <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
}

export function IconMap({ size = 16 }: { size?: number }) {
  return <Svg size={size}><path d="M2.5 4.2 6 2.5l4 1.7 3.5-1.7v9.3L10 13.5l-4-1.7-3.5 1.7Z" /><path d="M6 2.5v9.3M10 4.2v9.3" /></Svg>
}
export function IconNote({ size = 16 }: { size?: number }) {
  return <Svg size={size}><path d="M3.5 2.5h6l3 3v8h-9Z" /><path d="M9.5 2.5v3h3M5.2 8h5.6M5.2 10.2h4.2" /></Svg>
}
export function IconFolder({ size = 16 }: { size?: number }) {
  return <Svg size={size}><path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h2.6l1.5 1.8h4.9A1.5 1.5 0 0 1 14 6.3v5.2A1.5 1.5 0 0 1 12.5 13h-9A1.5 1.5 0 0 1 2 11.5Z" /></Svg>
}
export function IconChevron({ size = 14, open = false }: { size?: number; open?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: open ? 'rotate(90deg)' : undefined, transition: 'transform 120ms ease' }}><path d="m6 4 4.5 4L6 12" /></svg>
}
export function IconPlus({ size = 16 }: { size?: number }) {
  return <Svg size={size}><path d="M8 3v10M3 8h10" /></Svg>
}
export function IconRefresh({ size = 16 }: { size?: number }) {
  return <Svg size={size}><path d="M13 8a5 5 0 1 1-1.6-3.7" /><path d="M13 2.8v3.4h-3.4" /></Svg>
}
export function IconAsk({ size = 16 }: { size?: number }) {
  return <Svg size={size}><path d="M8 2.5a5.5 5.5 0 0 0-5.5 5.5c0 1.1.3 2.1.9 3L2.5 14l3.1-.8A5.5 5.5 0 1 0 8 2.5Z" /><path d="M6.4 6.6A1.7 1.7 0 1 1 8 8.3v1" /><circle cx="8" cy="11.2" r=".5" fill="currentColor" stroke="none" /></Svg>
}
export function IconExpand({ size = 16 }: { size?: number }) {
  return <Svg size={size}><path d="M6 3H3v3M10 3h3v3M6 13H3v-3M10 13h3v-3" /></Svg>
}
export function IconClose({ size = 16 }: { size?: number }) {
  return <Svg size={size}><path d="m4 4 8 8M12 4l-8 8" /></Svg>
}
export function IconCopy({ size = 16 }: { size?: number }) {
  return <Svg size={size}><rect x="5.5" y="5.5" width="8" height="8" rx="1.3" /><path d="M10.5 3.2H3.3A1.3 1.3 0 0 0 2 4.5v7.2" /></Svg>
}
export function IconDownload({ size = 16 }: { size?: number }) {
  return <Svg size={size}><path d="M8 2.5v8M5 8l3 3 3-3M3 13.2h10" /></Svg>
}
export function IconChat({ size = 16 }: { size?: number }) {
  return <Svg size={size}><path d="M2.8 3.6h10.4v7.2H7l-2.7 2.2v-2.2H2.8Z" /><path d="M5.6 6.2h4.8M5.6 8.2h3" /></Svg>
}
export function IconPlay({ size = 16 }: { size?: number }) {
  return <Svg size={size}><path d="M4.8 3.2 12 8l-7.2 4.8Z" /></Svg>
}
export function IconTrash({ size = 16 }: { size?: number }) {
  return <Svg size={size}><path d="M3 4.5h10M6.2 4.5V3h3.6v1.5M4.4 4.5l.6 8.3h6l.6-8.3M6.8 7v3.4M9.2 7v3.4" /></Svg>
}

export function StudyManagerIcon({ size }: { size: number }) {
  return <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
    <path d="M8.5 10.5a2 2 0 0 1 2-2h6.2a2 2 0 0 1 1.6.8l.9 1.2h6.1a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-14.8a2 2 0 0 1-2-2Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M15.5 15.6h5M18 15.6v6.2M15.5 19h5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
}
