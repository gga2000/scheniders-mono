"use client";

import { ChevronsLeftRight } from "lucide-react";
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** How much of the merchant's own photo shows until the edge is moved, in percent from the start side. */
const FIRST = 42;

/**
 * The merchant's own photo over a part of the new one, with an edge to drag between them. It opens by itself when it
 * comes, so that the edge is noticed. Only the edge takes the finger: a tap beside it still goes to the picture below.
 */
export function CompareSplit({ mine, label }: { mine: string; label: string }) {
    const rtl = useTextDir() === "rtl";
    const box = useRef<HTMLDivElement>(null);
    const [cut, setCut] = useState(FIRST);
    const [held, setHeld] = useState(false);

    const follow = (event: PointerEvent) => {
        const room = box.current?.getBoundingClientRect();
        if (!held || !room) return;
        const from = ((event.clientX - room.left) / room.width) * 100;
        setCut(Math.min(100, Math.max(0, rtl ? 100 - from : from)));
    };
    const letGo = () => setHeld(false);
    const moves = !held && "transition-[clip-path,inset-inline-start] duration-(--motion-slow) ease-(--motion-ease-out) motion-reduce:transition-none";

    return (
        <div ref={box} data-testid="compare-split" style={{ "--cut": `${cut}%` } as CSSProperties} className="pointer-events-none absolute inset-0">
            <span
                className={cn(
                    "absolute inset-0",
                    rtl ? "[clip-path:inset(0_0_0_calc(100%-var(--cut)))] starting:[clip-path:inset(0_0_0_100%)]" : "[clip-path:inset(0_calc(100%-var(--cut))_0_0)] starting:[clip-path:inset(0_100%_0_0)]",
                    moves,
                )}
            >
                {/* eslint-disable-next-line @next/next/no-img-element -- in full, like the new one beside it: a resized copy blurs the label. It fills its side, or the new one would show around it. */}
                <img src={mine} alt="" draggable={false} className="h-full w-full object-cover" />
                <b className="absolute bottom-3 start-3 flex h-9 items-center whitespace-nowrap rounded-full bg-[#1d1715] px-4 text-[15px] text-white">{label}</b>
            </span>
            {/* The other way to see either photo alone are the small pictures below. */}
            <span
                aria-hidden
                onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    setHeld(true);
                }}
                onPointerMove={follow}
                onPointerUp={letGo}
                onPointerCancel={letGo}
                className={cn("pointer-events-auto absolute inset-y-0 w-14 cursor-ew-resize touch-none [inset-inline-start:calc(var(--cut)-28px)] starting:[inset-inline-start:-28px]", moves)}
            >
                <span className="absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 bg-white" />
                <span className="absolute left-1/2 top-1/2 grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-[#1d1715] shadow-[0_2px_10px_rgba(29,23,21,0.35)]">
                    <ChevronsLeftRight className="h-5 w-5" />
                </span>
            </span>
        </div>
    );
}
