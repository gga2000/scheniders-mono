import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The bar with the main button: along the bottom of a phone, a card that stays in sight on a computer, or with
 * `beside` the end of the column beside a picture.
 * Its shadow is written out: globals.css repaints every hovered button in a dark `shadow-lg` card grey, the red one too.
 */
export function SetFooter({ beside = false, children }: { beside?: boolean; children: ReactNode }) {
    return (
        <div
            className={cn(
                "fixed inset-x-0 bottom-0 z-10 mb-0 bg-[var(--background)] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3 md:sticky md:bottom-4 md:mx-auto md:max-w-2xl md:rounded-3xl md:bg-[var(--card-bg)] md:p-4 md:shadow-[0_10px_28px_rgba(29,23,21,0.14)]",
                beside && "lg:max-w-none lg:bottom-0 lg:rounded-none lg:bg-[var(--background)] lg:px-1.5 lg:pb-4 lg:pt-3 lg:shadow-none",
            )}
        >
            <div className="mx-auto max-w-xl space-y-2.5">{children}</div>
        </div>
    );
}
