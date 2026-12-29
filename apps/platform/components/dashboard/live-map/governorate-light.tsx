"use client";

import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef } from "react";
import { isStill } from "@/components/orders/flight/card-on-page";
import { EASE_OUT, MOTION } from "@scheniders/ui/motion";
import { COUNTRY_VIEW, NIGHT, PLACES } from "./country";

const curve = `cubic-bezier(${EASE_OUT.join(", ")})`;
/** The gold takes its time to go: what the eye missed at the start it still finds. */
export const COOL_MS = MOTION.roll * 1000;

/** Gold that runs out from the middle of a governorate to its borders, and cools once its order is in. */
export function GovernorateLight({ code, badge, out, onGone }: {
    code: string;
    /** The size of the round badge over it, where it has one. */
    badge?: number;
    out: boolean;
    onGone: () => void;
}) {
    const id = useId();
    const place = PLACES.get(code);
    const drawing = useRef<SVGSVGElement>(null);
    const land = useRef<SVGPathElement>(null);
    const spread = useRef<SVGCircleElement>(null);
    const gone = useEffectEvent(onGone);

    useLayoutEffect(() => {
        if (!place || !land.current || !spread.current || isStill()) return;
        const { x, y, width, height } = land.current.getBBox();
        // As far as its furthest corner.
        const reach = Math.hypot(Math.max(place.labelX - x, x + width - place.labelX), Math.max(place.labelY - y, y + height - place.labelY));
        const running = spread.current.animate([{ r: "0px" }, { r: `${Math.max(reach, badge ?? 0)}px` }], { duration: MOTION.spread * 1000, easing: curve });
        return () => running.cancel();
    }, [place, badge]);

    useEffect(() => {
        if (!out || !drawing.current) return;
        if (isStill()) return gone();
        const cooling = drawing.current.animate([{ opacity: 1 }, { opacity: 0 }], { duration: COOL_MS, easing: "ease-in-out", fill: "forwards" });
        cooling.onfinish = () => gone();
        return () => cooling.cancel();
    }, [out]);

    if (!place) return null;
    return (
        <svg ref={drawing} viewBox={COUNTRY_VIEW.box} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full">
            <clipPath id={id}>
                {/* Without the animation it is simply all there. */}
                <circle ref={spread} cx={place.labelX} cy={place.labelY} r={COUNTRY_VIEW.height} />
            </clipPath>
            <g clipPath={`url(#${id})`} fill={NIGHT.gold} stroke={NIGHT.ground} strokeWidth={2} strokeLinejoin="round">
                <path ref={land} d={place.d} />
                {badge && <circle cx={place.labelX} cy={place.labelY} r={badge} />}
            </g>
        </svg>
    );
}
