import type { ReactNode } from "react";

/** The bar with the main button, at the bottom of a page that scrolls as itself. */
export function SetFooter({ children }: { children: ReactNode }) {
    return (
        <div className="fixed inset-x-0 bottom-0 z-10 mb-0 border-t border-[var(--card-border)] bg-[var(--background)] px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3">
            <div className="mx-auto max-w-xl space-y-2">{children}</div>
        </div>
    );
}
