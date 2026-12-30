"use client";

import { HILL_TONES } from "@scheniders/ui/hill-chart";
import { hillPaths } from "@scheniders/ui/hill-layout";
import { useElementSize } from "@scheniders/ui/use-element-size";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useLanguage } from "@/hooks/use-language";
import { goodName } from "@/lib/wholesale/goods";
import type { PricedRow } from "@/lib/wholesale/price-sheet";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../amount";
import { GoodPhoto } from "../good-photo";
import { DISPLAY, hillCard } from "../look";

const LOOK = HILL_TONES.red;
const MOST = 7;
const worth = (row: PricedRow) => row.free * row.base;

/** What sleeps in the store room, and what it would bring sold in dozens: each good climbs by what it is worth. */
export function IdleHill({ goods }: { goods: PricedRow[] }) {
    const { t } = useLanguage();
    const pieces = goods.reduce((sum, g) => sum + g.free, 0);
    const money = goods.reduce((sum, g) => sum + worth(g), 0);
    const sold = goods.reduce((sum, g) => sum + (g.sold_60d ?? 0), 0);
    return (
        <section className="relative flex min-h-[392px] flex-col overflow-hidden rounded-[24px]" style={goods.length ? hillCard("red") : { background: LOOK.sky, color: LOOK.ink }}>
            <div className="flex items-start justify-between gap-6 px-7 pt-6 max-md:flex-wrap max-md:px-5 max-md:pt-5">
                <div>
                    <h2 className="text-base font-bold">{t("wholesale.idle.title")}</h2>
                    <p className={cn("text-[clamp(56px,6vw,82px)] font-bold leading-none", DISPLAY)}><RollingNumber value={pieces} format={formatCount} /></p>
                    <p className="mt-2 max-w-[17rem] text-[15px] font-semibold leading-relaxed">{goods.length ? `${t("wholesale.idle.unit", { count: pieces })} ${t("wholesale.idle.of", { count: goods.length })} ${sold ? t("wholesale.idle.sold", { count: sold }) : t("wholesale.idle.soldNone")}` : t("wholesale.idle.none")}</p>
                </div>
                {goods.length > 0 && (
                    <div className="md:text-right">
                        <p className="text-[15px] font-semibold">{t("wholesale.idle.worth")}</p>
                        <p className={cn("text-[30px] font-bold leading-tight", DISPLAY)} style={{ color: LOOK.mark }}><RollingNumber value={money} format={formatCount} /></p>
                    </div>
                )}
            </div>
            {goods.length > 0 && <Climb goods={goods} money={money} />}
        </section>
    );
}

/** The goods as round pictures up the hill, the most money first; the ones that do not fit stand together at the top. */
function Climb({ goods, money }: { goods: PricedRow[]; money: number }) {
    const { t } = useLanguage();
    const [box, { width, height }] = useElementSize<HTMLDivElement>();
    const narrow = width < 520;
    const circle = narrow ? 40 : 56;
    const most = Math.min(MOST, Math.max(2, Math.floor((width - 60) / (circle + 26))));
    const named = goods.length > most ? goods.slice(0, most - 1) : goods;
    const rest = goods.slice(named.length);
    const steps = [...named.map((g) => ({ key: g.key, good: g, worth: worth(g) })), ...(rest.length ? [{ key: "rest", good: null, worth: rest.reduce((sum, g) => sum + worth(g), 0) }] : [])];
    const edge = circle / 2 + (narrow ? 14 : 36);
    // The first one stands on the ground of the hill, the last at its top; between them each climbs by its worth.
    const from = steps[0].worth;
    // On a wide card it stops under the money written at the top right.
    const top = height - (narrow ? 120 : 178);
    const ground = height - 96;
    let sum = 0;
    const spots = steps.map((step, i) => {
        sum += step.worth;
        const share = steps.length > 1 ? (sum - from) / Math.max(1, money - from) : 1;
        return { ...step, x: steps.length > 1 ? edge + (i / (steps.length - 1)) * (width - edge * 2) : width - edge, y: ground - share * Math.max(0, top - circle / 2) };
    });
    // One good alone climbs from the ground, so the hill stays under the words.
    const paths = hillPaths(spots.length > 1 ? spots : [{ x: edge, y: ground }, ...spots], width, height);
    return (
        // It climbs behind the words: they stand top left, the hill is highest on the right.
        <div className="-mt-[150px] min-h-[320px] flex-1 max-md:-mt-4 max-md:min-h-[260px]">
            <div ref={box} className="relative h-full">
                {width > 0 && (
                    <>
                        <svg width={width} height={height} aria-hidden="true" className="absolute inset-0 overflow-visible">
                            <path d={paths.hill} fill={LOOK.hill} />
                            <path d={paths.line} fill="none" stroke={LOOK.line} strokeWidth={narrow ? 3 : 4} />
                        </svg>
                        {spots.map((spot) => (
                            <div key={spot.key} title={spot.good ? goodName(spot.good) : undefined} className="absolute grid -translate-x-1/2 justify-items-center text-white" style={{ left: spot.x, top: spot.y - circle / 2 }}>
                                <span className="grid place-items-center overflow-hidden rounded-full border-[3px] border-white bg-[#1d1715] text-sm font-bold" style={{ width: circle, height: circle }}>
                                    {spot.good ? <GoodPhoto src={spot.good.image} size={circle} className="rounded-full bg-[#ede4d1] text-[#1d1715]" /> : `+${rest.length}`}
                                </span>
                                <span className={cn("mt-1 whitespace-nowrap font-bold", DISPLAY, narrow ? "text-[11px]" : "text-[15px]")}><Amount value={spot.worth} sign /></span>
                            </div>
                        ))}
                        <p className="sr-only">{t("wholesale.idle.worth")} {formatCount(money)}</p>
                    </>
                )}
            </div>
        </div>
    );
}
