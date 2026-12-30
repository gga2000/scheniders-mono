"use client";

import { useRef, useState } from "react";
import { HOURS, LAST, clockAt, photoAt, sandAt, thereAt } from "@scheniders/sections/looks/t6/kashta/hours";
import { campDigits } from "@/app/fonts/signup-words";
import { cn } from "@/lib/utils";
import { Art } from "./art";
import { usePlay } from "./use-play";
import { way } from "./way";
import { Words } from "./words";
import "./scene-camp.css";

/** When the night starts to run and when the morning is there, in ms. */
const RUN = { from: 350, to: 5000 } as const;

/** A camping shop: one night in the desert, from sunset to the morning's tea (look t6_kashta). */
export function SceneCamp({ live }: { live: boolean }) {
    const camp = useRef<HTMLDivElement>(null);
    const clock = useRef<HTMLParagraphElement>(null);
    const [burning, setBurning] = useState(false);

    usePlay(live, RUN.to, (ms) => {
        const at = way(ms, RUN.from, RUN.to) * LAST;
        // On the whole layer: the foot of the scene stands on this sand too.
        const layer = camp.current?.closest<HTMLElement>(".sc-scene");
        const set = (name: string, value: number | string) => layer?.style.setProperty(name, String(value));
        HOURS.forEach((hour, i) => {
            set(`--${hour}`, photoAt(i, at));
            set(`--${hour}-word`, thereAt(i, i, at));
        });
        set("--turn", `${((at - 2) * -11).toFixed(2)}deg`);
        set("--sand", sandAt(at));
        if (clock.current) clock.current.textContent = clockAt(at);
    });

    return (
        <div ref={camp} className="sc-camp absolute inset-0">
            <div className="sc-camp-view">
                {HOURS.map((hour) => (
                    <div key={hour} className="absolute inset-0" style={{ opacity: `var(--${hour})` }}>
                        <div className="sc-camp-photo">
                            <Art file={`camp-${hour}.webp`} className="inset-0 h-full w-full" />
                            {/* From here and not from the server's page, or a phone would fetch it too. */}
                            {hour === "night" && live && (
                                <video src="/onboarding/signup/camp-fire.mp4" autoPlay muted playsInline disablePictureInPicture tabIndex={-1} onPlaying={() => setBurning(true)} className={cn("sc-camp-fire absolute object-fill", !burning && "opacity-0")} />
                            )}
                        </div>
                        {/* The stars turn over the still ground. */}
                        {hour === "stars" && (
                            <div className="sc-camp-photo sc-camp-sky">
                                <Art file="camp-stars.webp" className="inset-0 h-full w-full" />
                            </div>
                        )}
                    </div>
                ))}
                <div className="sc-camp-dusk absolute inset-x-0 top-0 h-3/5" />
            </div>
            {HOURS.map((hour) => (
                <div key={hour} className="absolute inset-0" style={{ opacity: `var(--${hour}-word)` }}>
                    <Words file={`camp-${hour}`} x="100% - var(--u) * 48" y={158} />
                </div>
            ))}
            <p ref={clock} aria-hidden="true" className={cn(campDigits.className, "sc-camp-clock absolute tabular-nums")}>
                {clockAt(0)}
            </p>
        </div>
    );
}
