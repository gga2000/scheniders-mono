import localFont from "next/font/local";
import {
  fallbackFontStack,
  subsetFontStack,
  type FontVariables,
  type SelfHostedFontFace,
} from "@scheniders/shared/font-stack";

// The storefront's self-hosted brand faces. The woff2 files beside this
// module are the subset files Google Fonts serves for these families, made
// smaller by scripts/trim-brand-fonts.py with no visible change (fetched from fonts.gstatic.com with the user agent next/font/google uses),
// committed with each family's OFL licence. They used to be downloaded by
// next/font/google during `next build`, where one failed fetch failed the
// build, so CI failed at random.
//
// Each Google subset (latin, latin-ext, arabic…) is its own face here, with
// Google's own unicode-range, so the browser fetches a file only when the
// page has a character in that range. next/font/local applies one set of
// declarations to every file of a call, so each subset is its own call, and
// subsetFontStack joins a family's calls back into the one stack its CSS
// variable holds. The calls are listed in stack order: the reverse of
// Google's CSS, because there the last-declared face wins a shared code
// point while in a stack the first one does. Only the Latin call carries the
// size-adjusted fallback, which subsetFontStack puts after every face
// (Bricolage's is declared by hand; see bricolageFallback).
//
// Each subset file is a variable font covering every weight. It is listed
// once per weight because that is what Google's CSS declares, so weight
// matching (Cairo has no 500, for example) is unchanged.
//
// Noto's and Plex's Arabic subsets are two faces: `arabic-core` has the
// letters, digits and marks of Arabic, Kurdish and Persian, and the full file
// beside it covers only the characters the core lacks, so a store page almost
// never downloads it. The core range is written in the trim script too
// (brand-fonts.test.ts compares them).
//
// Nothing is preloaded. This module is mounted by the root layout, so a
// preload here is sent on EVERY store page whatever that store's brand kit
// picks: a store on Plex + Readex paid ~310 KB of Bricolage, DM Sans, Cairo
// and Noto preloads on a slow phone link, competing with its own hero image
// and scripts. Without preload a face is fetched only when the page's kit
// names the family and the text needs that range (unicode-range), which is
// the per-store behaviour preloading cannot express from the root.


// Bricolage Grotesque: the default display face (was `subsets: ["latin"]`).

const bricolageLatin = localFont({
  src: [
    { path: "./bricolage-grotesque/latin.woff2", weight: "400" },
    { path: "./bricolage-grotesque/latin.woff2", weight: "500" },
    { path: "./bricolage-grotesque/latin.woff2", weight: "600" },
    { path: "./bricolage-grotesque/latin.woff2", weight: "700" },
    { path: "./bricolage-grotesque/latin.woff2", weight: "800" },
  ],
  display: "swap",
  preload: false,
  // Measured from this file the fallback would be sized for ExtraBold (the
  // variable font's default instance is wght 800), so the regular-weight
  // fallback is declared in globals.css instead; see bricolageFallback.
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});
const bricolageLatinExt = localFont({
  src: [
    { path: "./bricolage-grotesque/latin-ext.woff2", weight: "400" },
    { path: "./bricolage-grotesque/latin-ext.woff2", weight: "500" },
    { path: "./bricolage-grotesque/latin-ext.woff2", weight: "600" },
    { path: "./bricolage-grotesque/latin-ext.woff2", weight: "700" },
    { path: "./bricolage-grotesque/latin-ext.woff2", weight: "800" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});
const bricolageVietnamese = localFont({
  src: [
    { path: "./bricolage-grotesque/vietnamese.woff2", weight: "400" },
    { path: "./bricolage-grotesque/vietnamese.woff2", weight: "500" },
    { path: "./bricolage-grotesque/vietnamese.woff2", weight: "600" },
    { path: "./bricolage-grotesque/vietnamese.woff2", weight: "700" },
    { path: "./bricolage-grotesque/vietnamese.woff2", weight: "800" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB" }],
});


// DM Sans: the default body face (was `subsets: ["latin"]`).

const dmSansLatin = localFont({
  src: [
    { path: "./dm-sans/latin.woff2", weight: "400" },
    { path: "./dm-sans/latin.woff2", weight: "500" },
    { path: "./dm-sans/latin.woff2", weight: "600" },
    { path: "./dm-sans/latin.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});
const dmSansLatinExt = localFont({
  src: [
    { path: "./dm-sans/latin-ext.woff2", weight: "400" },
    { path: "./dm-sans/latin-ext.woff2", weight: "500" },
    { path: "./dm-sans/latin-ext.woff2", weight: "600" },
    { path: "./dm-sans/latin-ext.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});


// RC3: the Arabic-first brand face (scheniders_signature sets Cairo x4).
// Self-hosted, served from our own origin with size-adjusted
// fallback metrics instead of a render-blocking Google CSS chain (CLS 0.14 on
// the home page). 800/900 are included because every section heading is
// `font-black`; the old Google URL capped at 700 and the browser synthesised
// the rest. (Was `subsets: ["arabic", "latin"]`.)

const cairoLatin = localFont({
  src: [
    { path: "./cairo/latin.woff2", weight: "400" },
    { path: "./cairo/latin.woff2", weight: "600" },
    { path: "./cairo/latin.woff2", weight: "700" },
    { path: "./cairo/latin.woff2", weight: "800" },
    { path: "./cairo/latin.woff2", weight: "900" },
  ],
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});
const cairoLatinExt = localFont({
  src: [
    { path: "./cairo/latin-ext.woff2", weight: "400" },
    { path: "./cairo/latin-ext.woff2", weight: "600" },
    { path: "./cairo/latin-ext.woff2", weight: "700" },
    { path: "./cairo/latin-ext.woff2", weight: "800" },
    { path: "./cairo/latin-ext.woff2", weight: "900" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});
const cairoArabic = localFont({
  src: [
    { path: "./cairo/arabic.woff2", weight: "400" },
    { path: "./cairo/arabic.woff2", weight: "600" },
    { path: "./cairo/arabic.woff2", weight: "700" },
    { path: "./cairo/arabic.woff2", weight: "800" },
    { path: "./cairo/arabic.woff2", weight: "900" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+0870-0891, U+0897-08E1, U+08E3-08FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC, U+102E0-102FB, U+10E60-10E7E, U+10EC2-10EC7, U+10EC9-10EEE, U+10EF0-10EFF, U+1EE00-1EE03, U+1EE05-1EE1F, U+1EE21-1EE22, U+1EE24, U+1EE27, U+1EE29-1EE32, U+1EE34-1EE37, U+1EE39, U+1EE3B, U+1EE42, U+1EE47, U+1EE49, U+1EE4B, U+1EE4D-1EE4F, U+1EE51-1EE52, U+1EE54, U+1EE57, U+1EE59, U+1EE5B, U+1EE5D, U+1EE5F, U+1EE61-1EE62, U+1EE64, U+1EE67-1EE6A, U+1EE6C-1EE72, U+1EE74-1EE77, U+1EE79-1EE7C, U+1EE7E, U+1EE80-1EE89, U+1EE8B-1EE9B, U+1EEA1-1EEA3, U+1EEA5-1EEA9, U+1EEAB-1EEBB, U+1EEF0-1EEF1" }],
});


// EC14: Arabic-capable fallback face. The Latin brand fonts (Bricolage /
// DM Sans) carry no Arabic glyphs, so ar/ku text would drop to the system
// font. Referenced last in every brand font stack (fontStack) and the tenant
// body cascade. Its Arabic face is limited to the Arabic unicode-range, so
// Latin text never makes the browser fetch it. (Was `subsets: ["arabic"]`.)

const notoSansArabicLatin = localFont({
  src: [
    { path: "./noto-sans-arabic/latin.woff2", weight: "400" },
    { path: "./noto-sans-arabic/latin.woff2", weight: "500" },
    { path: "./noto-sans-arabic/latin.woff2", weight: "600" },
    { path: "./noto-sans-arabic/latin.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});
const notoSansArabicLatinExt = localFont({
  src: [
    { path: "./noto-sans-arabic/latin-ext.woff2", weight: "400" },
    { path: "./noto-sans-arabic/latin-ext.woff2", weight: "500" },
    { path: "./noto-sans-arabic/latin-ext.woff2", weight: "600" },
    { path: "./noto-sans-arabic/latin-ext.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});
const notoSansArabicSymbols = localFont({
  src: [
    { path: "./noto-sans-arabic/symbols.woff2", weight: "400" },
    { path: "./noto-sans-arabic/symbols.woff2", weight: "500" },
    { path: "./noto-sans-arabic/symbols.woff2", weight: "600" },
    { path: "./noto-sans-arabic/symbols.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0001-000C, U+000E-001F, U+007F-009F, U+20DD-20E0, U+20E2-20E4, U+2150-218F, U+2190, U+2192, U+2194-2199, U+21AF, U+21E6-21F0, U+21F3, U+2218-2219, U+2299, U+22C4-22C6, U+2300-243F, U+2440-244A, U+2460-24FF, U+25A0-27BF, U+2800-28FF, U+2921-2922, U+2981, U+29BF, U+29EB, U+2B00-2BFF, U+4DC0-4DFF, U+FFF9-FFFB, U+10140-1018E, U+10190-1019C, U+101A0, U+101D0-101FD, U+102E0-102FB, U+10E60-10E7E, U+1D2C0-1D2D3, U+1D2E0-1D37F, U+1F000-1F0FF, U+1F100-1F1AE, U+1F1E6-1F1FF, U+1F30D-1F30F, U+1F315, U+1F31C, U+1F31E, U+1F320-1F32C, U+1F336, U+1F378, U+1F37D, U+1F382, U+1F393-1F39F, U+1F3A7-1F3A8, U+1F3AC-1F3AF, U+1F3C2, U+1F3C4-1F3C6, U+1F3CA-1F3CE, U+1F3D4-1F3E0, U+1F3ED, U+1F3F1-1F3F3, U+1F3F5-1F3F7, U+1F408, U+1F415, U+1F41F, U+1F426, U+1F43F, U+1F441-1F442, U+1F444, U+1F446-1F449, U+1F44C-1F44E, U+1F453, U+1F46A, U+1F47D, U+1F4A3, U+1F4B0, U+1F4B3, U+1F4B9, U+1F4BB, U+1F4BF, U+1F4C8-1F4CB, U+1F4D6, U+1F4DA, U+1F4DF, U+1F4E3-1F4E6, U+1F4EA-1F4ED, U+1F4F7, U+1F4F9-1F4FB, U+1F4FD-1F4FE, U+1F503, U+1F507-1F50B, U+1F50D, U+1F512-1F513, U+1F53E-1F54A, U+1F54F-1F5FA, U+1F610, U+1F650-1F67F, U+1F687, U+1F68D, U+1F691, U+1F694, U+1F698, U+1F6AD, U+1F6B2, U+1F6B9-1F6BA, U+1F6BC, U+1F6C6-1F6CF, U+1F6D3-1F6D7, U+1F6E0-1F6EA, U+1F6F0-1F6F3, U+1F6F7-1F6FC, U+1F700-1F80B, U+1F810-1F847, U+1F850-1F859, U+1F860-1F887, U+1F890-1F8AD, U+1F8B0-1F8BB, U+1F8C0-1F8C1, U+1F8D0-1F8D8, U+1F900-1F90B, U+1F93B, U+1F946, U+1F984, U+1F996, U+1F9E9, U+1FA00-1FA6F, U+1FA70-1FA7C, U+1FA80-1FAC6, U+1FAC8, U+1FACC-1FADD, U+1FADF-1FAEB, U+1FAEF-1FAFA, U+1FB00-1FBFF" }],
});
const notoSansArabicMath = localFont({
  src: [
    { path: "./noto-sans-arabic/math.woff2", weight: "400" },
    { path: "./noto-sans-arabic/math.woff2", weight: "500" },
    { path: "./noto-sans-arabic/math.woff2", weight: "600" },
    { path: "./noto-sans-arabic/math.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0302-0303, U+0305, U+0307-0308, U+0310, U+0312, U+0315, U+031A, U+0326-0327, U+032C, U+032F-0330, U+0332-0333, U+0338, U+033A, U+0346, U+034D, U+0391-03A1, U+03A3-03A9, U+03B1-03C9, U+03D1, U+03D5-03D6, U+03F0-03F1, U+03F4-03F5, U+2016-2017, U+2034-2038, U+203C, U+2040, U+2043, U+2047, U+2050, U+2057, U+205F, U+2070-2071, U+2074-209F, U+20D0-20DC, U+20E1, U+20E5-20EF, U+2100-2112, U+2114-2115, U+2117-2121, U+2123-214F, U+2190, U+2192, U+2194-21AE, U+21B0-21E5, U+21F1-21F2, U+21F4-2211, U+2213-2214, U+2216-22FF, U+2308-230B, U+2310, U+2319, U+231C-2321, U+2336-237A, U+237C, U+2395, U+239B-23B7, U+23D0, U+23DC-23E1, U+2474-2475, U+25AF, U+25B3, U+25B7, U+25BD, U+25C1, U+25CA, U+25CC, U+25FB, U+266D-266F, U+27C0-27FF, U+2900-2AFF, U+2B0E-2B11, U+2B30-2B4C, U+2BFE, U+3030, U+FF5B, U+FF5D, U+1D400-1D7FF, U+1EE00-1EEFF" }],
});
const notoSansArabicArabicCore = localFont({
  src: [
    { path: "./noto-sans-arabic/arabic-core.woff2", weight: "400" },
    { path: "./noto-sans-arabic/arabic-core.woff2", weight: "500" },
    { path: "./noto-sans-arabic/arabic-core.woff2", weight: "600" },
    { path: "./noto-sans-arabic/arabic-core.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0600-0605, U+060C, U+061B-061C, U+061F, U+0621-0655, U+0660-0671, U+0679, U+067E, U+0686, U+0688, U+0691-0692, U+0695, U+0698, U+06A4, U+06A9, U+06AF, U+06B5, U+06BA, U+06BE, U+06C0-06C3, U+06C6-06C8, U+06CA-06CB, U+06CC, U+06CE, U+06D2-06D5, U+06F0-06F9, U+200C-200E, U+2010-2011" }],
});
const notoSansArabicArabic = localFont({
  src: [
    { path: "./noto-sans-arabic/arabic.woff2", weight: "400" },
    { path: "./noto-sans-arabic/arabic.woff2", weight: "500" },
    { path: "./noto-sans-arabic/arabic.woff2", weight: "600" },
    { path: "./noto-sans-arabic/arabic.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0606-060B, U+060D-061A, U+061D-061E, U+0620, U+0656-065F, U+0672-0678, U+067A-067D, U+067F-0685, U+0687, U+0689-0690, U+0693-0694, U+0696-0697, U+0699-06A3, U+06A5-06A8, U+06AA-06AE, U+06B0-06B4, U+06B6-06B9, U+06BB-06BD, U+06BF, U+06C4-06C5, U+06C9, U+06CD, U+06CF-06D1, U+06D6-06EF, U+06FA-06FF, U+0750-077F, U+0870-0891, U+0897-08E1, U+08E3-08FF, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC, U+102E0-102FB, U+10E60-10E7E, U+10EC2-10EC7, U+10EC9-10EEE, U+10EF0-10EFF, U+1EE00-1EE03, U+1EE05-1EE1F, U+1EE21-1EE22, U+1EE24, U+1EE27, U+1EE29-1EE32, U+1EE34-1EE37, U+1EE39, U+1EE3B, U+1EE42, U+1EE47, U+1EE49, U+1EE4B, U+1EE4D-1EE4F, U+1EE51-1EE52, U+1EE54, U+1EE57, U+1EE59, U+1EE5B, U+1EE5D, U+1EE5F, U+1EE61-1EE62, U+1EE64, U+1EE67-1EE6A, U+1EE6C-1EE72, U+1EE74-1EE77, U+1EE79-1EE7C, U+1EE7E, U+1EE80-1EE89, U+1EE8B-1EE9B, U+1EEA1-1EEA3, U+1EEA5-1EEA9, U+1EEAB-1EEBB, U+1EEF0-1EEF1" }],
});


// IBM Plex Sans Arabic and Readex Pro: Arabic body / display faces a store
// can pick in its brand kit. Like every face here, a file is fetched only
// when the page's kit names the family and the text needs that range.
// Plex ships one static file per weight (400–700, the weights body copy and
// labels use); Readex Pro is one variable file per subset (wght 160–700).

const plexArabicLatin = localFont({
  src: [
    { path: "./ibm-plex-sans-arabic/latin-400.woff2", weight: "400" },
    { path: "./ibm-plex-sans-arabic/latin-500.woff2", weight: "500" },
    { path: "./ibm-plex-sans-arabic/latin-600.woff2", weight: "600" },
    { path: "./ibm-plex-sans-arabic/latin-700.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});
const plexArabicLatinExt = localFont({
  src: [
    { path: "./ibm-plex-sans-arabic/latin-ext-400.woff2", weight: "400" },
    { path: "./ibm-plex-sans-arabic/latin-ext-500.woff2", weight: "500" },
    { path: "./ibm-plex-sans-arabic/latin-ext-600.woff2", weight: "600" },
    { path: "./ibm-plex-sans-arabic/latin-ext-700.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});
const plexArabicCyrillicExt = localFont({
  src: [
    { path: "./ibm-plex-sans-arabic/cyrillic-ext-400.woff2", weight: "400" },
    { path: "./ibm-plex-sans-arabic/cyrillic-ext-500.woff2", weight: "500" },
    { path: "./ibm-plex-sans-arabic/cyrillic-ext-600.woff2", weight: "600" },
    { path: "./ibm-plex-sans-arabic/cyrillic-ext-700.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0460-052F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F" }],
});
const plexArabicArabicCore = localFont({
  src: [
    { path: "./ibm-plex-sans-arabic/arabic-core-400.woff2", weight: "400" },
    { path: "./ibm-plex-sans-arabic/arabic-core-500.woff2", weight: "500" },
    { path: "./ibm-plex-sans-arabic/arabic-core-600.woff2", weight: "600" },
    { path: "./ibm-plex-sans-arabic/arabic-core-700.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0600-0605, U+060C, U+061B-061C, U+061F, U+0621-0655, U+0660-0671, U+0679, U+067E, U+0686, U+0688, U+0691-0692, U+0695, U+0698, U+06A4, U+06A9, U+06AF, U+06B5, U+06BA, U+06BE, U+06C0-06C3, U+06C6-06C8, U+06CA-06CB, U+06CC, U+06CE, U+06D2-06D5, U+06F0-06F9, U+200C-200E, U+2010-2011" }],
});
const plexArabicArabic = localFont({
  src: [
    { path: "./ibm-plex-sans-arabic/arabic-400.woff2", weight: "400" },
    { path: "./ibm-plex-sans-arabic/arabic-500.woff2", weight: "500" },
    { path: "./ibm-plex-sans-arabic/arabic-600.woff2", weight: "600" },
    { path: "./ibm-plex-sans-arabic/arabic-700.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0606-060B, U+060D-061A, U+061D-061E, U+0620, U+0656-065F, U+0672-0678, U+067A-067D, U+067F-0685, U+0687, U+0689-0690, U+0693-0694, U+0696-0697, U+0699-06A3, U+06A5-06A8, U+06AA-06AE, U+06B0-06B4, U+06B6-06B9, U+06BB-06BD, U+06BF, U+06C4-06C5, U+06C9, U+06CD, U+06CF-06D1, U+06D6-06EF, U+06FA-06FF, U+0750-077F, U+0870-0891, U+0897-08E1, U+08E3-08FF, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC, U+102E0-102FB, U+10E60-10E7E, U+10EC2-10EC7, U+10EC9-10EEE, U+10EF0-10EFF, U+1EE00-1EE03, U+1EE05-1EE1F, U+1EE21-1EE22, U+1EE24, U+1EE27, U+1EE29-1EE32, U+1EE34-1EE37, U+1EE39, U+1EE3B, U+1EE42, U+1EE47, U+1EE49, U+1EE4B, U+1EE4D-1EE4F, U+1EE51-1EE52, U+1EE54, U+1EE57, U+1EE59, U+1EE5B, U+1EE5D, U+1EE5F, U+1EE61-1EE62, U+1EE64, U+1EE67-1EE6A, U+1EE6C-1EE72, U+1EE74-1EE77, U+1EE79-1EE7C, U+1EE7E, U+1EE80-1EE89, U+1EE8B-1EE9B, U+1EEA1-1EEA3, U+1EEA5-1EEA9, U+1EEAB-1EEBB, U+1EEF0-1EEF1" }],
});
const readexProLatin = localFont({
  src: [
    { path: "./readex-pro/latin.woff2", weight: "400" },
    { path: "./readex-pro/latin.woff2", weight: "500" },
    { path: "./readex-pro/latin.woff2", weight: "600" },
    { path: "./readex-pro/latin.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});
const readexProLatinExt = localFont({
  src: [
    { path: "./readex-pro/latin-ext.woff2", weight: "400" },
    { path: "./readex-pro/latin-ext.woff2", weight: "500" },
    { path: "./readex-pro/latin-ext.woff2", weight: "600" },
    { path: "./readex-pro/latin-ext.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});
const readexProVietnamese = localFont({
  src: [
    { path: "./readex-pro/vietnamese.woff2", weight: "400" },
    { path: "./readex-pro/vietnamese.woff2", weight: "500" },
    { path: "./readex-pro/vietnamese.woff2", weight: "600" },
    { path: "./readex-pro/vietnamese.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB" }],
});
const readexProArabic = localFont({
  src: [
    { path: "./readex-pro/arabic.woff2", weight: "400" },
    { path: "./readex-pro/arabic.woff2", weight: "500" },
    { path: "./readex-pro/arabic.woff2", weight: "600" },
    { path: "./readex-pro/arabic.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+0870-0891, U+0897-08E1, U+08E3-08FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC, U+102E0-102FB, U+10E60-10E7E, U+10EC2-10EC7, U+10EC9-10EEE, U+10EF0-10EFF, U+1EE00-1EE03, U+1EE05-1EE1F, U+1EE21-1EE22, U+1EE24, U+1EE27, U+1EE29-1EE32, U+1EE34-1EE37, U+1EE39, U+1EE3B, U+1EE42, U+1EE47, U+1EE49, U+1EE4B, U+1EE4D-1EE4F, U+1EE51-1EE52, U+1EE54, U+1EE57, U+1EE59, U+1EE5B, U+1EE5D, U+1EE5F, U+1EE61-1EE62, U+1EE64, U+1EE67-1EE6A, U+1EE6C-1EE72, U+1EE74-1EE77, U+1EE79-1EE7C, U+1EE7E, U+1EE80-1EE89, U+1EE8B-1EE9B, U+1EEA1-1EEA3, U+1EEA5-1EEA9, U+1EEAB-1EEBB, U+1EEF0-1EEF1" }],
});


// The size-adjusted Arial for Bricolage, declared in globals.css.
const bricolageFallback = { style: { fontFamily: "'Bricolage Grotesque Fallback'" } };

/** Each brand family's faces, in stack order, by the CSS variable that holds its stack. */
const brandFamilies: Record<`--${string}`, readonly SelfHostedFontFace[]> = {
  "--font-bricolage": [bricolageLatin, bricolageLatinExt, bricolageVietnamese, bricolageFallback],
  "--font-dm-sans": [dmSansLatin, dmSansLatinExt],
  "--font-cairo": [cairoLatin, cairoLatinExt, cairoArabic],
  "--font-noto-arabic": [
    notoSansArabicLatin,
    notoSansArabicLatinExt,
    notoSansArabicSymbols,
    notoSansArabicMath,
    notoSansArabicArabicCore,
    notoSansArabicArabic,
  ],
  "--font-plex-arabic": [plexArabicLatin, plexArabicLatinExt, plexArabicCyrillicExt, plexArabicArabicCore, plexArabicArabic],
  "--font-readex-pro": [readexProLatin, readexProLatinExt, readexProVietnamese, readexProArabic],
};

const mapFamilies = (stack: (faces: readonly SelfHostedFontFace[]) => string): FontVariables =>
  Object.fromEntries(Object.entries(brandFamilies).map(([name, faces]) => [name, stack(faces)]));

/**
 * The brand font variables with every face: what text is set in once the
 * page's scripts are in (see lib/brand-font-release.ts). The names are the
 * ones `SELF_HOSTED_FONT_VARS` (@scheniders/shared brand-kit-vars),
 * globals.css and tailwind.config.ts read.
 */
export const brandFontVars: FontVariables = mapFamilies(subsetFontStack);

/**
 * The same variables with no face named, only each family's size-adjusted
 * fallback: set on the root `<html>`, so the first paint is in the fallback
 * and no font file is requested. The font files used to be fetched as soon
 * as the first layout used them, at a higher priority than the page's
 * scripts, so on a slow phone link 283 KB of fonts went ahead of 380 KB of
 * scripts and the order form took 4.3 s to answer a tap; with the fonts
 * after the scripts it takes 2.8 s and the fonts finish sooner too.
 */
export const brandFontFirstPaintVars: FontVariables = {
  ...mapFamilies(fallbackFontStack),
  // Bricolage's fallback is declared by hand (see bricolageFallback), so it
  // sits among the faces above rather than after them.
  "--font-bricolage": bricolageFallback.style.fontFamily,
};
