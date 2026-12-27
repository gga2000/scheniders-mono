"use client";

import { useEffect, useRef } from "react";
import { barDigits } from "@/app/fonts/signup-words";
import { useReducedMotion } from "@/components/first-run/film";
import { cn } from "@/lib/utils";
import { Art } from "./art";
import { useBeats } from "./use-beats";
import { Words } from "./words";
import "./scene-bar.css";

/** The bar alone, then with each pair of plates, in kilos. */
const KILOS = [20, 60, 80, 90] as const;
/** When each pair goes on, in ms. */
const PLATES_MS = [1150, 1900, 2650] as const;
const CLIMB_MS = 380;

/** A gym shop: how much can you lift? The bar loads itself (look t5_iron). */
export function SceneBar({ live }: { live: boolean }) {
    const loaded = useBeats(live, PLATES_MS);
    const still = useReducedMotion();
    const number = useRef<HTMLSpanElement>(null);
    const kilos = KILOS[loaded] ?? KILOS[0];

    // The number climbs while the plate slides, and lands with it.
    useEffect(() => {
        const figure = number.current;
        const from = Number(figure?.textContent);
        if (!figure || from === kilos) return;
        if (still) {
            figure.textContent = String(kilos);
            return;
        }
        let start: number | null = null;
        let frame = requestAnimationFrame(function climb(now) {
            start ??= now;
            const t = Math.min((now - start) / CLIMB_MS, 1);
            figure.textContent = String(t === 1 ? kilos : Math.round((from + (kilos - from) * t) / 5) * 5);
            if (t < 1) frame = requestAnimationFrame(climb);
        });
        return () => cancelAnimationFrame(frame);
    }, [kilos, still]);

    return (
        <div className="sc-bar absolute inset-0">
            <div className="sc-tall sc-bar-iron" data-loaded={loaded}>
                <Art file="bar-photo.webp" className="inset-0 h-full w-full" />
                <p aria-hidden="true" className="sc-bar-kilos absolute">
                    <span ref={number} className={barDigits.className}>
                        {KILOS[0]}
                    </span>
                </p>
                <Art file="bar-shadow.webp" className="sc-bar-shadow" />
                {PLATES_MS.map((ms, i) => (
                    <Art key={ms} file={`bar-plate-${i + 1}.webp`} className={cn("sc-bar-plate", `sc-bar-plate-${i + 1}`, i < loaded && "sc-bar-on")} />
                ))}
                {loaded > 0 && <span key={loaded} className="sc-bar-chalk" />}
            </div>
            <Words file="bar" x="100% - var(--u) * 48" y={108} />
            <Words file="bar-kilo" x="50% - var(--u) * 176" y={186} />
        </div>
    );
}
