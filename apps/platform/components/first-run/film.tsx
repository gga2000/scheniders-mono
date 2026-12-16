"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

/**
 * Fermi's own film (the usefermi.com landing page's scenes, cut into short
 * clips under public/onboarding/). A clip plays muted and inline; until it
 * can play, and wherever the browser refuses to play it (power saving,
 * reduced motion), its still frame stands in, so the picture is never black.
 */
export function FilmClip({
    name,
    active,
    loop = false,
    still,
    className,
    onEnded,
}: {
    /** public/onboarding/<name>.mp4, with its first frame at <name>.jpg. */
    name: string;
    /** Plays from the start when it becomes active; pauses when it stops being so. */
    active: boolean;
    loop?: boolean;
    /** The frame to show when motion is off: "first" (default) or "end" (<name>-end.jpg). */
    still?: "first" | "end";
    className?: string;
    onEnded?: () => void;
}) {
    const ref = useRef<HTMLVideoElement>(null);
    const [blocked, setBlocked] = useState(false);
    const reduced = useReducedMotion();
    const poster = `/onboarding/${name}${still === "end" ? "-end" : ""}.jpg`;

    useEffect(() => {
        const video = ref.current;
        if (!video || reduced) return;
        if (!active) {
            video.pause();
            return;
        }
        video.currentTime = 0;
        const playing = video.play();
        // A refused autoplay leaves the still frame showing, which is the intended fallback.
        if (playing) playing.catch(() => setBlocked(true));
    }, [active, reduced]);

    if (reduced || blocked) {
        // eslint-disable-next-line @next/next/no-img-element -- a full-bleed still under CSS motion; next/image adds nothing here
        return <img src={poster} alt="" aria-hidden="true" className={cn("h-full w-full object-cover", className)} />;
    }
    return (
        <video
            ref={ref}
            src={`/onboarding/${name}.mp4`}
            poster={`/onboarding/${name}.jpg`}
            muted
            playsInline
            loop={loop}
            preload={active ? "auto" : "metadata"}
            onEnded={onEnded}
            aria-hidden="true"
            className={cn("h-full w-full object-cover", className)}
        />
    );
}

const LESS_MOTION = "(prefers-reduced-motion: reduce)";

function onMotionChange(change: () => void): () => void {
    const query = window.matchMedia?.(LESS_MOTION);
    if (!query) return () => undefined;
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
}

/** True when the reader asked for less motion. A server render assumes motion. */
export function useReducedMotion(): boolean {
    return useSyncExternalStore(
        onMotionChange,
        () => window.matchMedia?.(LESS_MOTION).matches ?? false,
        () => false,
    );
}

const NOISE =
    "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

/** Film grain and a vignette over a clip, so footage and drawn parts read as one picture. */
export function FilmFinish({ vignette = true }: { vignette?: boolean }) {
    return (
        <>
            {vignette && <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_40%,transparent_45%,rgba(8,6,4,0.72)_100%)]" />}
            <div className="fr-grain pointer-events-none absolute -inset-[50%] opacity-[0.07] mix-blend-overlay" style={{ backgroundImage: NOISE }} />
        </>
    );
}
