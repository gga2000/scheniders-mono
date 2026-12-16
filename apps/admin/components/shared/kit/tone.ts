/**
 * The console's six tones, light and dark: one place for every chip, pill,
 * card strip, icon tile and bar. Colour means "look here": a page with
 * nothing wrong is mostly grey (build plan, look rules, 16 Dec).
 *
 *   soft  - a chip or tile's background and its text
 *   strip - a card's left edge
 *   ring  - the outline of a picked item
 *   solid - a bar or dot that must read at 4 px wide
 *   ink   - words in that tone on a white card
 */
export const TONE = {
  red: {
    soft: "bg-red-100 text-red-800 dark:bg-red-400/15 dark:text-red-300",
    strip: "bg-rose-300 dark:bg-rose-400/60",
    ring: "ring-red-600",
    solid: "bg-red-500 dark:bg-red-400",
    ink: "text-[var(--ink-red)]",
  },
  amber: {
    soft: "bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-300",
    strip: "bg-amber-300 dark:bg-amber-400/60",
    ring: "ring-amber-600",
    solid: "bg-amber-400 dark:bg-amber-300",
    ink: "text-[var(--ink-amber)]",
  },
  blue: {
    soft: "bg-indigo-100 text-indigo-800 dark:bg-indigo-400/15 dark:text-indigo-300",
    strip: "bg-indigo-200 dark:bg-indigo-400/50",
    ring: "ring-indigo-600",
    solid: "bg-indigo-500 dark:bg-indigo-400",
    ink: "text-[var(--ink-blue)]",
  },
  green: {
    soft: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300",
    strip: "bg-emerald-300 dark:bg-emerald-400/60",
    ring: "ring-emerald-600",
    solid: "bg-emerald-400 dark:bg-emerald-400/80",
    ink: "text-[var(--ink-green)]",
  },
  violet: {
    soft: "bg-violet-100 text-violet-800 dark:bg-violet-400/15 dark:text-violet-300",
    strip: "bg-violet-300 dark:bg-violet-400/60",
    ring: "ring-violet-600",
    solid: "bg-violet-500 dark:bg-violet-400",
    ink: "text-[var(--ink-violet)]",
  },
  grey: {
    soft: "bg-foreground/5 text-foreground/80",
    strip: "bg-foreground/15",
    ring: "ring-foreground/60",
    solid: "bg-foreground/15",
    ink: "text-foreground/70",
  },
} as const;

export type Tone = keyof typeof TONE;
