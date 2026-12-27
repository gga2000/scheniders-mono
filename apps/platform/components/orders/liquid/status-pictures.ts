// The picture a drop shows on its way to a status: the same sign the status has
// everywhere (lib/order-status-icons.ts), drawn thick, in strokes of liquid that
// grow out of one dot. Measured for a drop of radius 30, from its middle.

import type { Piece } from "@/components/liquid/piece";
import { Spring } from "@/components/liquid/spring";
import { rgbOf } from "@/components/liquid/colour";
import type { Pool, Stroke } from "@/components/liquid/pool";
import type { OrderStatus } from "@/types/order";

/** Middle, half length and half height of the straight part, thickness, turn, bend. */
type Line = readonly [x: number, y: number, w: number, h: number, r: number, turn?: number, bend?: number];

const PICTURES: { readonly [S in OrderStatus]?: readonly Line[] } = {
    new: [[-1, 1, 0, 0, 5.4], [-1, 1, 0, 6, 2.9], [-1, 1, 6, 0, 2.9], [-1, 1, 0, 10.6, 1.3], [-1, 1, 10.6, 0, 1.3], [9.8, -9.6, 0, 0, 2.4]],
    contacted: [[0, -3.4, 14.6, 0, 2.1, 0, 0.098], [-10.6, 3.6, 0, 2.6, 3.4], [10.6, 3.6, 0, 2.6, 3.4], [6.4, 10.6, 3, 0, 1.7, -0.5]],
    no_response: [[0, 5.4, 11, 0, 2.7, 0, 0.055], [-10, 8.4, 1, 0, 3.6, 0.5], [10, 8.4, 1, 0, 3.6, -0.5], [0, -7, 4.2, 0, 1.9, 0.785], [0, -7, 4.2, 0, 1.9, -0.785]],
    confirmed: [[-7.6, 3.4, 5.6, 0, 3.6, 0.8], [4.4, -1.2, 10.4, 0, 3.6, -0.86]],
    in_transit: [[-4.6, -2.4, 7.2, 4.4, 2.2], [10.4, 0.4, 2.2, 2, 2.2], [-7.5, 8.6, 0, 0, 4.1], [8.4, 8.6, 0, 0, 4.1]],
    delivered: [[0, -3.4, 21, 0, 2.5, 0, 0.143], [-3.1, 6, 5, 0, 2.3, 1.02], [3.1, 6, 5, 0, 2.3, -1.02]],
    completed: [[-10.4, 2.6, 4.2, 0, 3, 0.8], [-1.8, -1.2, 8, 0, 3, -0.86], [5.4, 3.6, 2.2, 0, 3, 0.8], [11, -1.2, 8, 0, 3, -0.86]],
    cancelled: [[0, 0, 9.4, 0, 3.6, 0.785], [0, 0, 9.4, 0, 3.6, -0.785]],
    rejected: [[11, -3, 0, 5, 2.5], [-1.4, -3.4, 5, 2.6, 4], [-3, 6.6, 4.4, 0, 3.2, 1.95]],
    return_pending: [[1, -5.4, 8, 0, 2.1], [-6.4, -8, 3, 0, 2.1, -0.785], [-6.4, -2.8, 3, 0, 2.1, 0.785], [-1, 5.4, 8, 0, 2.1], [6.4, 2.8, 3, 0, 2.1, 0.785], [6.4, 8, 3, 0, 2.1, -0.785]],
    suspended: [[-5, 0, 0, 6.4, 2.7], [5, 0, 0, 6.4, 2.7]],
};
/** The radius the pictures are measured for. */
const RADIUS = 30;

export interface ShownPicture {
    open: () => void;
    /** Back into one dot, and gone. */
    close: () => void;
}

/** Puts the status's picture in the middle of `body`, as one dot at first; it moves with the drop. */
export function showPicture(pool: Pool, body: Piece, status: OrderStatus, ink: string): ShownPicture {
    const lines = PICTURES[status] ?? [];
    const grown = lines.map(() => new Spring(0, 19, 0.52));
    const dot = new Spring(0, 24, 0.7).go(1);
    pool.each((seconds) => {
        grown.forEach((spring) => spring.step(seconds));
        dot.step(seconds);
    });
    const strokes = (): Stroke[] => {
        const scale = Math.min(body.w.at, body.h.at) / RADIUS;
        return lines.map(([x, y, w, h, r, turn = 0, bend = 0], i) => {
            const open = Math.max(0, grown[i].at);
            const thick = r * scale * (0.6 + 0.4 * Math.min(1, open)) * Math.max(0, dot.at);
            const bent = bend !== 0 && open > 0.05;
            return {
                x: body.x.at + x * scale * open,
                y: body.y.at + y * scale * open,
                w: bent ? Math.max(0.1, w * scale * open) : w * scale * open + thick,
                h: h * scale * open + thick,
                r: thick,
                turn: turn * Math.min(1.1, open),
                bend: bent ? (bend / Math.max(0.2, scale)) * Math.min(1, open) : 0,
            };
        });
    };
    pool.picture = { colour: rgbOf(ink), strokes };
    return {
        open: () => grown.forEach((spring, i) => void pool.wait(i * 0.045).then(() => spring.go(1))),
        close: () => {
            grown.forEach((spring) => spring.go(0, 26, 1));
            dot.go(0, 22, 1);
        },
    };
}
