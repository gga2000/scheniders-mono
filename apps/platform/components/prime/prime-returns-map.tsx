"use client";

import { useState } from "react";
import { IRAQ_GOVERNORATE_PATHS, IRAQ_MAP_HEIGHT, IRAQ_MAP_WIDTH } from "@scheniders/shared/iraq-map-paths";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { getGovernorateByCode } from "@/lib/address-validator";
import { primeReturnTone, type PrimeReturnTone } from "@/lib/prime/return-tone";
import type { PrimeReturnsArea } from "@/lib/prime/returns";
import { cn } from "@/lib/utils";

/** Fewer finished parcels than this say nothing about a governorate, so it gets no colour. */
export const PRIME_AREA_MIN_PARCELS = 5;

type MapTone = PrimeReturnTone | "little";
const FILL: Readonly<Record<MapTone, string>> = {
    good: "fill-[#2F7D56]",
    ok: "fill-[#A5D0B6] dark:fill-[#6FAE8B]",
    warn: "fill-[#F2BE73]",
    bad: "fill-[#D65F4F]",
    little: "fill-[#ECE8E0] dark:fill-white/10",
};
/** The label's ink, with a rim in the governorate's own colour so it stays readable where it is wider than a small governorate (Baghdad, Babil). */
const LABEL: Readonly<Record<MapTone, string>> = {
    good: "fill-white stroke-[#2F7D56]",
    ok: "fill-[#173B29] stroke-[#A5D0B6] dark:stroke-[#6FAE8B]",
    warn: "fill-[#4A2C00] stroke-[#F2BE73]",
    bad: "fill-white stroke-[#D65F4F]",
    little: "fill-[#6B675F] stroke-[#ECE8E0] dark:fill-white/70 dark:stroke-[#333]",
};
const LEGEND: readonly { tone: MapTone; dot: string }[] = [
    { tone: "good", dot: "bg-[#2F7D56]" },
    { tone: "ok", dot: "bg-[#A5D0B6] dark:bg-[#6FAE8B]" },
    { tone: "warn", dot: "bg-[#F2BE73]" },
    { tone: "bad", dot: "bg-[#D65F4F]" },
    { tone: "little", dot: "bg-[#ECE8E0] dark:bg-white/20" },
];

const PAD = 6;

/** Iraq on the app's own map, each governorate coloured and labelled by the share of parcels that arrives there; a tap picks it. */
export function PrimeReturnsMap({ areas, selected, onSelect }: { areas: readonly PrimeReturnsArea[]; selected: string | null; onSelect: (code: string | null) => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const [hovered, setHovered] = useState<string | null>(null);
    const byCode = new Map(areas.flatMap((a) => (a.governorate ? [[a.governorate, a] as const] : [])));
    // The picked and the hovered ones are drawn last, so no neighbour covers their border.
    const paths = [...IRAQ_GOVERNORATE_PATHS].sort((a, b) => Number(a.code === selected) - Number(b.code === selected) || Number(a.code === hovered) - Number(b.code === hovered));

    const facts = (code: string) => {
        const area = byCode.get(code);
        const tone: MapTone = area && area.parcels >= PRIME_AREA_MIN_PARCELS ? primeReturnTone(area.rate) : "little";
        const place = getGovernorateByCode(code);
        return { area, tone, name: place ? (language === "ar" ? place.nameAr : place.nameEn) : code, arrives: area ? `${Math.round(100 - area.rate)}%` : null };
    };

    return (
        <>
            <svg viewBox={`${-PAD} ${-PAD} ${IRAQ_MAP_WIDTH + PAD * 2} ${IRAQ_MAP_HEIGHT + PAD * 2}`} className="mx-auto min-h-0 w-full max-w-[560px] flex-1" role="group" aria-label={t("prime.desk.map")}>
                {paths.map((path) => {
                    const { area, tone, name, arrives } = facts(path.code);
                    return (
                        <g
                            key={path.code}
                            data-map-area={path.code}
                            data-tone={tone}
                            role={area ? "button" : undefined}
                            aria-pressed={area ? selected === path.code : undefined}
                            aria-label={area ? `${name} ${arrives}` : undefined}
                            onClick={area ? () => onSelect(selected === path.code ? null : path.code) : undefined}
                            onMouseEnter={() => setHovered(path.code)}
                            onMouseLeave={() => setHovered(null)}
                            className={cn(area && "cursor-pointer")}
                        >
                            <path
                                d={path.d}
                                className={cn(
                                    "transition-[fill,opacity] duration-200 motion-reduce:transition-none",
                                    FILL[tone],
                                    selected === path.code ? "stroke-[var(--ink)] dark:stroke-white" : "stroke-white dark:stroke-[#1E1E1E]",
                                    selected !== null && selected !== path.code && "opacity-55",
                                )}
                                strokeWidth={selected === path.code ? 3 : hovered === path.code && area ? 2.5 : 1.25}
                            />
                        </g>
                    );
                })}
                {/* The labels go over every shape, so no neighbour cuts one. */}
                <g className="pointer-events-none select-none [paint-order:stroke]" strokeWidth={4} strokeLinejoin="round" textAnchor="middle" dominantBaseline="central" aria-hidden="true">
                    {IRAQ_GOVERNORATE_PATHS.map((path) => {
                        const { tone, name, arrives } = facts(path.code);
                        return (
                            <g key={path.code} className={LABEL[tone]}>
                                {arrives && (
                                    <text x={path.labelX} y={path.labelY - 5} className="text-[15px] font-bold tabular-nums">
                                        {arrives}
                                    </text>
                                )}
                                <text x={path.labelX} y={arrives ? path.labelY + 9 : path.labelY} className="text-[10px] font-medium">
                                    {name}
                                </text>
                            </g>
                        );
                    })}
                </g>
            </svg>
            <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-muted">
                {LEGEND.map(({ tone, dot }) => (
                    <li key={tone} dir={dir} className="inline-flex items-center gap-1.5">
                        <i aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-full", dot)} />
                        {t(`prime.desk.legend.${tone}`)}
                    </li>
                ))}
            </ul>
        </>
    );
}
