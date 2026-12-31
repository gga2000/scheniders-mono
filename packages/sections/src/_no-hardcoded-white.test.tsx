// =====================================================================
// Sections paint with the brand kit, never with literal white
// =====================================================================
// Every store template recolours the section library through `--bk-*`
// tokens. Two of them (Kinetic Ink, Chrome Night) have a dark ground, where
// ink — the foreground almost every section uses — is the LIGHT colour. A
// hardcoded white surface there is not "a white card": it is light text on
// a white card, unreadable at ~1.1:1. The card surface is `--bk-surface-alt`
// (`bg-bk-surface-alt`, or `var(--bk-surface-alt, #ffffff)` inline); a fill's
// foreground is its own `--bk-on-*` / `--bk-surface` token.
//
// This scans source, not rendered markup, so it also covers states the
// default render never reaches (an open accordion row, a filled cart, a
// countdown that is still ticking).
// =====================================================================

import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BentoCard, Sticker } from "./helpers/primitives";

const SRC = path.dirname(fileURLToPath(import.meta.url));

type Rule = "bg-white" | "text-white" | "white-literal" | "white-keyword";

const RULES: Record<Rule, { pattern: RegExp; fix: string }> = {
  // Any variant or modifier: `bg-white`, `hover:bg-white`, `bg-white/95`.
  "bg-white": {
    pattern: /\bbg-white\b/g,
    fix: "use bg-bk-surface-alt (and pin text-bk-ink if the parent sets another foreground)",
  },
  // A white foreground. Over an ink fill or an ink scrim the partner is
  // `text-bk-surface`; over a primary fill it is `text-bk-on-primary`.
  "text-white": {
    pattern: /\btext-white\b/g,
    fix: "use the fill's partner token: text-bk-surface on ink, text-bk-on-primary on primary",
  },
  // A white colour as a whole string value, e.g. `backgroundColor: "#ffffff"`
  // or `fg: "#fff"`. A `var(--bk-*, #ffffff)` FALLBACK is fine and is not
  // matched: the brand kit always wins over it.
  "white-literal": {
    pattern: /["'`]#fff(?:fff)?["'`]/gi,
    fix: 'use "var(--bk-surface-alt, #ffffff)" for a surface, or the fill\'s --bk-on-* / --bk-surface token for a foreground',
  },
  // The CSS keyword in a value position: `color: "white"`, a ternary branch
  // `? "white"` / `: "white"`, or `fill="white"`. "white" is also a tint
  // enum KEY (`bg="white"`, `bg: "white"`, `z.enum(["white", …])`), which
  // primitives resolve to --bk-surface-alt — those positions are not matched.
  "white-keyword": {
    pattern: /(?<!\b(?:bg|tint)\s*)(?:[?:]|\b(?:color|fill|stroke)\s*=)\s*["'`]white["'`]/g,
    fix: 'use "var(--bk-surface, #ffffff)" (ink\'s partner) or the fill\'s --bk-on-* token',
  },
};

/**
 * The legitimate whites: hero copy over a photo or video, sitting on a FIXED
 * black scrim drawn beneath it (not a brand colour, so neither is the text
 * on it — on a dark kit the scrim is still black). Each entry is pinned to
 * an exact count and to the scrim still being there, so a second white in
 * the file cannot hide behind it.
 */
const SCRIM_FOREGROUNDS: Record<
  string,
  { rule: Rule; count: number; scrim: string }
> = {
  "hero_image.tsx": { rule: "white-literal", count: 1, scrim: "bg-black/40" },
  // Headline + subtitle over `rgba(0,0,0,overlay_opacity)`.
  "hero_video.tsx": { rule: "text-white", count: 2, scrim: "rgba(0,0,0," },
  // The clip's badge, on its own dark glass over the product photo.
  "helpers/clip-mark.tsx": { rule: "white-literal", count: 1, scrim: "rgb(20 16 14 / 0.62)" },
  // The story's words and its progress bars, over a fixed black gradient.
  "hero_stories.client.tsx": { rule: "white-literal", count: 2, scrim: "rgb(0 0 0 / 0.55)" },
  // The first letter of each name in a shared basket, on that person's own dark colour.
  "group-basket/faces.tsx": { rule: "text-white", count: 1, scrim: "#b0552b" },
  // The words on a button in the light the shopper picked: black, and white on its deep blues.
  "looks/t2/nightdesk/light.ts": { rule: "white-literal", count: 1, scrim: "hsl(${hue.toFixed(1)}" },
  // The words on a perfume's room, a photo of one deep colour: white, and the look's ink in a light room.
  "looks/t10/room.ts": { rule: "white-literal", count: 1, scrim: "room.light" },
  // The bar's words while it lies on that room; the same file turns them dark over a light one.
  "looks/t10/chrome.client.tsx": { rule: "text-white", count: 1, scrim: "[data-rh-stage][data-light]" },
};

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    if (!/\.tsx?$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name)) return [];
    return [full];
  });
}

/** `file:line` for every match, so a failure names the exact spot. */
function hits(rel: string, src: string, pattern: RegExp): string[] {
  return [...src.matchAll(pattern)].map((m) => {
    const line = src.slice(0, m.index).split("\n").length;
    return `${rel}:${line}  ${m[0]}`;
  });
}

/**
 * The looks of the price list are drawings, not sections: each has a ground
 * and an ink of its own, the same in every store, and takes nothing from the
 * brand kit. Their white is always on a colour chosen beside it.
 */
const OWN_PAINT = /^price-list\/(?:looks\/|covers\/|cover-art\.ts$|shop-colours\.ts$)/;

const FILES = sourceFiles(SRC)
  .map((full) => ({
    rel: path.relative(SRC, full),
    src: readFileSync(full, "utf8"),
  }))
  .filter(({ rel }) => !OWN_PAINT.test(rel));

describe("sections carry no hardcoded white", () => {
  it("scans the whole section library", () => {
    // Guards the scan itself: a broken walk would pass every rule vacuously.
    expect(FILES.length).toBeGreaterThan(100);
    for (const name of Object.keys(SCRIM_FOREGROUNDS)) {
      expect(
        FILES.some((f) => f.rel === name),
        `${name} is listed here but no longer exists — delete its entry`,
      ).toBe(true);
    }
  });

  for (const [rule, { pattern, fix }] of Object.entries(RULES) as [
    Rule,
    (typeof RULES)[Rule],
  ][]) {
    it(`no ${rule} anywhere in the library (${fix})`, () => {
      const offenders = FILES.filter(
        ({ rel }) => SCRIM_FOREGROUNDS[rel]?.rule !== rule,
      ).flatMap(({ rel, src }) => hits(rel, src, pattern));
      expect(offenders).toEqual([]);
    });
  }

  for (const [file, { rule, count, scrim }] of Object.entries(SCRIM_FOREGROUNDS)) {
    it(`${file}: exactly ${count} ${rule}, over its ${scrim} scrim`, () => {
      const entry = FILES.find((f) => f.rel === file);
      const src = entry?.src ?? "";
      expect(src).toContain(scrim);
      expect(hits(file, src, RULES[rule].pattern)).toHaveLength(count);
    });
  }
});

describe("shared primitives resolve their surfaces through the brand kit", () => {
  // BentoCard defaults to bg="white" and is the card behind most sections,
  // so this one table decides whether a dark kit gets white cards.
  it('a default BentoCard is the card surface with ink on it', () => {
    const html = renderToStaticMarkup(<BentoCard>x</BentoCard>);
    expect(html).toContain("bg-bk-surface-alt");
    expect(html).toContain("background-color:var(--bk-surface-alt, #ffffff)");
    expect(html).toContain("color:var(--bk-ink, #1a1a1a)");
    expect(html).not.toMatch(/background-color:#fff/i);
  });

  it("an ink fill takes the page surface as its foreground, not white", () => {
    const html = renderToStaticMarkup(<Sticker bg="ink">x</Sticker>);
    expect(html).toContain("bg-bk-ink text-bk-surface");
    expect(html).toContain("color:var(--bk-surface, #ffffff)");
    expect(html).not.toMatch(/text-white|color:#fff/i);
  });

  it("an accent fill takes its on-accent foreground, not ink", () => {
    // Chrome Night's accent and ink are the same #eceef1, so ink on an
    // accent sticker was 1:1.
    const html = renderToStaticMarkup(<Sticker bg="butter">x</Sticker>);
    expect(html).toContain("bg-bk-accent text-bk-on-accent");
    expect(html).toContain("color:var(--bk-on-accent, #1a1a1a)");
  });

  it("a primary fill takes its on-primary foreground", () => {
    const html = renderToStaticMarkup(<Sticker bg="pink">x</Sticker>);
    expect(html).toContain("bg-bk-primary text-bk-on-primary");
    expect(html).not.toContain("text-white");
  });
});
