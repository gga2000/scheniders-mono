import localFont from "next/font/local";
import type { PriceListLook } from "@scheniders/shared";

// The faces of the price list's three looks. Each file is the subset Google
// Fonts serves (OFL, licences beside them). Nothing is preloaded: a browser
// fetches a face only when the look on the page writes with it.
const ruqaa = localFont({ src: "./fonts/ruqaa/arabic.woff2", weight: "700", variable: "--pl-ruqaa", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC" }] });
const ruqaaLatin = localFont({ src: "./fonts/ruqaa/latin.woff2", weight: "700", variable: "--pl-ruqaa-latin", display: "swap", preload: false, adjustFontFallback: false });
const markazi = localFont({ src: "./fonts/markazi/arabic.woff2", weight: "400 700", variable: "--pl-markazi", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC" }] });
const markaziLatin = localFont({ src: "./fonts/markazi/latin.woff2", weight: "400 700", variable: "--pl-markazi-latin", display: "swap", preload: false, adjustFontFallback: false });
const rakkas = localFont({ src: "./fonts/rakkas/arabic.woff2", weight: "400", variable: "--pl-rakkas", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC" }] });
const rakkasLatin = localFont({ src: "./fonts/rakkas/latin.woff2", weight: "400", variable: "--pl-rakkas-latin", display: "swap", preload: false, adjustFontFallback: false });
const beiruti = localFont({ src: "./fonts/beiruti/arabic.woff2", weight: "200 900", variable: "--pl-beiruti", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC" }] });
const beirutiLatin = localFont({ src: "./fonts/beiruti/latin.woff2", weight: "200 900", variable: "--pl-beiruti-latin", display: "swap", preload: false, adjustFontFallback: false });
const baloo = localFont({ src: "./fonts/baloo/arabic.woff2", weight: "400 800", variable: "--pl-baloo", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC" }] });
const balooLatin = localFont({ src: "./fonts/baloo/latin.woff2", weight: "400 800", variable: "--pl-baloo-latin", display: "swap", preload: false, adjustFontFallback: false });

/** The class that names a look's faces to its styles. */
export const PRICE_LIST_FONTS: Record<PriceListLook, string> = {
  menu: [ruqaa, ruqaaLatin, markazi, markaziLatin].map((f) => f.variable).join(" "),
  shanasheel: [rakkas, rakkasLatin, beiruti, beirutiLatin].map((f) => f.variable).join(" "),
  poster: [baloo, balooLatin].map((f) => f.variable).join(" "),
};
