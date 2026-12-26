"use client";

import { useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react";
import { Expand, MapPin, Tv } from "lucide-react";
import { balooArabic, balooDigits, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { BentoCard } from "@/components/dashboard/bento/bento-card";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { GovernorateStats } from "@/lib/analytics/governorate-metrics";
import { placeOf, type MapOrder } from "@/lib/analytics/map-arrivals";
import type { DateRangeKey } from "@/lib/analytics/dashboard-calculations";
import { cn, formatCount, formatShare } from "@/lib/utils";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { HEAT_STEPS, NIGHT, spotOnScreen } from "./country";
import { CountryMap } from "./country-map";
import { OrderPile } from "./order-pile";
import type { ArrivalStage, StagedArrival } from "./use-map-arrivals";

const BY_NIGHT = {
    background: NIGHT.ground,
    borderColor: "transparent",
    color: "#fff",
    "--foreground": "#fff",
    "--foreground-muted": "rgb(255 255 255 / 0.66)",
} as CSSProperties;

/** The more digits, the smaller, so it never reaches the land. */
const numberSize = (n: number): string => (n < 1_000 ? "text-[104px]" : n < 10_000 ? "text-[80px]" : "text-[60px]");

/**
 * Where the orders come from: the country by night in the red of its orders,
 * their number, and the newest two. An order that came since the last look
 * lights its governorate, flies from there to the pile, and counts once it lands.
 */
export function LiveMapCard({ ref, governorates, unknownCount, period, newest, known, arrivals, onStage, onArrivalGone, showsMoney, onOpen }: {
    ref?: Ref<HTMLDivElement>;
    governorates: readonly GovernorateStats[];
    unknownCount: number;
    period: DateRangeKey;
    /** The period's newest orders, newest first. */
    newest: readonly MapOrder[];
    /** Whether they have been read, and so which ones are new here. */
    known: boolean;
    arrivals: readonly StagedArrival[];
    onStage: (key: string, stage: ArrivalStage) => void;
    onArrivalGone: (key: string) => void;
    showsMoney: boolean;
    onOpen: () => void;
}) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const card = useRef<HTMLDivElement>(null);
    const country = useRef<HTMLDivElement>(null);
    const [pointed, setPointed] = useState<string | null>(null);

    const byCode = new Map(governorates.map((stats) => [stats.code, stats]));
    const nameOf = (code: string | null) => {
        const stats = code ? byCode.get(code) : undefined;
        return stats ? (language === "ar" ? stats.nameAr : stats.nameEn) : null;
    };

    // The land takes the colour of its orders under the gold, the number waits until they land.
    const ahead = (stages: ArrivalStage[], code?: string) =>
        arrivals.filter((arrival) => !arrival.counted && stages.includes(arrival.stage) && (code === undefined || arrival.code === code)).reduce((sum, arrival) => sum + arrival.orders.length, 0);
    const counts = new Map(governorates.map((stats) => [stats.code, Math.max(0, stats.total - ahead(["waiting"], stats.code))]));
    const everyOrder = governorates.reduce((sum, stats) => sum + stats.total, 0) + unknownCount;
    const total = everyOrder - ahead(["waiting", "lit", "flying"]);

    const placed = governorates.filter((stats) => stats.total > 0);
    const top = placed.length > 0 ? placed.reduce((best, stats) => (stats.total > best.total ? stats : best)) : null;
    const empty = governorates.length - placed.length;
    const orders = (count: number): ReactNode => <>{formatCount(count)} {t("map.orders", { count })}</>;

    return (
        <div ref={ref} className="h-full">
            <BentoCard label={t("map.title")} style={BY_NIGHT} className={cn(balooArabic.variable, balooDigits.variable, "group p-0!")}>
                <div ref={card} className="absolute inset-0 cursor-pointer [--pile:clamp(190px,100%-470px,280px)]" onClick={onOpen}>
                    <div className="absolute inset-y-2.5 left-2 right-[calc(var(--pile)+2rem)] grid place-items-center [container-type:size]">
                        <CountryMap
                            ref={country}
                            counts={counts}
                            label={t("map.description")}
                            lights={arrivals.flatMap(({ key, code, stage }) => (code && stage !== "waiting" ? [{ key, code, out: stage === "landed" }] : []))}
                            onLightGone={onArrivalGone}
                            pointed={pointed}
                            about={(code) => (
                                <>
                                    <span className="block font-bold">{nameOf(code)}</span>
                                    <bdi>{orders(counts.get(code) ?? 0)}</bdi>
                                </>
                            )}
                        />
                    </div>

                    <div className="absolute left-6 top-6 flex items-center gap-3" onClick={(event) => event.stopPropagation()}>
                    <button type="button" onClick={onOpen} className="inline-flex items-center gap-2 text-[13px] font-medium text-[var(--foreground-muted)] hover:text-white">
                        {/* Over the card the pin turns into what a press does. */}
                        <span aria-hidden="true" className="grid [&>*]:size-4 [&>*]:[grid-area:1/1]">
                            <MapPin className="group-hover:opacity-0" />
                            <Expand className="opacity-0 group-hover:opacity-100" />
                        </span>
                        {t("map.title")}
                    </button>
                    <QuietLink href="/dashboard/wall" aria-label={t("wall.open")} title={t("wall.open")} className="grid size-7 place-items-center rounded-full text-[var(--foreground-muted)] hover:bg-white/10 hover:text-white">
                        <Tv className="size-4" aria-hidden="true" />
                    </QuietLink>
                    </div>

                    {/* Below the desert there is only the sky: room for the small print. */}
                    <div dir={dir} className="absolute bottom-6 left-6 grid justify-items-start gap-1 text-left text-xs text-[var(--foreground-muted)]">
                        {top && <p>{t("map.topGov")}: <bdi className="font-semibold text-white">{nameOf(top.code)} ({formatShare(top.total, everyOrder)})</bdi></p>}
                        {empty > 0 && <p>{t("map.live.empty", { count: empty })}</p>}
                        <p className="mt-1 flex items-center gap-1" aria-hidden="true">
                            {t("map.less")}
                            <span className="mx-0.5 flex overflow-hidden rounded-full">{HEAT_STEPS.map((red) => <span key={red} className="h-1.5 w-3.5" style={{ background: red }} />)}</span>
                            {t("map.more")}
                        </p>
                    </div>

                    <div className="pointer-events-none absolute right-6 top-6 flex flex-col items-end">
                        <h3 dir={dir} className={cn(FERMI_DISPLAY, "text-lg font-semibold leading-tight")}>{t(`map.live.${period}`)}</h3>
                        <p className={cn(numberSize(everyOrder), "my-3 font-(family-name:--font-fermi-digits) font-bold leading-[0.95] tabular-nums")}>
                            {/* The orders still to come are known a moment after the rest: that first number is put there, not rolled down to. */}
                            <RollingNumber key={String(known)} value={total} />
                        </p>
                        <p dir={dir} className="text-[13px] text-[var(--foreground-muted)]">
                            {[
                                placed.length > 0 && (empty === 0 ? t("map.live.everywhere") : t("map.live.places", { count: placed.length })),
                                unknownCount > 0 && t("map.withoutGovernorate", { count: unknownCount }),
                            ]
                                .filter(Boolean)
                                .join(" · ")}
                        </p>
                    </div>

                    <div className="absolute bottom-6 right-6 w-(--pile)" onClick={(event) => event.stopPropagation()}>
                        <OrderPile
                            label={t("map.live.newest")}
                            orders={newest}
                            arrivals={arrivals}
                            nameOf={nameOf}
                            codeOf={placeOf}
                            showsMoney={showsMoney}
                            from={(code) => ({
                                place: code && country.current ? spotOnScreen(code, country.current.getBoundingClientRect()) : null,
                                bounds: (card.current ?? document.body).getBoundingClientRect(),
                            })}
                            onStage={(key, stage) => {
                                onStage(key, stage);
                                // Without a governorate there is no light to wait for.
                                if (stage === "landed" && !arrivals.find((arrival) => arrival.key === key)?.code) onArrivalGone(key);
                            }}
                            onPoint={setPointed}
                        />
                    </div>
                </div>
            </BentoCard>
        </div>
    );
}
