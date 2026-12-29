"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { DayRange } from "@/lib/orders/date-presets";
import { cn } from "@/lib/utils";
import { NUMBER_FACE } from "./number-face";

interface RecordTileProps {
    title: string;
    orders: number;
    /** When it happened, in words. */
    when: string;
    /** The days whose orders it opens. */
    range: DayRange;
    colour: string;
    /** The number, and the words. */
    ink: readonly [number: string, words: string];
    onOpen: () => void;
    testId: string;
    /** Its hill. */
    children?: ReactNode;
}

/** One record: a big number on its own colour, and the way to the orders that made it. */
export function RecordTile({ title, orders, when, range, colour, ink: [number, words], onOpen, testId, children }: RecordTileProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <Link
            href={`/orders?from=${range[0]}&to=${range[1]}`}
            onClick={onOpen}
            data-testid={testId}
            className="group flex min-w-0 flex-col overflow-hidden rounded-3xl focus-visible:outline-2 dark:ring-1 dark:ring-white/10 focus-visible:outline-offset-2 focus-visible:outline-[#d91f36]"
            style={{ background: colour, color: words }}
        >
            {/* Beside its words over a hill, above them alone. */}
            <span className={cn("flex px-6 pt-5", children ? "items-end gap-4" : "flex-col pb-5")}>
                <span className={cn("text-[60px] font-bold leading-[0.95]", NUMBER_FACE)} style={{ color: number }}>{orders.toLocaleString("en-US")}</span>
                <span dir={dir} className={cn("min-w-0 text-left", children ? "pb-1" : "pt-2")}>
                    <span className={cn("block text-[20px] font-bold leading-tight", NUMBER_FACE)}>{title}</span>
                    <span className="block text-[14px] font-medium leading-snug underline-offset-4 group-hover:underline">
                        <span className="sr-only">{t("records.unit", { count: orders })} </span>
                        {when}
                    </span>
                </span>
            </span>
            {children}
        </Link>
    );
}
