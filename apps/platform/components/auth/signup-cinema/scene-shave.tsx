"use client";

import { useRef, type CSSProperties } from "react";
import { Art } from "./art";
import { usePlay } from "./use-play";
import { softly, way } from "./way";
import { Words } from "./words";
import "./scene-shave.css";

/** A place on the foam: 0 is its left or top edge, 1 the other. The razor leans, in degrees. */
interface Spot {
    x: number;
    y: number;
    lean: number;
}
interface Move {
    from: Spot;
    to: Spot;
    /** In ms since the scene came up. */
    start: number;
    end: number;
    cuts: boolean;
}

const REST: Spot = { x: 1.12, y: 1.02, lean: -14 };
/** The blade is this wide, as a share of the foam. */
const BLADE = 0.42;
/** One cheek, the chin, the other cheek. */
const STROKES = [0.8, 0.5, 0.2] as const;
const FIRST_MS = 900;
const REACH_MS = 330;
const CUT_MS = 620;

const MOVES: readonly Move[] = STROKES.flatMap((x, i) => {
    const start = FIRST_MS + i * (REACH_MS + CUT_MS);
    const before = STROKES[i - 1];
    const top: Spot = { x, y: 0.12, lean: (x - 0.5) * -10 };
    return [
        { from: before === undefined ? REST : low(before), to: top, start, end: start + REACH_MS, cuts: false },
        { from: top, to: low(x), start: start + REACH_MS, end: start + REACH_MS + CUT_MS, cuts: true },
    ];
});
/** He is clean: the razor leaves and the title wishes him well. */
const CLEAN_MS = FIRST_MS + STROKES.length * (REACH_MS + CUT_MS);
const LEAVE_MS = 500;

function low(x: number): Spot {
    return { x: x + (0.5 - x) * 0.16, y: 0.96, lean: (x - 0.5) * -16 };
}

/** How far the edge of a stroke strays, as a share of the blade: foam parts in small waves, never along a ruler. */
const stray = (y: number, side: number) => 0.045 * (Math.sin(y * 40 + side) * 0.5 + Math.sin(y * 90 + side * 3) * 0.3 + Math.sin(y * 208 + side * 7) * 0.2);

function placeIn({ from, to, start, end }: Move, ms: number): Spot {
    const k = softly(way(ms, start, end));
    return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, lean: from.lean + (to.lean - from.lean) * k };
}

function cut(pen: CanvasRenderingContext2D, from: Spot, to: Spot) {
    const { width, height } = pen.canvas;
    const blade = BLADE * width;
    const steps = Math.max(1, Math.ceil(((to.y - from.y) * height) / 4));
    pen.globalCompositeOperation = "destination-out";
    pen.lineCap = "round";
    pen.lineWidth = blade * 0.08;
    for (let i = 0; i <= steps; i++) {
        const x = (from.x + ((to.x - from.x) * i) / steps) * width;
        const y = from.y + ((to.y - from.y) * i) / steps;
        pen.beginPath();
        pen.moveTo(x - blade * (0.46 + stray(y, 1)), y * height);
        pen.lineTo(x + blade * (0.46 + stray(y, 2)), y * height);
        pen.stroke();
    }
}

/** A men's shaving shop: he is shaved in three strokes and wished well, as every barber does (look t5_foam). */
export function SceneShave({ live }: { live: boolean }) {
    const face = useRef<HTMLDivElement>(null);
    const foam = useRef<HTMLCanvasElement>(null);
    const shaved = useRef(0);

    usePlay(live, CLEAN_MS + LEAVE_MS, (ms) => {
        const root = face.current;
        const pen = foam.current?.getContext("2d");
        const photo = root?.querySelector<HTMLImageElement>(".sc-shave-foam img");
        if (!root || !pen || !photo?.naturalWidth) return;
        if (!root.dataset.drawn) {
            pen.canvas.width = photo.naturalWidth;
            pen.canvas.height = photo.naturalHeight;
            pen.drawImage(photo, 0, 0);
            root.dataset.drawn = "true";
        }
        for (const move of MOVES) {
            if (move.cuts && ms > move.start && shaved.current < move.end) cut(pen, placeIn(move, shaved.current), placeIn(move, ms));
        }
        shaved.current = ms;
        const move = MOVES.find(({ end }) => ms < end) ?? { from: low(STROKES[2]), to: { x: 1.9, y: 1.1, lean: -14 }, start: CLEAN_MS, end: CLEAN_MS + LEAVE_MS, cuts: false };
        const { x, y, lean } = placeIn(move, ms);
        root.style.setProperty("--x", x.toFixed(4));
        root.style.setProperty("--y", y.toFixed(4));
        root.style.setProperty("--lean", `${lean.toFixed(2)}deg`);
        root.toggleAttribute("data-clean", ms >= CLEAN_MS);
    });

    return (
        <div ref={face} className="sc-shave absolute inset-0" style={{ "--x": REST.x, "--y": REST.y, "--lean": `${REST.lean}deg` } as CSSProperties}>
            <div className="sc-tall sc-shave-face">
                <Art file="shave-face.webp" className="inset-0 h-full w-full" />
                <div className="sc-shave-foam absolute">
                    <Art file="shave-foam.webp" className="inset-0 h-full w-full" />
                    <canvas ref={foam} aria-hidden="true" className="absolute inset-0 h-full w-full" />
                </div>
                <Art file="shave-razor.webp" className="sc-shave-razor" />
            </div>
            <div className="sc-shave-word absolute inset-0">
                <Words file="shave" x="100% - var(--u) * 48" y={196} />
            </div>
            <div className="sc-shave-word absolute inset-0">
                <Words file="shave-done" x="100% - var(--u) * 48" y={196} />
            </div>
        </div>
    );
}
