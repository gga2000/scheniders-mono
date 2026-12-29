// The box every store page sits in. The looks' own page styles, the cart and
// checkout columns on a computer and a calm kit's lettering all hang from it
// (`[data-store-root]` and `[data-bk-*]` in globals.css and the looks), so
// the store and the editor's preview both take it from here: what a merchant
// edits is what shoppers see.
import type { CSSProperties } from "react";
import { buildBrandKitVars } from "@scheniders/shared";
import type { BrandKit, LocaleCode } from "@scheniders/shared";

export interface StoreRootProps {
  "data-store-root": "";
  "data-bk-motion": "auto" | "reduce";
  "data-bk-expressive": "true" | "false";
  "data-bk-scheme": string | undefined;
  style: CSSProperties;
}

export function storeRootProps(kit: BrandKit, locale: LocaleCode): StoreRootProps {
  const vars: CSSProperties & { "--bk-scheme"?: string } = buildBrandKitVars(kit, { locale });
  return {
    "data-store-root": "",
    "data-bk-motion": kit.motion?.enabled === false ? "reduce" : "auto",
    // Calm kits (no rotation) drop the Candy uppercase treatment: see
    // `.bk-caps` in globals.css.
    "data-bk-expressive": kit.shape?.rotation_intensity === "none" ? "false" : "true",
    // `light` or `dark`: a look whose material needs softer shadows on a light
    // ground reads it here.
    "data-bk-scheme": vars["--bk-scheme"],
    style: {
      // Locale-aware: Arabic/Kurdish visitors get the kit's Arabic font
      // pairing as the MAIN font vars ([D3]).
      ...vars,
      // Cascade the brand-kit body font to ALL inherited text in the
      // tenant subtree (not only primitives that read the var explicitly),
      // so plain prose/labels render in DM Sans / the tenant body face
      // rather than system-ui.
      // EC14: 'Noto Sans Arabic' last so Arabic/Kurdish glyphs render in a
      // real Arabic face when --bk-font-body is unset (Latin brand fonts
      // carry no Arabic). --bk-font-body already includes it via fontStack.
      fontFamily: "var(--bk-font-body, var(--font-dm-sans), 'DM Sans', 'Noto Sans Arabic', sans-serif)",
      // Same reasoning for colour: components that inherit rather than
      // pin a token (headings inside filled cards, plain prose) need the
      // subtree's default text colour to be the kit's ink. Without this a
      // dark kit inherits the browser default black onto a near-black
      // ground.
      color: "var(--bk-ink, #1a1a1a)",
      // The page ground. Nothing else paints it: `body` in globals.css
      // sets a font but no background, so a dark kit rendered its
      // sections onto the browser's white: every gap between sections,
      // and every section that doesn't pin its own surface, stayed white.
      // minHeight keeps the ground covering short pages.
      backgroundColor: "var(--bk-surface, #fff7ed)",
      minHeight: "100vh",
    },
  };
}
