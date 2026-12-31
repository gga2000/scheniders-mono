import localFont from "next/font/local";

// Fermi's own display face (Baloo Bhaijaan 2), the same two files the merchant
// app serves: the Arabic letters, and the digits with the signs numbers carry.
// Only the page a wholesale shop opens from its link is written in it
// (app/s/[tenant]/w/[code]): that page is the merchant's desk, not the store,
// so it wears Fermi's look and not the store's. @scheniders/ui/hill-chart
// reads the same two variables.
const arabic = localFont({
  src: [{ path: "./baloo/arabic.woff2", weight: "400 800" }],
  display: "swap",
  variable: "--font-fermi-display",
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value: "U+0600-06FF, U+0750-077F, U+0870-0891, U+0897-08E1, U+08E3-08FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC",
    },
  ],
});

const digits = localFont({
  src: [{ path: "./baloo/digits.woff2", weight: "400 800" }],
  display: "swap",
  variable: "--font-fermi-digits",
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0025, U+002B-003A, U+004B, U+004D, U+2212" }],
});

/** On the element whose words are written in it. */
export const FERMI_FONTS = `${arabic.variable} ${digits.variable}`;
