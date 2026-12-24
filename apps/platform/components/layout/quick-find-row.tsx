"use client";

import type { QuickFindEntry } from "@/lib/quick-find";
import { useLanguage } from "@/components/providers/language-provider";
import { cn } from "@/lib/utils";
import { Marked } from "./search/marked";
import { QUIET, SearchRowShell, type SearchRowProps } from "./search/search-row-shell";

/** A page, a setting, a status or an action in the top search: one slim line, so it reads as a place, not as an order. */
export function QuickFindRow({ entry, query, ...shell }: SearchRowProps & { entry: QuickFindEntry }) {
    const { t } = useLanguage();
    const Icon = entry.icon;
    return (
        <SearchRowShell {...shell} className="py-1.5">
            <span className={cn(
                "flex h-9 w-11 shrink-0 items-center justify-center rounded-xl",
                entry.kind === "action"
                    ? "bg-[#d91f36] text-white"
                    : "bg-background text-foreground group-aria-selected/row:bg-white/15 group-aria-selected/row:text-white dark:group-aria-selected/row:bg-[#1d1715]/10 dark:group-aria-selected/row:text-[#1d1715]",
            )}>
                <Icon className="h-[18px] w-[18px]" />
            </span>
            <span className="min-w-0 truncate text-[15px] font-semibold"><bdi><Marked text={t(entry.label, entry.labelVars)} query={query} /></bdi></span>
            {entry.parent && <span className={cn("ms-auto shrink-0 text-xs", QUIET)}><bdi>{t(entry.parent)}</bdi></span>}
        </SearchRowShell>
    );
}
