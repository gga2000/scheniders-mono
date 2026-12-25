"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { CARD, QUIET_BTN } from "./offers-ui";

/** The frame of a page under «العروض»: its picture, title, way back and actions. A phone has the title and the way back in its top bar. */
export function OffersSubpage({ icon: Icon, title, subtitle, actions, testId, children }: { icon: LucideIcon; title: string; subtitle: string; actions?: ReactNode; testId: string; children: ReactNode }) {
    const { t } = useLanguage();
    return (
        <div className="min-h-screen w-full px-6 pb-8 pt-4 max-md:px-4 max-md:pt-1" data-testid={testId}>
            <div className="flex w-full flex-col gap-6">
                <header className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[#EFFF00] text-[#121212] ring-1 ring-[#121212]/10 max-md:hidden" aria-hidden="true">
                            <Icon className="h-6 w-6" />
                        </span>
                        <div className="flex flex-col gap-1">
                            <h1 className="text-left text-[32px] font-black leading-tight tracking-[-0.03em] text-foreground max-md:hidden">{title}</h1>
                            <p className="text-left text-sm text-muted" dir="auto">
                                {subtitle}
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <Link href="/offers" className={cn(QUIET_BTN, "bg-[var(--card-bg)] max-md:hidden")}>
                            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                            {t("offers.cd.back")}
                        </Link>
                        {actions}
                    </div>
                </header>
                {children}
            </div>
        </div>
    );
}

/** One big figure with its picture; the yellow one is the figure to act on. */
export function FigureTile({ icon: Icon, label, lit = false, note, children, testId }: { icon: LucideIcon; label: string; lit?: boolean; note?: string; children: ReactNode; testId?: string }) {
    return (
        <div className={cn("flex min-h-[132px] flex-col justify-between gap-4 rounded-[24px] p-5", lit ? "bg-[#EFFF00] text-[#121212]" : "border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground")} data-testid={testId}>
            <span className={cn("flex items-center gap-2 text-sm font-bold", lit ? "text-[#121212]" : "text-muted")}>
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
            </span>
            <span className="flex items-baseline justify-between gap-3">
                <span className="text-[32px] font-black leading-none tracking-[-0.03em] tabular-nums">{children}</span>
                {note && (
                    <span className={cn("text-xs font-semibold", lit ? "text-[#121212]/70" : "text-muted")} dir="auto">
                        {note}
                    </span>
                )}
            </span>
        </div>
    );
}

export function LoadFailed({ onRetry }: { onRetry: () => void }) {
    const { t } = useLanguage();
    return (
        <div className={cn(CARD, "flex items-center justify-between gap-4 p-6")} role="alert">
            <p className="text-left text-sm font-semibold text-foreground">{t("offers.cd.loadFailed")}</p>
            <button type="button" className={QUIET_BTN} onClick={onRetry}>
                {t("offers.cd.retry")}
            </button>
        </div>
    );
}

export function PageSkeleton() {
    return (
        <div className="flex flex-col gap-6" aria-busy="true">
            <div className={cn(CARD, "h-[132px] animate-pulse")} />
            <div className={cn(CARD, "h-[360px] animate-pulse")} />
        </div>
    );
}

export function EmptyCard({ icon: Icon, title, hint, children, testId }: { icon: LucideIcon; title: string; hint: string; children?: ReactNode; testId: string }) {
    return (
        <div className={cn(CARD, "flex flex-col items-center gap-4 px-6 py-16 text-center")} data-testid={testId}>
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-[#EFFF00] text-[#121212]" aria-hidden="true">
                <Icon className="h-7 w-7" />
            </span>
            <h2 className="text-xl font-black text-foreground">{title}</h2>
            <p className="text-sm text-muted">{hint}</p>
            {children}
        </div>
    );
}
