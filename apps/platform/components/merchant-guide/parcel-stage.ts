// The ground the guide's parcel walks on (parcel-climb.tsx), and the colour of
// each stage of an order. The stops stand inside W by H; the land and the sky
// go on past it on every side, so one picture fills a screen of any shape.

import { HILL_TONES } from "@scheniders/ui/hill-chart";
import { ORDER_WALK, type OrderWalkStop } from "@/lib/merchant-guide/first-order";

export const W = 328;
export const H = 206;
/** How far the land goes on to the left and right of the stops, and the sky above them. */
export const BEYOND = 440;
/** Just past the edge of all but the widest screens: where the van comes from and goes to. */
export const OFF_SCREEN = 170;

export const INK = HILL_TONES.red.hill;
export const WHITE = HILL_TONES.red.line;
export const GOLD = HILL_TONES.red.mark;
export const SAND = "#e8cfa6";
export const SAND_DARK = "#c9a56d";

/** The whole sky takes the stage's colour, and its stop on the line keeps it (Ali, 24 Dec: "a different color for each stage"). */
export const STAGE_COLOR: Record<OrderWalkStop, string> = {
    new: HILL_TONES.red.sky,
    confirmed: "#2e8b3d",
    packed: "#6b2f7d",
    in_transit: "#1f62cc",
    delivered: "#0b8484",
    completed: "#ffbf47",
};

export interface Spot {
    x: number;
    y: number;
}

/** The ground's height at `x`: a climb with a small wave in it, easing level far from the stops. */
const ground = (x: number): number => 153 - 42 * Math.tanh((x / W - 0.5) / 0.75) - 6 * Math.sin((x / W) * Math.PI * 3);
export const spot = (x: number): Spot => ({ x, y: ground(x) });

export const line = (from: number, to: number, steps = 10): Spot[] => Array.from({ length: steps + 1 }, (_, i) => spot(from + ((to - from) * i) / steps));

const toPath = (spots: readonly Spot[]): string => `M${spots.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" L")}`;

export const RIDGE = toPath(line(-BEYOND, W + BEYOND, 150));
/** The hills behind, one row past the other. */
const hills = (height: number, wave: number, tall: number): string =>
    toPath(Array.from({ length: 121 }, (_, i) => ({ x: -BEYOND + i * 10, y: height - tall * Math.sin(i / wave) })));
export const NEAR_HILLS = hills(134, 5.2, 13);
export const FAR_HILLS = hills(112, 7.7, 17);

/** Clear of both edges by the width of the open parcel's flaps. */
export const STOPS: Spot[] = ORDER_WALK.map((_, i) => spot(35 + ((W - 63) / (ORDER_WALK.length - 1)) * i));
export const STOP = Object.fromEntries(ORDER_WALK.map((name, i) => [name, STOPS[i]])) as Record<OrderWalkStop, Spot>;
