"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import type { ReactNode } from "react";
import { Package } from "lucide-react";
import { cn } from "@/lib/utils";

export const CARD = "rounded-[24px] border border-[var(--card-border)] bg-[var(--card-bg)]";
/** Its darker border is its focus mark, so the app's own ring (globals.css) stays off. */
export const FIELD =
    "h-12 w-full rounded-2xl border border-[var(--card-border)] bg-transparent px-4 text-left text-sm text-foreground outline-none selection:bg-[var(--card-border)]! selection:text-foreground! focus:border-foreground focus-visible:rounded-2xl! focus-visible:outline-none!";
/** Important in dark mode, where globals.css paints a link that looks like this red. */
export const PRIMARY_BTN =
    "inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[var(--ink)] px-5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50 dark:bg-primary! dark:text-primary-foreground!";
export const QUIET_BTN =
    "inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-[var(--card-border)] px-5 text-sm font-semibold text-foreground hover:bg-[var(--card-hover,transparent)] disabled:opacity-50";
export const DANGER_BTN =
    "inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#E5243B] px-5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50";
/** A quiet red button at the far end of a window's buttons: it asks before it deletes. */
export const TRASH_BTN = "mr-auto inline-flex h-12 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold text-[#C81E32] hover:bg-[#E5243B]/10 disabled:opacity-50 dark:text-[#F87171]";
export const ICON_BTN =
    "grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--card-border)] text-foreground hover:bg-[var(--card-hover,transparent)] disabled:opacity-40";

/** A product's photo, or a quiet box when it has none. */
export function ProductThumb({ src, size = 40, className }: { src?: string | null; size?: number; className?: string }) {
    return src ? (
        <ThumbImg size={size} src={src} alt="" className={cn("shrink-0 rounded-xl object-cover", className)} style={{ width: size, height: size }} />
    ) : (
        <span
            aria-hidden="true"
            className={cn("grid shrink-0 place-items-center rounded-xl bg-[var(--card-border)]/50 text-muted", className)}
            style={{ width: size, height: size }}
        >
            <Package className="h-4 w-4" />
        </span>
    );
}

/** A small pill for a card's state: off, loses money, the look. */
export function Pill({ tone = "quiet", children, testId }: { tone?: "quiet" | "loss" | "ink"; children: ReactNode; testId?: string }) {
    return (
        <span
            data-testid={testId}
            className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                tone === "loss" && "bg-[#E5243B]/10 text-[#E5243B] dark:text-red-400",
                tone === "ink" && "bg-[#EFFF00] max-md:bg-[#ffd29a] text-[#121212]",
                tone === "quiet" && "bg-[var(--card-border)]/60 text-foreground",
            )}
        >
            {children}
        </span>
    );
}
