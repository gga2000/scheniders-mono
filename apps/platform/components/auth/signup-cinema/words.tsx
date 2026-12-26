import { Art } from "./art";

/** Where the ink of each drawn line lies around the point it is set at: left, top, width (its viewBox). */
const INK = {
    books: [-351.1, -78.6, 707],
    "books-line": [-83.1, -18.3, 166.1],
    "roses-birthday": [-183.1, -136, 363.6],
    "roses-love": [-175.2, -128.2, 354.6],
    "roses-grad": [-220.7, -136, 438.8],
    desk: [-318.7, -113, 633.5],
    tray: [-254.9, -98.8, 514],
    "tray-line": [-82.4, -12.1, 158.2],
    oranges: [-268.9, -64.5, 537.8],
    car: [-511.1, -106.1, 507],
    gold: [-314.6, -27.2, 314],
    perfume: [-150.4, -40.5, 149.8],
} as const;

/**
 * A template's own headline in its own letters, as outlines: eight typefaces
 * would weigh more than every photo. Set like type: `x` is where the line is
 * centred (or where it ends, for one that hangs on the right side), `y` its
 * first baseline, both in the scene's unit.
 */
export function Words({ file, x, y, className }: { file: keyof typeof INK; x: string; y: number; className?: string }) {
    const [left, top, width] = INK[file];
    return (
        <Art
            file={`${file}.svg`}
            className={className}
            style={{ left: `calc(${x} + var(--u) * ${left})`, top: `calc(var(--u) * ${y + top})`, width: `calc(var(--u) * ${width})` }}
        />
    );
}
