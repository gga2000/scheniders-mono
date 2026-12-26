// The red drop a new order comes in: it wells out of the top edge of the page,
// hangs there for a moment, lets go and falls.

import type { Drop } from "@/components/liquid/drop";
import type { Pool } from "@/components/liquid/pool";

export const RED = "#d91f36";
export const DROP = 23;

/** Until it hangs, ready to fall. */
export async function wellUp(pool: Pool, x: number): Promise<Drop> {
    pool.melt.set(46);
    const edge = pool.piece({ x, y: -30, w: 70, h: 24, r: 20 }, RED).go({ w: 120, y: -22 }, 11, 0.8);
    const drop = pool.drop({ x, y: -26, w: DROP, h: DROP, r: DROP }, RED);
    drop.go({ y: 20 }, 8.5, 0.8);
    await pool.wait(0.32);
    drop.go({ y: 44 }, 9, 0.9);
    edge.go({ w: 60 }, 9, 1);
    void pool.wait(0.18).then(async () => {
        pool.melt.go(16, 20, 1);
        edge.go({ y: -60, w: 30 }, 11, 1);
        await pool.wait(0.5);
        pool.pieces.delete(edge);
    });
    await pool.wait(0.2);
    return drop;
}

/** Until it is at `floor`, which may move meanwhile. */
export function fall(pool: Pool, drop: Drop, floor: () => number, gravity = 3600): Promise<void> {
    let speed = 260;
    return new Promise((landed) => {
        const stop = pool.each((seconds) => {
            speed += gravity * seconds;
            const y = Math.min(floor(), drop.y.at + speed * seconds);
            drop.y.set(y);
            if (y < floor()) return;
            stop();
            landed();
        });
    });
}
