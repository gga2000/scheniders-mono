"use client";

import type { QuickFindEntry } from "@/lib/quick-find";
import { useLanguage } from "@/components/providers/language-provider";
import { cn } from "@/lib/utils";

/** A page, a setting or an action in the top search: one slim line, so it reads as a place, not as an order. */
export function QuickFindRow({ entry, active, ...row }: {
    entry: QuickFindEntry;
    active: boolean;
} & Pick<React.ComponentProps<"button">, "id" | "onClick" | "onMouseMove">) {
    const { t } = useLanguage();
    const Icon = entry.icon;
    return (
        <button
            type="button"
            role="option"
            aria-selected={active}
            tabIndex={-1}
            {...row}
            className={cn("w-full flex items-center gap-3 px-4 py-2 text-left", active && "bg-background")}
        >
            <span className={cn(
                "w-10 h-8 rounded-lg flex items-center justify-center shrink-0",
                entry.kind === "action" ? "bg-(--ink) text-white" : "bg-background text-foreground border border-(--card-border)",
            )}>
                <Icon className="w-4 h-4" />
            </span>
            <span className="min-w-0 truncate text-sm font-semibold text-foreground"><bdi>{t(entry.label)}</bdi></span>
            {entry.parent && <span className="ms-auto shrink-0 text-xs text-muted-foreground"><bdi>{t(entry.parent)}</bdi></span>}
        </button>
    );
}
