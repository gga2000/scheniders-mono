"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** How long a clip that is done stays while the next one fades in over it (guide-intro.tsx: 1 s). */
const FADE_MS = 1100;

/**
 * Fermi's own film (the usefermi.com landing page's scenes, cut into short
 * clips under public/onboarding/). A clip plays muted and inline; until it
 * can play, and wherever the browser refuses to play it (power saving,
 * reduced motion), its still frame stands in, so the picture is never black.
 * A clip plays once and stays on its last frame: nothing loops (Ali, 16 Dec).
 * It plays at its own speed and to its end, never slowed or sped up (Ali,
 * 25 Dec).
 *
 * A loaded player holds about 55 MB of decoded 2K frames, playing or not, so
 * a clip has one from the moment it loads ahead until it has ended or faded
 * out: after that it is one picture of its last frame, then nothing. Loading
 * ahead stays the player's own job: a separate download is thrown away when
 * the clip starts before it is complete, which is every clip on a slow link.
 */
export function FilmClip({
    name,
    active,
    still,
    onPlaying,
    className,
}: {
    /** public/onboarding/<name>.mp4, with its first frame at <name>.jpg. */
    name: string;
    /** Loads ahead until it is active, plays from the start, and is gone once it stops being so. */
    active: boolean;
    /** The frame to show when motion is off: "first" (default) or "end" (<name>-end.jpg). */
    still?: "first" | "end";
    /** Called when the clip starts moving, and again after a stall; never for a clip that cannot play. */
    onPlaying?: () => void;
    className?: string;
}) {
    const reduced = useReducedMotion();
    const [phase, setPhase] = useState<"ahead" | "on" | "fading" | "done">(active ? "on" : "ahead");
    const [run, setRun] = useState(0);
    if (active && phase !== "on") {
        setPhase("on");
        // Called back while it fades: a new showing, from the start.
        if (phase === "fading") setRun(run + 1);
    } else if (!active && phase === "on") {
        setPhase("fading");
    }
    useEffect(() => {
        if (phase !== "fading") return;
        const id = window.setTimeout(() => setPhase("done"), FADE_MS);
        return () => window.clearTimeout(id);
    }, [phase]);

    const look = cn("h-full w-full object-cover", className);
    const picture = <Still name={still === "end" ? `${name}-end` : name} className={look} />;
    if (reduced) return picture;
    if (phase === "done") return null;
    return <Player key={`${name} ${run}`} name={name} active={active} onPlaying={onPlaying} className={look} refused={picture} />;
}

function Still({ name, className }: { name: string; className: string }) {
    // eslint-disable-next-line @next/next/no-img-element -- a full-bleed still under CSS motion; next/image adds nothing here
    return <img src={`/onboarding/${name}.jpg`} alt="" aria-hidden="true" className={className} />;
}

/** One showing of a clip: the player, then a picture of its last frame in its place. */
function Player({
    name,
    active,
    onPlaying,
    className,
    refused,
}: {
    name: string;
    active: boolean;
    onPlaying?: () => void;
    className: string;
    refused: ReactNode;
}) {
    const ref = useRef<HTMLVideoElement>(null);
    const [blocked, setBlocked] = useState(false);
    const [last, setLast] = useState<ImageBitmap | null>(null);
    const playing = !blocked && !last;

    // The address is set here and not in the markup because taking it away is
    // the only way to make a browser free a player at once; one that only
    // leaves the page keeps its frames until the next garbage collection.
    useEffect(() => {
        const video = ref.current;
        if (!video || !playing) return;
        video.src = `/onboarding/${name}.mp4`;
        return () => {
            video.removeAttribute("src");
            video.load();
        };
    }, [name, playing]);

    useEffect(() => {
        const video = ref.current;
        if (!video || !playing || !active) return;
        // Refused autoplay leaves the still frame showing, which is the intended
        // fallback. A play cut short by our own pause is not a refusal.
        video.play()?.catch((error: unknown) => {
            if (!(error instanceof DOMException && error.name === "AbortError")) setBlocked(true);
        });
        return () => video.pause();
    }, [active, playing]);

    if (blocked) return refused;
    if (last) return <LastFrame frame={last} className={className} />;
    return (
        <video
            ref={ref}
            poster={`/onboarding/${name}.jpg`}
            muted
            playsInline
            preload="auto"
            onPlaying={onPlaying}
            onEnded={(event) => {
                // A browser that cannot copy the frame keeps the player, which shows the same.
                createImageBitmap(event.currentTarget).then(setLast, () => undefined);
            }}
            aria-hidden="true"
            className={className}
        />
    );
}

function LastFrame({ frame, className }: { frame: ImageBitmap; className: string }) {
    const draw = useCallback(
        (canvas: HTMLCanvasElement | null) => {
            // Handing the frame over empties it, so a second call has nothing to draw.
            if (!canvas || frame.width === 0) return;
            canvas.width = frame.width;
            canvas.height = frame.height;
            canvas.getContext("bitmaprenderer")?.transferFromImageBitmap(frame);
        },
        [frame],
    );
    return <canvas ref={draw} aria-hidden="true" className={className} />;
}

// How many full-screen parts of the guide stand in front of the page right now.
let covers = 0;
const coverListeners = new Set<() => void>();
const onCoverChange = (listener: () => void): (() => void) => {
    coverListeners.add(listener);
    return () => coverListeners.delete(listener);
};
const cover = (by: 1 | -1): void => {
    covers += by;
    coverListeners.forEach((listener) => listener());
};

/** For a part that fills the screen: the page's own film waits behind it, so it is not spent unseen. */
export function useCoversPageFilm(): void {
    useEffect(() => {
        cover(1);
        return () => cover(-1);
    }, []);
}

/** The film on a page itself: its first frame while something fills the screen, then it plays once. */
export function PageFilm({ name }: { name: string }) {
    const covered = useSyncExternalStore(onCoverChange, () => covers > 0, () => false);
    if (covered) return <Still name={name} className="h-full w-full object-cover" />;
    return <FilmClip name={name} active />;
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
