import { motion } from "framer-motion";
import { MOTION, EASE_OUT } from "@scheniders/ui/motion";
import { cn } from "@/lib/utils";

export type SearchRowProps = { query: string; active: boolean; pillId: string } & Pick<React.ComponentProps<"button">, "id" | "onClick" | "onMouseMove" | "onMouseLeave">;

/** A line of the results. The picked one stands on a dark pill that slides from row to row. */
export function SearchRowShell({ active, pillId, className, children, ...row }: Omit<SearchRowProps, "query"> & { className?: string; children: React.ReactNode }) {
    return (
        <button
            type="button"
            role="option"
            aria-selected={active}
            tabIndex={-1}
            {...row}
            // The picked row is dark at once, words and all, so it can be read while the pill is still on its way.
            className={cn(
                // scroll-mt: walking back up with the arrows, the group's heading comes into view with its first row.
                "group/row relative isolate flex w-full scroll-mt-10 items-center gap-3 rounded-2xl px-3 text-left text-foreground transition-none! active:scale-100 **:transition-none!",
                active && "bg-[#1d1715] text-white dark:bg-white dark:text-[#1d1715]",
                className,
            )}
        >
            {active && (
                <motion.span
                    layoutId={pillId}
                    aria-hidden
                    transition={{ duration: MOTION.fast, ease: EASE_OUT }}
                    className="absolute inset-0 -z-10 rounded-2xl bg-[#1d1715] dark:bg-white"
                />
            )}
            {children}
        </button>
    );
}

/** The quieter words of a row, readable on the dark pill too. */
export const QUIET = "text-(--foreground-muted) group-aria-selected/row:text-white/70 dark:group-aria-selected/row:text-[#1d1715]/70";
