"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useTextDir } from "@/hooks/use-language";

interface ReportCardProps {
    title: string;
    subtitle?: ReactNode;
    /** Sits at the far end of the header: a figure or a control. */
    aside?: ReactNode;
    className?: string;
    testId?: string;
    children: ReactNode;
}

/** The one card every report tab uses: the Finances white card, a title, a quiet subtitle. */
export function ReportCard({ title, subtitle, aside, className, testId, children }: ReportCardProps) {
    const dir = useTextDir();
    return (
        <section
            className={cn("min-w-0 rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5", className)}
            data-testid={testId}
        >
            <header className="mb-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="text-left text-[15px] font-semibold text-foreground" dir={dir}>{title}</h3>
                    {subtitle && <p className="mt-0.5 text-left text-[13px] text-muted" dir={dir}>{subtitle}</p>}
                </div>
                {aside}
            </header>
            {children}
        </section>
    );
}
