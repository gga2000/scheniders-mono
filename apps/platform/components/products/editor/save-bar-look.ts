/** How the dark save bar looks. Apart from the bar itself: the products sheet wears it too, without the editor's code. */
export const SAVE_BAR =
    // Dark mode: a step lighter than the cards with a clear edge, so the bar stands off the page (it matched the cards).
    "pointer-events-auto flex max-w-full items-center gap-4 rounded-2xl border border-white/10 bg-neutral-900 py-2 dark:border-white/30 dark:bg-[#3d3d3d] ps-5 pe-2 text-white shadow-[0_12px_40px_-12px_rgba(0,0,0,0.45)] dark:shadow-[0_12px_40px_-8px_rgba(0,0,0,0.9)]";
export const SAVE_BAR_QUIET =
    "h-10 shrink-0 rounded-xl px-4 text-sm font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-60";
export const SAVE_BAR_SAVE =
    "h-10 shrink-0 rounded-xl bg-[var(--nav-accent)] px-5 text-sm font-semibold text-[var(--nav-accent-fg)] transition-opacity hover:opacity-90 disabled:opacity-60";
