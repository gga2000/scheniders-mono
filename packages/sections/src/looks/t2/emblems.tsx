// The drawings beside a shop's promises: line pictures on a 48 grid, in the
// colour and the line weight of the look that wears them. The map is the
// outline of Iraq with one point per governorate, simplified from
// packages/shared/src/iraq-map-paths.ts.

import type { ReactNode } from "react";

const IRAQ =
  "M2.4 23.7 3.5 29.2 4.4 29.1 4.7 29.6 4 30.3 9.7 31.3 17 35.7 28.5 45.3 36.7 45.8 39.6 41.1 41.7 40.7 45.6 41.5 44.5 39.6 43.2 38.8 43.2 36.2 41.7 36.1 42.4 31.9 40.5 28.9 39.1 28.4 36.4 26.2 34.7 25.9 35 24.3 33.7 23.1 33.8 22.3 33.1 22.5 31.6 20.6 32.3 19.6 31.7 18 32.1 17.3 33 17.4 32.8 16 33.9 14.6 35 14.4 34.3 11.4 35.8 10.7 33.2 10.6 32.3 9.6 31.3 9.6 30.9 7.4 29.9 6.7 30.1 5.9 29.1 5.2 29.4 4 28.7 3.2 26.7 4.3 26.5 2.8 25.9 2.4 24.6 3 21.6 2 19.8 2.1 15.9 6.2 13.9 6.8 13.4 7.7 13.8 11.5 13.1 13.7 13.1 16.1 12.1 18.2Z";
const GOVERNORATES =
  "M27.8 27.6h.01M15 25.8h.01M30.1 20.9h.01M31.2 12.1h.01M33.1 27.4h.01M38.9 31.5h.01M35.8 35h.01M30.2 31.6h.01M31.5 40.3h.01M40.5 39.2h.01M27.2 24.1h.01M24.7 28.3h.01M24.6 35.5h.01M23.9 17.6h.01M18.7 9.4h.01M26.4 7.7h.01M26.1 13.1h.01M21.7 3.7h.01";

const DRAWINGS = {
  /** Banknotes, counted at the door. */
  cash: (
    <>
      <path d="M8 9h36v22" />
      <path d="M4 15h34v22H4z" />
      <path d="M21 31.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11Z" />
      <path d="M9.5 20.5v0M32.5 31.5v0" strokeWidth="3.6" />
    </>
  ),
  map: (
    <>
      <path d={IRAQ} />
      <path d={GOVERNORATES} strokeWidth="2.4" strokeLinecap="round" />
    </>
  ),
  chat: (
    <>
      <path d="M5 8h38v26H22l-9 8v-8H5z" />
      <path d="M13 17h22M13 25h13" />
    </>
  ),
  /** The number written on the thing itself. */
  measure: (
    <>
      <path d="M8 20h32v18H8z" />
      <path d="M15 38v-7M22 38v-11M29 38v-7M36 38v-11" />
      <path d="M8 11h32M12.5 6.5 8 11l4.5 4.5M35.5 6.5 40 11l-4.5 4.5" />
    </>
  ),
  /** The order read back and ticked. */
  agree: (
    <>
      <path d="M10 9h28v34H10z" />
      <path d="M18 5h12v8H18z" />
      <path d="m17 28 5 5 9.5-10.5" />
    </>
  ),
  /** The box, open. */
  open: (
    <>
      <path d="M8 20v20h32V20" />
      <path d="M8 20 3 12h16l5 8 5-8h16l-5 8M8 20h32" />
      <path d="m18 30 4.5 4.5L31 26" />
    </>
  ),
  /** A screen on its desk. */
  desk: (
    <>
      <path d="M8 9h32v19H8z" />
      <path d="M24 28v8M3 36h42M9 36v8M39 36v8" />
    </>
  ),
} as const satisfies Record<string, ReactNode>;

export const EMBLEMS = ["cash", "map", "chat", "measure", "agree", "open", "desk"] as const;
export type EmblemName = (typeof EMBLEMS)[number];

export function Emblem({ name, weight, className }: { name: EmblemName; weight: number; className: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="square" strokeLinejoin="round" aria-hidden="true" className={className}>
      {DRAWINGS[name]}
    </svg>
  );
}
