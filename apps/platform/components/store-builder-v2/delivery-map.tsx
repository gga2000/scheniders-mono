"use client";

// =====================================================================
// DeliveryMap — Iraq, coloured by what the delivery screen is setting
// =====================================================================
// A picture beside the choices, and a quicker way to press a governorate.
// Everything it does has a button next to it, so it is hidden from screen
// readers rather than read twice.
// =====================================================================

import { resolveGovernorate, governorateLabel, type GovernorateCode } from "@scheniders/shared/governorates";
import { IRAQ_GOVERNORATE_PATHS, IRAQ_MAP_HEIGHT, IRAQ_MAP_WIDTH } from "@scheniders/shared/iraq-map-paths";
import type { LocaleCode } from "@scheniders/shared";

/** The colour of a delivery time: the longer it takes, the deeper it gets. */
export function timeColour(hours: number): { fill: string; ink: string } {
    if (hours <= 12) return { fill: "#f3e3c3", ink: "#1d1715" };
    if (hours <= 24) return { fill: "#ffd29a", ink: "#1d1715" };
    if (hours <= 48) return { fill: "#f7a072", ink: "#1d1715" };
    if (hours <= 72) return { fill: "#ea6a55", ink: "#1d1715" };
    if (hours <= 96) return { fill: "#d91f36", ink: "#ffffff" };
    if (hours <= 120) return { fill: "#a3223a", ink: "#ffffff" };
    return { fill: "#6a2a35", ink: "#ffffff" };
}

const PLACES = IRAQ_GOVERNORATE_PATHS.flatMap((path) => {
    const code = resolveGovernorate(path.code)?.code;
    return code ? [{ code, path }] : [];
});

export interface DeliveryMapProps {
    locale: LocaleCode;
    /** The governorate's colour, or null to leave it plain. */
    colourOf: (code: GovernorateCode) => string | null;
    onPick: (code: GovernorateCode) => void;
    /** Written just above the place. The middle of Iraq is small: name one or two. */
    named?: readonly string[];
}

export function DeliveryMap({ locale, colourOf, onPick, named = [] }: DeliveryMapProps): React.ReactElement {
    return (
        <svg aria-hidden="true" data-testid="delivery-map" viewBox={`-6 -6 ${IRAQ_MAP_WIDTH + 12} ${IRAQ_MAP_HEIGHT + 12}`} className="block h-auto w-full select-none">
            {PLACES.map(({ code, path }) => (
                <path
                    key={code}
                    data-code={code}
                    d={path.d}
                    onClick={() => onPick(code)}
                    style={{ fill: colourOf(code) ?? undefined }}
                    className="cursor-pointer fill-foreground/10 stroke-(--card-bg) stroke-[3] hover:opacity-75"
                >
                    <title>{governorateLabel(code, locale)}</title>
                </path>
            ))}
            {PLACES.filter(({ code }) => named.includes(code)).map(({ code, path }) => (
                <text
                    key={code}
                    x={path.labelX}
                    y={path.labelY - 36}
                    textAnchor="middle"
                    dominantBaseline="central"
                    className="pointer-events-none fill-foreground stroke-(--card-bg) stroke-[8] text-[32px] font-bold [paint-order:stroke]"
                >
                    {governorateLabel(code, locale)}
                </text>
            ))}
        </svg>
    );
}
