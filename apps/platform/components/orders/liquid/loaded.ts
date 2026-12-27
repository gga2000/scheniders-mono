import { openWindows } from "@/lib/open-windows";
import type * as LiquidMoves from "./liquid-moves";

let moves: typeof LiquidMoves | undefined;

/** Downloads the liquid and gets the graphics card ready, for a moment when the page has nothing else to do. */
export function warmLiquid(): void {
    if (moves || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    import("./liquid-moves").then(
        (loaded) => {
            loaded.warmStage();
            moves = loaded;
        },
        // Nobody asked for it: without it an order moves the plain way, and the next page tries again.
        () => undefined,
    );
}

/** The liquid moves, once they can be painted. Null on a device that cannot paint them. */
export const liquidNow = (): typeof LiquidMoves | null => (moves?.stageIsReady() ? moves : null);

/** Whether a window stands in the middle of the page. Liquid is painted over windows, so it must not run then. */
export const aWindowIsOpen = (): boolean =>
    openWindows().some(({ left, right, top, bottom }) => left < innerWidth / 2 && right > innerWidth / 2 && top < innerHeight / 2 && bottom > innerHeight / 2);
