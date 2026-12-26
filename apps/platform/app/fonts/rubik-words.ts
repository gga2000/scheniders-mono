import localFont from "next/font/local";

// Rubik, only the letters of the few words written on the groceries scene
// beside the sign-up form (components/auth/signup-cinema/scene-oranges.tsx).
// New words there need a new cut of the font.
export const rubikWords = localFont({
    src: "./rubik-words/words.woff2",
    weight: "300 900",
    display: "block",
    preload: false,
    variable: "--font-rubik-words",
    adjustFontFallback: false,
});
