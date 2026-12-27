import { Art } from "./art";

/** Where the ink of each drawn line lies around the point it is set at: left, top, width (its viewBox). */
const INK = {
    "camp-sunset": [-205.9, -44.2, 203.1],
    "camp-night": [-252.3, -44.2, 249.6],
    "camp-stars": [-314.6, -40.4, 312.0],
    "camp-morning": [-233.5, -40.4, 230.9],
    shave: [-367.7, -92.3, 361.6],
    "shave-done": [-260.1, -122.8, 254.1],
    bar: [-330.9, -68.7, 328.0],
    "bar-kilo": [-41.7, -19.2, 41.7],
    ride: [-548.7, -157.8, 547.7],
    "ride-line": [-372.5, -18.1, 371.3],
    "phones-new": [-381.9, -50.3, 377.2],
    "phones-head": [-485.1, -48.2, 481.8],
    "phones-watch": [-569.7, -41.8, 566.9],
    "dawn-morning": [-453.1, -72.0, 448.6],
    "dawn-evening": [-466.1, -72.0, 462.2],
    tools: [-359.9, -99.8, 359.9],
    car: [-511.1, -106.1, 507],
    cat: [-579.4, -80.7, 579.3],
} as const;

/**
 * A template's own headline in its own letters, as outlines: ten typefaces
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
