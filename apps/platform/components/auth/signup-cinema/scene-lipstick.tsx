"use client";

import { useEffect, useRef, useState } from "react";
import { lipstickWord } from "@/app/fonts/signup-words";
import { useReducedMotion } from "@/components/first-run/film";
import { cn } from "@/lib/utils";
import { Art } from "./art";
import "./scene-lipstick.css";

const WORD = "حمرة";
const COLOURS = { wall: "#c8102a", ink: "#900c1e" } as const;
const PICTURES = "/onboarding/signup";

/** The template's own drawing: a lipstick that writes in WebGL. Only a computer that gets this far loads it. */
const drawing = () => Promise.all([import("@scheniders/sections/looks/t9/humra/lipstick"), import("@scheniders/sections/looks/t9/gl"), import("@scheniders/sections/looks/t9/stage")]);

/** A makeup shop: the lipstick writes its own name on the wall (look t9_humra). */
export function SceneLipstick({ live }: { live: boolean }) {
    const still = useReducedMotion();
    const wall = useRef<HTMLDivElement>(null);
    const [painted, setPainted] = useState(false);

    // Asked for while the scene waits its turn. Where it cannot be had, the word stays as it is written below.
    useEffect(() => {
        drawing().catch(() => undefined);
    }, []);

    useEffect(() => {
        const host = wall.current;
        if (!host || !live || still) return;
        let stop: (() => void) | undefined;
        let gone = false;
        const drawn = drawing().then(([{ lipstickWall }, { loadPhoto }, { drawingIn, titleFont }]) => {
            if (gone) return;
            stop = drawingIn(
                host,
                async (canvas, { w, h, dpr }) => {
                    const [stick, plaster] = await Promise.all([loadPhoto(`${PICTURES}/lipstick-stick.webp`), loadPhoto(`${PICTURES}/lipstick-plaster.webp`), titleFont(host, WORD, 400)]);
                    const plan = { word: { x: w * 0.08, y: h * 0.13, w: w * 0.84, h: h * 0.28 }, half: Math.min(w * 0.088, h * 0.074), rest: { x: w * 0.44, y: h * 0.48 } };
                    return lipstickWall({ canvas, stick, plaster }, plan, WORD, COLOURS, { rtl: true, dpr });
                },
                (made) => setPainted(made !== null),
            );
        });
        drawn.catch(() => undefined);
        return () => {
            gone = true;
            stop?.();
        };
    }, [live, still]);

    return (
        <div className="sc-lipstick absolute inset-0" style={{ backgroundColor: COLOURS.wall }}>
            {/* The word and the lipstick as they stand, until it writes, or on a computer that cannot draw it. */}
            <p aria-hidden="true" className={cn(lipstickWord.className, "sc-lipstick-word absolute", painted && "opacity-0")} style={{ color: COLOURS.ink }}>
                {WORD}
            </p>
            <Art file="lipstick-stick.webp" className={cn("sc-lipstick-stick", painted && "opacity-0")} />
            <Art file="lipstick-plaster.webp" className="opacity-0" />
            <div ref={wall} aria-hidden="true" className={cn(lipstickWord.className, "absolute inset-0")} />
        </div>
    );
}
