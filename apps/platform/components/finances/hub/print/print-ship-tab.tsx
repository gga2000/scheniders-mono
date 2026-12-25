"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { motion } from "framer-motion";
import {
    Printer, Package, Truck, ArrowRight, Clock, MapPin,
    AlertTriangle, CheckCircle2, FileText, ExternalLink,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { WidgetLoadError, WidgetPending } from "@/components/dashboard/widget-query-state";
import { supabase } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/repositories/fetch-all-pages";
import { addDaysToDayKey, baghdadDayKey, toBaghdadDayKey } from "@/lib/order-window";
import { SectionCard } from "@/components/finances/hub/primitives/section-card";
import { FinanceValue } from "@/components/finances/hub/primitives/finance-value";
import { cn, formatIQD } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { governorateLabel } from "@scheniders/shared/governorates";

const PRINTED_DAYS = 7;

type QueueOrder = {
    id: string;
    status: string;
    price: number | null;
    city: string | null;
    print_count: number | null;
    printed_at: string | null;
    created_at: string;
};

/**
 * The whole print queue (every confirmed and in-transit order) plus whatever was
 * printed in the last week, read for this tab. The /orders page's loaded window
 * (default: today) is not the queue, so it must not be the source here.
 */
function usePrintQueueOrders() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["finances", "print-ship", tenantId],
        enabled: !!tenantId,
        staleTime: 30_000,
        queryFn: async (): Promise<QueueOrder[]> => {
            if (!tenantId) return [];
            const since = new Date(Date.now() - PRINTED_DAYS * 86_400_000).toISOString();
            return fetchAllPages<QueueOrder>((from, to) =>
                supabase
                    .from("orders")
                    .select("id, status, price, city, print_count, printed_at, created_at")
                    .eq("tenant_id", tenantId)
                    .eq("is_archived", false)
                    .is("deleted_at", null)
                    .is("take_kind", null)
                    .not("is_test", "is", true)
                    .or(`status.in.(confirmed,in_transit),printed_at.gte.${since}`)
                    .order("id")
                    .range(from, to),
            );
        },
    });
}

export function PrintShipTab() {
    const { t, language } = useLanguage();
    const { data, isLoadingError, refetch } = usePrintQueueOrders();
    const orders = useMemo(() => data ?? [], [data]);

    const stats = useMemo(() => {
        const confirmed = orders.filter((o) => o.status === "confirmed");
        const inTransit = orders.filter((o) => o.status === "in_transit");
        const printedNotShipped = confirmed.filter((o) => (o.print_count ?? 0) > 0);
        const unprinted = confirmed.filter((o) => !o.print_count);

        const queueValue = confirmed.reduce((s, o) => s + (o.price || 0), 0);
        const inTransitValue = inTransit.reduce((s, o) => s + (o.price || 0), 0);
        const unprintedValue = unprinted.reduce((s, o) => s + (o.price || 0), 0);

        const today = new Date();
        // Baghdad days: a label printed at 01:00 belongs to that morning, not the day before.
        const sevenDays = Array.from({ length: PRINTED_DAYS }).map((_, i) => {
            const day = addDaysToDayKey(baghdadDayKey(today), i - PRINTED_DAYS + 1);
            return { day, count: orders.filter((o) => o.printed_at && toBaghdadDayKey(o.printed_at) === day).length };
        });

        const cityMap = new Map<string, { count: number; value: number }>();
        for (const o of confirmed) {
            const city = o.city || "";
            const cur = cityMap.get(city) || { count: 0, value: 0 };
            cur.count += 1;
            cur.value += o.price || 0;
            cityMap.set(city, cur);
        }
        const topCities = Array.from(cityMap.entries())
            .map(([city, v]) => ({ city, ...v }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 5);

        const oldestUnprinted = unprinted.reduce<Date | null>((acc, o) => {
            const created = o.created_at ? new Date(o.created_at) : null;
            if (!created) return acc;
            if (!acc || created < acc) return created;
            return acc;
        }, null);

        const ageHours = oldestUnprinted
            ? Math.floor((today.getTime() - oldestUnprinted.getTime()) / (1000 * 60 * 60))
            : 0;

        return {
            queueCount: confirmed.length,
            queueValue,
            unprintedCount: unprinted.length,
            unprintedValue,
            printedNotShippedCount: printedNotShipped.length,
            inTransitCount: inTransit.length,
            inTransitValue,
            sevenDays,
            topCities,
            ageHours,
        };
    }, [orders]);

    const tiles = [
        {
            id: "queue_value",
            label: t("finadv.print.queue"),
            sublabel: t("finadv.print.queue.sub", { count: stats.queueCount }),
            value: stats.queueValue,
            Icon: Printer,
            accent: "amber" as const,
        },
        {
            id: "unprinted",
            label: t("finadv.print.waiting"),
            sublabel: t("finadv.print.waiting.sub", { count: stats.unprintedCount }),
            value: stats.unprintedValue,
            Icon: AlertTriangle,
            accent: stats.ageHours > 24 ? ("rose" as const) : ("amber" as const),
        },
        {
            id: "ready_to_ship",
            label: t("finadv.print.printed"),
            sublabel: t("finadv.print.printed.sub"),
            value: 0,
            displayCount: stats.printedNotShippedCount,
            Icon: Package,
            accent: "slate" as const,
        },
        {
            id: "in_transit",
            label: t("finadv.print.road"),
            sublabel: t("finadv.print.road.sub", { count: stats.inTransitCount }),
            value: stats.inTransitValue,
            Icon: Truck,
            accent: "slate" as const,
        },
    ];

    // A queue that did not arrive is not an empty queue.
    if (isLoadingError) {
        return (
            <WidgetLoadError
                className=""
                title={t("common.loadFailedTitle")}
                detail={t("common.loadFailedHint")}
                onRetry={() => void refetch()}
            />
        );
    }
    if (!data) return <WidgetPending />;

    return (
        <div className="space-y-5">
            {/* Hero strip */}
            <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3"
            >
                {tiles.map((tile) => (
                    <div
                        key={tile.id}
                        className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4"
                    >
                        <div className="flex items-start justify-between mb-3">
                            <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", accentBg(tile.accent))}>
                                <tile.Icon className={cn("w-4 h-4", accentText(tile.accent))} />
                            </div>
                        </div>
                        <div className="text-[11px] font-semibold text-muted uppercase tracking-wider">
                            {tile.label}
                        </div>
                        <div className="mt-1">
                            {tile.displayCount !== undefined ? (
                                <span className="text-xl font-bold tabular-nums text-foreground">
                                    {tile.displayCount}
                                </span>
                            ) : (
                                <FinanceValue
                                    value={tile.value}
                                    currency="IQD"
                                    className="text-xl leading-none text-foreground"
                                />
                            )}
                        </div>
                        <div className="text-[11px] text-muted mt-1 truncate"><bdi>{tile.sublabel}</bdi></div>
                    </div>
                ))}
            </motion.div>

            {/* Action banner: deep link to full workflow */}
            <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 }}
                className="rounded-2xl border border-[var(--card-border)] bg-gradient-to-br from-[var(--card-bg)] to-[var(--card-bg)] p-5"
            >
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div className="flex items-start gap-3">
                        <div className="w-11 h-11 rounded-2xl bg-[var(--ink)] dark:bg-white/10 text-white flex items-center justify-center shrink-0">
                            <Printer className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-[15px] font-semibold text-foreground">
                                {t("finadv.print.banner")}
                            </h3>
                            <p className="text-[13px] text-muted mt-0.5">
                                <bdi>
                                    {stats.queueCount > 0
                                        ? t("finadv.print.banner.some", { count: stats.queueCount, amount: formatIQD(stats.queueValue) })
                                        : t("finadv.print.banner.none")}
                                </bdi>
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Link
                            href="/printing"
                            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--ink)] text-white text-[13px] font-medium hover:opacity-90 transition-opacity"
                        >
                            {t("finadv.print.open")}
                            <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>
                </div>
            </motion.div>

            {/* Two-column: 7-day print volume + Top cities */}
            <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
                <div className="xl:col-span-2">
                    <SectionCard
                        title={t("finadv.print.week")}
                        subtitle={t("finadv.print.week.sub")}
                        icon={FileText}
                    >
                        <PrintedWeek days={stats.sevenDays} />
                    </SectionCard>
                </div>
                <div className="xl:col-span-3">
                    <SectionCard
                        title={t("finadv.print.cities")}
                        subtitle={t("finadv.print.cities.sub")}
                        icon={MapPin}
                        action={
                            <Link
                                href="/finances/advanced?tab=cash"
                                className="text-[12px] text-muted hover:text-foreground inline-flex items-center gap-1"
                            >
                                {t("finadv.print.cities.cash")} <ArrowRight className="w-3 h-3" />
                            </Link>
                        }
                    >
                        {stats.topCities.length === 0 ? (
                            <EmptyRow message={t("finadv.print.cities.none")} icon={CheckCircle2} />
                        ) : (
                            <div className="divide-y divide-[var(--card-border)]">
                                {stats.topCities.map((c) => {
                                    const pct =
                                        stats.queueValue > 0 ? (c.value / stats.queueValue) * 100 : 0;
                                    return (
                                        <div
                                            key={c.city}
                                            className="flex items-center justify-between gap-3 py-2.5"
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                <div className="w-6 h-6 rounded-md bg-slate-500/10 text-slate-600 dark:text-slate-400 flex items-center justify-center shrink-0">
                                                    <MapPin className="w-3 h-3" />
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="text-[13px] font-medium text-foreground truncate">
                                                        {c.city ? governorateLabel(c.city, language) : t("finadv.print.noCity")}
                                                    </div>
                                                    <div className="text-[11px] text-muted">
                                                        <bdi>{t("finadv.orders", { count: c.count })} · {t("finadv.print.cities.share", { pct: `${pct.toFixed(0)}%` })}</bdi>
                                                    </div>
                                                </div>
                                            </div>
                                            <FinanceValue
                                                value={c.value}
                                                currency="IQD"
                                                className="text-[13px] text-foreground"
                                            />
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </SectionCard>
                </div>
            </div>

            {/* Quick actions row */}
            <SectionCard
                title={t("finadv.print.quick")}
                subtitle={t("finadv.print.quick.sub")}
                icon={ExternalLink}
            >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <QuickActionLink
                        href="/printing"
                        title={t("finadv.print.quick.print")}
                        sub={t("finadv.print.waiting.sub", { count: stats.unprintedCount })}
                        icon={Printer}
                        accent="amber"
                    />
                    <QuickActionLink
                        href="/printing"
                        title={t("finadv.print.quick.ship")}
                        sub={t("finadv.print.quick.ship.sub", { count: stats.printedNotShippedCount })}
                        icon={Truck}
                        accent="slate"
                    />
                    <QuickActionLink
                        href="/finances/advanced?tab=cash"
                        title={t("finadv.print.quick.cash")}
                        sub={t("finadv.print.road.sub", { count: stats.inTransitCount })}
                        icon={Clock}
                        accent="slate"
                    />
                </div>
            </SectionCard>

            {stats.ageHours > 24 && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 flex items-start gap-3"
                >
                    <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <div className="text-[13px]">
                        <span className="font-semibold text-rose-700 dark:text-rose-300">
                            <bdi>{stats.ageHours < 48 ? t("finadv.print.old", { n: stats.ageHours }) : t("finadv.print.oldDays", { count: Math.floor(stats.ageHours / 24) })}</bdi>
                        </span>{" "}
                        <span className="text-muted">
                            <bdi>{t("finadv.print.old.sub")}</bdi>
                        </span>
                    </div>
                </motion.div>
            )}
        </div>
    );
}

/** Labels printed on each of the last days, oldest first: a bar, its count and the day's name. */
function PrintedWeek({ days }: { days: Array<{ day: string; count: number }> }) {
    const { language } = useLanguage();
    const most = Math.max(1, ...days.map((d) => d.count));
    const dayName = (day: string) =>
        new Date(`${day}T00:00:00Z`).toLocaleDateString(language === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { weekday: "short", timeZone: "UTC" });
    return (
        <div className="grid grid-cols-7 gap-2 text-center">
            {days.map((d) => (
                <div key={d.day} className="flex min-w-0 flex-col items-center">
                    <div className="flex h-20 w-full items-end justify-center">
                        <div
                            className={cn("w-full max-w-9 rounded-md", d.count > 0 ? "bg-slate-500/50" : "bg-slate-500/15")}
                            style={{ height: `${Math.max(5, (d.count / most) * 100)}%` }}
                        />
                    </div>
                    <span className="mt-1.5 text-[13px] font-semibold tabular-nums text-foreground">{d.count}</span>
                    <span className="text-[10.5px] text-muted">{dayName(d.day)}</span>
                </div>
            ))}
        </div>
    );
}

function QuickActionLink({
    href,
    title,
    sub,
    icon: Icon,
    accent,
}: {
    href: string;
    title: string;
    sub: string;
    icon: typeof Printer;
    accent: "emerald" | "rose" | "amber" | "slate";
}) {
    return (
        <Link
            href={href}
            className="group flex items-center gap-3 rounded-xl border border-[var(--card-border)] bg-[var(--background)] p-3.5 hover:border-[var(--ink)] transition-colors"
        >
            <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center shrink-0", accentBg(accent))}>
                <Icon className={cn("w-4 h-4", accentText(accent))} />
            </div>
            <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold leading-snug text-foreground">{title}</div>
                <div className="mt-0.5 text-[11px] text-muted"><bdi>{sub}</bdi></div>
            </div>
            <ArrowRight className="w-4 h-4 text-muted group-hover:text-foreground transition-colors shrink-0" />
        </Link>
    );
}

function EmptyRow({
    message,
    icon: Icon,
}: {
    message: string;
    icon: typeof CheckCircle2;
}) {
    return (
        <div className="py-8 flex flex-col items-center justify-center text-center">
            <Icon className="w-7 h-7 text-emerald-500 mb-2" />
            <div className="text-[13px] text-muted">{message}</div>
        </div>
    );
}

function accentBg(a: string): string {
    switch (a) {
        case "emerald":
            return "bg-emerald-500/10";
        case "rose":
            return "bg-rose-500/10";
        case "amber":
            return "bg-amber-500/10";
        default:
            return "bg-slate-500/10";
    }
}
function accentText(a: string): string {
    switch (a) {
        case "emerald":
            return "text-emerald-600 dark:text-emerald-400";
        case "rose":
            return "text-rose-600 dark:text-rose-400";
        case "amber":
            return "text-amber-600 dark:text-amber-400";
        default:
            return "text-slate-600 dark:text-slate-400";
    }
}
