"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** Waiting for the shop, agreed with the shopper, changed by the shopper, over and only a record, or the owner's own test. */
export type ShopperTileTone = "waiting" | "agreed" | "edited" | "closed" | "test";

const TONE: Record<ShopperTileTone, { box: string; icon: string; soft: string }> = {
    waiting: {
        box: "border-rose-200 bg-rose-50 text-rose-950 dark:border-rose-400/25 dark:bg-rose-500/10 dark:text-rose-50",
        icon: "bg-rose-600 text-white dark:bg-rose-500",
        soft: "text-rose-900 dark:text-rose-100/85",
    },
    agreed: {
        box: "border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-400/20 dark:bg-emerald-500/[0.08] dark:text-emerald-50",
        icon: "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-emerald-950",
        soft: "text-emerald-900 dark:text-emerald-100/85",
    },
    edited: {
        box: "border-sky-200 bg-sky-50 text-sky-950 dark:border-sky-400/20 dark:bg-sky-500/[0.08] dark:text-sky-50",
        icon: "bg-sky-600 text-white dark:bg-sky-500 dark:text-sky-950",
        soft: "text-sky-900 dark:text-sky-100/85",
    },
    closed: {
        box: "border-[var(--card-border)] bg-[var(--card-bg)] text-foreground",
        icon: "bg-[var(--background)] text-muted",
        soft: "text-foreground/80",
    },
    test: {
        box: "border-dashed border-purple-300 bg-purple-50 text-purple-950 dark:border-purple-400/40 dark:bg-purple-500/10 dark:text-purple-50",
        icon: "bg-purple-600 text-white dark:bg-purple-500",
        soft: "text-purple-900 dark:text-purple-100/85",
    },
};

const MARK = "relative flex items-center justify-center";

interface ShopperTileProps {
    tone: ShopperTileTone;
    icon: LucideIcon;
    title: ReactNode;
    /** A small mark beside the title: how long it waits, how it ended. */
    mark?: ReactNode;
    /** What the shopper said. */
    words?: ReactNode;
    action?: ReactNode;
    /** The answer, under a hairline in the same tile. */
    children?: ReactNode;
}

/**
 * One thing the shopper did on their own order page, the same tile on the order
 * card and in the order window. With room the words sit under the title; in a
 * phone's width they take their own line under it, never squeezed beside the button.
 * The owner's own test order says so in the same tile (card/own-test-band.tsx).
 */
export function ShopperTile({ tone, icon: Icon, title, mark, words, action, children }: ShopperTileProps) {
    const look = TONE[tone];
    return (
        <div className={cn("@container rounded-2xl border", look.box)}>
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 p-2.5">
                <span className="relative flex h-10 w-10 shrink-0 @lg:row-span-2">
                    {tone === "waiting" && <span aria-hidden="true" className="absolute -inset-1 animate-attention rounded-2xl bg-rose-500/25" />}
                    <span className={cn(MARK, "h-full w-full rounded-xl", look.icon)}>
                        <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                </span>
                <div className={cn("flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1", words ? "@lg:self-end" : "@lg:row-span-2")}>
                    <b className="text-sm font-bold leading-snug">{title}</b>
                    {mark}
                </div>
                {action && <div className="shrink-0 @lg:row-span-2">{action}</div>}
                {words && <div className={cn("col-span-3 min-w-0 @lg:col-span-1 @lg:col-start-2 @lg:row-start-2 @lg:-mt-1 @lg:self-start", look.soft)}>{words}</div>}
            </div>
            {children && <div className="animate-fade-in border-t border-inherit p-2.5">{children}</div>}
        </div>
    );
}

/** Something to know, nothing to do: one line, only as wide as its words. */
export function ShopperNote({ tone, icon: Icon, title, words }: Pick<ShopperTileProps, "tone" | "icon" | "title" | "words">) {
    const look = TONE[tone];
    const dir = useTextDir();
    return (
        <div className={cn("flex w-fit max-w-full items-center gap-2.5 rounded-2xl border p-1.5 pr-3", look.box)}>
            <span className={cn(MARK, "h-7 w-7 shrink-0 rounded-[10px]", look.icon)}>
                <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div dir={dir} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                <b className="font-bold">{title}</b>
                {words}
            </div>
        </div>
    );
}
