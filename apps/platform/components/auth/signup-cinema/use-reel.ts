import { useEffect, useRef, useState, type RefObject } from "react";
import type { SignupStep } from "@/lib/signup-draft";
import { arrived } from "./arrived";
import { HOLD_MS, REELS, sceneAfter, type SceneId } from "./reel";

/** The old scene lifts off like a shutter over the new one (signup-cinema.css: .sc-off, .sc-on). */
const LIFT_MS = 950;

export interface Layer {
    /** Counts up, so a scene that comes back is a new one. */
    n: number;
    id: SceneId;
}

interface Reel {
    /** Lifting off, on the screen, and ready behind it. */
    off: Layer | null;
    on: Layer;
    next: Layer | null;
    /** False until the first scene has its pictures. */
    started: boolean;
    onRef: RefObject<HTMLDivElement | null>;
    nextRef: RefObject<HTMLDivElement | null>;
}

/**
 * Which scenes are up. A question's scenes play one after the other and the
 * last stays; a new question brings its own first one as soon as that has its
 * pictures. With less motion (`still`) only a new question changes the scene.
 */
export function useReel(step: SignupStep, still: boolean): Reel {
    const [{ on, off }, setLayers] = useState<{ on: Layer; off: Layer | null }>({ on: { n: 0, id: REELS[step][0] }, off: null });
    const [started, setStarted] = useState(false);
    const onRef = useRef<HTMLDivElement>(null);
    const nextRef = useRef<HTMLDivElement>(null);

    const { n, id } = on;
    const lifting = off !== null;
    // It waits for the lift to end: putting a scene in the page takes time the lift needs.
    const nextId = started && !lifting ? sceneAfter(id, step) : null;

    useEffect(() => {
        let gone = false;
        if (onRef.current) void arrived(onRef.current).then(() => gone || setStarted(true));
        return () => {
            gone = true;
        };
    }, []);

    useEffect(() => {
        if (!lifting) return;
        const timer = window.setTimeout(() => setLayers((layers) => ({ ...layers, off: null })), LIFT_MS);
        return () => window.clearTimeout(timer);
    }, [lifting]);

    useEffect(() => {
        const reel = REELS[step];
        const answered = !reel.includes(id);
        if (nextId === null || !nextRef.current || !reel.includes(nextId) || (still && !answered)) return;
        let gone = false;
        let timer = 0;
        const held = new Promise<void>((resolve) => {
            timer = window.setTimeout(resolve, answered ? 0 : HOLD_MS[id]);
        });
        void Promise.all([arrived(nextRef.current), held]).then(() => {
            if (!gone) setLayers({ on: { n: n + 1, id: nextId }, off: { n, id } });
        });
        return () => {
            gone = true;
            window.clearTimeout(timer);
        };
    }, [step, still, n, id, nextId]);

    return { off, on, next: nextId === null ? null : { n: n + 1, id: nextId }, started, onRef, nextRef };
}
