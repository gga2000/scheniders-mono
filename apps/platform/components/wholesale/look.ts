import type { CSSProperties } from "react";
import { HILL_TONES, type HillTone } from "@scheniders/ui/hill-chart";

/** The classes the wholesale pages share. The look: the hill, one big number, heavy rounded letters, few words. */

/** Titles, names and numbers. */
export const DISPLAY = "font-[family-name:var(--font-fermi-digits),var(--font-fermi-display),var(--font-geist-sans)]";

export const CARD = "rounded-[24px] border border-(--card-border) bg-white dark:bg-white/[0.03]";

const BUTTON = "inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[14px] px-4 text-sm font-bold disabled:opacity-45";
/** The one thing to do here. */
export const MAIN_BUTTON = `${BUTTON} bg-foreground text-(--background) hover:bg-foreground/85`;
/** Another thing to do. */
export const FILL_BUTTON = `${BUTTON} bg-[#f1ebdf] dark:bg-white/[0.08] text-foreground hover:bg-[#e7decf] dark:hover:bg-white/[0.14]`;
export const LINE_BUTTON = `${BUTTON} border border-(--card-border) bg-white text-foreground hover:bg-foreground/[0.04] dark:bg-white/[0.05] dark:hover:bg-white/[0.09]`;
/** Saves money or goods: green. */
export const SAVE_BUTTON = "inline-flex min-h-14 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[18px] bg-[#1f7a4a] px-7 text-base font-bold text-white hover:bg-[#186239] disabled:bg-foreground/[0.07] disabled:text-foreground/45";
/** Words that are pressed. */
export const LINK_BUTTON = "inline-flex min-h-11 items-center gap-2 text-sm font-bold text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground";

const ON_COLOR = "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[14px] px-4 text-sm font-bold disabled:opacity-45";
/** On a red, green or burgundy card: the one thing to do, and another one. */
export const LOUD_BUTTON = `${ON_COLOR} bg-white text-[#1d1715] hover:bg-[#fbeedd]`;
export const QUIET_BUTTON = `${ON_COLOR} bg-[#1d1715]/35 text-white hover:bg-[#1d1715]/55`;

/** One of a few choices that stand side by side. */
export const CHOICE = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[13px] border border-(--card-border) bg-white px-3.5 text-sm font-bold text-foreground aria-pressed:border-transparent aria-pressed:bg-foreground aria-pressed:text-(--background) dark:bg-white/[0.05] dark:aria-pressed:bg-foreground";

export const FIELD = "min-h-12 w-full rounded-[14px] border border-(--card-border) bg-white px-4 text-base font-semibold text-foreground outline-none placeholder:font-medium placeholder:text-muted-foreground focus:border-foreground/60 aria-invalid:border-[#c9252f] dark:bg-white/[0.05]";

/** A hill's card. The hill's own colour stands under its foot, so none of the sky shows round the bottom corners. */
export function hillCard(tone: HillTone): CSSProperties {
    const { sky, hill, ink } = HILL_TONES[tone];
    return { background: `linear-gradient(to top, ${hill} 28px, ${sky} 0)`, color: ink };
}

/** Money that is late or over the limit. */
export const RED_WORDS = "text-[#c9252f] dark:text-[#ff8a90]";
export const GREEN_WORDS = "text-[#1a7440] dark:text-[#6fd39a]";
/** Something to look at once, not an error. */
export const NOTE = "bg-[#ffe9c9] text-[#6b4208] dark:bg-[#3d2d16] dark:text-[#ffd29a]";
/** An answer inside a NOTE. */
export const ANSWER_BUTTON = "inline-flex min-h-11 items-center gap-1.5 rounded-[12px] bg-white px-3.5 text-[15px] font-bold text-[#1d1715] hover:bg-white/80 dark:bg-white/15 dark:text-white dark:hover:bg-white/25";
