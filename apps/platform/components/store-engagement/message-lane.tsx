"use client";

import type { ReactNode } from "react";
import { useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** One list of the questions page: its name, two views with their counts,
 *  and the rows, or the line that says why there are none. */
export function MessageLane<V extends string>({
    title,
    notice,
    views,
    view,
    onView,
    state,
    empty,
    children,
}: {
    title: string;
    notice?: ReactNode;
    views: readonly { key: V; label: string; count: number }[];
    view: V;
    onView: (view: V) => void;
    /** Text for a list that is loading or failed; null once it is in. */
    state: { text: string; failed: boolean } | null;
    /** Said when the chosen view holds nothing. */
    empty: string | null;
    children: ReactNode;
}) {
    const dir = useTextDir();
    return (
        <section aria-label={title} className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-foreground">{title}</h2>
                <div className="flex gap-1.5">
                    {views.map((v) => (
                        <button
                            key={v.key}
                            type="button"
                            aria-pressed={v.key === view}
                            onClick={() => onView(v.key)}
                            className={cn(
                                "inline-flex min-h-9 items-center gap-2 rounded-full px-3.5 text-sm font-semibold transition-colors",
                                v.key === view ? "bg-foreground text-background" : "bg-muted text-muted-foreground hover:text-foreground",
                            )}
                        >
                            {v.label}
                            <span className="tabular-nums opacity-70 dark:opacity-100">{v.count}</span>
                        </button>
                    ))}
                </div>
            </div>
            {notice}
            {state ? (
                <p
                    dir={dir}
                    role={state.failed ? "alert" : undefined}
                    className={cn("rounded-xl border p-6 text-center text-sm", state.failed ? "border-destructive/30 text-destructive" : "border-border text-muted-foreground")}
                >
                    {state.text}
                </p>
            ) : empty ? (
                <p dir={dir} className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{empty}</p>
            ) : (
                <ul className="flex flex-col gap-3">{children}</ul>
            )}
        </section>
    );
}
