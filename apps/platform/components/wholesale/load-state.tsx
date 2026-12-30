"use client";

import type { ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { CARD, MAIN_BUTTON } from "./look";

interface Read<T> {
    data: T | undefined;
    isError: boolean;
    isFetching: boolean;
    refetch: () => unknown;
}

/** What is read, once it is here; before that `waiting`, and a way to try again when it could not be read. */
export function LoadState<T>({ read, waiting, children }: { read: Read<T>; waiting: ReactNode; children: (data: T) => ReactNode }) {
    const { t } = useLanguage();
    if (read.data !== undefined) return <>{children(read.data)}</>;
    if (!read.isError) return <>{waiting}</>;
    return (
        <div role="alert" className={cn(CARD, "flex flex-col items-center gap-4 px-6 py-16 text-center")}>
            <p className="font-semibold text-foreground">{t("wholesale.readFailed")}</p>
            <button type="button" onClick={() => void read.refetch()} disabled={read.isFetching} className={MAIN_BUTTON}>
                <RotateCcw className="size-4" aria-hidden="true" />
                {t("wholesale.retry")}
            </button>
        </div>
    );
}

/** Grey boxes in the page's own places. */
export function Waiting({ heights, className }: { heights: readonly number[]; className?: string }) {
    return (
        <div aria-busy="true" className={cn("grid gap-4", className)}>
            {heights.map((height, i) => <div key={i} style={{ height }} className="animate-pulse rounded-[24px] bg-[#f1ebdf] dark:bg-white/[0.08]" />)}
        </div>
    );
}
