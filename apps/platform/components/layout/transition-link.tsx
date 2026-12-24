"use client";

import { useCallback, useTransition, type MouseEvent } from "react";
import { cn } from "@/lib/utils";
import { QuietLink, type QuietLinkProps } from "./quiet-link";

/** A QuietLink that dims and shows a spinner while its click is being handled. */
export function TransitionLink({ children, onClick, className, ...props }: QuietLinkProps) {
    const [isPending, startTransition] = useTransition();

    const handleNavigate = useCallback(
        (e: MouseEvent<HTMLAnchorElement>) => {
            onClick?.(e);
            // next/link does the routing itself; the empty transition only shows the loading state.
            startTransition(() => {});
        },
        [onClick],
    );

    return (
        <QuietLink
            onClick={handleNavigate}
            className={cn(
                className,
                isPending && "opacity-80 scale-[0.98] pointer-events-none transition-all duration-200"
            )}
            {...props}
        >
            {children}
            {isPending && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 border-2 border-[var(--primary)] border-t-transparent rounded-full animate-spin" />
            )}
        </QuietLink>
    );
}
