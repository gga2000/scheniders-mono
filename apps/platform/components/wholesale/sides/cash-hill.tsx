"use client";

import { useId, useState, type PointerEvent } from "react";
import { HILL_TONES } from "@scheniders/ui/hill-chart";
import { hillPaths } from "@scheniders/ui/hill-layout";
import { useBend } from "@scheniders/ui/use-bend";
import { useElementSize } from "@scheniders/ui/use-element-size";
import { useLanguage } from "@/hooks/use-language";
import { billMoney, leftOf } from "@/lib/wholesale/bill-money";
import { DAYS_AHEAD, type CashDay, type CashLine } from "@/lib/wholesale/cash-line";
import { dayAheadText } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../amount";
import { DISPLAY } from "../look";

const { hill: HILL, line: LINE, mark: GOLD } = HILL_TONES.red;
const SIDE = 16, SKY = 44, GROUND = 68;
const TAG = 250;
/** Named under the hill. */
const NAMED = [0, 7, 14, 21, 28];
/** The room a day's name needs. */
const NAME = 104;
const MOST_NAMES = 4;

/** What stands in his hand on every one of the next 30 days. Where it goes under zero the missing money is gold. */
export function CashHill({ line, label, className }: { line: CashLine; label: string; className?: string }) {
    const { t, language } = useLanguage();
    const id = useId();
    const [box, { width, height }] = useElementSize<HTMLDivElement>();
    const [at, setAt] = useState<number | null>(null);
    const { days } = line;
    const most = Math.max(1, ...days.map((one) => one.cash));
    const least = Math.min(0, ...days.map((one) => one.cash));
    const xOf = (i: number) => SIDE + (i * (width - SIDE * 2)) / DAYS_AHEAD;
    const yOf = (cash: number) => SKY + ((most - cash) / (most - least)) * (height - SKY - GROUND);
    const spots = days.map((one, i) => ({ x: xOf(i), y: yOf(one.cash) }));
    const { spots: now, bending } = useBend(spots, `${width}x${height}`, label);
    const paths = hillPaths(now, width, height);
    const zero = yOf(0);
    const low = days.reduce((best, one, i) => (one.cash < days[best].cash ? i : best), 0);
    const under = days[low].cash < 0;
    const lowWords = under ? t("wholesale.sides.missing", { amount: formatCount(-days[low].cash) }) : t("wholesale.sides.lowest", { amount: formatCount(days[low].cash) });
    const look = (e: PointerEvent<HTMLDivElement>) => {
        const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
        setAt(Math.min(DAYS_AHEAD, Math.max(0, Math.round(((x - SIDE) / (width - SIDE * 2)) * DAYS_AHEAD))));
    };
    const seen = at === null ? null : days[at];
    return (
        <div ref={box} dir="ltr" role="img" aria-label={`${label}: ${lowWords}`} onPointerMove={look} onPointerDown={look} onPointerLeave={() => setAt(null)} className={cn("relative min-h-[300px] touch-pan-y", className)}>
            {width > 0 && (
                <svg width={width} height={height} aria-hidden="true" className={cn("absolute inset-0", DISPLAY)}>
                    <clipPath id={`${id}over`}><rect width={width} height={zero} /></clipPath>
                    <clipPath id={`${id}under`}><rect y={zero} width={width} height={Math.max(0, height - zero)} /></clipPath>
                    <path clipPath={`url(#${id}over)`} d={paths.hill} fill={HILL} />
                    <rect y={zero} width={width} height={Math.max(0, height - zero) + 1} fill={HILL} />
                    {least < 0 && <path clipPath={`url(#${id}under)`} d={`${paths.line}V${zero}H0Z`} fill={GOLD} />}
                    <path d={`M0 ${zero}H${width}`} stroke="#ffffff" strokeOpacity="0.5" strokeWidth="2" />
                    <path d={paths.line} fill="none" stroke={LINE} strokeWidth="5" />
                    {!bending && days.map((one, i) => one.out.length > 0 && i !== low && <circle key={one.day} cx={spots[i].x} cy={spots[i].y} r="7" fill={LINE} stroke={HILL} strokeWidth="3" />)}
                    {!bending && (
                        <>
                            <circle cx={spots[low].x} cy={spots[low].y} r="10" fill={under ? GOLD : LINE} stroke={HILL} strokeWidth="4" />
                            {at === null && <text x={Math.min(width - 118, Math.max(118, spots[low].x))} y={spots[low].y + 36} textAnchor="middle" fontSize="20" fontWeight="700" fill={under ? GOLD : LINE} style={{ unicodeBidi: "plaintext", paintOrder: "stroke", stroke: HILL, strokeWidth: 6, strokeLinejoin: "round" }}>{lowWords}</text>}
                        </>
                    )}
                    {seen && !bending && at !== null && (
                        <>
                            <path d={`M${spots[at].x} ${spots[at].y}V${height - 30}`} stroke={GOLD} strokeWidth="2.5" strokeDasharray="2 7" strokeLinecap="round" />
                            <circle cx={spots[at].x} cy={spots[at].y} r="10" fill={GOLD} stroke={HILL} strokeWidth="4" />
                        </>
                    )}
                    {NAMED.map((i) => <text key={i} x={i === NAMED.at(-1) ? Math.min(xOf(i), width - NAME / 2) : xOf(i)} y={height - 13} textAnchor={i ? "middle" : "start"} fontSize="14" fontWeight="600" fill={LINE} style={{ unicodeBidi: "plaintext" }}>{i ? (width > 620 || i % 14 === 0 ? dayAheadText(t, language, days[0].day, days[i].day) : "") : t("wholesale.ago.today")}</text>)}
                </svg>
            )}
            {seen && at !== null && <Tag day={seen} name={dayAheadText(t, language, days[0].day, seen.day)} left={Math.min(Math.max(8, spots[at].x - TAG / 2), Math.max(8, width - TAG - 8))} top={spots[at].y > height / 2} />}
        </div>
    );
}

/** One day: what is in his hand when it ends, who pays him that day and whom he pays. */
function Tag({ day, name, left, top }: { day: CashDay; name: string; left: number; top: boolean }) {
    const moves = [
        ...day.in.map((one, i) => ({ key: `in${i}`, name: one.shop.name, words: `+ ${formatCount(one.amount)}` })),
        ...day.out.map((one, i) => ({ key: `out${i}`, name: one.bill.supplier, words: `− ${billMoney(leftOf(one.bill), one.bill.currency)}` })),
    ];
    return (
        <div aria-hidden="true" style={{ left, width: TAG }} className={cn("pointer-events-none absolute z-10 rounded-[16px] bg-[#fffdf8] px-4 py-3 text-[#1d1715] shadow-lg", top ? "top-2" : "bottom-10")}>
            <p className="text-sm font-semibold [unicode-bidi:plaintext]">{name}</p>
            <p className={cn("text-[26px] font-bold leading-tight", DISPLAY, day.cash < 0 && "text-[#c9252f]")}><Amount value={day.cash} sign={day.cash < 0} /></p>
            {moves.slice(0, MOST_NAMES).map((move) => <p key={move.key} className="mt-0.5 flex items-baseline justify-between gap-3 text-sm font-semibold"><bdi className="truncate">{move.name}</bdi><span className="shrink-0 tabular-nums">{move.words}</span></p>)}
            {moves.length > MOST_NAMES && <p className="mt-0.5 text-sm font-semibold">+ {moves.length - MOST_NAMES}</p>}
        </div>
    );
}
