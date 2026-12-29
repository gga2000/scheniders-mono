// =====================================================================
// Brand-kit CSS-variable emitter
// =====================================================================
// Pure function that turns a `BrandKit` (single source of truth for
// visual identity) into a flat `React.CSSProperties` object of `--bk-*`
// custom properties. The storefront layout spreads the result on the
// root `<div>`; downstream components consume the tokens via the
// `bk-*` Tailwind theme tokens or by reading the vars directly.
//
// The variables emitted, namespaced `--bk-*`:
//   - 22 colors (8 base + 11 derived + 3 fixed candy accents)
//   -  4 typography
//   -  7 shape (radius, borders, shadows)
//   -  3 motion
//   -  1 wedge multiplier
//   -  9 misc (covered by the above categories — see VAR_NAMES below)
//
// All values are deterministic and safe to call during SSR.
// Invalid colour inputs silently fall back to `EMPTY_BRAND_KIT.colors`
// equivalents — never throws.
// =====================================================================

import type React from "react";
import type {
  BrandKit,
  BrandShape,
  BrandMotion,
  BrandTypography,
} from "./types/store-config-v2";
import { titleLeading, titleWide } from "./title-faces";
import { EMPTY_BRAND_KIT } from "./types/store-config-v2-resolver";

/* ─────────────────────────────────────────────────────────────────── */
/* Color helpers — no deps                                              */
/* ─────────────────────────────────────────────────────────────────── */

const HEX_RE = /^#([0-9a-f]{6})$/i;

interface Rgb {
  r: number;
  g: number;
  b: number;
}
const WHITE: Rgb = { r: 255, g: 255, b: 255 };
const BLACK: Rgb = { r: 0, g: 0, b: 0 };

/** Parse `#rrggbb`. Returns null on any malformed input. */
function parseHex(hex: string | undefined | null): Rgb | null {
  if (!hex || typeof hex !== "string") return null;
  const m = HEX_RE.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return {
    r: (n >> 16) & 0xff,
    g: (n >> 8) & 0xff,
    b: n & 0xff,
  };
}

/** A sanitized colour: its lowercased `#rrggbb` and its parsed channels. */
interface SafeColor {
  hex: string;
  rgb: Rgb;
}

/**
 * Sanitize a hex string against a fallback. Always returns a valid
 * `#rrggbb` together with its channels, so callers never re-parse a value
 * they already validated.
 */
function safeColor(hex: string | undefined, fallback: string): SafeColor {
  const parsed = parseHex(hex);
  if (parsed && hex) return { hex: hex.trim().toLowerCase(), rgb: parsed };
  const fallbackRgb = parseHex(fallback);
  if (!fallbackRgb) {
    // Fallbacks come from EMPTY_BRAND_KIT, never from merchant input, so
    // this is a programming error in the defaults rather than bad data.
    throw new Error(`brand-kit fallback colour is not #rrggbb: ${fallback}`);
  }
  return { hex: fallback.toLowerCase(), rgb: fallbackRgb };
}

/** Format an `Rgb` as `#rrggbb`. */
function toHex({ r, g, b }: Rgb): string {
  const h = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

/**
 * Relative luminance per WCAG 2.x. Returns 0–1.
 * Used to decide whether overlay text should be light or dark.
 */
function luminance(rgb: Rgb): number {
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

/** WCAG 2.x contrast ratio between two colours, 1 (none) to 21. */
function contrastRatio(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** WCAG 2.x contrast ratio between two `#rrggbb` colours; null when either is not one. */
export function hexContrast(a: string, b: string): number | null {
  const [ra, rb] = [parseHex(a), parseHex(b)];
  return ra && rb ? contrastRatio(ra, rb) : null;
}

/** A colour in OKLab, where equal steps look equal to the eye. */
function oklab({ r, g, b }: Rgb): [number, number, number] {
  const [lr, lg, lb] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** How far apart two colours look: 0 is the same colour, black to white is 1. */
function colorDistance(a: Rgb, b: Rgb): number {
  const [x, y] = [oklab(a), oklab(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/**
 * How the kit reads on the storefront's page colour. `inkOnSurface`: body
 * text, as a WCAG contrast ratio. `primaryFromSurface`: how clearly a button
 * filled with the main colour stands out from the page (0 to 1). The main
 * colour needs no contrast ratio: a button takes a label that reads on it
 * (`--bk-on-primary`) and words in the main colour take a shade that reads
 * (`--bk-primary-text`), so a yellow button on cream is fine and a cream one
 * is not. Invalid colours read as the storefront's own defaults, as they
 * render.
 */
export function brandKitContrast(kit: Pick<BrandKit, "colors"> | undefined): {
  inkOnSurface: number;
  primaryFromSurface: number;
} {
  const d = EMPTY_BRAND_KIT.colors;
  const surface = safeColor(kit?.colors?.surface, d.surface).rgb;
  return {
    inkOnSurface: contrastRatio(safeColor(kit?.colors?.ink, d.ink).rgb, surface),
    primaryFromSurface: colorDistance(safeColor(kit?.colors?.primary, d.primary).rgb, surface),
  };
}

/** Nearer than this to its ground (see `colorDistance`), a button filled with the
 *  main colour is lost on it: black or midnight blue on a black bar. */
const BUTTON_LOST_BELOW = 0.15;

/** Linear blend of two RGB colours. `t` is the weight of `b` (0..1). */
function mix(a: Rgb, b: Rgb, t: number): Rgb {
  const w = Math.max(0, Math.min(1, t));
  return {
    r: a.r + (b.r - a.r) * w,
    g: a.g + (b.g - a.g) * w,
    b: a.b + (b.b - a.b) * w,
  };
}

/** Secondary text must clear WCAG AA (4.5:1); a hair over so rounding in
 *  the browser's compositing never lands it at 4.49. */
const SOFT_INK_MIN_CONTRAST = 4.6;
/** Faint ink also carries real words (a piece count, "optional", an old price),
 *  so it clears WCAG AA too; soft ink stays the darker of the two. */
const FAINT_INK_MIN_CONTRAST = 4.5;
/** The edge of a form field against its ground: WCAG 1.4.11's 3:1. */
const FIELD_EDGE_MIN_CONTRAST = 3;
/** Text in a brand hue, or on a brand-coloured block: WCAG AA. */
const BRAND_TEXT_MIN_CONTRAST = 4.5;
/** A headline's letters (24px and up): WCAG AA for large text. */
const DISPLAY_TEXT_MIN_CONTRAST = 3;

/**
 * The alpha at which `ink`, composited over each of `grounds`, reaches
 * `minContrast` on all of them, never below `floor`.
 *
 * A fixed alpha is only right for one ink/ground pair: 0.7 black on white is
 * about 8:1, but 0.7 of a warm brown ink on a cream ground is 4.3:1 and fails
 * AA. Solving per kit keeps the tint where it already passes and darkens it
 * only as far as each brand needs. Returns 1 when even solid ink cannot reach
 * the target (the kit itself is low-contrast; nothing lighter can do better).
 *
 * `mixedOn`: the tint is mixed once, on this ground, and stands on them all.
 */
function readableInkAlpha(
  ink: Rgb,
  grounds: readonly Rgb[],
  floor: number,
  minContrast: number,
  mixedOn?: Rgb,
): number {
  for (let step = Math.round(floor * 100); step <= 100; step += 1) {
    const alpha = step / 100;
    if (grounds.every((g) => contrastRatio(mix(mixedOn ?? g, ink, alpha), g) >= minContrast)) {
      return alpha;
    }
  }
  return 1;
}

/**
 * A status colour as words («توصيل مجاني», an error line): the kit's own hue
 * while it reads, else that hue pulled toward the ink just far enough. Green
 * stays green and red stays red, which falling back to ink would lose. Each
 * ground is also tried with a light tint of the hue, the badge behind it.
 */
function readableHue(hue: Rgb, ink: Rgb, surfaces: readonly Rgb[], minContrast = BRAND_TEXT_MIN_CONTRAST): string {
  const grounds = surfaces.flatMap((g) => [g, mix(g, hue, 0.1)]);
  for (let step = 0; step < 100; step += 1) {
    const words = mix(hue, ink, step / 100);
    if (grounds.every((g) => contrastRatio(words, g) >= minContrast)) return toHex(words);
  }
  return toHex(ink);
}

/** White paint and white cord: warm, as they are in the sun. On a page nearly as
 *  pale they would not be seen, and there a line is drawn in the main colour. */
const CHALK: Rgb = { r: 255, g: 253, b: 249 };
const CHALK_MIN_CONTRAST = 1.3;

/** How far a photo's words stand from the photo's own end of the scale. */
const PHOTO_WORDS_MIN_CONTRAST = 12;

/** Nearer than this to its card, an empty field can't be told from it; then it
 *  is deepened until it stands this far off. */
const FIELD_LOST_BELOW = 1.08;
const FIELD_ON_CARD_MIN_CONTRAST = 1.16;

/** `c`, pulled toward `end` just until it is far enough from `other`. */
function pulled(c: Rgb, end: Rgb, other: Rgb, enough: number): string {
  for (let step = 0; step < 100; step += 1) {
    const words = mix(c, end, step / 100);
    if (contrastRatio(words, other) >= enough) return toHex(words);
  }
  return toHex(end);
}

/** `rgb(r g b / a)` string with `a` clamped to [0, 1]. */
function rgba(rgb: Rgb, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  return `rgb(${Math.round(rgb.r)} ${Math.round(rgb.g)} ${Math.round(rgb.b)} / ${a})`;
}

/** RGB → HSL. `h` in degrees [0, 360), `s`/`l` in [0, 1]. */
function rgbToHsl({ r, g, b }: Rgb): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
  else if (max === gn) h = ((bn - rn) / d + 2) * 60;
  else h = ((rn - gn) / d + 4) * 60;
  return { h, s, l };
}

/** HSL → RGB. `h` in degrees (wrapped), `s`/`l` in [0, 1]. */
function hslToRgb(h: number, s: number, l: number): Rgb {
  const hn = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = l - c / 2;
  const [r1, g1, b1] =
    hn < 60 ? [c, x, 0]
    : hn < 120 ? [x, c, 0]
    : hn < 180 ? [0, c, x]
    : hn < 240 ? [0, x, c]
    : hn < 300 ? [x, 0, c]
    : [c, 0, x];
  return { r: (r1 + m) * 255, g: (g1 + m) * 255, b: (b1 + m) * 255 };
}

/**
 * Decorative surface band. Sections use three tinted surfaces to separate
 * adjacent blocks (note cards, FAQ icons, filter chips, announcement
 * tones). They must satisfy two constraints at once:
 *
 *   1. Follow the tenant's brand — a fixed pastel is unthemeable, which is
 *      what pinning them to mint/lilac/sky literals got us.
 *   2. Never collapse into one another — deriving each from a *different*
 *      brand colour did exactly that whenever a tenant set `secondary`
 *      close to `success`.
 *
 * Both hold if all three come from ONE anchor hue at fixed offsets, with
 * saturation and lightness clamped to a single band. Distinctness is then
 * a property of the offsets, not of the merchant's palette.
 */
const DECOR_HUE_OFFSETS = [0, 42, 200] as const;
const DECOR_SATURATION = { min: 0.42, max: 0.72 } as const;
const DECOR_LIGHTNESS = 0.82;
/**
 * Foreground lightness for the decorative band. It is NOT `onColor(...)`:
 * that picks between white and the tenant's ink, and a tenant running a
 * dark surface has a near-white ink, which on these permanently light
 * surfaces renders light-on-light. Because the band's lightness is fixed,
 * the readable foreground is fixed too — a deep shade of the same hue,
 * which keeps it on-brand while clearing AA by construction.
 */
const DECOR_INK_LIGHTNESS = 0.16;

function decorHue(anchor: Rgb): { h: number; sat: number } {
  const { h, s } = rgbToHsl(anchor);
  return {
    h,
    sat: Math.max(DECOR_SATURATION.min, Math.min(DECOR_SATURATION.max, s)),
  };
}

function decorSurface(anchor: Rgb, hueOffset: number): string {
  const { h, sat } = decorHue(anchor);
  return toHex(hslToRgb(h + hueOffset, sat, DECOR_LIGHTNESS));
}

function decorForeground(anchor: Rgb): string {
  const { h, sat } = decorHue(anchor);
  return toHex(hslToRgb(h, sat, DECOR_INK_LIGHTNESS));
}

/**
 * A slip of paper in the accent: a ticket, a tag. The decorative band's light
 * tint with as much of the accent itself in it as the words on it allow, so
 * gold is gold and every kit's paper is still light enough to write on.
 */
const PAPER_ACCENT_SHARE = 0.35;

function paperSurface(anchor: Rgb, inks: readonly Rgb[]): Rgb {
  const { h, sat } = decorHue(anchor);
  const light = hslToRgb(h, sat, DECOR_LIGHTNESS);
  for (let share = PAPER_ACCENT_SHARE; share > 0; share -= 0.05) {
    const paper = mix(light, anchor, share);
    if (inks.some((words) => contrastRatio(words, paper) >= BRAND_TEXT_MIN_CONTRAST)) return paper;
  }
  return light;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Token tables                                                         */
/* ─────────────────────────────────────────────────────────────────── */

/**
 * Card radius per shape setting.
 *
 * `pill` is deliberately NOT 9999 here. A fully-round radius is right for a
 * button or a chip, but applying it to a card-sized box turns a hero section
 * into a lozenge — Kinetic Ink and Sunbleach both rendered their hero as a
 * giant orange blob. Pills that really should be fully round read
 * `--bk-radius-pill`, which stays 9999.
 */
const RADIUS_CARD_PX: Record<BrandShape["radius"], number> = {
  none: 0,
  soft: 8,
  round: 16,
  pill: 28,
};

const RADIUS_INPUT_PX: Record<BrandShape["radius"], number> = {
  none: 0,
  soft: 6,
  round: 12,
  pill: 9999,
};

const BORDER_THICKNESS_PX: Record<BrandShape["border_thickness"], number> = {
  none: 0,
  thin: 1,
  thick: 2,
  chunky: 3,
};

const SCALE_BASE_REM: Record<BrandTypography["scale"], number> = {
  compact: 0.875,
  comfortable: 1,
  spacious: 1.125,
};

const SCALE_LEADING: Record<BrandTypography["scale"], number> = {
  compact: 1.4,
  comfortable: 1.55,
  spacious: 1.7,
};

const DURATION_FAST_MS: Record<BrandMotion["speed"], number> = {
  snappy: 80,
  normal: 150,
  slow: 300,
};

const DURATION_BASE_MS: Record<BrandMotion["speed"], number> = {
  snappy: 150,
  normal: 250,
  slow: 500,
};

/**
 * Section entrance — the scroll reveal. Deliberately slower than `base`: it
 * moves a whole block of the page, not a control under the pointer. It was a
 * fixed 0.7s, so a merchant who chose "snappy" still watched every section
 * ease in at the same pace as one who chose "slow".
 */
const DURATION_REVEAL_MS: Record<BrandMotion["speed"], number> = {
  snappy: 400,
  normal: 700,
  slow: 1100,
};

/**
 * Ambient loops — the marquee strips. One full pass, so the numbers are in
 * seconds, not the tens of milliseconds the other tiers deal in. Also a fixed
 * value before this: `BrandMotion.speed` governed the hover feedback and
 * nothing about the one piece of motion that runs continuously on the page.
 */
const DURATION_DRIFT_MS: Record<BrandMotion["speed"], number> = {
  snappy: 14000,
  normal: 22000,
  slow: 34000,
};

const WEDGE_MULTIPLIER: Record<BrandShape["rotation_intensity"], number> = {
  none: 0,
  subtle: 0.35,
  playful: 1,
  wild: 1.75,
};

/* ─────────────────────────────────────────────────────────────────── */
/* Shadow string builders                                               */
/* ─────────────────────────────────────────────────────────────────── */

function cardShadow(style: BrandShape["shadow_style"]): string {
  switch (style) {
    case "flat":
      return "none";
    case "soft":
      return "0 4px 12px rgb(0 0 0 / 0.08)";
    case "hard-offset":
      return "4px 4px 0px 0px var(--bk-ink)";
    case "elevated":
      return "0 10px 30px rgb(0 0 0 / 0.18)";
  }
}

function buttonShadow(style: BrandShape["shadow_style"]): string {
  switch (style) {
    case "flat":
      return "none";
    case "soft":
      return "0 2px 6px rgb(0 0 0 / 0.08)";
    case "hard-offset":
      return "2px 2px 0px 0px var(--bk-ink)";
    case "elevated":
      return "0 6px 18px rgb(0 0 0 / 0.16)";
  }
}

/* ─────────────────────────────────────────────────────────────────── */
/* Font-stack builder                                                   */
/* ─────────────────────────────────────────────────────────────────── */

/**
 * Families the storefront root layout self-hosts through `next/font/local`
 * (committed woff2 files, see `apps/storefront/app/fonts/brand-fonts.ts`)
 * and exposes as CSS variables (RC3). Each face gets a generated family
 * name, so a stack must reference the variable to use it; the plain name
 * stays as the `var()` fallback for surfaces that do not mount the root
 * layout (platform live-preview, tests) — those resolve exactly as before.
 * Keep in sync with `apps/storefront/app/fonts/brand-fonts.ts`.
 */
export const SELF_HOSTED_FONT_VARS: Readonly<Record<string, string>> = {
  "Bricolage Grotesque": "--font-bricolage",
  "DM Sans": "--font-dm-sans",
  Cairo: "--font-cairo",
  "Noto Sans Arabic": "--font-noto-arabic",
  "IBM Plex Sans Arabic": "--font-plex-arabic",
  "Readex Pro": "--font-readex-pro",
};

/** A single font-family entry: the self-hosted `var()` when available, else the quoted name. */
export function fontFamilyRef(name: string): string {
  const cssVar = SELF_HOSTED_FONT_VARS[name];
  return cssVar ? `var(${cssVar}, '${name}')` : `'${name}'`;
}

/** Build a CSS font-family stack from a Google-Font display name.
 *  `beforeNoto` are faces tried after the Latin pair and before the Noto
 *  tail (see the Arabic display stack below). */
export function fontStack(
  name: string | undefined,
  fallback: string,
  kind: "display" | "body",
  beforeNoto: readonly string[] = [],
): string {
  const generic = kind === "display" ? "sans-serif" : "sans-serif";
  const cleaned = (name && name.trim()) || fallback;
  const extra = beforeNoto
    .filter((face) => face !== cleaned && face !== fallback && face !== "Noto Sans Arabic")
    .map((face) => `${fontFamilyRef(face)}, `)
    .join("");
  // EC14: 'Noto Sans Arabic' covers the Arabic/Kurdish glyphs that the Latin
  // brand faces (Bricolage / DM Sans / most Google display fonts) lack — without
  // it, Arabic text drops to the system font. It is subset to the Arabic
  // unicode-range, so Latin-only stores never download it.
  return `${fontFamilyRef(cleaned)}, ${fontFamilyRef(fallback)}, ${extra}${fontFamilyRef("Noto Sans Arabic")}, ${generic}`;
}

/* ─────────────────────────────────────────────────────────────────── */
/* The emitted variable names — exported for tests & debugging       */
/* ─────────────────────────────────────────────────────────────────── */

export const BK_VAR_NAMES = [
  // Colors — base (8)
  "--bk-primary",
  "--bk-secondary",
  "--bk-accent",
  "--bk-surface",
  "--bk-surface-alt",
  "--bk-ink",
  "--bk-success",
  "--bk-danger",
  // Colors — decorative surfaces derived from the accent hue (4)
  "--bk-decor-a",
  "--bk-decor-b",
  "--bk-decor-c",
  "--bk-on-decor",
  // Colors — text that is safe on a filled swatch (4)
  "--bk-ink-on-decor",
  "--bk-ink-on-accent",
  "--bk-ink-on-primary",
  "--bk-ink-on-success",
  // Colors — a slip of paper in the accent, and what is written on it (3)
  "--bk-paper",
  "--bk-ink-on-paper",
  "--bk-success-mark-on-paper",
  // Colors — derived (13)
  "--bk-on-primary",
  "--bk-on-secondary",
  "--bk-on-accent",
  "--bk-primary-hover",
  "--bk-primary-active",
  "--bk-primary-soft",
  "--bk-primary-disabled",
  "--bk-focus-ring",
  "--bk-ink-soft",
  "--bk-ink-faint",
  "--bk-ink-soft-solid",
  "--bk-ink-faint-solid",
  "--bk-divider",
  // Colors — a brand hue used AS TEXT, only where it reads (9)
  "--bk-primary-text",
  "--bk-primary-display",
  "--bk-accent-display",
  "--bk-secondary-display",
  "--bk-primary-on-ink",
  "--bk-success-text",
  "--bk-danger-text",
  "--bk-accent-on-ink",
  "--bk-secondary-on-ink",
  // Colors — white paint and white cloth laid straight on the page, the large
  // numbers printed on the cloth, and small words on it (4)
  "--bk-chalk",
  "--bk-cloth",
  "--bk-on-cloth",
  "--bk-words-on-cloth",
  // Colors — a button in the main colour where that is nearly its ground's (3)
  "--bk-button-on-ink",
  "--bk-words-on-ink-button",
  "--bk-button-edge",
  // Colors — one of the kit's colours as words on another (5)
  "--bk-words-on-secondary",
  "--bk-words-on-accent",
  "--bk-secondary-on-primary",
  "--bk-surface-alt-on-primary",
  "--bk-primary-on-secondary",
  // Colors — words over a photo with a dark or a light wall (2)
  "--bk-light",
  "--bk-dark",
  // Colors — the ground of a place to write in, with an edge and without (2)
  "--bk-field",
  "--bk-field-bare",
  // Colors — `light` or `dark`, for what the browser draws itself (1)
  "--bk-scheme",
  // Typography (9)
  "--bk-font-display",
  "--bk-font-body",
  "--bk-font-display-ar",
  "--bk-font-body-ar",
  "--bk-font-figures",
  "--bk-display-leading",
  "--bk-display-wide",
  "--bk-scale-base",
  "--bk-scale-leading",
  // Shape (9)
  "--bk-radius-card",
  "--bk-radius-pill",
  "--bk-radius-input",
  "--bk-border-thickness",
  "--bk-border-thickness-bold",
  "--bk-field-border",
  "--bk-shadow-card",
  "--bk-shadow-button",
  "--bk-card-drawn",
  // Motion (5)
  "--bk-motion",
  "--bk-duration-fast",
  "--bk-duration-base",
  "--bk-duration-reveal",
  "--bk-duration-drift",
  // Wedge / rotation intensity (1)
  "--bk-wedge-multiplier",
] as const;

export type BkVarName = (typeof BK_VAR_NAMES)[number];

/* ─────────────────────────────────────────────────────────────────── */
/* The emitter                                                          */
/* ─────────────────────────────────────────────────────────────────── */

/**
 * Build a flat CSS-vars object for a `BrandKit`. Spread on the root
 * `<div style={...}>` of the storefront tenant layout. Pure, SSR-safe,
 * never throws — malformed colour inputs silently fall back to the
 * corresponding `EMPTY_BRAND_KIT.colors` value.
 *
 * Emits exactly the variables listed in `BK_VAR_NAMES` (grouped into the documented colour/typography/shape/motion surface).
 */
export function buildBrandKitVars(
  kit: BrandKit,
  opts?: {
    /**
     * Locale of the page being rendered. When `ar`/`ku` AND the kit
     * carries an Arabic pairing ([D3]), the MAIN font vars swap to the
     * Arabic stack (Latin face kept as fallback for mixed content).
     * Sections consume the vars via inline styles, so the swap must
     * happen at emit time — a stylesheet `:lang()` override can never
     * beat an inline `font-family: var(--bk-font-display)`.
     */
    locale?: string;
  },
): React.CSSProperties {
  const defaults = EMPTY_BRAND_KIT.colors;

  // Colors — sanitize all inputs against EMPTY_BRAND_KIT.
  const primaryC = safeColor(kit.colors?.primary, defaults.primary);
  const secondaryC = safeColor(kit.colors?.secondary, defaults.secondary);
  const accentC = safeColor(kit.colors?.accent, defaults.accent);
  const surfaceC = safeColor(kit.colors?.surface, defaults.surface);
  const surfaceAltC = safeColor(kit.colors?.surface_alt, defaults.surface_alt);
  const inkC = safeColor(kit.colors?.ink, defaults.ink);
  const successC = safeColor(kit.colors?.success, defaults.success);
  const dangerC = safeColor(kit.colors?.danger, defaults.danger);

  const primaryHex = primaryC.hex;
  const secondaryHex = secondaryC.hex;
  const accentHex = accentC.hex;
  const surfaceHex = surfaceC.hex;
  const surfaceAltHex = surfaceAltC.hex;
  const inkHex = inkC.hex;
  const successHex = successC.hex;
  const dangerHex = dangerC.hex;

  const primary = primaryC.rgb;
  const secondary = secondaryC.rgb;
  const accent = accentC.rgb;
  const ink = inkC.rgb;
  const surface = surfaceC.rgb;

  // Text on a filled swatch: whichever of the kit's own ink and surface
  // reads better on it, by measured contrast. The old rule ("white on dark
  // colours, ink on light ones") assumed ink is dark; on a dark kit such as
  // Chrome Night (ink #eceef1, primary #d6dce4) it put light text on a
  // light primary at about 1.1:1.
  const onColor = (c: Rgb): string =>
    contrastRatio(c, ink) >= contrastRatio(c, surface) ? inkHex : surfaceHex;
  // Small words on a filled block (a button). Where neither of the two reads
  // on it (a red shop on a pale blue page), plain white or black does.
  const wordsOn = (c: Rgb): string =>
    [ink, surface].some((w) => contrastRatio(c, w) >= BRAND_TEXT_MIN_CONTRAST)
      ? onColor(c)
      : contrastRatio(c, WHITE) >= contrastRatio(c, BLACK)
        ? toHex(WHITE)
        : toHex(BLACK);
  const onPrimary = wordsOn(primary);
  const wordsOnSecondary = wordsOn(secondary);
  // One of the kit's colours as words on another: kept while it reads there,
  // else that block's own words. Amber on plum is a fine pair until the
  // merchant's main colour turns yellow.
  const hueOn = (words: SafeColor, block: Rgb, sure: string): string =>
    contrastRatio(words.rgb, block) >= BRAND_TEXT_MIN_CONTRAST ? words.hex : sure;

  const [decorA, decorB, decorC] = DECOR_HUE_OFFSETS.map((o) =>
    decorSurface(accent, o),
  ) as [string, string, string];
  const onDecor = decorForeground(accent);

  // The kit's own ink on a coloured block while it reads there, else the
  // block's measured partner. A dark kit's ink is near-white, so ink on its
  // light tints was 1.1 to 1.9:1; every light kit keeps its ink unchanged.
  const inkOn = (grounds: readonly string[], partner: string): string =>
    grounds.every((g) => contrastRatio(ink, safeColor(g, inkHex).rgb) >= BRAND_TEXT_MIN_CONTRAST)
      ? inkHex
      : partner;

  const paper = paperSurface(accent, [ink, safeColor(onDecor, inkHex).rgb]);
  const paperHex = toHex(paper);
  const inkOnPaper = inkOn([paperHex], onDecor);

  const primaryHoverHex = toHex(mix(primary, ink, 0.1));
  const primaryActiveHex = toHex(mix(primary, ink, 0.18));
  const primarySoft = rgba(primary, 0.12);
  const primaryDisabled = rgba(primary, 0.4);
  const focusRing = rgba(primary, 0.5);
  // 0.7 clears WCAG AA (4.5:1) for secondary text on the cream/white
  // surfaces; 0.25 failed badly so faint is bumped for de-emphasised labels
  // (placeholders, decorative) while real text uses ink-soft.
  const textGrounds = [surface, surfaceAltC.rgb];
  const inkSoft = rgba(ink, readableInkAlpha(ink, textGrounds, 0.7, SOFT_INK_MIN_CONTRAST));
  const inkFaint = rgba(ink, readableInkAlpha(ink, textGrounds, 0.38, FAINT_INK_MIN_CONTRAST));
  // The same two tints without the alpha. Joined Arabic letters overlap, so
  // see-through words show a darker spot at every joint.
  const solidInk = (floor: number, minContrast: number): string =>
    toHex(mix(surface, ink, readableInkAlpha(ink, textGrounds, floor, minContrast, surface)));
  const divider = rgba(ink, 0.1);
  // A brand hue as text: kept while it passes AA on the ground it sits on,
  // else the kit's own readable text colour. A yellow primary makes a fine
  // button and an unreadable total on cream; a light-ink (dark) kit turns the
  // ink-filled footer into a pale one, where an amber heading washes out.
  const primaryText = textGrounds.every((g) => contrastRatio(primary, g) >= BRAND_TEXT_MIN_CONTRAST)
    ? primaryHex
    : inkHex;
  // The same hue in a headline: large letters read at 3:1, so the colour
  // stays and only deepens as far as it must.
  const primaryDisplay = readableHue(primary, ink, [surface], DISPLAY_TEXT_MIN_CONTRAST);
  // The accent or the second colour in a headline, on either ground, while it
  // reads there; then the main colour, then the ink. Never a darkened accent:
  // amber turns to mud before it reads on white.
  const inHeadline = (c: Rgb) => textGrounds.every((g) => contrastRatio(c, g) >= DISPLAY_TEXT_MIN_CONTRAST);
  const headline = (c: Rgb) => toHex([c, primary].find(inHeadline) ?? ink);
  // Lines on a pitch, a net: white wherever white can be seen on the page, else
  // the main colour, deepened until a thin line reads. A shirt is large and has
  // its folds to be seen by, so the main colour stays as bright as it is there.
  // Its number takes the page's colour while that reads on it.
  const seenOnPage = (c: Rgb) => contrastRatio(c, surface) >= CHALK_MIN_CONTRAST;
  const chalk = seenOnPage(CHALK) ? CHALK : safeColor(primaryDisplay, inkHex).rgb;
  const cloth = [CHALK, primary].find(seenOnPage) ?? chalk;
  const onCloth = contrastRatio(surface, cloth) >= DISPLAY_TEXT_MIN_CONTRAST ? surfaceHex : wordsOn(cloth);
  // A hue as words on a bar filled with ink; the page colour reads there
  // whenever ink reads on the page.
  const onInk = (words: SafeColor) => hueOn(words, ink, surfaceHex);
  // A button in the main colour is told from its ground by its look alone. In a
  // shop whose main colour is nearly its ink (black, midnight blue), the one on a
  // bar filled with ink is the other way round: the page colour, words in ink.
  // One nearly as light or as dark as the page itself keeps an edge there.
  const lostOn = (ground: Rgb): boolean => colorDistance(primary, ground) < BUTTON_LOST_BELOW;
  // Words over a photo. Its wall stays light or dark whatever the kit, so the
  // words take the lighter or the darker of ink and page colour, pulled to
  // white or black when neither goes far enough (white ink on a blue page).
  const [lighter, darker] = contrastRatio(ink, BLACK) >= contrastRatio(surface, BLACK) ? [ink, surface] : [surface, ink];

  // An empty field is nearly white while the shop writes in dark ink and nearly
  // black while it writes in light ink, so what a shopper types always reads.
  // With no edge drawn around it, it would vanish on a card as pale as that
  // (white, in every ready theme): there it takes the page's own colour,
  // deepened until it can be told from the card.
  const field = mix(surface, contrastRatio(ink, WHITE) >= contrastRatio(ink, BLACK) ? WHITE : BLACK, 0.82);
  const fieldBare =
    contrastRatio(field, surfaceAltC.rgb) >= FIELD_LOST_BELOW
      ? toHex(field)
      : pulled(surface, ink, surfaceAltC.rgb, FIELD_ON_CARD_MIN_CONTRAST);

  // Typography
  const latinDisplayName = kit.typography?.display?.trim() || "Bricolage Grotesque";
  const latinDisplay = fontStack(latinDisplayName, "Bricolage Grotesque", "display");
  const latinBody = fontStack(kit.typography?.body, "DM Sans", "body");
  // Arabic pairing ([D3]): prepend the Arabic face to the Latin stack so
  // Latin brand names inside Arabic copy still render in the brand face.
  const arDisplayName = kit.typography?.display_ar?.trim();
  const arBodyName = kit.typography?.body_ar?.trim();
  // A letter the Arabic display face lacks falls to the Arabic body face, which
  // the page already downloads, before Noto. Readex Pro has no چ گ پ ک ی
  // (Google's own file covers 82 code points), so one «تحچي» in the footer
  // heading made every page fetch the 166 KB Noto Arabic file and draw that
  // letter in a third font.
  const fontDisplayAr = arDisplayName
    ? `${fontFamilyRef(arDisplayName)}, ${fontStack(
        latinDisplayName,
        "Bricolage Grotesque",
        "display",
        arBodyName && arBodyName !== arDisplayName ? [arBodyName] : [],
      )}`
    : latinDisplay;
  const fontBodyAr = arBodyName ? `${fontFamilyRef(arBodyName)}, ${latinBody}` : latinBody;
  const isArabicScript = opts?.locale === "ar" || opts?.locale === "ku";
  const fontDisplay = isArabicScript ? fontDisplayAr : latinDisplay;
  const fontBody = isArabicScript ? fontBodyAr : latinBody;
  const scale: BrandTypography["scale"] = kit.typography?.scale ?? "comfortable";
  const scaleBase = SCALE_BASE_REM[scale] ?? SCALE_BASE_REM.comfortable;
  const scaleLeading = SCALE_LEADING[scale] ?? SCALE_LEADING.comfortable;

  // Shape
  const radius: BrandShape["radius"] = kit.shape?.radius ?? "round";
  const borderKey: BrandShape["border_thickness"] = kit.shape?.border_thickness ?? "chunky";
  const shadowStyle: BrandShape["shadow_style"] = kit.shape?.shadow_style ?? "hard-offset";
  const rotationKey: BrandShape["rotation_intensity"] = kit.shape?.rotation_intensity ?? "playful";

  const radiusCardPx = RADIUS_CARD_PX[radius] ?? RADIUS_CARD_PX.round;
  const radiusInputPx = RADIUS_INPUT_PX[radius] ?? RADIUS_INPUT_PX.round;
  const borderPx = BORDER_THICKNESS_PX[borderKey] ?? BORDER_THICKNESS_PX.chunky;
  const borderBoldPx = Math.round(borderPx * 1.33);
  // A borderless kit still needs its form fields drawn: on a card of the same
  // surface colour an input without an edge is invisible until it is tapped.
  // 3:1 is WCAG 1.4.11's floor for the edge of a control.
  const fieldBorder =
    borderPx > 0
      ? "var(--bk-border-thickness) solid var(--bk-ink)"
      : `1px solid ${rgba(ink, readableInkAlpha(ink, textGrounds, 0.3, FIELD_EDGE_MIN_CONTRAST))}`;

  // Motion
  const motionEnabled = kit.motion?.enabled !== false;
  const speed: BrandMotion["speed"] = kit.motion?.speed ?? "normal";
  const fast = DURATION_FAST_MS[speed] ?? DURATION_FAST_MS.normal;
  const base = DURATION_BASE_MS[speed] ?? DURATION_BASE_MS.normal;
  const reveal = DURATION_REVEAL_MS[speed] ?? DURATION_REVEAL_MS.normal;
  const drift = DURATION_DRIFT_MS[speed] ?? DURATION_DRIFT_MS.normal;

  const wedge = WEDGE_MULTIPLIER[rotationKey] ?? WEDGE_MULTIPLIER.playful;

  const vars: Record<string, string | number> = {
    // Colors — base
    "--bk-primary": primaryHex,
    "--bk-secondary": secondaryHex,
    "--bk-accent": accentHex,
    "--bk-surface": surfaceHex,
    "--bk-surface-alt": surfaceAltHex,
    "--bk-ink": inkHex,
    "--bk-success": successHex,
    "--bk-danger": dangerHex,
    // Colors — decorative surfaces. Anchored on the accent hue at fixed
    // offsets so they track the brand yet stay mutually distinct; see
    // `decorSurface`. `on-decor` is computed once because all three share
    // one lightness band, so one foreground reads correctly on all of them
    // — including on a dark-ink tenant, where hardcoded ink did not.
    "--bk-decor-a": decorA,
    "--bk-decor-b": decorB,
    "--bk-decor-c": decorC,
    "--bk-on-decor": onDecor,
    // Colors — text on a filled swatch
    "--bk-ink-on-decor": inkOn([decorA, decorB, decorC], onDecor),
    "--bk-ink-on-accent": inkOn([accentHex], onColor(accent)),
    "--bk-ink-on-primary": inkOn([primaryHex], onPrimary),
    "--bk-ink-on-success": inkOn([successHex], onColor(successC.rgb)),
    // Colors — a slip of paper in the accent
    "--bk-paper": paperHex,
    "--bk-ink-on-paper": inkOnPaper,
    // A tick, not words: 3:1 is enough, so it stays green.
    "--bk-success-mark-on-paper": readableHue(successC.rgb, safeColor(inkOnPaper, inkHex).rgb, [paper], DISPLAY_TEXT_MIN_CONTRAST),
    // Colors — derived
    "--bk-on-primary": onPrimary,
    "--bk-on-secondary": onColor(secondary),
    "--bk-on-accent": onColor(accent),
    "--bk-primary-hover": primaryHoverHex,
    "--bk-primary-active": primaryActiveHex,
    "--bk-primary-soft": primarySoft,
    "--bk-primary-disabled": primaryDisabled,
    "--bk-focus-ring": focusRing,
    "--bk-ink-soft": inkSoft,
    "--bk-ink-faint": inkFaint,
    "--bk-ink-soft-solid": solidInk(0.7, SOFT_INK_MIN_CONTRAST),
    "--bk-ink-faint-solid": solidInk(0.38, FAINT_INK_MIN_CONTRAST),
    "--bk-divider": divider,
    "--bk-primary-text": primaryText,
    "--bk-primary-display": primaryDisplay,
    "--bk-accent-display": headline(accent),
    "--bk-secondary-display": headline(secondary),
    "--bk-primary-on-ink": onInk(primaryC),
    "--bk-success-text": readableHue(successC.rgb, ink, textGrounds),
    "--bk-danger-text": readableHue(dangerC.rgb, ink, textGrounds),
    "--bk-accent-on-ink": onInk(accentC),
    "--bk-secondary-on-ink": onInk(secondaryC),
    "--bk-chalk": toHex(chalk),
    "--bk-cloth": toHex(cloth),
    "--bk-on-cloth": onCloth,
    "--bk-words-on-cloth": wordsOn(cloth),
    "--bk-button-on-ink": lostOn(ink) ? surfaceHex : primaryHex,
    "--bk-words-on-ink-button": lostOn(ink) ? inkHex : onPrimary,
    "--bk-button-edge": lostOn(surface) ? solidInk(0.38, FAINT_INK_MIN_CONTRAST) : "transparent",
    "--bk-words-on-secondary": wordsOnSecondary,
    "--bk-words-on-accent": wordsOn(accent),
    "--bk-secondary-on-primary": hueOn(secondaryC, primary, onPrimary),
    "--bk-surface-alt-on-primary": hueOn(surfaceAltC, primary, onPrimary),
    "--bk-primary-on-secondary": hueOn(primaryC, secondary, wordsOnSecondary),
    "--bk-light": pulled(lighter, WHITE, BLACK, PHOTO_WORDS_MIN_CONTRAST),
    "--bk-dark": pulled(darker, BLACK, WHITE, PHOTO_WORDS_MIN_CONTRAST),
    "--bk-field": toHex(field),
    "--bk-field-bare": fieldBare,
    "--bk-scheme": contrastRatio(surface, WHITE) > contrastRatio(surface, BLACK) ? "dark" : "light",
    // Typography
    "--bk-font-display": fontDisplay,
    "--bk-font-body": fontBody,
    "--bk-font-display-ar": fontDisplayAr,
    "--bk-font-body-ar": fontBodyAr,
    // The Latin title face in every language, for numbers and size letters
    // drawn as large as a title.
    "--bk-font-figures": latinDisplay,
    "--bk-display-leading": String(isArabicScript ? titleLeading(arDisplayName || undefined) : 0),
    "--bk-display-wide": String(titleWide(isArabicScript ? arDisplayName || "Noto Sans Arabic" : latinDisplayName)),
    "--bk-scale-base": `${scaleBase}rem`,
    "--bk-scale-leading": String(scaleLeading),
    // Shape
    "--bk-radius-card": `${radiusCardPx}px`,
    "--bk-radius-pill": `9999px`,
    "--bk-radius-input": `${radiusInputPx}px`,
    "--bk-border-thickness": `${borderPx}px`,
    "--bk-border-thickness-bold": `${borderBoldPx}px`,
    "--bk-field-border": fieldBorder,
    "--bk-shadow-card": cardShadow(shadowStyle),
    "--bk-shadow-button": buttonShadow(shadowStyle),
    // 1 where a card is told from the page by an edge or a shadow. Where it is
    // 0, a look may lay a form open on the page, with no padding of its own.
    "--bk-card-drawn": borderPx > 0 || shadowStyle !== "flat" ? "1" : "0",
    // Motion
    "--bk-motion": motionEnabled ? "auto" : "reduce",
    "--bk-duration-fast": `${fast}ms`,
    "--bk-duration-base": `${base}ms`,
    "--bk-duration-reveal": `${reveal}ms`,
    "--bk-duration-drift": `${drift}ms`,
    // Wedge
    "--bk-wedge-multiplier": String(wedge),
  };

  // React typings don't expose custom properties on CSSProperties without
  // a cast — this is the idiomatic escape hatch.
  return vars as unknown as React.CSSProperties;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Google-fonts URL builder (used by the tenant layout)                 */
/* ─────────────────────────────────────────────────────────────────── */

/**
 * Weights requested for every Google-hosted kit font. Section headings use
 * `font-black` (900); the previous 400-700 request made Google serve 700 and
 * the browser synthesised the rest (P2-2). Families that do not carry a
 * weight are simply omitted by the Google CSS endpoint.
 */
export const BRAND_KIT_FONT_WEIGHTS = "400;500;600;700;800;900";

/**
 * Build a Google Fonts CSS2 URL for the kit's display + body fonts,
 * skipping any name in `skip` (self-hosted by the root layout, see
 * SELF_HOSTED_FONT_VARS) and deduping repeats. Returns `null` if nothing
 * remains to fetch.
 */
export function buildBrandKitFontsUrl(
  kit: BrandKit,
  skip: ReadonlySet<string> = new Set(Object.keys(SELF_HOSTED_FONT_VARS)),
): string | null {
  const names = new Set<string>();
  const add = (n: string | undefined) => {
    if (!n) return;
    const t = n.trim();
    if (!t) return;
    if (skip.has(t)) return;
    names.add(t);
  };
  add(kit.typography?.display);
  add(kit.typography?.body);
  add(kit.typography?.display_ar);
  add(kit.typography?.body_ar);
  if (names.size === 0) return null;
  const families = Array.from(names)
    .map((f) => `family=${f.replace(/\s+/g, "+")}:wght@${BRAND_KIT_FONT_WEIGHTS}`)
    .join("&");
  return `https://fonts.googleapis.com/css2?${families}&display=swap`;
}
