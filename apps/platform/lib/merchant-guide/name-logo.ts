// =====================================================================
// Merchant guide: a logo made from the shop's name
// =====================================================================
// A merchant with no logo could not finish the shop step, and opening needs
// it (Ali's vote, 24 Dec). Four plain logos are drawn from the name in the
// shop's own colours; one tap takes one through the same upload as a file.
//
// They fill their whole square: a logo shows in a small round frame on the
// store, and in one colour on a printed label, so there is no fine line and
// nothing in a corner.
// =====================================================================

import { hexContrast, type BrandColors } from "@scheniders/shared";

export const NAME_LOGOS = ["letter", "ring", "name", "stack"] as const;
export type NameLogoId = (typeof NAME_LOGOS)[number];

/** Pixels a side: sharp on a store header and on a printed label. */
export const NAME_LOGO_SIZE = 640;

const LETTER = /[\p{L}\p{N}]/u;
const words = (name: string): string[] => name.trim().split(/\s+/u).filter((w) => LETTER.test(w));

/** The article «ال» says nothing: «العطور» is «ع». */
function bare(word: string): string {
    return word.length > 4 && word.startsWith("ال") ? word.slice(2) : word;
}

/** Where the shop is comes after these: «عطور نون في الكوت» is still «نون». */
const PLACE = new Set(["في", "من", "in"]);

/** The letter a shop is known by, from the word that names it: «أزياء نون» is «ن», «Noon» is «N». */
export function logoLetter(name: string): string {
    const said = words(name);
    const place = said.findIndex((w, i) => i > 0 && PLACE.has(w.toLowerCase()));
    const all = place > 0 ? said.slice(0, place) : said;
    const own = all[all.length - 1];
    if (!own) return "";
    // Arabic puts the kind of shop first and its own name last; Latin names lead with theirs.
    const word = /\p{Script=Arabic}/u.test(own) ? bare(own) : all[0];
    return (word.match(LETTER)?.[0] ?? "").toLocaleUpperCase("en-US");
}

/** The name in one line, or two of about the same length. */
export function logoLines(name: string): string[] {
    const all = words(name);
    if (all.length < 2) return all;
    let best = 1;
    const longest = (at: number): number => Math.max(all.slice(0, at).join(" ").length, all.slice(at).join(" ").length);
    for (let at = 2; at < all.length; at++) if (longest(at) < longest(best)) best = at;
    return [all.slice(0, best).join(" "), all.slice(best).join(" ")];
}

export interface LogoInk {
    ground: string;
    ink: string;
    /** The ring, or the second line. */
    second: string;
}

/** Clear at the size of a thumb. */
const CLEAR = 3;
const FALLBACK = { primary: "#1d1715", accent: "#c9924f", surface: "#fdf8f0", ink: "#1d1715" };

/** Each logo's colours from the shop's own, never one that melts into its ground. */
export function logoInks(colors: Partial<BrandColors> | undefined): Record<NameLogoId, LogoInk> {
    const own = (value: string | undefined, fallback: string): string => (value && hexContrast(value, value) !== null ? value : fallback);
    const primary = own(colors?.primary, FALLBACK.primary);
    const accent = own(colors?.accent, FALLBACK.accent);
    const surface = own(colors?.surface, FALLBACK.surface);
    const dark = own(colors?.ink, FALLBACK.ink);
    const on = (ground: string, ...wanted: string[]): string =>
        [...wanted, "#ffffff", "#111111"].find((c) => (hexContrast(c, ground) ?? 0) >= CLEAR) ?? "#111111";
    return {
        letter: { ground: primary, ink: on(primary, surface), second: on(primary, accent, surface) },
        ring: { ground: surface, ink: on(surface, dark), second: on(surface, primary, accent, dark) },
        name: { ground: surface, ink: on(surface, primary, dark), second: on(surface, accent, dark) },
        stack: { ground: dark, ink: on(dark, surface), second: on(dark, accent, primary, surface) },
    };
}
