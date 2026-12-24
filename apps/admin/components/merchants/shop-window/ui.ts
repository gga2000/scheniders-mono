/*
 * The shop window's shared looks. It is the merchant app's order window in
 * the console's own inks: a white window on the warm page, cards with an 18px
 * corner, 36px buttons.
 */
export const SW_CARD =
  "rounded-[18px] border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[0_1px_2px_rgba(60,50,30,0.04)]";

export const SW_BTN =
  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-[13px] font-semibold text-foreground transition-colors hover:bg-foreground/[0.05] disabled:cursor-wait disabled:opacity-60";

export const SW_ICON_BTN =
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground transition-colors hover:bg-foreground/[0.05] disabled:cursor-not-allowed disabled:opacity-40";

export const SW_PRIMARY =
  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-60";

/** Why the pager is grey while a form is open or a write runs. */
export const CLOSE_FORM_FIRST = { en: "Close the form first", ar: "سدّ الاستمارة أول" } as const;

/** A label on the left, its value on the right. */
export const SW_ROW = "flex min-h-8 items-center justify-between gap-3";
export const SW_LABEL = "shrink-0 whitespace-nowrap text-[13px] text-foreground/70";
export const SW_VALUE = "text-right text-[13px] font-semibold tabular-nums text-foreground";

export type SectionTint = "money" | "subscription" | "orders" | "health" | "owner" | "form" | "details" | "timeline";

/** One soft tint per part, as the order window's section tiles. */
export const SECTION_TINT: Readonly<Record<SectionTint, string>> = {
  money: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
  subscription: "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300",
  orders: "bg-teal-100 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300",
  health: "bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300",
  owner: "bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300",
  form: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
  details: "bg-foreground/[0.06] text-foreground/80",
  timeline: "bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300",
};
