// The one place liquid is painted: a layer over the page that is there only
// while something moves. Nothing in it can be pressed, except what a move puts
// in `above` and says so.

import { reportError } from "@/lib/report-error";
import { createPainter, type Painter } from "./painter";
import { Pool } from "./pool";

/** Over the page, its side bar and its windows; the notices stand above it (components/ui/toast.tsx). */
const LAYER = 95;
/** After a frame that took longer, the move waits: it never jumps. */
const LONGEST_FRAME = 0.05;
/** Slower than this, on average over COUNTED frames, the painter has to make do with less. */
const SLOW_FRAME = 0.024;
const COUNTED = 8;

export interface Scene {
    pool: Pool;
    /** Under the liquid: pictures of what it flows over. */
    below: HTMLElement;
    /** Over it: words. */
    above: HTMLElement;
}

let painter: Painter | null | undefined;
let layer: { root: HTMLElement; below: HTMLElement; above: HTMLElement } | undefined;
const pools = new Set<Pool>();
let frame = 0;
let last = 0;
let counted = 0;
let spent = 0;
let slowBefore = false;

/** Gets the graphics card ready while nobody waits for it. */
export function warmStage(): void {
    if (painter === undefined) painter = createPainter();
}

/** Whether liquid can be painted right now. */
export const stageIsReady = (): boolean => painter?.ready() ?? false;

/** Plays one move in a pool of its own. Whatever happens in it, the layer is cleared after. */
export async function play(move: (scene: Scene) => Promise<void>): Promise<void> {
    if (!painter) return;
    const pool = new Pool();
    const { below, above } = (layer ??= createLayer(painter.canvas));
    if (pools.size === 0) {
        document.body.append(layer.root);
        last = performance.now();
        counted = spent = 0;
        frame = requestAnimationFrame(tick);
    }
    pools.add(pool);
    try {
        await move({ pool, below, above });
    } catch (error) {
        reportError(error);
    } finally {
        pools.delete(pool);
        if (pools.size === 0) {
            cancelAnimationFrame(frame);
            layer.root.remove();
            below.replaceChildren();
            above.replaceChildren();
            painter.rest();
        }
    }
}

function tick(now: number): void {
    frame = requestAnimationFrame(tick);
    const seconds = Math.max(0, (now - last) / 1000);
    last = now;
    watchSpeed(seconds);
    for (const pool of [...pools]) pool.step(Math.min(seconds, LONGEST_FRAME));
    painter?.paint(pools);
}

function watchSpeed(seconds: number): void {
    // A frame this long is the page loading or the tab coming back, not the painter.
    if (seconds > 0.2) return;
    spent += seconds;
    if (++counted < COUNTED) return;
    const slow = spent / counted > SLOW_FRAME;
    // Slow once is the page at work under it; slow twice in a row is the painting.
    if (slow && slowBefore) painter?.ease();
    slowBefore = slow && !slowBefore;
    counted = spent = 0;
}

function createLayer(canvas: HTMLCanvasElement) {
    const root = document.createElement("div");
    root.dataset.liquid = "";
    root.style.cssText = `position:fixed;inset:0;z-index:${LAYER};pointer-events:none;overflow:hidden`;
    const below = document.createElement("div");
    const above = document.createElement("div");
    below.setAttribute("aria-hidden", "true");
    below.inert = true;
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
    root.append(below, canvas, above);
    return { root, below, above };
}
