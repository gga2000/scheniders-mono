"use client";

import type { WaitingOrders } from "@/lib/analytics/dashboard-work-queue";
import {
    Clock,
    Package,
    AlertTriangle,
} from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { cn, formatCount } from "@/lib/utils";

interface StatsGridProps {
    /** Server counts across the whole book, not the loaded window. */
    stats: WaitingOrders;
    /**
     * Orders refused at the door in the dashboard's period, by the Orders list's
     * day rule; null while they load, "failed" when they could not be read. The
     * two work queues are «now», every date.
     */
    rejectedInPeriod: number | "failed" | null;
    /** The header period in words («آخر 7 أيام»), printed on the rejected card. */
    periodLabel: string;
    onCardClick?: (status: 'new' | 'confirmed' | 'rejected') => void;
}

// The full class names, so the dark theme's own rules for each pastel still apply.
const TONE = {
    amber: { card: "pastel-card-yellow", icon: "text-amber-700", title: "text-amber-900/70", hint: "text-amber-800/70", number: "text-amber-950" },
    green: { card: "pastel-card-green", icon: "text-green-700", title: "text-green-900/70", hint: "text-green-800/70", number: "text-green-950" },
    rose: { card: "pastel-card-pink", icon: "text-rose-700", title: "text-rose-900/70", hint: "text-rose-800/70", number: "text-rose-950" },
} as const;

/** Today's work, first on the dashboard: one slim row of what waits for the merchant. */
export function StatsGrid({ stats, rejectedInPeriod, periodLabel, onCardClick }: StatsGridProps) {
    const { t } = useLanguage();
    const cards = [
        { status: "new", tone: TONE.amber, icon: Clock, title: "dashboard.stats.pendingReview", when: t("dashboard.stats.now"), hint: "dashboard.stats.waitingWhatsApp", value: stats.newOrders + stats.contactedOrders },
        { status: "confirmed", tone: TONE.green, icon: Package, title: "dashboard.stats.toBePacked", when: t("dashboard.stats.now"), hint: "dashboard.stats.boxesNeeded", value: stats.confirmedOrders },
        { status: "rejected", tone: TONE.rose, icon: AlertTriangle, title: "dashboard.stats.flaggedFake", when: periodLabel, hint: "dashboard.stats.reviewBeforeBlocking", value: rejectedInPeriod },
    ] as const;

    return (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-6">
            {cards.map(({ status, tone, icon: Icon, title, when, hint, value }) => (
                <div
                    key={status}
                    className={cn("pastel-card flex items-center gap-3 px-4 py-3.5 md:px-5", tone.card, onCardClick && "cursor-pointer")}
                    onClick={() => onCardClick?.(status)}
                >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/60 shadow-sm dark:bg-white/10 dark:shadow-none">
                        <Icon className={cn("h-5 w-5", tone.icon)} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                        <h3 className={cn("text-sm font-semibold leading-snug", tone.title)}>
                            {t(title)} <span className="inline-block opacity-70">· <bdi>{when}</bdi></span>
                        </h3>
                        <p className={cn("text-xs font-medium", tone.hint)}>{t(hint)}</p>
                    </div>
                    {value === null ? (
                        // The period's count is still loading: hold its place, never a number from another period.
                        <span aria-busy="true" className="h-9 w-14 shrink-0 animate-pulse rounded-xl bg-rose-900/10" />
                    ) : (
                        <p className={cn("shrink-0 text-4xl font-bold leading-none tracking-tight tabular-nums", tone.number)} data-stat={status}>
                            {value === "failed" ? "—" : formatCount(value)}
                        </p>
                    )}
                </div>
            ))}
        </div>
    );
}
