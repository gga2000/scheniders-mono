import localFont from "next/font/local";

// Zain Black, the letters on the perfume bottle beside the sign-up form
// (components/auth/signup-cinema). Arabic and Latin, because the name on its
// label is whatever the merchant types. No other page imports it, and no
// browser fetches it before the bottle is on its way.
export const zain = localFont({
    src: "./zain/black.woff2",
    weight: "900",
    display: "block",
    preload: false,
    variable: "--font-zain",
    adjustFontFallback: false,
});
