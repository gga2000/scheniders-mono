import { cn } from "@/lib/utils";

/** The desk's buttons: one dark for the next thing to do, quiet for the rest. */
export const BUTTON =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-[14px] font-semibold transition-colors disabled:opacity-50";
export const DARK = cn(BUTTON, "bg-[#1E1E1E] text-white hover:bg-[#2D2D2D] dark:bg-white dark:text-[#1E1E1E] dark:hover:bg-white/90");
export const QUIET = cn(BUTTON, "border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground hover:bg-foreground/5");
