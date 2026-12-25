// The colour a phone cover brings with it. The shop's walls are one grey
// photo each, lit in two colours: its darkest point becomes `deep`, its
// brightest `light`. So a cover can change the whole shop's colour at once,
// and one photo is enough for all five.

import { create } from "zustand";

export const TONES = ["pink", "butter", "lilac", "mint", "tomato"] as const;
export type Tone = (typeof TONES)[number];

/** The cover the shopper has on right now, for the parts further down. */
export const useWorn = create<{ tone: Tone | null }>(() => ({ tone: null }));

interface Light {
  /** The photo's shadow and its light. */
  deep: string;
  light: string;
  /** The page under it, a second ground on it, and the ink on both. */
  ground: string;
  alt: string;
  ink: string;
  danger: string;
}

export const LIGHTS: Record<Tone, Light> = {
  pink: { deep: "#c9376f", light: "#ff9dc0", ground: "#f893b8", alt: "#ffb3cd", ink: "#3d0620", danger: "#7a0016" },
  butter: { deep: "#d08a1c", light: "#ffe08a", ground: "#f6d06a", alt: "#ffe194", ink: "#3a2400", danger: "#8c1400" },
  lilac: { deep: "#8a5cc4", light: "#dcc4fa", ground: "#cbb0ec", alt: "#dec9f7", ink: "#2b0f4d", danger: "#8a0030" },
  mint: { deep: "#2f9a71", light: "#aef0cf", ground: "#93dab8", alt: "#b4ebd0", ink: "#06301f", danger: "#8a1010" },
  tomato: { deep: "#c22a08", light: "#ff8052", ground: "#ff7043", alt: "#ff906b", ink: "#360a00", danger: "#5c0000" },
};

const channels = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

/** The ground a grey photo is multiplied onto, so that `deep` laid over it
 *  as light gives exactly `deep` in its shadows and `light` in its lights. */
export function groundOf({ deep, light }: Pick<Light, "deep" | "light">): string {
  const [d, l] = [channels(deep), channels(light)];
  return `rgb(${d.map((c, i) => Math.round((255 * (l[i] - c)) / (255 - c))).join(" ")})`;
}

const page = (l: Light) => {
  const ink = channels(l.ink).join(" ");
  return `--tk-deep:${l.deep};--tk-under:${groundOf(l)};--tk-light:${l.light};--tk-ink:${l.ink};--bk-surface:${l.ground}!important;--bk-surface-alt:${l.alt}!important;--bk-ink:${l.ink}!important;--bk-ink-soft:rgb(${ink} / .84)!important;--bk-ink-faint:rgb(${ink} / .66)!important;--bk-divider:rgb(${ink} / .2)!important;--bk-primary:${l.ink}!important;--bk-on-primary:${l.light}!important;--bk-danger:${l.danger}!important`;
};

const UNDER = `var(--tk-under,${groundOf(LIGHTS.pink)})`;
const DEEP_LIGHT = `var(--tk-deep,${LIGHTS.pink.deep})`;

/** The closing photo hangs in the same light, as long as it is this look's
 *  own grey one: a photo the shop puts there keeps its colours. */
export const ASK_CSS = `
[data-photo-ask]:has(img[src*=t8_takka]){background:${UNDER}}
[data-photo-ask] img[src*=t8_takka]{mix-blend-mode:multiply}
[data-photo-ask]:has(img[src*=t8_takka])::after{content:"";position:absolute;inset:0;z-index:-5;background:${DEEP_LIGHT};mix-blend-mode:screen;transition:background-color 520ms ease}
`;

/** `data-worn` on a section dresses the page around it; `.tk-lit` is a box
 *  whose photo takes the two colours. */
export const TONE_CSS = `
.tk-lit{isolation:isolate;overflow:hidden;background:${UNDER}}
.tk-lit img{mix-blend-mode:multiply}
.tk-lit::after{content:"";position:absolute;inset:0;background:${DEEP_LIGHT};mix-blend-mode:screen}
.tk-lit,.tk-lit::after{transition:background-color 520ms ease}
${TONES.map((t) => `[data-store-root]:has([data-worn=${t}]){${page(LIGHTS[t])}}`).join("\n")}
[data-store-root]:has([data-worn]),[data-store-root]:has([data-worn]) :is(section,header,footer){transition:background-color 520ms ease,color 420ms ease}
@media (prefers-reduced-motion:reduce){.tk-lit,.tk-lit::after,[data-store-root]:has([data-worn]),[data-store-root]:has([data-worn]) :is(section,header,footer){transition:none}}
`;
