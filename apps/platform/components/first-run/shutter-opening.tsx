"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FERMI_DISPLAY } from "@/app/fonts/baloo";
import { cn } from "@/lib/utils";
import { FilmClip, FilmFinish, useReducedMotion } from "./film";
import { KineticTitle } from "./kinetic-title";

/** The shop's shutter rolling up at dawn (public/onboarding/opened.mp4, 5 s): the moment a shop opens. */
export const OPENING_FILM = "opened";
/** The opening lasts the whole clip, at its own speed, and lets its last frame land before what it opens comes in. */
export const OPENING_MS = 5600;
/** A clip that has not started by then is left out, never cut short: nothing waits on a slow link. */
export const OPENING_START_MS = 3000;
/** Seconds into the clip when the line rises: the shutter is up and the street is lit. */
const TITLE_AT_S = 2;

export interface ShutterOpening {
    /** The film stands in front: what it opens waits under it, unseen and out of reach. */
    on: boolean;
    /** The clip has started (and stays started once it is over), so its line may rise. */
    started: boolean;
    onPlaying: () => void;
    /** Ends the opening now. */
    skip: () => void;
}

/**
 * The shutter opening, played once where it is `wanted`, never when less
 * motion is asked. Its time counts from the clip's real start, and a clip
 * that cannot start is left out.
 */
export function useShutterOpening(wanted: boolean): ShutterOpening {
    const reduced = useReducedMotion();
    const [stage, setStage] = useState<"waiting" | "playing" | "over">("waiting");
    const [started, setStarted] = useState(false);
    const on = wanted && !reduced && stage !== "over";
    useEffect(() => {
        if (!on) return;
        const id = window.setTimeout(() => setStage("over"), stage === "playing" ? OPENING_MS : OPENING_START_MS);
        return () => window.clearTimeout(id);
    }, [on, stage]);
    const onPlaying = useCallback(() => {
        setStarted(true);
        setStage((now) => (now === "waiting" ? "playing" : now));
    }, []);
    const skip = useCallback(() => setStage("over"), []);
    return { on, started, onPlaying, skip };
}

/**
 * The film itself, filling its box: the clip at its own speed, holding its
 * last frame, and once it moves the line rising over the lit street, with
 * `kicker` (the shop's name) small above it.
 */
export function ShutterScene({ opening, title, titleClassName, kicker }: { opening: ShutterOpening; title: string; titleClassName: string; kicker?: string }) {
    return (
        <>
            <FilmClip name={OPENING_FILM} active still="end" onPlaying={opening.onPlaying} />
            <FilmFinish />
            <div className="absolute inset-x-0 bottom-0 h-1/2 bg-[linear-gradient(180deg,transparent,rgba(11,9,7,0.72))]" />
            {opening.started && (
                <div className={cn(FERMI_DISPLAY, "absolute inset-x-0 bottom-[11%] px-8 text-center font-extrabold leading-[1.1] text-white [text-shadow:0_6px_40px_rgba(0,0,0,0.55)]")}>
                    {kicker && <KineticTitle text={kicker} delay={TITLE_AT_S} className="mb-[0.5em] text-[clamp(20px,2vw,32px)] text-[#ffd29a]" />}
                    <KineticTitle text={title} delay={kicker ? TITLE_AT_S + 0.3 : TITLE_AT_S} className={titleClassName} />
                </div>
            )}
        </>
    );
}

/**
 * The film over the whole of what it opens, its line rising once the street
 * is lit. It goes last in a `relative` box and fades away when the opening is over.
 */
export function ShutterFilm({
    opening,
    title,
    titleClassName,
    testId,
}: {
    opening: ShutterOpening;
    title: string;
    /** The line's size, to fit the box. */
    titleClassName: string;
    testId: string;
}) {
    return (
        <AnimatePresence>
            {opening.on && (
                <motion.div
                    key="opening"
                    aria-hidden="true"
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.9, ease: "easeOut" }}
                    // Rounded like its box and isolated: a playing video escapes a rounded clip from further up.
                    className="pointer-events-none absolute inset-0 isolate z-10 overflow-hidden rounded-[inherit] bg-[#0b0907]"
                    data-testid={testId}
                >
                    <ShutterScene opening={opening} title={title} titleClassName={titleClassName} />
                </motion.div>
            )}
        </AnimatePresence>
    );
}
