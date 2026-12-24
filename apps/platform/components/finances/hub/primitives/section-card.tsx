"use client";

import { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

interface SectionCardProps {
    title: string;
    subtitle?: string;
    icon?: LucideIcon;
    action?: ReactNode;
    children: ReactNode;
    className?: string;
    bodyClassName?: string;
    dense?: boolean;
}

export function SectionCard({
    title,
    subtitle,
    icon: Icon,
    action,
    children,
    className,
    bodyClassName,
    dense = false,
}: SectionCardProps) {
    return (
        <section
            className={cn(
                "rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] overflow-hidden",
                className
            )}
        >
            <header className={cn("flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3", dense ? "p-4" : "p-5")}>
                <div className="flex items-center gap-3 min-w-0">
                    {Icon && (
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-slate-500/10 text-slate-600 dark:text-slate-400">
                            <Icon className="w-4.5 h-4.5" />
                        </div>
                    )}
                    <div className="min-w-0">
                        <h3 className="text-[15px] font-semibold text-foreground sm:truncate">{title}</h3>
                        {subtitle && <p className="text-xs text-muted mt-0.5 sm:truncate"><bdi>{subtitle}</bdi></p>}
                    </div>
                </div>
                {action && <div className="min-w-0 max-w-full sm:shrink-0">{action}</div>}
            </header>
            <div className={cn(dense ? "px-4 pb-4" : "px-5 pb-5", bodyClassName)}>{children}</div>
        </section>
    );
}
