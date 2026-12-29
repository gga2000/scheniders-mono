// =====================================================================
// Tests for the brand-kit CSS-variable emitter.
// =====================================================================

import { describe, expect, it } from "vitest";
import { EMPTY_BRAND_KIT } from "./types/store-config-v2-resolver";
import type { BrandKit } from "./types/store-config-v2";

import {
  BK_VAR_NAMES,
  BRAND_KIT_FONT_WEIGHTS,
  buildBrandKitFontsUrl,
  buildBrandKitVars,
  brandKitContrast,
  hexContrast,
  fontStack,
} from "./brand-kit-vars";

/** Shallow-clone the empty brand kit so individual tests can mutate safely. */
function cloneKit(): BrandKit {
  return JSON.parse(JSON.stringify(EMPTY_BRAND_KIT)) as BrandKit;
}

describe("buildBrandKitVars — default snapshot", () => {
  it("emits exactly the documented variable surface with the expected defaults", () => {
    const vars = buildBrandKitVars(EMPTY_BRAND_KIT) as Record<string, string | number>;
    expect(Object.keys(vars).sort()).toEqual([...BK_VAR_NAMES].sort());
    expect(vars).toMatchInlineSnapshot(`
      {
        "--bk-accent": "#ffd84a",
        "--bk-accent-display": "#1a1a1a",
        "--bk-accent-on-ink": "#ffd84a",
        "--bk-border-thickness": "3px",
        "--bk-border-thickness-bold": "4px",
        "--bk-button-edge": "transparent",
        "--bk-button-on-ink": "#ff5a8a",
        "--bk-card-drawn": "1",
        "--bk-chalk": "#e6537e",
        "--bk-cloth": "#ff5a8a",
        "--bk-danger": "#ef4444",
        "--bk-danger-text": "#be3a3a",
        "--bk-dark": "#1a1a1a",
        "--bk-decor-a": "#f2e4b0",
        "--bk-decor-b": "#d2f2b0",
        "--bk-decor-c": "#b8b0f2",
        "--bk-display-leading": "0",
        "--bk-display-wide": "1.15",
        "--bk-divider": "rgb(26 26 26 / 0.1)",
        "--bk-duration-base": "250ms",
        "--bk-duration-drift": "22000ms",
        "--bk-duration-fast": "150ms",
        "--bk-duration-reveal": "700ms",
        "--bk-field": "#fffefc",
        "--bk-field-bare": "#f4ece2",
        "--bk-field-border": "var(--bk-border-thickness) solid var(--bk-ink)",
        "--bk-focus-ring": "rgb(255 90 138 / 0.5)",
        "--bk-font-body": "var(--font-dm-sans, 'DM Sans'), var(--font-dm-sans, 'DM Sans'), var(--font-noto-arabic, 'Noto Sans Arabic'), sans-serif",
        "--bk-font-body-ar": "var(--font-dm-sans, 'DM Sans'), var(--font-dm-sans, 'DM Sans'), var(--font-noto-arabic, 'Noto Sans Arabic'), sans-serif",
        "--bk-font-display": "var(--font-bricolage, 'Bricolage Grotesque'), var(--font-bricolage, 'Bricolage Grotesque'), var(--font-noto-arabic, 'Noto Sans Arabic'), sans-serif",
        "--bk-font-display-ar": "var(--font-bricolage, 'Bricolage Grotesque'), var(--font-bricolage, 'Bricolage Grotesque'), var(--font-noto-arabic, 'Noto Sans Arabic'), sans-serif",
        "--bk-font-figures": "var(--font-bricolage, 'Bricolage Grotesque'), var(--font-bricolage, 'Bricolage Grotesque'), var(--font-noto-arabic, 'Noto Sans Arabic'), sans-serif",
        "--bk-ink": "#1a1a1a",
        "--bk-ink-faint": "rgb(26 26 26 / 0.61)",
        "--bk-ink-faint-solid": "#73706c",
        "--bk-ink-on-accent": "#1a1a1a",
        "--bk-ink-on-decor": "#1a1a1a",
        "--bk-ink-on-paper": "#1a1a1a",
        "--bk-ink-on-primary": "#1a1a1a",
        "--bk-ink-on-success": "#1a1a1a",
        "--bk-ink-soft": "rgb(26 26 26 / 0.7)",
        "--bk-ink-soft-solid": "#5f5c59",
        "--bk-light": "#fff7ed",
        "--bk-motion": "auto",
        "--bk-on-accent": "#1a1a1a",
        "--bk-on-cloth": "#1a1a1a",
        "--bk-on-decor": "#463a0b",
        "--bk-on-primary": "#1a1a1a",
        "--bk-on-secondary": "#1a1a1a",
        "--bk-paper": "#f7e08c",
        "--bk-primary": "#ff5a8a",
        "--bk-primary-active": "#d64e76",
        "--bk-primary-disabled": "rgb(255 90 138 / 0.4)",
        "--bk-primary-display": "#e6537e",
        "--bk-primary-hover": "#e8547f",
        "--bk-primary-on-ink": "#ff5a8a",
        "--bk-primary-on-secondary": "#1a1a1a",
        "--bk-primary-soft": "rgb(255 90 138 / 0.12)",
        "--bk-primary-text": "#1a1a1a",
        "--bk-radius-card": "16px",
        "--bk-radius-input": "12px",
        "--bk-radius-pill": "9999px",
        "--bk-scale-base": "1rem",
        "--bk-scale-leading": "1.55",
        "--bk-scheme": "light",
        "--bk-secondary": "#7cf0bd",
        "--bk-secondary-display": "#1a1a1a",
        "--bk-secondary-on-ink": "#7cf0bd",
        "--bk-secondary-on-primary": "#1a1a1a",
        "--bk-shadow-button": "2px 2px 0px 0px var(--bk-ink)",
        "--bk-shadow-card": "4px 4px 0px 0px var(--bk-ink)",
        "--bk-success": "#7cf0bd",
        "--bk-success-mark-on-paper": "#4d896f",
        "--bk-success-text": "#467a63",
        "--bk-surface": "#fff7ed",
        "--bk-surface-alt": "#ffffff",
        "--bk-surface-alt-on-primary": "#1a1a1a",
        "--bk-wedge-multiplier": "1",
        "--bk-words-on-accent": "#1a1a1a",
        "--bk-words-on-cloth": "#1a1a1a",
        "--bk-words-on-ink-button": "#1a1a1a",
        "--bk-words-on-secondary": "#1a1a1a",
      }
    `);
  });
});

describe("buildBrandKitVars — color derivations", () => {
  it("pure black primary derives the kit's surface as its on-color", () => {
    const k = cloneKit();
    k.colors.primary = "#000000";
    const v = buildBrandKitVars(k) as Record<string, string>;
    expect(v["--bk-on-primary"]).toBe(k.colors.surface.toLowerCase());
  });

  it("the default candy pink gets ink, not white (2.97:1 failed AA; ink is 5.87:1)", () => {
    const v = buildBrandKitVars(cloneKit()) as Record<string, string>;
    expect(v["--bk-on-primary"]).toBe(EMPTY_BRAND_KIT.colors.ink.toLowerCase());
  });

  it("a dark kit with a light primary gets the dark surface, not light ink (Chrome Night)", () => {
    const k = cloneKit();
    k.colors = {
      primary: "#d6dce4",
      secondary: "#878e98",
      accent: "#eceef1",
      surface: "#141619",
      surface_alt: "#1d2126",
      ink: "#eceef1",
      success: "#4fbf8b",
      danger: "#e5645d",
    };
    const v = buildBrandKitVars(k) as Record<string, string>;
    // The old luminance rule picked ink #eceef1 here: about 1.1:1.
    expect(v["--bk-on-primary"]).toBe("#141619");
    expect(v["--bk-on-accent"]).toBe("#141619");
    expect(v["--bk-on-secondary"]).toBe("#141619");
  });

  it("a main colour neither of the kit's own reads on gets plain white or black (a red shop on pale blue: 3.98:1)", () => {
    const k = cloneKit();
    k.colors = { ...k.colors, surface: "#b9dcf2", surface_alt: "#e9f4fb", ink: "#0f2547" };
    for (const [primary, words] of [["#c81e1e", "#ffffff"], ["#7b7b7b", "#000000"], ["#12284c", "#b9dcf2"]]) {
      k.colors.primary = primary;
      const v = buildBrandKitVars(k) as Record<string, string>;
      expect(v["--bk-on-primary"], primary).toBe(words);
      expect(hexContrast(primary, words)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("trims a padded hex before emitting it", () => {
    const k = cloneKit();
    k.colors.primary = "  #AABBCC ";
    const v = buildBrandKitVars(k) as Record<string, string>;
    expect(v["--bk-primary"]).toBe("#aabbcc");
  });

  it("pure white primary derives ink on-color", () => {
    const k = cloneKit();
    k.colors.primary = "#ffffff";
    const v = buildBrandKitVars(k) as Record<string, string>;
    expect(v["--bk-on-primary"]).toBe(k.colors.ink.toLowerCase());
  });

  it("invalid hex silently falls back to the EMPTY_BRAND_KIT default", () => {
    const k = cloneKit();
    k.colors.primary = "#zzzzzz";
    const v = buildBrandKitVars(k) as Record<string, string>;
    expect(v["--bk-primary"]).toBe(EMPTY_BRAND_KIT.colors.primary.toLowerCase());
  });

  it("emits primary-soft as a 0.12 alpha of primary", () => {
    const k = cloneKit();
    k.colors.primary = "#ff0000";
    const v = buildBrandKitVars(k) as Record<string, string>;
    expect(v["--bk-primary-soft"]).toBe("rgb(255 0 0 / 0.12)");
  });

  it("darkens ink-soft until secondary text passes AA on the kit's own grounds", () => {
    // Schneiders: warm brown ink on cream. A fixed 0.7 alpha gave #7e746e,
    // 4.3:1 on #fdf8ef, which fails AA on every page that used it.
    const v = buildBrandKitVars({
      colors: { ink: "#483b36", surface: "#fdf8ef", surface_alt: "#f8efdf" },
    } as never) as Record<string, string>;
    const alpha = (s: string) => Number(/\/ ([\d.]+)\)$/.exec(s)?.[1]);
    expect(alpha(v["--bk-ink-soft"] ?? "")).toBeGreaterThan(0.7);
    expect(alpha(v["--bk-ink-soft"] ?? "")).toBeLessThan(0.9);
    expect(alpha(v["--bk-ink-faint"] ?? "")).toBeGreaterThan(0.38);
  });

  it("gives soft and faint ink a solid twin that reads on both of the kit's grounds", () => {
    const kits = [
      { ink: "#483b36", surface: "#fdf8ef", surface_alt: "#f8efdf" },
      { ink: "#eceef1", surface: "#0d0f13", surface_alt: "#1b1f27" },
      { ink: "#17140e", surface: "#ebe5d8", surface_alt: "#fcfaf4" },
      { ink: "#101114", surface: "#ffffff", surface_alt: "#d9dde3" },
    ];
    for (const colors of kits) {
      const v = buildBrandKitVars({ colors } as never) as Record<string, string>;
      for (const [name, min] of [["--bk-ink-soft-solid", 4.5], ["--bk-ink-faint-solid", 4.45]] as const) {
        expect(v[name]).toMatch(/^#[0-9a-f]{6}$/);
        for (const ground of [colors.surface, colors.surface_alt]) {
          expect(hexContrast(v[name] ?? "", ground), `${name} ${v[name]} on ${ground}`).toBeGreaterThanOrEqual(min);
        }
      }
    }
  });

  it("emits ink-soft / ink-faint / divider as alpha mixes of ink", () => {
    const k = cloneKit();
    k.colors.ink = "#000000";
    const v = buildBrandKitVars(k) as Record<string, string>;
    expect(v["--bk-ink-soft"]).toBe("rgb(0 0 0 / 0.7)");
    // 0.38 black on white is 2.9:1; faint ink carries words, so it goes to 4.5:1.
    expect(v["--bk-ink-faint"]).toBe("rgb(0 0 0 / 0.54)");
    expect(v["--bk-divider"]).toBe("rgb(0 0 0 / 0.1)");
  });
});

describe("buildBrandKitVars — shape mapping", () => {
  it.each([
    ["none", "0px", "0px"],
    ["soft", "8px", "6px"],
    ["round", "16px", "12px"],
    // Cards cap out well short of fully-round: a 9999px card is a lozenge,
    // not a card. Only `--bk-radius-pill` is fully round at this setting.
    ["pill", "28px", "9999px"],
  ] as const)("radius=%s emits card=%s input=%s", (radius, card, input) => {
    const k = cloneKit();
    k.shape.radius = radius;
    const v = buildBrandKitVars(k) as Record<string, string>;
    expect(v["--bk-radius-card"]).toBe(card);
    expect(v["--bk-radius-input"]).toBe(input);
    expect(v["--bk-radius-pill"]).toBe("9999px");
  });

  it.each([
    ["none", "0px", "0px"],
    ["thin", "1px", "1px"],
    ["thick", "2px", "3px"],
    ["chunky", "3px", "4px"],
  ] as const)("border_thickness=%s emits %s + bold=%s", (thickness, px, bold) => {
    const k = cloneKit();
    k.shape.border_thickness = thickness;
    const v = buildBrandKitVars(k) as Record<string, string>;
    expect(v["--bk-border-thickness"]).toBe(px);
    expect(v["--bk-border-thickness-bold"]).toBe(bold);
  });

  it("shadow_style=flat emits none for both card and button", () => {
    const k = cloneKit();
    k.shape.shadow_style = "flat";
    const v = buildBrandKitVars(k) as Record<string, string>;
    expect(v["--bk-shadow-card"]).toBe("none");
    expect(v["--bk-shadow-button"]).toBe("none");
  });

  it.each([
    ["none", "flat", "0"],
    ["none", "soft", "1"],
    ["thin", "flat", "1"],
  ] as const)("a card with a %s border and a %s shadow is drawn on the page: %s", (border_thickness, shadow_style, drawn) => {
    const k = cloneKit();
    k.shape = { ...k.shape, border_thickness, shadow_style };
    expect((buildBrandKitVars(k) as Record<string, string>)["--bk-card-drawn"]).toBe(drawn);
  });

  it("tells the browser whether the page is light or dark", () => {
    const k = cloneKit();
    k.colors = { ...k.colors, surface: "#140a0c", ink: "#f8e9e6" };
    expect((buildBrandKitVars(k) as Record<string, string>)["--bk-scheme"]).toBe("dark");
  });

  it.each([
    ["none", "0"],
    ["subtle", "0.35"],
    ["playful", "1"],
    ["wild", "1.75"],
  ] as const)("rotation_intensity=%s emits multiplier %s", (intensity, mult) => {
    const k = cloneKit();
    k.shape.rotation_intensity = intensity;
    const v = buildBrandKitVars(k) as Record<string, string>;
    expect(v["--bk-wedge-multiplier"]).toBe(mult);
  });
});

describe("buildBrandKitVars — typography scale", () => {
  it.each([
    ["compact", "0.875rem", "1.4"],
    ["comfortable", "1rem", "1.55"],
    ["spacious", "1.125rem", "1.7"],
  ] as const)("scale=%s emits base=%s leading=%s", (scale, b, l) => {
    const k = cloneKit();
    k.typography.scale = scale;
    const v = buildBrandKitVars(k) as Record<string, string>;
    expect(v["--bk-scale-base"]).toBe(b);
    expect(v["--bk-scale-leading"]).toBe(l);
  });
});

describe("buildBrandKitVars — motion", () => {
  it("motion.enabled=false emits --bk-motion: reduce", () => {
    const k = cloneKit();
    k.motion.enabled = false;
    const v = buildBrandKitVars(k) as Record<string, string>;
    expect(v["--bk-motion"]).toBe("reduce");
  });

  it("motion.enabled=true emits --bk-motion: auto", () => {
    const k = cloneKit();
    k.motion.enabled = true;
    const v = buildBrandKitVars(k) as Record<string, string>;
    expect(v["--bk-motion"]).toBe("auto");
  });

  it.each([
    ["snappy", "80ms", "150ms"],
    ["normal", "150ms", "250ms"],
    ["slow", "300ms", "500ms"],
  ] as const)("motion.speed=%s emits fast=%s base=%s", (speed, fast, base) => {
    const k = cloneKit();
    k.motion.speed = speed;
    const v = buildBrandKitVars(k) as Record<string, string>;
    expect(v["--bk-duration-fast"]).toBe(fast);
    expect(v["--bk-duration-base"]).toBe(base);
  });
});

describe("buildBrandKitVars — interaction-state tokens", () => {
  it("emits primary-active, primary-disabled, and focus-ring", () => {
    const vars = buildBrandKitVars(EMPTY_BRAND_KIT) as Record<string, string>;
    expect(vars["--bk-primary-active"]).toBeDefined();
    expect(vars["--bk-primary-disabled"]).toBeDefined();
    expect(vars["--bk-focus-ring"]).toBeDefined();
    expect(BK_VAR_NAMES).toContain("--bk-primary-active");
    expect(BK_VAR_NAMES).toContain("--bk-primary-disabled");
    expect(BK_VAR_NAMES).toContain("--bk-focus-ring");
  });

  it("derives primary-active as a darker mix and disabled/focus as primary alphas", () => {
    const k = cloneKit();
    k.colors.primary = "#ff0000";
    k.colors.ink = "#000000";
    const v = buildBrandKitVars(k) as Record<string, string>;
    // mix(#ff0000, #000000, 0.18) → 209 → #d10000
    expect(v["--bk-primary-active"]).toBe("#d10000");
    expect(v["--bk-primary-disabled"]).toBe("rgb(255 0 0 / 0.4)");
    expect(v["--bk-focus-ring"]).toBe("rgb(255 0 0 / 0.5)");
  });
});

describe("fontStack — self-hosted faces resolve through their next/font variable", () => {
  it("maps Cairo (scheniders_signature) to --font-cairo with the plain name as fallback", () => {
    expect(fontStack("Cairo", "Bricolage Grotesque", "display")).toBe(
      "var(--font-cairo, 'Cairo'), var(--font-bricolage, 'Bricolage Grotesque'), var(--font-noto-arabic, 'Noto Sans Arabic'), sans-serif",
    );
  });

  it("leaves Google-hosted families as quoted names but keeps the self-hosted Arabic tail", () => {
    expect(fontStack("Space Grotesk", "DM Sans", "body")).toBe(
      "'Space Grotesk', var(--font-dm-sans, 'DM Sans'), var(--font-noto-arabic, 'Noto Sans Arabic'), sans-serif",
    );
  });

  it("prepends the Arabic pairing through the same mapping", () => {
    const k = cloneKit();
    k.typography.display_ar = "Cairo";
    k.typography.body_ar = "Tajawal";
    const v = buildBrandKitVars(k, { locale: "ar" }) as Record<string, string>;
    expect(v["--bk-font-display"]).toMatch(/^var\(--font-cairo, 'Cairo'\), /);
    expect(v["--bk-font-body"]).toMatch(/^'Tajawal', /);
  });

  it("keeps the lines of a title in a tall Arabic face apart, on Arabic pages only", () => {
    const leading = (face: string | undefined, locale: "ar" | "en" | "ku") => {
      const k = cloneKit();
      k.typography.display_ar = face;
      return (buildBrandKitVars(k, { locale }) as Record<string, string>)["--bk-display-leading"];
    };
    expect(leading("Noto Kufi Arabic", "ar")).toBe("1.2");
    expect(leading("Noto Kufi Arabic", "ku")).toBe("1.2");
    expect(leading("Noto Kufi Arabic", "en")).toBe("0");
    expect(leading("Beiruti", "ar")).toBe("0");
    // No Arabic title face: the letters come from Noto Sans Arabic.
    expect(leading(undefined, "ar")).toBe("1.1");
    expect(leading("", "ar")).toBe("1.1");
  });

  it("says how wide the title face of the page stands: the Arabic one on Arabic pages, the Latin one on English pages", () => {
    const wide = (faces: { display?: string; display_ar?: string }, locale: "ar" | "en" | "ku") => {
      const k = cloneKit();
      Object.assign(k.typography, { display_ar: undefined }, faces);
      return (buildBrandKitVars(k, { locale }) as Record<string, string>)["--bk-display-wide"];
    };
    expect(wide({ display: "Anton", display_ar: "Noto Kufi Arabic" }, "ar")).toBe("1.33");
    expect(wide({ display: "Anton", display_ar: "Noto Kufi Arabic" }, "ku")).toBe("1.33");
    expect(wide({ display: "Anton", display_ar: "Noto Kufi Arabic" }, "en")).toBe("0.9");
    // No Arabic title face: the letters come from Noto Sans Arabic.
    expect(wide({ display: "Anton" }, "ar")).toBe("1.2");
    // A face we have not measured, and none at all.
    expect(wide({ display: "Some New Face" }, "en")).toBe("1.15");
    expect(wide({ display: " " }, "en")).toBe("1.15");
  });

  it("tries the Arabic body face before Noto for letters the Arabic display face lacks", () => {
    // Readex Pro has no چ گ پ: those letters must come from the body face the
    // page already loads, not from a 166 KB Noto download.
    const k = cloneKit();
    k.typography.display_ar = "Readex Pro";
    k.typography.body_ar = "IBM Plex Sans Arabic";
    const v = buildBrandKitVars(k, { locale: "ar" }) as Record<string, string>;
    expect(v["--bk-font-display"]).toBe(
      "var(--font-readex-pro, 'Readex Pro'), var(--font-bricolage, 'Bricolage Grotesque'), var(--font-bricolage, 'Bricolage Grotesque'), var(--font-plex-arabic, 'IBM Plex Sans Arabic'), var(--font-noto-arabic, 'Noto Sans Arabic'), sans-serif",
    );
    expect(v["--bk-font-body"]).toBe(
      "var(--font-plex-arabic, 'IBM Plex Sans Arabic'), var(--font-dm-sans, 'DM Sans'), var(--font-dm-sans, 'DM Sans'), var(--font-noto-arabic, 'Noto Sans Arabic'), sans-serif",
    );
  });

  it("adds nothing before Noto when the Arabic body face is the display face or unset", () => {
    const same = cloneKit();
    same.typography.display_ar = "Cairo";
    same.typography.body_ar = "Cairo";
    const a = buildBrandKitVars(same, { locale: "ar" }) as Record<string, string>;
    expect(a["--bk-font-display"]).toBe(
      "var(--font-cairo, 'Cairo'), var(--font-bricolage, 'Bricolage Grotesque'), var(--font-bricolage, 'Bricolage Grotesque'), var(--font-noto-arabic, 'Noto Sans Arabic'), sans-serif",
    );
    const none = cloneKit();
    none.typography.display_ar = "Cairo";
    const b = buildBrandKitVars(none, { locale: "ar" }) as Record<string, string>;
    expect(b["--bk-font-display"]).toBe(a["--bk-font-display"]);
  });
});

describe("buildBrandKitFontsUrl", () => {
  it("returns null when both fonts are already in the skip set", () => {
    expect(buildBrandKitFontsUrl(EMPTY_BRAND_KIT)).toBeNull();
  });

  it("skips Cairo and Noto Sans Arabic — self-hosted by the root layout", () => {
    const k = cloneKit();
    k.typography.display = "Cairo";
    k.typography.body = "Cairo";
    k.typography.display_ar = "Cairo";
    k.typography.body_ar = "Noto Sans Arabic";
    expect(buildBrandKitFontsUrl(k)).toBeNull();
  });

  it("emits a Google Fonts URL for a non-default display font with the 400-900 weight range", () => {
    const k = cloneKit();
    k.typography.display = "Space Grotesk";
    const url = buildBrandKitFontsUrl(k);
    expect(url).not.toBeNull();
    expect(BRAND_KIT_FONT_WEIGHTS).toBe("400;500;600;700;800;900");
    expect(url).toContain(`family=Space+Grotesk:wght@${BRAND_KIT_FONT_WEIGHTS}`);
    expect(url).toContain("display=swap");
  });

  it("dedupes when display === body", () => {
    const k = cloneKit();
    k.typography.display = "Inter";
    k.typography.body = "Inter";
    const url = buildBrandKitFontsUrl(k)!;
    expect(url.match(/family=Inter/g)?.length).toBe(1);
  });
});

describe("decorative surfaces", () => {
  const DECOR = ["--bk-decor-a", "--bk-decor-b", "--bk-decor-c"] as const;

  /** Relative luminance per WCAG 2.x, for the contrast assertions below. */
  function luminance(hex: string): number {
    const n = parseInt(hex.slice(1), 16);
    const ch = (c: number) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return (
      0.2126 * ch((n >> 16) & 0xff) +
      0.7152 * ch((n >> 8) & 0xff) +
      0.0722 * ch(n & 0xff)
    );
  }

  function contrast(a: string, b: string): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  }

  const ACCENTS = [
    "#ffd84a", // default butter
    "#ff5a8a", // pink
    "#25d366", // WhatsApp green — collides with the old `success` binding
    "#2e4b7a", // deep blue
    "#111111", // near-black, no usable saturation
    "#ffffff", // white, no usable saturation
  ];

  it.each(ACCENTS)("keeps the three surfaces distinct for accent %s", (accent) => {
    const k = cloneKit();
    k.colors.accent = accent;
    const v = buildBrandKitVars(k) as Record<string, string>;
    const values = DECOR.map((d) => v[d]);
    expect(new Set(values).size).toBe(3);
  });

  it("tracks the accent hue rather than staying a fixed pastel", () => {
    const a = cloneKit();
    a.colors.accent = "#ffd84a";
    const b = cloneKit();
    b.colors.accent = "#2e4b7a";
    const va = buildBrandKitVars(a) as Record<string, string>;
    const vb = buildBrandKitVars(b) as Record<string, string>;
    for (const d of DECOR) expect(va[d]).not.toBe(vb[d]);
  });

  it("does not follow success or secondary, which a tenant recolours freely", () => {
    const base = cloneKit();
    const moved = cloneKit();
    moved.colors.success = "#123456";
    moved.colors.secondary = "#654321";
    const vb = buildBrandKitVars(base) as Record<string, string>;
    const vm = buildBrandKitVars(moved) as Record<string, string>;
    for (const d of DECOR) expect(vb[d]).toBe(vm[d]);
  });

  it("emits one foreground that clears AA on all three surfaces", () => {
    for (const accent of ACCENTS) {
      const k = cloneKit();
      k.colors.accent = accent;
      const v = buildBrandKitVars(k) as Record<string, string>;
      for (const d of DECOR) {
        expect(contrast(v["--bk-on-decor"], v[d])).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("stays readable when the tenant's ink is light (dark-surface store)", () => {
    // The old binding hardcoded `--bk-ink` as the foreground, which inverted
    // to near-white here and rendered light text on a light pastel.
    const k = cloneKit();
    k.colors.ink = "#f5f5f5";
    k.colors.surface = "#101010";
    const v = buildBrandKitVars(k) as Record<string, string>;
    for (const d of DECOR) {
      expect(contrast(v["--bk-on-decor"], v[d])).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("text on coloured blocks, and the main colour as text", () => {
  const withColors = (colors: Partial<BrandKit["colors"]>): Record<string, string> =>
    buildBrandKitVars({ ...EMPTY_BRAND_KIT, colors: { ...EMPTY_BRAND_KIT.colors, ...colors } });

  it("keeps a light kit's own ink on its tints, so existing shops look the same", () => {
    const vars = withColors({ primary: "#f7db17", accent: "#fbb82e", surface: "#fdf8ef", surface_alt: "#f8efdf", ink: "#483b36", success: "#3ecf8e" });
    for (const name of ["--bk-ink-on-decor", "--bk-ink-on-accent", "--bk-ink-on-primary", "--bk-ink-on-success"]) {
      expect(vars[name], name).toBe(vars["--bk-ink"]);
    }
  });

  it("does not put a dark kit's light ink on a light block", () => {
    const vars = withColors({ primary: "#d6dce4", accent: "#eceef1", surface: "#141619", surface_alt: "#1d2126", ink: "#eceef1" });
    expect(vars["--bk-ink-on-accent"]).toBe(vars["--bk-on-accent"]);
    expect(vars["--bk-ink-on-primary"]).toBe(vars["--bk-on-primary"]);
    expect(vars["--bk-ink-on-decor"]).toBe(vars["--bk-on-decor"]);
  });

  it("puts the light text on a deep green, and dark text on a mint, so a WhatsApp button reads", () => {
    const deep = withColors({ surface: "#dcd8d0", ink: "#26211c", success: "#2f6b4f" });
    expect(deep["--bk-ink-on-success"]).toBe("#dcd8d0");
    const mint = withColors({ surface: "#004cc7", ink: "#ffffff", success: "#8ff0b4" });
    expect(mint["--bk-ink-on-success"]).toBe("#004cc7");
  });

  it("a slip of paper is the accent's own light tint, and what is written on it reads in every kit", () => {
    const kits: Partial<BrandKit["colors"]>[] = [
      { accent: "#fbb82e", surface: "#fdf8ef", ink: "#483b36", success: "#3ecf8e" },
      { accent: "#d92b14", surface: "#f0c4c6", ink: "#6d0f2c" },
      { accent: "#142c69", surface: "#050d2c", ink: "#eaeef9" },
      { accent: "#0fbad0", surface: "#004cc7", ink: "#ffffff", success: "#8ff0b4" },
      { accent: "#000000", surface: "#ffffff", ink: "#333333" },
      { accent: "#ffffff", surface: "#000000", ink: "#ffffff" },
    ];
    for (const colors of kits) {
      const vars = withColors(colors);
      expect(hexContrast(vars["--bk-ink-on-paper"], vars["--bk-paper"]), `words on ${colors.accent}`).toBeGreaterThanOrEqual(4.5);
      // 3:1, give or take the rounding to a hex colour.
      expect(hexContrast(vars["--bk-success-mark-on-paper"], vars["--bk-paper"]), `a tick on ${colors.accent}`).toBeGreaterThan(2.95);
    }
    expect(withColors(kits[0])["--bk-paper"]).toBe("#f5d083");
  });

  it("reads a yellow main colour as ink in a total, and leaves a readable one alone", () => {
    const yellow = withColors({ primary: "#f7db17", surface: "#fdf8ef", surface_alt: "#f8efdf", ink: "#483b36" });
    expect(yellow["--bk-primary-text"]).toBe(yellow["--bk-ink"]);
    const green = withColors({ primary: "#1f4d3a", surface: "#fbfaf7", surface_alt: "#e9e7e1", ink: "#15171a" });
    expect(green["--bk-primary-text"]).toBe("#1f4d3a");
  });

  it("keeps the main colour's hue in a headline, only as deep as large letters need", () => {
    const yellow = withColors({ primary: "#f7db17", surface: "#fdf8ef", surface_alt: "#f8efdf", ink: "#483b36" });
    const words = String(yellow["--bk-primary-display"]);
    expect(words).not.toBe(yellow["--bk-ink"]);
    expect(hexContrast(words, "#fdf8ef")).toBeGreaterThanOrEqual(3);
    const green = withColors({ primary: "#1f4d3a", surface: "#fbfaf7", surface_alt: "#e9e7e1", ink: "#15171a" });
    expect(green["--bk-primary-display"]).toBe("#1f4d3a");
  });

  it("writes a headline in the accent or the second colour, else the main colour, else the ink: whichever reads on both grounds", () => {
    const pinks = { surface: "#f0c4c6", surface_alt: "#f7dcdc", ink: "#6d0f2c", primary: "#6d0f2c" };
    expect(withColors({ ...pinks, accent: "#d92b14" })["--bk-accent-display"]).toBe("#d92b14");
    const white = { surface: "#fafaf9", surface_alt: "#ffffff", ink: "#1a1a1a" };
    expect(withColors({ ...white, primary: "#047857", accent: "#fbbf24" })["--bk-accent-display"]).toBe("#047857");
    expect(withColors({ ...white, primary: "#ffd60a", accent: "#ff9f0a" })["--bk-accent-display"]).toBe("#1a1a1a");
    expect(withColors({ ...white, primary: "#1a210a", secondary: "#2c5a1d" })["--bk-secondary-display"]).toBe("#2c5a1d");
    expect(withColors({ ...white, primary: "#047857", secondary: "#a7f3d0" })["--bk-secondary-display"]).toBe("#047857");
  });

  it("on a bar filled with ink, words take the main colour only when it reads there", () => {
    const kit = { surface: "#ebe5d8", surface_alt: "#fcfaf4", ink: "#17140e" };
    expect(withColors({ ...kit, primary: "#ffc21a" })["--bk-primary-on-ink"]).toBe("#ffc21a");
    expect(withColors({ ...kit, primary: "#1b2a5b" })["--bk-primary-on-ink"]).toBe("#ebe5d8");
  });

  it("turns the button on a bar filled with ink round when the main colour is lost there", () => {
    const light = { surface: "#fafaf9", surface_alt: "#ffffff", ink: "#1a1a1a" };
    const onInk = (colors: Parameters<typeof withColors>[0]) => {
      const v = withColors(colors);
      return [v["--bk-button-on-ink"], v["--bk-words-on-ink-button"]];
    };
    expect(onInk({ ...light, primary: "#1d4ed8" })).toEqual(["#1d4ed8", "#fafaf9"]);
    expect(onInk({ ...light, primary: "#1e3a8a" })).toEqual(["#1e3a8a", "#fafaf9"]);
    expect(onInk({ ...light, primary: "#1e1e1e" })).toEqual(["#fafaf9", "#1a1a1a"]);
    // A dark shop: its bar is light, and it is the pale button that is lost.
    const dark = { surface: "#140a0c", surface_alt: "#211317", ink: "#f8e9e6" };
    expect(onInk({ ...dark, primary: "#1e1e1e" })[0]).toBe("#1e1e1e");
    expect(onInk({ ...dark, primary: "#fdf3e7" })).toEqual(["#140a0c", "#f8e9e6"]);
    // On the page itself such a button keeps its colour and gets an edge.
    expect(withColors({ ...light, primary: "#1e1e1e" })["--bk-button-edge"]).toBe("transparent");
    expect(withColors({ ...dark, primary: "#be123c" })["--bk-button-edge"]).toBe("transparent");
    expect(hexContrast(String(withColors({ ...dark, primary: "#1e1e1e" })["--bk-button-edge"]), dark.surface)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps a status colour that reads, and darkens one that does not without losing its hue", () => {
    const mint = withColors({ success: "#3ecf8e", danger: "#e2574c", surface: "#fdf8ef", surface_alt: "#f8efdf", ink: "#483b36" });
    for (const name of ["--bk-success-text", "--bk-danger-text"] as const) {
      for (const ground of ["#fdf8ef", "#f8efdf"]) {
        expect(hexContrast(String(mint[name]), ground)).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(mint["--bk-success-text"]).not.toBe(mint["--bk-ink"]);
    expect(mint["--bk-success"]).toBe("#3ecf8e");
    const deep = withColors({ success: "#1f5d3a", danger: "#8f1d14", surface: "#ffffff", surface_alt: "#fafafa", ink: "#111111" });
    expect(deep["--bk-success-text"]).toBe("#1f5d3a");
    expect(deep["--bk-danger-text"]).toBe("#8f1d14");
  });
});

describe("one of the kit's colours on another, words over a photo, and an empty field", () => {
  type Colors = Partial<BrandKit["colors"]>;
  const varsOf = (colors: Colors): Record<string, string> =>
    buildBrandKitVars({ ...EMPTY_BRAND_KIT, colors: { ...EMPTY_BRAND_KIT.colors, ...colors } });
  const plum: Colors = { primary: "#3b0d1a", secondary: "#f5a11a", accent: "#7a1f2b", surface: "#c6d68f", surface_alt: "#e6efc4", ink: "#2b0a12" };
  const KITS: Record<string, Colors> = {
    plum,
    "a yellow main colour": { ...plum, primary: "#ffd400" },
    "a white main colour": { ...plum, primary: "#ffffff" },
    "middle greys": { primary: "#7b7b7b", secondary: "#808080", accent: "#777777" },
    "white cards on a pale page": { primary: "#1d4ed8", secondary: "#bfdbfe", accent: "#f59e0b", surface: "#f8fafc", surface_alt: "#ffffff", ink: "#0f172a" },
    "a dark kit": { primary: "#d6dce4", secondary: "#878e98", accent: "#eceef1", surface: "#141619", surface_alt: "#1d2126", ink: "#eceef1" },
    "white ink on blue": { primary: "#ffc72c", secondary: "#003a9e", accent: "#ffc72c", surface: "#004cc7", surface_alt: "#003a9e", ink: "#ffffff" },
  };
  const each = Object.keys(KITS);

  it("keeps the kit's own colour where it reads, else gives the block's own words", () => {
    expect(varsOf(plum)["--bk-secondary-on-primary"]).toBe("#f5a11a");
    expect(varsOf(plum)["--bk-surface-alt-on-primary"]).toBe("#e6efc4");
    const yellow = varsOf({ ...plum, primary: "#ffd400" });
    expect(yellow["--bk-secondary-on-primary"]).toBe(yellow["--bk-on-primary"]);
    expect(yellow["--bk-primary-on-secondary"]).toBe(yellow["--bk-words-on-secondary"]);
  });

  it.each(each)("every pair reads: %s", (kit) => {
    const v = varsOf(KITS[kit]);
    const pairs: [string, string][] = [
      ["--bk-words-on-secondary", "--bk-secondary"],
      ["--bk-words-on-accent", "--bk-accent"],
      ["--bk-secondary-on-primary", "--bk-primary"],
      ["--bk-surface-alt-on-primary", "--bk-primary"],
      ["--bk-primary-on-secondary", "--bk-secondary"],
      ["--bk-secondary-on-ink", "--bk-ink"],
      ["--bk-words-on-ink-button", "--bk-button-on-ink"],
    ];
    for (const [words, block] of pairs) {
      expect(hexContrast(v[words], v[block]), `${words} on ${block}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(each)("words over a photo stay light on its dark wall and dark on its light one: %s", (kit) => {
    const v = varsOf(KITS[kit]);
    expect(hexContrast(v["--bk-light"], "#000000")).toBeGreaterThanOrEqual(12);
    expect(hexContrast(v["--bk-dark"], "#ffffff")).toBeGreaterThanOrEqual(12);
  });

  it.each(each)("what is typed in a field reads, and a field without an edge shows on its card: %s", (kit) => {
    const v = varsOf(KITS[kit]);
    for (const field of ["--bk-field", "--bk-field-bare"]) {
      expect(hexContrast(v["--bk-ink"], v[field]), field).toBeGreaterThanOrEqual(7);
    }
    expect(hexContrast(v["--bk-field-bare"], v["--bk-surface-alt"])).toBeGreaterThanOrEqual(1.08);
  });

  it("deepens a field without an edge only where its card is as pale as the field", () => {
    expect(varsOf(plum)["--bk-field-bare"]).toBe(varsOf(plum)["--bk-field"]);
    const white = varsOf(KITS["white cards on a pale page"]);
    expect(white["--bk-field-bare"]).not.toBe(white["--bk-field"]);
  });
});

describe("white paint, white cord and white cloth", () => {
  const shop = (surface: string, primary = "#be123c") =>
    buildBrandKitVars({ ...EMPTY_BRAND_KIT, colors: { ...EMPTY_BRAND_KIT.colors, primary, surface, ink: "#1a1a1a" } }) as Record<string, string>;
  const chalkOn = (surface: string) => shop(surface)["--bk-chalk"];

  it("stays white on every page where white can be seen", () => {
    for (const page of ["#e9532b", "#c2d27c", "#e8dcc8", "#141619"]) expect(chalkOn(page)).toBe("#fffdf9");
  });

  it("takes the main colour on a page nearly as pale as itself", () => {
    for (const page of ["#ffffff", "#fff7f9", "#f5f5f4"]) expect(chalkOn(page)).toBe("#be123c");
  });

  it("prints a white shirt in the page's colour", () => {
    expect(shop("#e9532b")).toMatchObject({ "--bk-cloth": "#fffdf9", "--bk-on-cloth": "#e9532b" });
  });

  it("writes small words on the shirt in a colour that reads there, on every page", () => {
    for (const [page, primary] of [["#e9532b"], ["#141619", "#d6dce4"], ["#ffffff", "#ffd600"], ["#ffffff", "#047857"], ["#c2d27c"]]) {
      const words = shop(page, primary);
      expect(hexContrast(words["--bk-words-on-cloth"], words["--bk-cloth"])).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps a yellow shop's shirt yellow where its lines are deepened, with a dark number", () => {
    const yellow = shop("#ffffff", "#ffd600");
    expect(yellow["--bk-cloth"]).toBe("#ffd600");
    expect(yellow["--bk-chalk"]).not.toBe("#ffd600");
    expect(hexContrast(yellow["--bk-on-cloth"], "#ffd600")).toBeGreaterThanOrEqual(4.5);
  });

  it("deepens a shirt only where the main colour is as pale as the page", () => {
    const pale = shop("#ffffff", "#fdf6f0");
    expect(pale["--bk-cloth"]).toBe(pale["--bk-chalk"]);
  });
});

describe("brandKitContrast — a button stands out from the page by its look, not by its brightness alone", () => {
  const from = (primary: string, surface: string) =>
    brandKitContrast({ colors: { ...EMPTY_BRAND_KIT.colors, primary, surface } }).primaryFromSurface;

  it("a yellow on cream is far from its page though both are bright; a cream on cream is not", () => {
    expect(hexContrast("#f7db17", "#fdf8ef")).toBeLessThan(1.5);
    expect(from("#f7db17", "#fdf8ef")).toBeGreaterThan(0.15);
    expect(from("#f5efe0", "#fdf8ef")).toBeLessThan(0.05);
  });

  it("runs from 0 for the page's own colour to 1 for black on white", () => {
    expect(from("#fdf8ef", "#fdf8ef")).toBe(0);
    expect(from("#000000", "#ffffff")).toBeCloseTo(1, 2);
  });
});
