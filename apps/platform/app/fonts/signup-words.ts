import localFont from "next/font/local";

// The few letters that move or are drawn by the page itself on the shops
// beside the sign-up form (components/auth/signup-cinema): a clock, the kilos
// on a bar, and four words. 1 to 4 KB each, because every file holds only
// those letters: a new word there needs a new cut of its font.

/** Beiruti Black, digits and a colon: the clock over the camp. */
export const campDigits = localFont({
    src: "./signup-words/beiruti.woff2",
    weight: "900",
    display: "block",
    preload: false,
    adjustFontFallback: false,
});

/** Rubik Black, digits: the kilos on the bar. */
export const barDigits = localFont({
    src: "./signup-words/rubik.woff2",
    weight: "900",
    display: "block",
    preload: false,
    adjustFontFallback: false,
});

/** Lemonada, the letters of «حمرة»: the word the lipstick writes. */
export const lipstickWord = localFont({
    src: "./signup-words/lemonada.woff2",
    weight: "400",
    display: "block",
    preload: false,
    adjustFontFallback: false,
});

/** Marhey Bold, the letters of «اسقيها», «بعد» and «فتحت!»: the words the water washes off the wall. */
export const plantWords = localFont({
    src: "./signup-words/marhey.woff2",
    weight: "700",
    display: "block",
    preload: false,
    adjustFontFallback: false,
});

/** Playpen Sans Arabic ExtraBold, «خ» and «ر»: the cat's purr, as long as it lasts. */
export const purrLetters = localFont({
    src: "./signup-words/playpen.woff2",
    weight: "800",
    display: "block",
    preload: false,
    adjustFontFallback: false,
});
