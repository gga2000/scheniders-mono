"use client";

import { FERMI_DISPLAY } from "@/app/fonts/baloo";
import { FilmClip } from "@/components/first-run/film";
import { KineticTitle } from "@/components/first-run/kinetic-title";
import { cn } from "@/lib/utils";

/** A clip of Fermi's own film, once and to its end, with a line that comes up over it. */
export function SceneFilm({ film, live, title, delay, className, at }: {
    /** public/onboarding/<film>.mp4 */
    film: string;
    live: boolean;
    title: string;
    /** Seconds until its first word. */
    delay: number;
    /** The title's place and size. */
    className: string;
    /** The part of the clip a narrow window keeps (object-position). */
    at?: string;
}) {
    return (
        <div className={cn(FERMI_DISPLAY, "absolute inset-0 bg-[#0b0907] text-white")}>
            <FilmClip name={film} active={live} still="end" className={at} />
            <div className="sc-film-shade absolute inset-x-0 top-0" style={{ animationDelay: `${delay - 0.2}s` }} />
            {live && (
                <h2 className={cn("absolute inset-x-0 text-center font-extrabold leading-[1.2]", className)}>
                    <KineticTitle text={title} delay={delay} />
                </h2>
            )}
        </div>
    );
}
