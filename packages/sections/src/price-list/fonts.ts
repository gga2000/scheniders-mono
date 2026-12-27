import localFont from "next/font/local";
import type { PriceListLook } from "@scheniders/shared";

// The faces of the price list's looks. Each file is the subset Google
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
const katibeh = localFont({ src: "./fonts/katibeh/arabic.woff2", weight: "400", variable: "--pl-katibeh", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC" }] });
const katibehLatin = localFont({ src: "./fonts/katibeh/latin.woff2", weight: "400", variable: "--pl-katibeh-latin", display: "swap", preload: false, adjustFontFallback: false });
const messiri = localFont({ src: "./fonts/messiri/arabic.woff2", weight: "400 700", variable: "--pl-messiri", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC" }] });
const messiriLatin = localFont({ src: "./fonts/messiri/latin.woff2", weight: "400 700", variable: "--pl-messiri-latin", display: "swap", preload: false, adjustFontFallback: false });
const lalezar = localFont({ src: "./fonts/lalezar/arabic.woff2", weight: "400", variable: "--pl-lalezar", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC" }] });
const lalezarLatin = localFont({ src: "./fonts/lalezar/latin.woff2", weight: "400", variable: "--pl-lalezar-latin", display: "swap", preload: false, adjustFontFallback: false });
const alyamama = localFont({ src: "./fonts/alyamama/arabic.woff2", weight: "300 900", variable: "--pl-alyamama", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC" }] });
const alyamamaLatin = localFont({ src: "./fonts/alyamama/latin.woff2", weight: "300 900", variable: "--pl-alyamama-latin", display: "swap", preload: false, adjustFontFallback: false });
const lemonada = localFont({ src: "./fonts/lemonada/arabic.woff2", weight: "300 700", variable: "--pl-lemonada", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC" }] });
const lemonadaLatin = localFont({ src: "./fonts/lemonada/latin.woff2", weight: "300 700", variable: "--pl-lemonada-latin", display: "swap", preload: false, adjustFontFallback: false });
const marhey = localFont({ src: "./fonts/marhey/arabic.woff2", weight: "300 700", variable: "--pl-marhey", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC" }] });
const marheyLatin = localFont({ src: "./fonts/marhey/latin.woff2", weight: "300 700", variable: "--pl-marhey-latin", display: "swap", preload: false, adjustFontFallback: false });
const handjet = localFont({ src: "./fonts/handjet/arabic.woff2", weight: "100 900", variable: "--pl-handjet", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC" }] });
const handjetLatin = localFont({ src: "./fonts/handjet/latin.woff2", weight: "100 900", variable: "--pl-handjet-latin", display: "swap", preload: false, adjustFontFallback: false });
const changa = localFont({ src: "./fonts/changa/arabic.woff2", weight: "200 800", variable: "--pl-changa", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC" }] });
const changaLatin = localFont({ src: "./fonts/changa/latin.woff2", weight: "200 800", variable: "--pl-changa-latin", display: "swap", preload: false, adjustFontFallback: false });
const playpen = localFont({ src: "./fonts/playpen/arabic.woff2", weight: "100 800", variable: "--pl-playpen", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC" }] });
const playpenLatin = localFont({ src: "./fonts/playpen/latin.woff2", weight: "100 800", variable: "--pl-playpen-latin", display: "swap", preload: false, adjustFontFallback: false });
const alexandria = localFont({ src: "./fonts/alexandria/arabic.woff2", weight: "100 900", variable: "--pl-alexandria", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC" }] });
const alexandriaLatin = localFont({ src: "./fonts/alexandria/latin.woff2", weight: "100 900", variable: "--pl-alexandria-latin", display: "swap", preload: false, adjustFontFallback: false });
const mirza = localFont({ src: "./fonts/mirza/arabic.woff2", weight: "400", variable: "--pl-mirza", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC" }] });
const mirzaLatin = localFont({ src: "./fonts/mirza/latin.woff2", weight: "400", variable: "--pl-mirza-latin", display: "swap", preload: false, adjustFontFallback: false });

const named = (...faces: Array<{ variable: string }>): string => faces.map((face) => face.variable).join(" ");

/** The class that names a look's faces to its styles. */
export const PRICE_LIST_FONTS: Record<PriceListLook, string> = {
  shanasheel: named(rakkas, rakkasLatin, beiruti, beirutiLatin),
  menu: named(ruqaa, ruqaaLatin, markazi, markaziLatin),
  poster: named(baloo, balooLatin),
  hills: named(baloo, balooLatin),
  kashi: named(katibeh, katibehLatin, messiri, messiriLatin),
  stamps: named(lalezar, lalezarLatin),
  magazine: named(alyamama, alyamamaLatin),
  bow: named(lemonada, lemonadaLatin, marhey, marheyLatin),
  led: named(handjet, handjetLatin),
  sadu: named(changa, changaLatin),
  daftar: named(playpen, playpenLatin, markazi, markaziLatin),
  velvet: named(alyamama, alyamamaLatin),
  sufra: named(lalezar, lalezarLatin, marhey, marheyLatin),
  nights: named(ruqaa, ruqaaLatin, messiri, messiriLatin),
  brand: named(alexandria, alexandriaLatin),
  gallery: named(mirza, mirzaLatin),
};
