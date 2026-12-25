"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { EASE_MOVE } from "@scheniders/ui/motion";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** One way over the picture and a rest at each end. */
const TURN_MS = 5200;

const LABEL = "pointer-events-none absolute bottom-2 rounded-full px-2.5 py-0.5 text-[13px] font-bold";

/**
 * A photo from a phone and what comes out of it, on one made-up bottle: a gold
 * edge passes over it by itself, and follows the finger once it is touched.
 */
export function ExampleReveal({ after = "/assets/pro-photo-after.webp", className }: { after?: string; className?: string }) {
    const { t } = useLanguage();
    const rtl = useTextDir() === "rtl";
    const cover = useRef<HTMLSpanElement>(null);
    const edge = useRef<HTMLSpanElement>(null);
    /** How much of the new photo shows, in percent from the start side. Null while it moves by itself. */
    const [held, setHeld] = useState<number | null>(null);

    const clip = (part: number) => (rtl ? `inset(0 0 0 ${100 - part}%)` : `inset(0 ${100 - part}% 0 0)`);

    useEffect(() => {
        const [box, line] = [cover.current, edge.current];
        if (held !== null || !box || !line || typeof box.animate !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const timing: KeyframeAnimationOptions = { duration: TURN_MS, iterations: Infinity, direction: "alternate" };
        const easing = `cubic-bezier(${EASE_MOVE.join(", ")})`;
        const frames = (property: "clipPath" | "insetInlineStart", at: (part: number) => string): Keyframe[] =>
            [[0, 8], [0.25, 8], [0.75, 92], [1, 92]].map(([offset, part]) => ({ offset, easing, [property]: at(part) }));
        const cut = (part: number) => (rtl ? `inset(0 0 0 ${100 - part}%)` : `inset(0 ${100 - part}% 0 0)`);
        const moves = [box.animate(frames("clipPath", cut), timing), line.animate(frames("insetInlineStart", (part) => `${part}%`), timing)];
        return () => moves.forEach((move) => move.cancel());
    }, [held, rtl]);

    const follow = (event: PointerEvent<HTMLSpanElement>) => {
        const { left, width } = event.currentTarget.getBoundingClientRect();
        const from = ((event.clientX - left) / width) * 100;
        setHeld(Math.min(100, Math.max(0, rtl ? 100 - from : from)));
    };
    const part = held ?? 50;

    return (
        <span
            data-testid="example-reveal"
            onPointerDown={follow}
            onPointerMove={(event) => (event.pointerType === "mouse" || event.buttons > 0) && follow(event)}
            onPointerLeave={() => setHeld(null)}
            onPointerCancel={() => setHeld(null)}
            className={cn("relative block aspect-square touch-pan-y select-none overflow-hidden rounded-2xl", className)}
        >
            <Image src="/assets/pro-photo-before.webp" alt="" width={288} height={288} unoptimized draggable={false} className="h-full w-full object-cover" />
            <span className={cn(LABEL, "end-2 bg-[#1d1715] text-white")}>{t("photos.example.before")}</span>
            <span ref={cover} style={{ clipPath: clip(part) }} className="absolute inset-0">
                <Image src={after} alt="" width={360} height={360} unoptimized draggable={false} className="h-full w-full object-cover" />
                <span className={cn(LABEL, "start-2 bg-[#ffd29a] text-[#1d1715]")}>{t("photos.example.after")}</span>
            </span>
            <span ref={edge} aria-hidden style={{ insetInlineStart: `${part}%` }} className="pointer-events-none absolute inset-y-0 w-1 bg-[#ffd29a]" />
        </span>
    );
}
