"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useTextDir } from "@/hooks/use-language";

/** The one black button of a tab under Products. */
export const TAB_PRIMARY_BTN =
    "inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-[var(--ink)] px-5 text-sm font-medium text-white shadow-lg transition-opacity hover:opacity-90";

/**
 * The top of a tab under Products (categories, attributes, page parts,
 * supplies): its own name, one line on what it is for, and its own actions.
 */
export function ProductsTabHeader({ icon: Icon, title, hint, children }: { icon: LucideIcon; title: string; hint?: string; children?: ReactNode }) {
    const textDir = useTextDir();
    return (
        <header className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 max-w-3xl">
                <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight text-foreground md:text-3xl xl:text-4xl">
                    <Icon className="h-7 w-7 shrink-0 xl:h-8 xl:w-8" aria-hidden />
                    {title}
                </h1>
                {hint && (
                    <p dir={textDir} className="mt-1.5 text-left text-sm text-muted">
                        {hint}
                    </p>
                )}
            </div>
            {children && <div className="flex flex-wrap items-center gap-3">{children}</div>}
        </header>
    );
}
