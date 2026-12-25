import type { ReactNode } from "react";

/**
 * The bar with the main button: along the bottom of a phone, a card that stays in sight beside a computer's menu.
 * Its shadow is written out: globals.css repaints every hovered button in a dark `shadow-lg` card grey, the red one too.
 */
export function SetFooter({ children }: { children: ReactNode }) {
    return (
        <div className="fixed inset-x-0 bottom-0 z-10 mb-0 border-t border-[var(--card-border)] bg-[var(--background)] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3 md:sticky md:bottom-4 md:rounded-3xl md:border md:bg-[var(--card-bg)] md:p-4 md:shadow-[0_10px_28px_rgba(29,23,21,0.14)]">
            <div className="mx-auto max-w-xl space-y-2">{children}</div>
        </div>
    );
}
