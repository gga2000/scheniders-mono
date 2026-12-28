// The t2 looks' own line icons: one weight, square ends, 24 grid.

import type { ReactNode } from "react";

const PATHS = {
  menu: <path d="M3 7h18M3 17h12" />,
  close: <path d="m5 5 14 14M19 5 5 19" />,
  search: <path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Zm4.7-1.8L21 21" />,
  bag: <path d="M4 8h16l-1.2 12H5.2L4 8Zm4.5 0V6.5a3.5 3.5 0 0 1 7 0V8" />,
  plus: <path d="M12 4v16M4 12h16" />,
  minus: <path d="M4 12h16" />,
  check: <path d="m4 12.5 5.2 5.2L20 7" />,
  forward: <path d="M4 12h16m-6-6 6 6-6 6" />,
  back: <path d="M20 12H4m6-6-6 6 6 6" />,
  down: <path d="M12 4v16m6-6-6 6-6-6" />,
  unfold: <path d="m5 9 7 7 7-7" />,
  swap: <path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4 4-4-4 4-4" />,
  ruler: <path d="M3 8h18v8H3V8Zm4 0v3m4-3v4m4-4v3" />,
  phone: <path d="M6 3h3l1.5 5-2 1.5a12 12 0 0 0 6 6l1.5-2 5 1.5v3a2.5 2.5 0 0 1-2.7 2.5C10.5 19.8 4.2 13.5 3.5 5.7A2.5 2.5 0 0 1 6 3Z" />,
  drill: <path d="M3 5h12v6H3V5Zm12 1.5h3v3h-3M18 8h4M6 11l-1 9h6l1-9" />,
  cut: <path d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm0-6a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm0-10 2.5 3M20 12l-3 2.5M12 20l-2.5-3M4 12l3-2.5" />,
  fasten: <path d="M8 3h8v4H8V3Zm2 4v11l2 3 2-3V7m-4 3.5 4-1.5m-4 5 4-1.5m-4 5 4-1.5" />,
  torch: <path d="M8 3h8v4l-2 3v11h-4V10L8 7V3Zm0 4h8m-4 6v2.5" />,
  home: <path d="M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4v-9.5Z" />,
  apps: <path d="M4 4h6.5v6.5H4V4Zm9.5 0H20v6.5h-6.5V4ZM4 13.5h6.5V20H4v-6.5Zm9.5 0H20V20h-6.5v-6.5Z" />,
  track: <path d="M3 6h11v11H3V6Zm11 4h4l3 3.5V17h-7v-7ZM7 20a1.75 1.75 0 1 0 0-3.5A1.75 1.75 0 0 0 7 20Zm10 0a1.75 1.75 0 1 0 0-3.5A1.75 1.75 0 0 0 17 20Z" />,
  page: <path d="M6 3h8l4 4v14H6V3Zm3.5 9h5m-5 4h5" />,
  measure: <path d="M4 5h9a6 6 0 0 1 6 6v8H4V5Zm15 14h2.5M11 14.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />,
} as const satisfies Record<string, ReactNode>;

export type T2IconName = keyof typeof PATHS;

export function T2Icon({ name, className = "h-5 w-5" }: { name: T2IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
    >
      {PATHS[name]}
    </svg>
  );
}
