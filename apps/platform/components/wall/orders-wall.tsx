"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { Maximize, Minimize, X } from "lucide-react";
import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { balooArabic, balooDigits, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { useAuth } from "@/components/auth/auth-provider";
import { RED_LAND } from "@/components/dashboard/live-map/country";
import { CountryMap } from "@/components/dashboard/live-map/country-map";
import { useMapArrivals } from "@/components/dashboard/live-map/use-map-arrivals";
import { WidgetLoadError } from "@/components/dashboard/widget-query-state";
import { QuietLink } from "@/components/layout/quiet-link";
import { useGeoFacts, useTrendFacts } from "@/hooks/use-dashboard-order-facts";
import { useDashboardRefresh } from "@/hooks/use-dashboard-metrics-query";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useNewestOrders } from "@/hooks/use-newest-orders";
import { revenueCardFigures } from "@/lib/analytics/dashboard-bento";
import { periodOrderWindow } from "@/lib/analytics/dashboard-calculations";
import { calculateGovernorateMetrics } from "@/lib/analytics/governorate-metrics";
import { placeOf } from "@/lib/analytics/map-arrivals";
import { markWallScreen } from "@/lib/screen-mark";
import { cn, formatCount } from "@/lib/utils";
import { NewestOrderCard } from "./newest-order-card";
import { useWallScreen } from "./use-wall-screen";
import "./orders-wall.css";

/** How long a governorate stays gold with its name on it. */
const LIT_MS = 2_600;
const CONTROL = "grid size-11 place-items-center rounded-full bg-[#1d1715]/25 text-white transition-opacity hover:bg-[#1d1715]/45";

const onTabChange = (change: () => void) => {
    document.addEventListener("visibilitychange", change);
    return () => document.removeEventListener("visibilitychange", change);
};
const tabShown = () => !document.hidden;

/**
 * A screen for the shop's wall: the country, today's orders in one number, who
 * ordered last, and the week as a hill. An order that comes in lights its
 * governorate, turns the number and lifts the hill. No money on it: everybody
 * in the shop sees it.
 */
export function OrdersWall() {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const { tenantId } = useAuth();
    const { touched, full, toggleFull } = useWallScreen();
    useDashboardRefresh();

    const today = useGeoFacts("today");
    const week = useTrendFacts(7);
    const newest = useNewestOrders(true);
    const looking = useSyncExternalStore(onTabChange, tabShown, () => true);
    const from = periodOrderWindow("today")?.fromInstant ?? null;
    const figures = useMemo(() => (today.data && week.data ? { today: today.data, week: week.data } : null), [today.data, week.data]);
    const { facts, newest: known, arrivals, moveTo, forget } = useMapArrivals({
        // Its own memory: what Home's map has shown is still new here.
        tenantId: `${tenantId ?? ""}:wall`,
        period: "today",
        from,
        facts: figures,
        newest: newest.data,
        settled: figures !== null && !today.isFetching && !week.isFetching && !newest.isFetching,
        looking,
    });

    // Each stays lit for its own time, however soon the next one comes.
    const litFor = useRef(new Map<string, number>());
    useEffect(() => {
        for (const { key, stage } of arrivals) {
            if (stage !== "lit" || litFor.current.has(key)) continue;
            litFor.current.set(key, window.setTimeout(() => {
                litFor.current.delete(key);
                moveTo(key, "landed");
            }, LIT_MS));
        }
    }, [arrivals, moveTo]);
    useEffect(() => {
        const timers = litFor.current;
        return () => {
            timers.forEach((timer) => window.clearTimeout(timer));
            timers.clear();
        };
    }, []);

    if (!facts) {
        const failed = [today, week].find((query) => query.isError && !query.data);
        return (
            <div ref={markWallScreen} className="grid h-full min-h-screen place-items-center text-white" style={{ background: HILL_TONES.red.sky }} aria-busy={!failed}>
                {failed && <WidgetLoadError onRetry={() => void failed.refetch()} />}
            </div>
        );
    }

    const { governorates } = calculateGovernorateMetrics(facts.today);
    const byCode = new Map(governorates.map((stats) => [stats.code, stats]));
    const nameOf = (code: string | null) => {
        const stats = code ? byCode.get(code) : undefined;
        return stats ? (language === "ar" ? stats.nameAr : stats.nameEn) : null;
    };
    const waiting = arrivals.filter((arrival) => arrival.stage === "waiting" && !arrival.counted);
    const ahead = (code?: string) => waiting.filter((arrival) => code === undefined || arrival.code === code).reduce((sum, arrival) => sum + arrival.orders.length, 0);
    const total = facts.today.length - ahead();
    const counts = new Map(governorates.map((stats) => [stats.code, Math.max(0, stats.total - ahead(stats.code))]));

    // The last one that lit up, else the newest there is today.
    const notYet = new Set(arrivals.filter((arrival) => arrival.stage === "waiting").flatMap((arrival) => arrival.orders.map((order) => order.id)));
    const last = known?.find((order) => !notYet.has(order.id) && (from === null || Date.parse(order.created_at) >= from));

    const days = revenueCardFigures(facts.week, 7, "orders", language === "ar" ? "ar" : "en").series;
    const points = days.map(({ label, value }, i) => ({ label, value: i === days.length - 1 ? total : value }));

    return (
        <div ref={markWallScreen} dir="ltr" className={cn(balooArabic.variable, balooDigits.variable, "relative flex h-full min-h-screen flex-col overflow-hidden text-white", !touched && "cursor-none")} style={{ background: HILL_TONES.red.sky }}>
            <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-[3vw] px-[4vw] pt-[4vh] max-md:grid-cols-1 max-md:grid-rows-[minmax(0,1fr)_auto] max-md:gap-4 max-md:px-5 max-md:pt-16">
                <div className="grid min-h-0 place-items-center [container-type:size]">
                    <CountryMap
                        counts={counts}
                        label={t("map.description")}
                        look={RED_LAND}
                        nameOf={nameOf}
                        lights={arrivals.flatMap(({ key, code, stage }) => (code && stage !== "waiting" ? [{ key, code, out: stage === "landed" }] : []))}
                        onLightGone={forget}
                        about={(code) => (
                            <>
                                <span className="block font-bold">{nameOf(code)}</span>
                                <bdi>{formatCount(counts.get(code) ?? 0)} {t("map.orders", { count: counts.get(code) ?? 0 })}</bdi>
                            </>
                        )}
                    />
                </div>
                <div className="flex min-w-0 flex-col items-end justify-center">
                    <h1 dir={dir} className={cn(FERMI_DISPLAY, "text-[3vw] font-semibold leading-tight max-md:text-xl")}>{t("map.live.today")}</h1>
                    <p className="my-[1.5vh] font-(family-name:--font-fermi-digits) text-[min(17vw,36vh)] font-bold leading-[0.95] tabular-nums [clip-path:inset(-0.04em)] max-md:text-8xl">
                        <RollingNumber key={String(known !== undefined)} value={total} />
                    </p>
                    {last ? (
                        <NewestOrderCard key={last.id} orderId={last.id} customer={last.customer_name?.trim().split(/\s+/)[0] ?? ""} place={nameOf(placeOf(last))} />
                    ) : (
                        <p dir={dir} className="text-[1.8vw] text-white/80 max-md:text-base">{t("wall.empty")}</p>
                    )}
                </div>
            </div>
            <div className="h-[30vh] shrink-0 max-md:h-52">
                <HillChart points={points} label={t("wall.week")} highlight={points.length - 1} />
            </div>

            <div className={cn("absolute right-4 top-4 flex gap-2 transition-opacity", !touched && "opacity-0")}>
                <button type="button" onClick={toggleFull} aria-label={t(full ? "wall.small" : "wall.full")} title={t(full ? "wall.small" : "wall.full")} className={CONTROL}>
                    {full ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
                </button>
                <QuietLink href="/dashboard" aria-label={t("common.close")} title={t("common.close")} className={CONTROL}>
                    <X className="size-5" />
                </QuietLink>
            </div>
        </div>
    );
}
