"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { CARD, QUIET_BTN } from "./offers-ui";

/** The main button of the codes and creators pages: ink, white in dark mode. */
export const SOLID_BTN =
    "inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-foreground px-5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50 dark:text-[#121212]";
/** Their one colour: the page's own picture, a coupon's stub, the figure to act on. */
export const WINE = "bg-[#6A2A35] text-white";
/** The same colour, quiet: a line's picture, a picked choice. */
export const WINE_SOFT = "bg-[var(--background)] text-[#6A2A35] dark:bg-white/10 dark:text-[#F0C4CB]";

/** The frame of a page under «العروض»: its picture, title, way back and actions.
 *  Parts size themselves by its width (@…), not the screen's: the app's menu
 *  takes 88 or 272px of it. A phone has the title and the way back in its top bar. */
export function OffersSubpage({ icon: Icon, title, subtitle, actions, testId, children }: { icon: LucideIcon; title: string; subtitle: string; actions?: ReactNode; testId: string; children: ReactNode }) {
    const { t } = useLanguage();
    return (
        <div className="min-h-screen w-full px-6 pb-8 pt-4 max-md:px-4 max-md:pt-1" data-testid={testId}>
            <div className="@container flex w-full flex-col gap-6">
                <header className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <span className={cn("grid h-14 w-14 shrink-0 place-items-center rounded-2xl max-md:hidden", WINE)} aria-hidden="true">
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

/** One big figure with its picture; the coloured one is the figure to act on. */
export function FigureTile({ icon: Icon, label, lit = false, note, children, testId }: { icon: LucideIcon; label: string; lit?: boolean; note?: string; children: ReactNode; testId?: string }) {
    return (
        <div className={cn("flex min-h-[132px] flex-col justify-between gap-4 rounded-[24px] p-5", lit ? WINE : "border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground")} data-testid={testId}>
            <span className={cn("flex items-center gap-2 text-sm font-bold", lit ? "text-white" : "text-muted")}>
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
            </span>
            <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="text-[28px] font-black leading-none tracking-[-0.03em] tabular-nums @[1140px]:text-[32px]">{children}</span>
                {note && (
                    <span className={cn("whitespace-nowrap text-xs font-semibold", lit ? "text-white/80" : "text-muted")} dir="auto">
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
            <span className={cn("grid h-16 w-16 place-items-center rounded-2xl", WINE_SOFT)} aria-hidden="true">
                <Icon className="h-7 w-7" />
            </span>
            <h2 className="text-xl font-black text-foreground">{title}</h2>
            <p className="text-sm text-muted">{hint}</p>
            {children}
        </div>
    );
}
