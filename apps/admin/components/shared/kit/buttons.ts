import { cn } from "@/lib/utils";

export const BUTTON_SHAPE = "inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-[14px] font-semibold transition-colors";

/** A button that cannot be pressed yet: flat grey, its words still easy to read. One that is saving (aria-busy) keeps its colour beside its spinner. */
export const DEAD_BUTTON =
  "disabled:cursor-not-allowed disabled:not-aria-busy:bg-foreground/10 disabled:not-aria-busy:text-foreground/60 dark:disabled:not-aria-busy:bg-foreground/10 dark:disabled:not-aria-busy:text-foreground/60";

export const DARK_FILL = "bg-[#1E1E1E] text-white hover:bg-[#2D2D2D] dark:bg-white dark:text-[#1E1E1E] dark:hover:bg-white/90";
export const QUIET_FILL = "border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground hover:bg-foreground/5";

/** The one dark button of a screen: the next thing to do. */
export const MAIN_BUTTON = cn(BUTTON_SHAPE, DARK_FILL, DEAD_BUTTON);
/** Everything else that can be pressed. */
export const QUIET_BUTTON = cn(BUTTON_SHAPE, QUIET_FILL, "disabled:cursor-not-allowed disabled:text-foreground/60");
