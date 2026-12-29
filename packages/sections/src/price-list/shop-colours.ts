import type { CSSProperties } from "react";
import { EMPTY_BRAND_KIT, hexContrast } from "@scheniders/shared";

const WHITE = "#ffffff";
const BLACK = "#0b0a09";

const channels = (hex: string): number[] => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

/** `hex` with a share of `into` mixed in. */
function blend(hex: string, into: string, share: number): string {
  const other = channels(into);
  return `#${channels(hex).map((channel, i) => Math.round(channel + (other[i] - channel) * share).toString(16).padStart(2, "0")).join("")}`;
}

const contrast = (a: string, b: string): number => hexContrast(a, b) ?? 1;

export interface ShopColours {
  /** The store's main colour. */
  own: string;
  /** Words on it. */
  on: string;
  /** Its pale shade, its middle one, and one just off it. */
  tint: string;
  soft: string;
  shade: string;
  /** Its darkest shade: words on the pale two. */
  ink: string;
  /** A dark ground that stands apart from `own`; words on it are `tint`. */
  dark: string;
}

/** Everything the look in the shop's own colour is painted with, from that one colour. */
export function shopColours(colour: string | null | undefined): ShopColours {
  const own = colour && hexContrast(colour, colour) !== null ? colour.trim() : EMPTY_BRAND_KIT.colors.primary;
  let ink = own;
  for (let share = 0; contrast(ink, WHITE) < 12 && share < 1; share += 0.05) ink = blend(own, BLACK, share);
  const pale = contrast(own, WHITE) < 1.5;
  const nearBlack = contrast(ink, own) < 1.5;
  return {
    own,
    on: contrast(own, WHITE) >= 3.4 ? WHITE : ink,
    tint: pale ? blend(own, ink, 0.05) : blend(own, WHITE, 0.87),
    soft: pale ? blend(own, ink, 0.16) : blend(own, WHITE, 0.6),
    shade: nearBlack ? blend(own, WHITE, 0.13) : blend(own, ink, 0.2),
    ink,
    dark: nearBlack ? blend(own, WHITE, 0.2) : ink,
  };
}

export const shopColourVars = (colour: string | null | undefined): CSSProperties =>
  Object.fromEntries(Object.entries(shopColours(colour)).map(([name, value]) => [`--${name}`, value])) as CSSProperties;
