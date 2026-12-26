/** One look for the New order header's ways to fill the form: say it, paste it, from a photo. */
export const FILL_BTN = "flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-dashed px-3 text-[13px] font-semibold transition-colors";
export const FILL_IDLE = "border-violet-300 bg-violet-50/70 text-violet-700 hover:bg-violet-100/70 dark:border-violet-400/40 dark:bg-violet-400/10 dark:text-violet-300";
export const FILL_DONE = "border-violet-400 bg-violet-50 text-violet-800 dark:border-violet-400/60 dark:bg-violet-400/15 dark:text-violet-200";
/** Narrow windows (under ~1200 px) keep only the icons, and so does a header with both lists in it (drafts, baskets), so it stays on one line. */
export const FILL_LABEL = "hidden min-[1200px]:inline group-has-[[data-drafts-menu]~[data-baskets-menu]]/head:hidden";
