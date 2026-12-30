"use client";

import { useRef } from "react";
import { purrLetters } from "@/app/fonts/signup-words";
import { cn } from "@/lib/utils";
import { Art } from "./art";
import { usePlay } from "./use-play";
import { softly, way } from "./way";
import { Words } from "./words";
import "./scene-cat.css";

/** When somebody strokes him, and when he has had enough, in ms. */
const STROKED = { from: 1000, to: 2900 } as const;
const END_MS = 4800;
/** He purrs with this many more letters when he is happiest. */
const LONGEST = 7;

/** A pet shop: a cat that is stroked shuts its eyes and purrs (look t5_paw). */
export function SceneCat({ live }: { live: boolean }) {
    const pet = useRef<HTMLDivElement>(null);
    const purr = useRef<HTMLSpanElement>(null);

    usePlay(live, END_MS, (ms) => {
        const joy = softly(way(ms, STROKED.from, STROKED.to));
        pet.current?.style.setProperty("--joy", joy.toFixed(3));
        // From one side to the other under the hand, until it lies still.
        const hand = way(ms, STROKED.from, STROKED.from + 400) * (1 - way(ms, END_MS - 900, END_MS));
        pet.current?.style.setProperty("--lean", (Math.sin((ms - STROKED.from) / 260) * hand).toFixed(3));
        pet.current?.toggleAttribute("data-happy", joy > 0.16);
        if (purr.current) purr.current.textContent = `خر${"ر".repeat(Math.round(Math.min(joy * 1.15, 1) * LONGEST))}`;
    });

    return (
        <div className="sc-cat absolute inset-0">
            <div ref={pet} className="sc-tall sc-cat-pet">
                <Art file="cat-photo.webp" className="inset-0 h-full w-full" />
                <p dir="rtl" aria-hidden="true" className={cn(purrLetters.className, "sc-cat-purr absolute whitespace-nowrap")}>
                    <span ref={purr}>خر</span>
                </p>
                <div className="sc-cat-body absolute inset-0">
                    <Art file="cat-cut.webp" className="sc-cat-cut" />
                    <Art file="cat-eyes.webp" className="sc-cat-eyes" />
                </div>
            </div>
            <Words file="cat" x="100% - var(--u) * 48" y={176} />
        </div>
    );
}
