import type { ReactNode } from 'react'

const marks = {
  camera: <><rect x="3" y="6" width="13" height="12" rx="2" /><path d="m16 10 5-3v10l-5-3" /></>,
  sound: <><path d="M3 9v6h4l5 4V5L7 9H3Z" /><path d="M16 9a4 4 0 0 1 0 6m3-8a7 7 0 0 1 0 10" /></>,
  mute: <><path d="M3 9v6h4l5 4V5L7 9H3Z" /><path d="m16 10 5 5m0-5-5 5" /></>,
  target: <><circle cx="12" cy="12" r="6" /><path d="M12 2v5m0 10v5M2 12h5m10 0h5" /></>,
  expand: <path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5" />,
  record: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" /></>,
  reset: <><path d="M4 11a8 8 0 1 1 2.4 6.7M4 5v6h6" /></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5" /></>,
  orbit: <><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-34 12 12)" /><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" /></>,
  steps: <path d="M3 19h5v-5h5V9h5V4h3M3 21h18" />,
  prism: <><path d="m12 3 8 5v8l-8 5-8-5V8l8-5Zm0 18V11m8-3-8 3-8-3" /></>,
  particles: <><circle cx="7" cy="7" r="1.5" /><circle cx="15" cy="7" r="1" /><circle cx="12" cy="12" r="2" /><circle cx="18" cy="15" r="1.5" /><circle cx="6" cy="16" r="1" /><circle cx="11" cy="19" r="1" /></>,
  mouse: <><rect x="7" y="3" width="10" height="18" rx="5" /><path d="M12 7v4" /></>,
  close: <path d="m6 6 12 12M6 18 18 6" />,
  upload: <><path d="M4 15v5h16v-5M12 16V4m-5 5 5-5 5 5" /></>,
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof marks

export function Icon({ name, size = 17 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{marks[name]}</svg>
}
