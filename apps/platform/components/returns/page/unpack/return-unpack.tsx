"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Package } from "lucide-react";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { isStill } from "@/components/orders/flight/card-on-page";
import { ProductThumb } from "@/components/products/product-thumb";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { ReturnDestination } from "@/lib/returns/process-return";
import { countPlaces, drawnPieces, PLACES, unpackedPieces, type PieceTotals, type UnpackedParcel } from "@/lib/returns/unpacked";
import { cn } from "@/lib/utils";
import "./return-unpack.css";

const MOST_DRAWN = 6;
/** The first hop, the time between two, one hop, and how long the sorted pieces stand there, in ms. */
const FIRST_HOP = 1_050;
const NEXT_HOP = 170;
const HOP = 460;
const STAND = 1_900;
const LEAVE = 200;

/** The picture's own measures, in pixels: the box on the left, the places on the right. */
const SCENE = { width: 336, height: 168 } as const;
const BOX = { left: 28, top: 82, width: 104, height: 78 } as const;
const PLACE = { left: 176, width: 160, gap: 8 } as const;
const PIECE = 32;

const PLACE_LOOK: Record<ReturnDestination, { label: string; style: string; text: string }> = {
    restock: { label: "returnsPage.day.shelf", style: "bg-emerald-50 dark:bg-emerald-500/10", text: "text-emerald-700 dark:text-emerald-300" },
    open_box: { label: "returnsPage.day.openBox", style: "bg-sky-50 dark:bg-sky-500/10", text: "text-sky-700 dark:text-sky-300" },
    write_off: { label: "returnsPage.day.damaged", style: "bg-rose-50 dark:bg-rose-500/10", text: "text-rose-700 dark:text-rose-300" },
};

/**
 * The parcel just taken in, being unpacked: every piece hops to the place it
 * was sent to and that place's count goes up. It lies over the bottom of
 * today's lane for a moment and goes by itself, or at a click. Nothing waits
 * for it, and the message on the page says the same, so it is not read out.
 */
export function ReturnUnpack({ parcels, totals, waiting, onStart, onDone }: {
    parcels: readonly UnpackedParcel[];
    /** Pieces in each place since the page was opened, these parcels included. */
    totals: PieceTotals;
    /** A window still covers the page. */
    waiting: boolean;
    onStart: () => void;
    onDone: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const all = useMemo(() => unpackedPieces(parcels), [parcels]);
    const drawn = useMemo(() => drawnPieces(all, MOST_DRAWN), [all]);
    const [landed, setLanded] = useState(0);
    const [leaving, setLeaving] = useState(false);
    const leave = useRef(() => setLeaving(true));

    useEffect(() => {
        if (waiting) return;
        onStart();
        const still = isStill();
        const landsAt = drawn.map((_, i) => (still ? 0 : FIRST_HOP + i * NEXT_HOP + HOP));
        const timers = landsAt.map((at, i) => window.setTimeout(() => setLanded(i + 1), at));
        timers.push(window.setTimeout(leave.current, (landsAt.at(-1) ?? 0) + STAND));
        return () => timers.forEach((timer) => window.clearTimeout(timer));
    }, [waiting, drawn, onStart]);

    useEffect(() => {
        if (!leaving) return;
        const timer = window.setTimeout(onDone, isStill() ? 0 : LEAVE);
        return () => window.clearTimeout(timer);
    }, [leaving, onDone]);

    if (waiting) return null;

    const came = countPlaces(all);
    const inPicture = countPlaces(drawn);
    const down = countPlaces(drawn.slice(0, landed));
    const places = PLACES.filter((place) => place !== "open_box" || came.open_box > 0);
    const placeHeight = (SCENE.height - PLACE.gap * (places.length - 1)) / places.length;
    const placeTop = (place: ReturnDestination) => places.indexOf(place) * (placeHeight + PLACE.gap);
    const countNow = (place: ReturnDestination) => {
        const before = totals[place] - came[place];
        // The last piece of a big lot brings the ones that were not drawn.
        return down[place] === inPicture[place] ? before + came[place] : before + down[place];
    };

    return (
        <div
            data-return-unpack=""
            aria-hidden="true"
            onClick={() => setLeaving(true)}
            className={cn("unpack absolute inset-x-3 bottom-3 z-10 flex cursor-pointer justify-center overflow-hidden rounded-2xl border border-(--card-border) bg-(--card-bg) p-4 shadow-lg", leaving && "unpack-leaving")}
        >
            <div dir="ltr" className="relative shrink-0 max-md:[zoom:0.8]" style={SCENE}>
                {places.map((place) => (
                    <div
                        key={place}
                        className={cn("absolute flex flex-col justify-center rounded-xl px-3", PLACE_LOOK[place].style)}
                        style={{ left: PLACE.left, width: PLACE.width, top: placeTop(place), height: placeHeight }}
                    >
                        <RollingNumber value={countNow(place)} duration={0.5} className="text-2xl font-black leading-7 text-foreground" />
                        <span dir={dir} className={cn("self-start text-xs font-bold", PLACE_LOOK[place].text)}>{t(PLACE_LOOK[place].label)}</span>
                    </div>
                ))}

                <div className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-foreground/80" style={{ width: BOX.left * 2 + BOX.width }} />
                <div className="unpack-box absolute" style={BOX}>
                    <div className="absolute inset-x-0 top-0 h-3 bg-[#8a5a2b]" />
                </div>

                {drawn.map((piece, i) => {
                    const nth = drawn.slice(0, i).filter((p) => p.dest === piece.dest).length;
                    const step = Math.min(PIECE + 4, (88 - PIECE) / Math.max(1, inPicture[piece.dest] - 1));
                    const left = PLACE.left + PLACE.width - 12 - PIECE - nth * step;
                    const top = placeTop(piece.dest) + (placeHeight - PIECE) / 2;
                    const boxStep = Math.min(PIECE + 1, (BOX.width - 8 - PIECE) / Math.max(1, drawn.length - 1));
                    const fromLeft = BOX.left + BOX.width / 2 - PIECE / 2 + (i - (drawn.length - 1) / 2) * boxStep;
                    const fromTop = BOX.top - 17;
                    const motion = {
                        left, top, width: PIECE, height: PIECE,
                        "--nth": i,
                        "--hop": `${FIRST_HOP + i * NEXT_HOP}ms`,
                        "--from-x": `${fromLeft - left}px`,
                        "--from-y": `${fromTop - top}px`,
                        "--top-y": `${Math.min(fromTop - top, 0) - 24}px`,
                    } as CSSProperties;
                    return (
                        <div key={i} data-unpack-piece={piece.dest} className="unpack-across absolute" style={motion}>
                            <div className="unpack-arc h-full w-full">
                                <div className="unpack-rise h-full w-full">
                                    <div className="unpack-land relative flex h-full w-full items-center justify-center overflow-hidden rounded-lg border border-black/10 bg-white">
                                        {piece.image
                                            ? <ProductThumb src={piece.image} alt="" sizes={`${PIECE}px`} />
                                            : <Package className="h-4 w-4 text-[#8a5a2b]" />}
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })}

                <div className="unpack-box absolute" style={BOX}>
                    <div className="unpack-flap absolute -left-0.5 -top-1.5 h-2 w-[54px] rounded-sm bg-[#ebc994]" />
                    <div className="unpack-flap unpack-flap-right absolute -right-0.5 -top-1.5 h-2 w-[54px] rounded-sm bg-[#ebc994]" />
                    <div className="absolute inset-x-0 bottom-0 top-2.5 overflow-hidden rounded-b-md bg-[#ddaf6e]">
                        <div className="absolute inset-y-0 left-1/2 w-3.5 -translate-x-1/2 bg-[#d91f36]" />
                        <div className="absolute bottom-2.5 left-1/2 max-w-[92px] -translate-x-1/2 truncate whitespace-nowrap rounded bg-white px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#1d1715]">
                            {parcels.length === 1 ? `#${parcels[0].orderNumber}` : `× ${parcels.length}`}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
