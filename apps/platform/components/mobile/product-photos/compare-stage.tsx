"use client";

import { Loader2, ZoomIn, ZoomOut } from "lucide-react";
import { useEffectEvent, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { EASE_MOVE, EASE_OUT, MOTION } from "@scheniders/ui/motion";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { CompareSplit } from "./compare-split";
import { LightSweep } from "./light-sweep";

/** How much closer a tap brings the photo: near enough to read a label. */
const CLOSER = 2.5;
/** The eye rests on the merchant's own photo this long before the new one passes over it. */
const LOOK_FIRST_MS = 250;

const bezier = (curve: readonly number[]) => `cubic-bezier(${curve.join(", ")})`;
const still = () => typeof document.body.animate !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Point {
    x: number;
    y: number;
}

export interface StagePicture {
    id: string;
    url: string;
    label: string;
    /** Made by the AI. */
    isNew: boolean;
}

interface CompareStageProps {
    /** The merchant's own photo first. */
    pictures: readonly StagePicture[];
    /** The one to look at. */
    shown: string;
    /** Nobody has seen it yet: it slides in over the merchant's own once it is here. */
    entering: boolean;
    onEntered: () => void;
    /** A new one is being made of the picture shown. */
    making: boolean;
    /** Lies over the picture. */
    children?: ReactNode;
}

/**
 * One big square for all the pictures of a photo: they change places on the
 * spot, so the eye catches what differs. A tap goes in where it lands, and
 * stays there while the pictures change, to hold one label against the other.
 * A new one is shown beside the merchant's own, with an edge to drag between them.
 */
export function CompareStage({ pictures, shown, entering, onEntered, making, children }: CompareStageProps) {
    const { t } = useLanguage();
    const rtl = useTextDir() === "rtl";
    const [loaded, setLoaded] = useState<ReadonlySet<string>>(() => new Set());
    const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set());
    const [round, setRound] = useState(0);
    /** Where it was tapped, as parts of the square. Null while the whole picture shows. */
    const [zoom, setZoom] = useState<Point | null>(null);
    /** The one that has just slid in: its name pops up once. */
    const [fresh, setFresh] = useState<string | null>(null);
    const view = useRef<HTMLDivElement>(null);
    const sheet = useRef<HTMLButtonElement>(null);
    const cover = useRef<HTMLSpanElement>(null);
    const scrolledTo = useRef<Point | null>(null);

    const busy = making || entering;
    if (busy && zoom) setZoom(null);
    if (fresh && fresh !== shown) setFresh(null);

    const visible = entering ? pictures[0].id : shown;
    const answered = (id: string) => loaded.has(id) || broken.has(id);
    const failed = broken.has(shown);
    const arrived = entering && loaded.has(shown) && answered(visible);
    const onTop = pictures.find((picture) => picture.id === visible);
    /** The new one lies half under the merchant's own, until it is looked at up close. */
    const split = onTop?.isNew === true && !busy && !zoom && !failed && loaded.has(shown) && loaded.has(pictures[0].id);

    const settle = useEffectEvent(() => {
        setFresh(shown);
        onEntered();
    });
    // The moment the new photo appears: a gold edge draws it over the old one.
    useLayoutEffect(() => {
        const box = cover.current;
        const picture = box?.firstElementChild;
        if (!arrived || !box || !picture) return;
        if (still()) {
            const timer = setTimeout(() => settle(), 0);
            return () => clearTimeout(timer);
        }
        const from = rtl ? 100 : -100;
        const timing = { delay: LOOK_FIRST_MS, duration: MOTION.roll * 1000, easing: bezier(EASE_MOVE), fill: "backwards" } as const;
        // The picture moves against its box, so it stands still while the edge passes.
        const moves = [
            box.animate([{ transform: `translateX(${from}%)` }, { transform: "none" }], timing),
            picture.animate([{ transform: `translateX(${-from}%)` }, { transform: "none" }], timing),
        ];
        moves[0].onfinish = () => settle();
        return () => moves.forEach((move) => move.cancel());
    }, [arrived, rtl]);

    // Going in and coming out both start from what was on the screen.
    useLayoutEffect(() => {
        const box = view.current;
        const picture = sheet.current;
        if (!box || !picture) return;
        const grow = (scale: number, origin: string) => {
            if (still()) return;
            picture.style.transformOrigin = origin;
            picture.animate([{ transform: `scale(${scale})` }, { transform: "none" }], { duration: MOTION.slow * 1000, easing: bezier(EASE_OUT) });
        };
        if (zoom) {
            box.scrollLeft = zoom.x * box.clientWidth * (CLOSER - 1);
            box.scrollTop = zoom.y * box.clientHeight * (CLOSER - 1);
            grow(1 / CLOSER, `${zoom.x * 100}% ${zoom.y * 100}%`);
        } else if (scrolledTo.current) {
            const { x, y } = scrolledTo.current;
            scrolledTo.current = null;
            box.scrollLeft = 0;
            box.scrollTop = 0;
            grow(CLOSER, `${x / (CLOSER - 1)}px ${y / (CLOSER - 1)}px`);
        }
    }, [zoom]);

    const tap = (event: MouseEvent) => {
        const box = view.current;
        if (!box) return;
        if (zoom) {
            scrolledTo.current = { x: box.scrollLeft, y: box.scrollTop };
            setZoom(null);
            return;
        }
        const { left, top, width, height } = box.getBoundingClientRect();
        // Not pressed with a finger: into the middle.
        setZoom(event.detail === 0 ? { x: 0.5, y: 0.5 } : { x: (event.clientX - left) / width, y: (event.clientY - top) / height });
    };

    return (
        <div data-testid="compare-stage" data-shown={visible} className="relative aspect-square w-[min(100cqw,100cqh)] overflow-hidden rounded-[28px] bg-[var(--card-bg)]">
            <div ref={view} dir="ltr" className={cn("absolute inset-0 overscroll-contain scrollbar-hide", zoom ? "overflow-auto" : "overflow-hidden")}>
                <button
                    ref={sheet}
                    type="button"
                    onClick={tap}
                    disabled={busy || !loaded.has(shown)}
                    aria-label={t(zoom ? "photos.compare.zoomOut" : "photos.compare.zoomIn")}
                    style={zoom ? { width: `${CLOSER * 100}%`, height: `${CLOSER * 100}%` } : undefined}
                    className="relative block h-full w-full active:scale-100"
                >
                    {pictures.map(({ id, url }) => (
                        <span
                            key={`${round} ${id}`}
                            ref={id === shown ? cover : null}
                            style={{ visibility: id === visible || (arrived && id === shown) ? "visible" : "hidden" }}
                            className="absolute inset-0 overflow-hidden"
                        >
                            {/* eslint-disable-next-line @next/next/no-img-element -- in full: a resized copy blurs the label the merchant has to check */}
                            <img
                                src={url}
                                alt=""
                                decoding="sync"
                                draggable={false}
                                onLoad={() => setLoaded((known) => new Set(known).add(id))}
                                onError={() => setBroken((known) => new Set(known).add(id))}
                                className="h-full w-full object-contain"
                            />
                            {arrived && id === shown && <span className={cn("absolute inset-y-0 w-1.5 bg-[#ffd29a]", rtl ? "left-0" : "right-0")} />}
                        </span>
                    ))}
                </button>
            </div>

            {split && <CompareSplit key={shown} mine={pictures[0].url} label={pictures[0].label} />}
            {!failed && (making || !answered(visible) || !answered(shown)) && <LightSweep />}
            {failed && (
                <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[var(--card-bg)] px-6 text-center">
                    <p className="text-base leading-relaxed text-foreground">{t("photos.compare.notShown")}</p>
                    <button
                        type="button"
                        onClick={() => {
                            setBroken(new Set());
                            setLoaded(new Set());
                            setRound(round + 1);
                        }}
                        className="h-12 rounded-2xl bg-foreground px-6 text-base font-bold text-background"
                    >
                        {t("photos.retry")}
                    </button>
                </div>
            )}

            {!failed && onTop && (
                <p
                    role="status"
                    className={cn(
                        "pointer-events-none absolute bottom-3 flex h-9 items-center gap-2 rounded-full px-4 text-[15px] font-bold",
                        onTop.isNew ? "end-3" : "start-3",
                        onTop.isNew && !making ? "bg-white text-[#1d1715]" : "bg-[#1d1715] text-white",
                        fresh === shown && "animate-pop-in",
                    )}
                >
                    {making && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                    {making ? t("photos.compare.making") : onTop.label}
                </p>
            )}
            {!failed && !busy && loaded.has(shown) && (
                <span aria-hidden className="pointer-events-none absolute end-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-[#1d1715]/60 text-white">
                    {zoom ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
                </span>
            )}
            {children}
        </div>
    );
}
