/**
 * Shared looks of the order window (the wide details window on the orders page).
 * One rule runs through it: a border means "you can press this"; plain text or
 * a tinted pill without a border is information.
 */

/** A labelled button. */
export const OW_BTN =
    "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-[13px] font-semibold text-foreground transition-colors hover:bg-[var(--background)] disabled:cursor-not-allowed disabled:opacity-50";

/** A square icon button; always give it an aria-label and a title. */
export const OW_ICON_BTN =
    "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground transition-colors hover:bg-[var(--background)] disabled:cursor-not-allowed disabled:opacity-40";

/** A small action inside a row (schedule for tomorrow, block, swap numbers). */
export const OW_CHIP_BTN =
    "inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-[var(--ow-line)] bg-[var(--card-bg)] px-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-[var(--background)] disabled:cursor-not-allowed disabled:opacity-50";

/** A text input or select in edit mode. */
export const OW_FIELD =
    "h-9 w-full rounded-xl border border-[var(--ow-line)] bg-[var(--card-bg)] px-3 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--card-border)]";

/** The caption above a field. */
export const OW_LABEL = "mb-1 flex min-h-5 items-center gap-1.5 text-xs font-medium text-muted";
