"use client";

import { useEffect, useRef } from "react";
import { useIsPresent, useReducedMotion } from "framer-motion";
import { useLanguage } from "@/components/providers/language-provider";
import { brushFor } from "@/components/helper/bimo-paint";
import { Face } from "@/lib/helper/bimo/face";
import { MOODS, type Mood } from "@/lib/helper/bimo/moods";
import { hearLoudness } from "@/lib/voice/loudness";

/** His room, from the height of the panel's top row, once there is much to read, up to a tall screen's; and his size in each. */
const ROOMS = [
    { height: 64, size: 0.27 },
    { height: 320, size: 1 },
    { height: 500, size: 1.35 },
] as const;
const [SMALLEST, , LARGEST] = ROOMS;
/** Never more of the panel than this. */
const SHARE = "42%";
/** The first line starts 20 px under his room. His eyes may hang this far into that gap. */
const OVERHANG = 12;
/** The drawing reaches below his room, for what falls off him. */
const CANVAS_HEIGHT = 580;

function sizeIn(height: number): number {
    const next = Math.max(1, ROOMS.findIndex((room) => height <= room.height));
    const [from, to] = [ROOMS[next - 1], ROOMS[next]];
    return from.size + ((to.size - from.size) * (height - from.height)) / (to.height - from.height);
}

/** The pointer reaches him: he looks at it wherever it is, and over him it pokes, strokes, holds and pulls. Returns what ends it. */
function feel(room: HTMLElement, canvas: HTMLElement, face: Face): () => void {
    const end = new AbortController();
    const { signal } = end;
    let held = false;
    const at = ({ clientX, clientY }: PointerEvent): [number, number] => {
        const { left, top } = canvas.getBoundingClientRect();
        return [clientX - left, clientY - top];
    };
    window.addEventListener(
        "pointermove",
        (event) => {
            const point = at(event);
            face.watch(...point);
            if (held) face.drag(...point);
            else room.style.cursor = face.isUnder(...point) ? "grab" : "";
        },
        { signal, passive: true },
    );
    room.addEventListener(
        "pointerdown",
        (event) => {
            if (event.button !== 0 || !face.press(...at(event))) return;
            held = true;
            room.setPointerCapture(event.pointerId);
            room.style.cursor = "grabbing";
        },
        { signal },
    );
    const letGo = () => {
        if (!held) return;
        held = false;
        room.style.cursor = "grab";
        face.release();
    };
    room.addEventListener("pointerup", letGo, { signal });
    room.addEventListener("pointercancel", letGo, { signal });
    // A poke leaves the cursor in the text box, and marks no words.
    room.addEventListener("mousedown", (event) => event.preventDefault(), { signal });
    return () => end.abort();
}

/**
 * Bimo at the top of his panel (lib/helper/bimo/face.ts moves him). He lives in
 * whatever room the conversation leaves: big while there is little to read,
 * small once there is much. Room is his before it is anyone's (hence the big
 * flex-grow). `words` is what is being typed or said: every change moves him.
 * `decided` counts the change cards the person answered: a second one made is
 * as good news as the first. It goes first in a positioned column: the drawing
 * covers the column's top, so what flies off him is not cut at the edge of his room.
 */
export function BimoFace({ mood, words, decided }: { mood: Mood; words: string; decided: number }) {
    const roomRef = useRef<HTMLDivElement>(null);
    const faceRef = useRef<Pick<Face, "go" | "do" | "notice" | "hear"> | null>(null);
    const { language } = useLanguage();
    const still = useReducedMotion() ?? false;
    /** False while the panel slides away. Opened again before it is gone, it is the same panel, and true again. */
    const present = useIsPresent();
    const wasPresent = useRef(true);
    /** The mood now, for a drawing that starts later: it must not start again on every mood. */
    const moodRef = useRef({ mood, decided });

    useEffect(() => {
        const room = roomRef.current;
        if (!room) return;
        // Made here and not in the markup: a canvas gives its drawing context only once.
        const canvas = document.createElement("canvas");
        canvas.setAttribute("aria-hidden", "true");
        canvas.className = "pointer-events-none absolute inset-x-0 top-0 w-full";
        canvas.style.height = `${CANVAS_HEIGHT}px`;
        // A graphics card that starts over takes the drawing with it: back to the still eyes.
        canvas.addEventListener("webglcontextlost", () => canvas.remove());
        const brush = brushFor(canvas);
        if (!brush) return; // The still eyes in the markup stay.
        room.append(canvas);

        const face = new Face(language === "ar");
        const place = () => {
            const height = room.offsetHeight;
            // Small, he sits in the top row, between the panel's name and its buttons; grown, in the middle of what is under it.
            const under = Math.min(SMALLEST.height, height - SMALLEST.height);
            const aside = 0.12 * (1 - under / SMALLEST.height);
            face.place(room.offsetWidth * (0.5 + aside), (height + under) / 2, sizeIn(height), height + OVERHANG);
        };
        const redraw = () => {
            face.still(moodRef.current.mood);
            brush.paint(face);
        };
        const size = new ResizeObserver(() => {
            place();
            if (still) redraw();
            // Now and not on the next frame: a card just took his room, and he would show over it for that one.
            else brush.paint(face);
        });
        place();
        size.observe(room);

        let frame = 0;
        let letGo = () => {};
        if (still) {
            faceRef.current = { go: redraw, do: () => {}, notice: () => {}, hear: () => {} };
            redraw();
        } else {
            faceRef.current = face;
            letGo = feel(room, canvas, face);
            face.do("enter");
            // What lasts a moment was shown when it happened: it is old news when the panel opens again.
            if (!("lasts" in MOODS[moodRef.current.mood])) face.go(moodRef.current.mood);
            let last = performance.now();
            const loop = (now: number) => {
                // A tab that comes back after an hour does not play the hour.
                face.step(Math.min((now - last) / 1000, 0.05));
                last = now;
                brush.paint(face);
                frame = requestAnimationFrame(loop);
            };
            frame = requestAnimationFrame(loop);
        }
        return () => {
            cancelAnimationFrame(frame);
            letGo();
            size.disconnect();
            faceRef.current = null;
            canvas.remove();
            brush.end();
        };
    }, [language, still]);

    useEffect(() => {
        const before = moodRef.current;
        if (before.mood === mood && before.decided === decided) return;
        moodRef.current = { mood, decided };
        faceRef.current?.go(mood);
    }, [mood, decided]);

    useEffect(() => {
        if (words) faceRef.current?.notice();
    }, [words]);

    useEffect(() => {
        if (mood === "listen" && !still) return hearLoudness((level) => faceRef.current?.hear(level));
    }, [mood, still]);

    useEffect(() => {
        if (wasPresent.current === present) return;
        wasPresent.current = present;
        faceRef.current?.do(present ? "enter" : "leave");
    }, [present]);

    return (
        <div ref={roomRef} data-mood={mood} style={{ flex: `1000 0 ${SMALLEST.height}px`, maxHeight: `min(${LARGEST.height}px, ${SHARE})` }} className="group flex touch-none select-none items-center justify-center">
            <svg viewBox="0 0 170 150" aria-hidden="true" className="h-[47%] fill-[#EFFF00] group-has-[canvas]:hidden">
                <rect width="54" height="150" rx="27" />
                <rect x="116" width="54" height="150" rx="27" />
            </svg>
        </div>
    );
}
