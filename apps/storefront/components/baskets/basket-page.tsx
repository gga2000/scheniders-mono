import type { ReactNode } from "react";

/** The page of a basket: what is in it, and its one button at the end of the screen. */
export const BASKET_PAGE = "mx-auto flex min-h-[100svh] w-full max-w-md flex-col text-bk-ink";
export const BASKET_BODY = "px-4 pb-6 pt-[18px]";

/** A button beside the yellow one. */
export const OUTLINED =
  "mt-3 flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-bk-input border-bk border-bk-ink px-4 font-bk-body text-base font-bold text-bk-ink transition-transform duration-bk-fast active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus motion-reduce:transition-none";

export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-20 mt-auto border-t border-bk-divider bg-bk-surface px-4 pb-[max(18px,env(safe-area-inset-bottom))] pt-3 shadow-[0_-6px_20px_rgb(0_0_0/0.06)]">
      {children}
    </div>
  );
}
