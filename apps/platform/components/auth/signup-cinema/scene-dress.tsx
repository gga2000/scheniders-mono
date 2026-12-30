"use client";

import { useEffect, useRef, useState } from "react";
import type { TurningDress } from "@scheniders/sections/looks/t7/nafnuf/spinning";
import { useReducedMotion } from "@/components/first-run/film";
import { cn } from "@/lib/utils";
import { Art } from "./art";
import "./scene-dress.css";

const PICTURES = "/onboarding/signup";
/** The dress, what the room's shade makes of a white one, and the shadow it throws on the red wall. */
const RED = "#d20e1a";
const ROOM = { colour: RED, onWhite: "#b66342", shade: "#3d0003" } as const;
const TWIRL_MS = 650;

/** A dress shop: the dress turns once and the word over it opens with the skirt (look t7_nafnuf). */
export function SceneDress({ live }: { live: boolean }) {
    const still = useReducedMotion();
    const room = useRef<HTMLDivElement>(null);
    const [dress, setDress] = useState<TurningDress | null>(null);

    // Made while the scene waits its turn: laying 62 photos of the twirl ready takes a moment.
    useEffect(() => {
        if (!room.current || still) return;
        let made: TurningDress | null = null;
        let gone = false;
        // Its own canvas each time: a dress that is let go leaves its canvas unusable.
        const paper = document.createElement("canvas");
        paper.className = "sc-dress-turning absolute";
        paper.ariaHidden = "true";
        room.current.append(paper);
        const dots = Math.min(2, window.devicePixelRatio || 1);
        paper.width = Math.round(paper.clientWidth * dots);
        paper.height = Math.round(paper.clientHeight * dots);
        void import("@scheniders/sections/looks/t7/nafnuf/spinning")
            .then(({ turningDress }) =>
                turningDress(paper, { sheet: `${PICTURES}/dress-spin.webp`, rest: `${PICTURES}/dress-rest.webp`, soft: `${PICTURES}/dress-shadow.webp` }, ROOM, {
                    onFlare: (open) => room.current?.style.setProperty("--open", open.toFixed(4)),
                    nextColour: () => RED,
                    onRest: () => undefined,
                }),
            )
            .then((turning) => {
                if (gone) return turning?.free();
                made = turning;
                setDress(turning);
            })
            // Its photos never came: the dress hangs still, as in the photo.
            .catch(() => undefined);
        return () => {
            gone = true;
            made?.free();
            paper.remove();
            setDress(null);
        };
    }, [still]);

    useEffect(() => {
        if (!live || !dress) return;
        const timer = window.setTimeout(() => dress.twirl(RED), TWIRL_MS);
        return () => window.clearTimeout(timer);
    }, [live, dress]);

    return (
        <div ref={room} className="sc-dress absolute inset-0">
            <Art file="dress-room.webp" className="inset-0 h-full w-full object-cover object-bottom" />
            {/* «فرّيه», its last joint pulled as wide as the skirt. Drawn left to right, so what is read first stands on the right. */}
            <p dir="ltr" aria-hidden="true" className="sc-dress-word absolute flex justify-center whitespace-nowrap">
                <span dir="rtl">{"\u200dه"}</span>
                <span dir="rtl" className="sc-dress-line">
                    {"ـ".repeat(40)}
                </span>
                <span dir="rtl">{"فرّي\u200d"}</span>
            </p>
            <Art file="dress-rest.webp" className={cn("sc-dress-still", dress && "opacity-0")} />
        </div>
    );
}
