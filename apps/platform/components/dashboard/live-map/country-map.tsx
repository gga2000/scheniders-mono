"use client";

import { useState, type ReactNode, type Ref } from "react";
import { IRAQ_GOVERNORATE_PATHS } from "@scheniders/shared/iraq-map-paths";
import { useTextDir } from "@/hooks/use-language";
import { formatCount } from "@/lib/utils";
import { BADGE_CODE, badgeRadius, COUNTRY_VIEW, heatScale, NIGHT, NIGHT_LAND, PLACES, type LandLook } from "./country";
import { COOL_MS, GovernorateLight } from "./governorate-light";

const LAYER = "pointer-events-none absolute inset-0 h-full w-full";
const SHAPE = COUNTRY_VIEW.width / COUNTRY_VIEW.height;

export interface CountryLight {
    key: string;
    code: string;
    /** Its orders are in: the gold cools into the governorate's own colour. */
    out: boolean;
}

/**
 * Iraq by night: every governorate in the red of its orders, its number on it,
 * and gold where one just came from. The lights lie between the land and the
 * numbers, each in a drawing of its own, so only they are painted again.
 * As large as fits in the box around it, which has to be a size container.
 */
export function CountryMap({ ref, counts, label, lights, onLightGone, pointed = null, about, look = NIGHT_LAND, nameOf }: {
    ref?: Ref<HTMLDivElement>;
    counts: ReadonlyMap<string, number>;
    /** What it shows, for screen readers. */
    label: string;
    lights: readonly CountryLight[];
    onLightGone: (key: string) => void;
    /** A governorate shown in gold because something about it is pointed at elsewhere. */
    pointed?: string | null;
    /** What to say over the governorate under the cursor. */
    about: (code: string) => ReactNode;
    look?: LandLook;
    /** Read from across a room: no numbers on the land, only the name of the governorate that is lit. */
    nameOf?: (code: string) => string | null;
}) {
    const dir = useTextDir();
    const [under, setUnder] = useState<string | null>(null);
    const underPlace = under ? PLACES.get(under) : undefined;
    const badge = PLACES.get(BADGE_CODE);
    const badgeSize = badgeRadius(formatCount(counts.get(BADGE_CODE) ?? 0));

    const heatOf = heatScale(counts.values(), look);
    const land = (code: string) => ({ style: { fill: code === pointed ? NIGHT.gold : heatOf(counts.get(code) ?? 0) }, onPointerEnter: () => setUnder(code) });
    const cooling = new Set(lights.filter((light) => light.out).map((light) => light.code));
    const golden = new Set([...lights.filter((light) => !light.out).map((light) => light.code), pointed]);
    const shine = (over: "land" | "badge") =>
        lights
            .filter((light) => (light.code === BADGE_CODE) === (over === "badge"))
            .map((light) => <GovernorateLight key={light.key} code={light.code} badge={over === "badge" ? badgeSize : undefined} out={light.out} onGone={() => onLightGone(light.key)} />);

    return (
        <div ref={ref} dir="ltr" className="relative" style={{ width: `min(100cqw, ${SHAPE * 100}cqh)`, aspectRatio: SHAPE }} onPointerLeave={() => setUnder(null)}>
            <svg viewBox={COUNTRY_VIEW.box} role="img" aria-label={label} className="absolute inset-0 h-full w-full" stroke={look.border} strokeWidth={2} strokeLinejoin="round">
                {IRAQ_GOVERNORATE_PATHS.map((place) => (
                    <path key={place.code} d={place.d} {...land(place.code)} />
                ))}
                {underPlace && under !== BADGE_CODE && <path d={underPlace.d} fill="none" stroke="#fff" className="pointer-events-none" />}
            </svg>
            {shine("land")}
            {/* Baghdad's badge lies on its neighbours, lit or not. */}
            {badge && (
                <svg viewBox={COUNTRY_VIEW.box} aria-hidden="true" className={LAYER}>
                    <circle cx={badge.labelX} cy={badge.labelY} r={badgeSize} strokeWidth={2} stroke={under === BADGE_CODE ? "#fff" : look.border} className="pointer-events-auto" {...land(BADGE_CODE)} />
                </svg>
            )}
            {shine("badge")}
            <svg viewBox={COUNTRY_VIEW.box} aria-hidden="true" className={LAYER}>
                {IRAQ_GOVERNORATE_PATHS.map(({ code, labelX, labelY }) => {
                    const count = counts.get(code) ?? 0;
                    if (nameOf) {
                        return golden.has(code) || cooling.has(code) ? (
                            <text key={code} x={labelX} y={labelY} dy="0.34em" textAnchor="middle" fontSize={21} fontWeight={700} strokeWidth={6} strokeLinejoin="round" className="country-name font-(family-name:--font-fermi-display)" data-out={cooling.has(code) || undefined} style={{ fill: NIGHT.ground, stroke: NIGHT.gold, paintOrder: "stroke" }}>
                                {nameOf(code)}
                            </text>
                        ) : null;
                    }
                    return count > 0 ? (
                        <text
                            key={code}
                            x={labelX}
                            y={labelY}
                            dy="0.34em"
                            textAnchor="middle"
                            fontSize={16}
                            fontWeight={700}
                            className="font-(family-name:--font-fermi-digits) tabular-nums"
                            style={{ fill: golden.has(code) ? NIGHT.ground : "#fff", transitionDuration: cooling.has(code) ? `${COOL_MS}ms` : undefined }}
                        >
                            {formatCount(count)}
                        </text>
                    ) : null;
                })}
            </svg>

            {under && underPlace && (
                <div
                    dir={dir}
                    className="pointer-events-none absolute z-10 whitespace-nowrap rounded-xl bg-[#fffdf8] px-3 py-1.5 text-xs text-[#1d1715]"
                    style={{ left: `${(underPlace.labelX / COUNTRY_VIEW.width) * 100}%`, top: `${(underPlace.labelY / COUNTRY_VIEW.height) * 100}%`, transform: "translate(-50%, calc(-100% - 16px))" }}
                >
                    {about(under)}
                </div>
            )}
        </div>
    );
}
