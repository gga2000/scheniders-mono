"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** One fact about a parcel with its icon: a bold line and what it means under it. Red when it needs care. */
export function PrimeNote({ icon: Icon, title, tone, children }: { icon: LucideIcon; title: string; tone?: "red"; children?: ReactNode }) {
    const dir = useTextDir();
    return (
        <div
            className={cn(
                "flex items-start gap-3 rounded-[18px] border px-[18px] py-3.5",
                tone === "red"
                    ? "border-[#F0C9C4] bg-[#FFF6F5] text-[#8F1D13] dark:border-rose-400/25 dark:bg-rose-500/[0.08] dark:text-rose-200"
                    : "border-[#EFECE6] bg-white text-foreground dark:border-white/10 dark:bg-white/[0.03]",
            )}
        >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p dir={dir} className="min-w-0 flex-1 text-left text-[13px] leading-relaxed">
                <b className="font-bold">{title}</b>
                {children && <span className={cn("block", tone === "red" ? "opacity-90" : "text-muted")}>{children}</span>}
            </p>
        </div>
    );
}
