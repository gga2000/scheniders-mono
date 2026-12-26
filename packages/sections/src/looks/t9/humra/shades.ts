// The colours of a lipstick, from the one colour a shop gives.

import { rgb } from "../gl";

export const PHOTOS = "/example-products/looks/t9_humra";
/** The words on the wall. */
export const CREAM = "#fff1ea";

export interface ShadeChoice {
  label: string;
  /** The wall behind the word, and the lipstick on it. */
  wall: string;
  ink: string;
}

const channel = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const light = (hex: string) => {
  const [r, g, b] = rgb(hex).map(channel);
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
};
const darker = (hex: string, by: number) => `#${rgb(hex).map((v) => Math.round(v * by * 255).toString(16).padStart(2, "0")).join("")}`;

/** The whole wall takes the colour, so a pale one is deepened until cream
 *  words read on it. */
export function shadeOf(label: string, hex: string): ShadeChoice {
  let wall = /^#[0-9a-f]{6}$/i.test(hex) ? hex : "#c8102a";
  while ((light(CREAM) + 0.05) / (light(wall) + 0.05) < 4.6) wall = darker(wall, 0.94);
  return { label, wall, ink: darker(wall, 0.72) };
}
