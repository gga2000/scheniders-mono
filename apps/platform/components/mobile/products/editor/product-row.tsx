"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { PHONE_DISPLAY } from "@/components/mobile/shell/phone-look";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** Rows that belong together, under their name. */
export function ProductGroup({ title, aside, children }: { title?: string; aside?: ReactNode; children: ReactNode }) {
    return (
        <section>
            {title && (
                <div className="flex items-baseline justify-between gap-3 px-1 pb-2">
                    <h2 className={cn(PHONE_DISPLAY, "text-[20px] font-bold leading-tight text-foreground")}>{title}</h2>
                    {aside}
                </div>
            )}
            <div className="divide-y divide-[var(--card-border)] overflow-hidden rounded-[24px] bg-foreground/[0.045]">{children}</div>
        </section>
    );
}

interface ProductRowProps {
    icon?: ReactNode;
    label: string;
    /** What it holds, at the end of the line. */
    value?: ReactNode;
    /** What it holds, in its own words under the name. */
    says?: ReactNode;
    /** Nothing is set yet: the value is quieter. */
    empty?: boolean;
    /** Changed and not saved yet. */
    edited?: boolean;
    disabled?: boolean;
    onClick: () => void;
    "data-testid"?: string;
}

/** One thing about the product: its name, what it holds, and a tap opens it. */
export function ProductRow({ icon, label, value, says, empty = false, edited = false, disabled, onClick, "data-testid": testId }: ProductRowProps) {
    const { t, language } = useLanguage();
    const Chevron = language === "ar" ? ChevronLeft : ChevronRight;
    return (
        <button type="button" onClick={onClick} disabled={disabled} data-testid={testId} className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-start text-foreground active:bg-foreground/[0.05]">
            {icon && <span aria-hidden="true" className="grid shrink-0 place-items-center">{icon}</span>}
            <span className={cn("min-w-0", says ? "flex-1" : "shrink-0")}>
                <span className="flex items-center gap-2 text-[16px] font-bold leading-snug">
                    {label}
                    {edited && <span role="img" aria-label={t("productEditor.changedDot")} className="h-2 w-2 shrink-0 rounded-full bg-[#d91f36]" />}
                </span>
                {says && <span className="text-page-side line-clamp-1 text-[14px] leading-snug text-[var(--foreground-muted)]">{says}</span>}
            </span>
            {!says && <span className={cn("ms-auto min-w-0 truncate text-[16px] tabular-nums", empty ? "text-[var(--foreground-muted)]" : "font-bold")}>{value}</span>}
            {!disabled && <Chevron className="h-5 w-5 shrink-0 text-[var(--foreground-muted)]" aria-hidden="true" />}
        </button>
    );
}
