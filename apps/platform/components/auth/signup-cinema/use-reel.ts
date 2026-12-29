import { useEffect, useRef, useState, type RefObject } from "react";
import { arrived } from "./arrived";
import { REEL } from "./reel";

/** The old scene lifts off like a shutter over the new one (signup-cinema.css: .sc-off, .sc-on). */
const LIFT_MS = 950;

interface Reel {
    /** The scene on the screen, by its place in REEL. */
    at: number;
    /** The one before it is still lifting off. */
    lifting: boolean;
    /** The one after it is in the page, out of sight, so its pictures are here when its turn comes. */
    waiting: boolean;
    /** False until the first scene has its pictures. */
    started: boolean;
    onRef: RefObject<HTMLDivElement | null>;
    nextRef: RefObject<HTMLDivElement | null>;
}

/** Which scenes are up. They play one after the other and the last one stays; with less motion (`still`) the first one does. */
export function useReel(still: boolean): Reel {
    const [{ at, lifting }, setPlace] = useState({ at: 0, lifting: false });
    const [started, setStarted] = useState(false);
    const onRef = useRef<HTMLDivElement>(null);
    const nextRef = useRef<HTMLDivElement>(null);
    // It waits for the lift to end: putting a scene in the page takes time the lift needs.
    const waiting = started && !lifting && !still && at + 1 < REEL.length;

    useEffect(() => {
        let gone = false;
        if (onRef.current) void arrived(onRef.current).then(() => gone || setStarted(true));
        return () => {
            gone = true;
        };
    }, []);

    useEffect(() => {
        if (!lifting) return;
        const timer = window.setTimeout(() => setPlace((place) => ({ ...place, lifting: false })), LIFT_MS);
        return () => window.clearTimeout(timer);
    }, [lifting]);

    useEffect(() => {
        if (!waiting || !nextRef.current) return;
        let gone = false;
        let timer = 0;
        const held = new Promise<void>((resolve) => {
            // The lift of the scene before is part of this one's time, and is over by now.
            timer = window.setTimeout(resolve, (REEL[at]?.ms ?? 0) - (at === 0 ? 0 : LIFT_MS));
        });
        void Promise.all([arrived(nextRef.current), held]).then(() => {
            if (!gone) setPlace({ at: at + 1, lifting: true });
        });
        return () => {
            gone = true;
            window.clearTimeout(timer);
        };
    }, [waiting, at]);

    return { at, lifting, waiting, started, onRef, nextRef };
}
