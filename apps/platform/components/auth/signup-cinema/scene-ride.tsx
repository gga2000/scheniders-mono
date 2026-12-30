"use client";

import { useRef } from "react";
import { Art } from "./art";
import { usePlay } from "./use-play";
import { softly, way } from "./way";
import { Words } from "./words";
import "./scene-ride.css";

/** When it pulls away and when it stands again, in ms. */
const RIDE = { from: 900, to: 4700 } as const;
/** How far the wall goes by, in widths of the window: until the words have come round again (scene-ride.css has it too). */
const FAR = 1.75;
/** The palms' shadow, laid end to end: long enough for the widest side there is. */
const PALMS = [0, 1, 2, 3, 4] as const;
/** A real tyre, as a part of the bike's length. */
const TYRE = 731 / 1935;

/** An electric bike shop: the street goes by and the words come round again (look t6_hawa). */
export function SceneRide({ live }: { live: boolean }) {
    const street = useRef<HTMLDivElement>(null);
    const bike = useRef<HTMLDivElement>(null);

    usePlay(live, RIDE.to, (ms) => {
        if (!street.current || !bike.current) return;
        const t = way(ms, RIDE.from, RIDE.to);
        const at = softly(t) * FAR;
        const gone = at * street.current.clientWidth;
        const speed = 4 * t * (1 - t);
        // The road is not perfectly smooth, and the front lifts while it gathers speed.
        const bump = (Math.sin(gone / 23) * 1.1 + Math.sin(gone / 9.7) * 0.5) * speed;
        const lift = t > 0 && t < 1 ? (2 * t - 1) * 0.9 : 0;
        const set = (name: string, value: string) => street.current?.style.setProperty(name, value);
        set("--at", at.toFixed(5));
        set("--turn", `${(gone / ((bike.current.clientWidth * TYRE) / 2)).toFixed(3)}rad`);
        set("--blur", way(speed, 0.25, 0.65).toFixed(2));
        set("--bump", `${bump.toFixed(2)}px`);
        set("--lift", `${lift.toFixed(2)}deg`);
    });

    return (
        <div ref={street} className="sc-ride absolute inset-0">
            <div className="sc-ride-wall absolute inset-x-0 top-0 overflow-hidden">
                <Art file="ride-wall.webp" className="inset-0 h-full w-full" />
                <div className="sc-ride-palms absolute inset-y-0 left-0 flex">
                    {PALMS.map((stretch) => (
                        <Art key={stretch} file="ride-palms.webp" className="static h-full shrink-0" />
                    ))}
                </div>
            </div>
            <Art file="ride-floor.webp" className="sc-ride-floor inset-x-0 bottom-0 w-full" />
            <div className="sc-ride-words absolute inset-0">
                {["sc-ride-now", "sc-ride-again"].map((turn) => (
                    <div key={turn} className={`${turn} absolute inset-0`}>
                        <div className="sc-ride-lean absolute inset-0">
                            <Words file="ride" x="100% - var(--u) * 72" y={216} />
                        </div>
                        <Words file="ride-line" x="100% - var(--u) * 64" y={482} />
                    </div>
                ))}
            </div>
            <div className="sc-ride-bike absolute">
                <Art file="ride-bike-shadow.webp" className="sc-ride-shadow" />
                <div ref={bike} className="sc-ride-body absolute inset-0">
                    {["sc-ride-rear", "sc-ride-front"].map((wheel) => (
                        <span key={wheel} className={`${wheel} sc-ride-wheel absolute block aspect-square`}>
                            <Art file="ride-wheel.webp" className="sc-ride-turning inset-0 h-full w-full" />
                            <Art file="ride-wheel-fast.webp" className="sc-ride-blur inset-0 h-full w-full" />
                        </span>
                    ))}
                    <Art file="ride-bike.webp" className="inset-0 h-full w-full" />
                </div>
            </div>
        </div>
    );
}
