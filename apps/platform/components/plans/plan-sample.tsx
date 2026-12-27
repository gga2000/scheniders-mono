"use client";

import type { ReactNode } from "react";
import { IRAQ_GOVERNORATES } from "@scheniders/shared";
import { radarPath, smoothPath } from "@/components/dashboard/bento/chart-geometry";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** What a locked card's sample draws: the shape of the tool behind it. */
export type PlanSampleKind = "hours" | "forecast" | "places" | "year" | "spending" | "profit" | "customer" | "funnel";

const GREEN = "var(--bento-radar)";
const VIOLET = "#8b5cf6";
const AMBER = "#f59e0b";
const ROSE = "#f43f5e";
const SKY = "#0ea5e9";
const GRID = "var(--card-border)";
const WORDS = "var(--foreground-muted)";

type Pt = [number, number];
const across = (values: number[]): Pt[] => values.map((v, i) => [4 + (i / (values.length - 1)) * 312, 132 - v * 118]);

const thin = { vectorEffect: "non-scaling-stroke", strokeLinecap: "round" } as const;
/** The drawing stretches to its card; lines and dots keep their own thickness. */
const Wide = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 320 140" preserveAspectRatio="none" className="h-full w-full">{children}</svg>;
const Floor = () => <line x1={4} x2={316} y1={134} y2={134} stroke={GRID} strokeWidth={1.5} {...thin} />;
const Dot = ({ at: [x, y], color }: { at: Pt; color: string }) => <path d={`M${x},${y}h0.01`} stroke={color} strokeWidth={12} {...thin} />;

/** A soft hill on a floor line: the hours of a day, or a profit building up. */
function Hill({ values, color }: { values: number[]; color: string }) {
    const line = smoothPath(across(values));
    return (
        <Wide>
            <path d={`${line} L316,134 L4,134 Z`} fill={color} fillOpacity={0.12} />
            <path d={line} fill="none" stroke={color} strokeWidth={3} {...thin} />
            <Floor />
        </Wide>
    );
}

function Forecast() {
    const points = across([0.05, 0.16, 0.24, 0.38, 0.47, 0.6, 0.76, 0.92]);
    return (
        <Wide>
            <path d={smoothPath(points.slice(0, 5))} fill="none" stroke={VIOLET} strokeWidth={3} {...thin} />
            <path d={smoothPath(points.slice(4))} fill="none" stroke={VIOLET} strokeWidth={3} strokeDasharray="1 8" {...thin} />
            <Dot at={points[4]!} color={VIOLET} />
            <Floor />
        </Wide>
    );
}

/** A customer's trust over time, with the orders that made it. */
function Customer() {
    const points = across([0.3, 0.42, 0.38, 0.6, 0.72, 0.66, 0.9]);
    return (
        <Wide>
            <path d={smoothPath(points)} fill="none" stroke={GREEN} strokeWidth={3} {...thin} />
            {points.map((at, i) => <Dot key={at[0]} at={at} color={i === 2 || i === 5 ? ROSE : GREEN} />)}
            <Floor />
        </Wide>
    );
}

function Year({ language }: { language: string }) {
    const month = new Intl.DateTimeFormat(language === "ar" ? "ar-IQ-u-nu-latn" : "en-US", { month: "short", timeZone: "UTC" });
    return (
        <svg viewBox="0 0 300 250" className="h-full w-full">
            {[0.33, 0.66, 1].map((k) => <circle key={k} cx={150} cy={125} r={92 * k} fill="none" stroke={GRID} />)}
            {Array.from({ length: 12 }, (_, i) => {
                const angle = (i / 12) * Math.PI * 2 - Math.PI / 2;
                const cos = Math.cos(angle), sin = Math.sin(angle);
                return (
                    <g key={i}>
                        <line x1={150 + cos * 18} y1={125 + sin * 18} x2={150 + cos * 92} y2={125 + sin * 92} stroke={GRID} />
                        <text x={150 + cos * 102} y={125 + sin * 106} fontSize={9.5} fill={WORDS} dominantBaseline="central" textAnchor={cos > 0.3 ? "start" : cos < -0.3 ? "end" : "middle"}>
                            {month.format(new Date(Date.UTC(2026, i, 15)))}
                        </text>
                    </g>
                );
            })}
            <path d={radarPath([3, 4, 7, 8, 7, 5, 4, 5, 8, 9, 10, 8], 150, 125, 92)} fill={GREEN} fillOpacity={0.1} stroke={GREEN} strokeWidth={2.5} strokeLinejoin="round" />
        </svg>
    );
}

/** Governorates by orders: which one, how strong, and its place on a 6 by 2 grid. */
const PLACES = [
    ["BG", 55, "col-span-3 row-span-2"], ["BA", 40, "col-span-2"], ["NI", 30, ""], ["NA", 26, ""], ["KE", 20, ""], ["BB", 14, ""],
] as const;

const Places = ({ language }: { language: string }) => (
    <div className="grid h-full grid-cols-6 grid-rows-2 gap-1.5">
        {PLACES.map(([code, strength, room]) => {
            const place = IRAQ_GOVERNORATES.find((g) => g.code === code);
            return (
                <div key={code} className={cn("flex items-center justify-center rounded-xl text-sm font-bold text-foreground", room)} style={{ background: `color-mix(in srgb, ${GREEN} ${strength}%, transparent)` }}>
                    {language === "ar" ? place?.name : place?.name_en}
                </div>
            );
        })}
    </div>
);

const Funnel = () => (
    <div className="flex h-full flex-col items-center gap-1.5">
        {[96, 68, 42, 24].map((width, i) => <div key={width} className="flex-1 rounded-xl" style={{ width: `${width}%`, background: SKY, opacity: 0.55 - i * 0.1 }} />)}
    </div>
);

const Spending = () => (
    <div className="flex h-full flex-col justify-around gap-2">
        {([[86, ROSE], [62, AMBER], [40, VIOLET], [22, SKY]] as const).map(([share, color]) => (
            <div key={color} className="h-3.5 rounded-full bg-stone-200 dark:bg-white/10">
                <div className="h-full rounded-full" style={{ width: `${share}%`, background: color, opacity: 0.7 }} />
            </div>
        ))}
    </div>
);

function draw(kind: PlanSampleKind, language: string): ReactNode {
    switch (kind) {
        case "hours": return <Hill values={[0.12, 0.05, 0.08, 0.35, 0.6, 0.5, 0.72, 1, 0.8, 0.3]} color={AMBER} />;
        case "profit": return <Hill values={[0.04, 0.12, 0.2, 0.34, 0.42, 0.6, 0.74, 0.95]} color={GREEN} />;
        case "forecast": return <Forecast />;
        case "customer": return <Customer />;
        case "places": return <Places language={language} />;
        case "year": return <Year language={language} />;
        case "spending": return <Spending />;
        case "funnel": return <Funnel />;
    }
}

/**
 * The pale picture on a locked card (Ali, 26 Dec: "a locked card shows a
 * sample of what is inside"): made-up shapes with no figures, so nothing on it
 * can be read as the shop's own. The card marks it «مثال».
 */
export function PlanSample({ kind }: { kind: PlanSampleKind }) {
    const { language } = useLanguage();
    return (
        <div
            aria-hidden="true"
            data-testid={`plan-sample-${kind}`}
            className={cn("h-full w-full opacity-50", kind !== "year" && "[mask-image:linear-gradient(to_bottom,black_50%,transparent)]")}
        >
            {draw(kind, language)}
        </div>
    );
}
