// Where new orders go once they have been read: into «جديد» on the orders page,
// into the Orders button of the menu everywhere else.

import { rgbOf } from "@/components/liquid/colour";
import type { Drop } from "@/components/liquid/drop";
import type { Pool } from "@/components/liquid/pool";
import { Spring } from "@/components/liquid/spring";
import { bump, clamp, fly, join, middleOf, mix } from "./moves";
import { RED } from "./red-drop";
import { statusLook } from "./status-look";

/** How far the side bar reaches out for a drop. */
const REACH = 66;

export async function intoChip(pool: Pool, drop: Drop, chip: HTMLElement): Promise<void> {
    pool.melt.go(36, 16, 1);
    drop.turnTo(statusLook("new").fill);
    const leave = join(pool, chip);
    let near = false;
    await fly(pool, drop, () => middleOf(chip), 0.36, {
        bend: { x: 0, y: 40 },
        on: (t) => {
            if (t < 0.6 || near) return;
            near = true;
            drop.go({ w: 12, h: 12, r: 12 }, 18, 1);
        },
    });
    pool.pieces.delete(drop);
    bump(chip, 0.8);
    await pool.wait(0.4);
    leave();
}

/** The black side bar reaches out, closes around the drop and pulls it in. `caught`: it is in. */
export async function intoSideBar(pool: Pool, drop: Drop, bar: HTMLElement, link: HTMLElement, caught: () => void): Promise<void> {
    const icon = link.querySelector<SVGElement>("svg") ?? link;
    const { right: x, top, bottom } = bar.getBoundingClientRect();
    const y = clamp(middleOf(icon).y, top + 60, bottom - 60);
    const black = getComputedStyle(bar).backgroundColor;
    const leave = join(pool, bar, 32);
    pool.melt.go(44, 14, 1);
    const shoulder = pool.piece({ x: x - 26, y, w: 24, h: 26, r: 24 }, black).go({ x: x - 5, h: 38, w: 22, r: 22 }, 13, 0.6);
    const hand = pool.piece({ x: x - 24, y, w: 15, h: 15, r: 15 }, black);
    // Between the two, so that a long arm does not tear.
    const arm = [0.36, 0.7].map((along) => ({ along, part: pool.piece({ x: x - 24, y, w: 11, h: 11, r: 11 }, black) }));
    const stretch = pool.each(() => arm.forEach(({ along, part }) => part.set({ x: mix(shoulder.x.at, hand.x.at, along) })));
    void pool.wait(0.1).then(() => hand.go({ x: x + REACH }, 11.5, 0.62));
    await fly(pool, drop, () => ({ x: x + REACH + 22, y }), 0.5, { bend: { x: -60, y: 36 } });

    // From here on the red is seen inside the black: a ball in a fist.
    const ball = new Spring(drop.w.at).go(14, 16, 0.6);
    pool.picture = {
        colour: rgbOf(RED),
        overPage: true,
        strokes: () => [{ x: drop.x.at, y: drop.y.at, w: ball.at, h: ball.at, r: ball.at, turn: 0, bend: 0 }],
    };
    const squeeze = pool.each((seconds) => ball.step(seconds));
    drop.paint(black).go({ w: 23, h: 23, r: 23, x: x + REACH + 10 }, 18, 0.5);
    await pool.wait(0.2);
    hand.go({ x: x - 36 }, 12.5, 1);
    drop.go({ x: middleOf(icon).x }, 12.5, 1);
    await pool.wait(0.12);
    shoulder.go({ x: x - 36, h: 28 }, 9, 1);
    await pool.wait(0.16);
    ball.go(0, 14, 1);
    await pool.wait(0.08);
    icon.animate({ transform: ["none", "scale(1.4)", "scale(.92)", "none"] }, { duration: 460, easing: "ease-out" });
    caught();
    await pool.wait(0.3);
    stretch();
    squeeze();
    pool.picture = null;
    [shoulder, hand, drop, ...arm.map(({ part }) => part)].forEach((piece) => pool.pieces.delete(piece));
    leave();
}

/** The phone's bottom bar: the drop falls into its Orders button. */
export async function intoTab(pool: Pool, drop: Drop, tab: HTMLElement, caught: () => void): Promise<void> {
    await fly(pool, drop, () => middleOf(tab), 0.46, { bend: { x: -50, y: -30 }, ease: (t) => t * t * (1.6 - 0.6 * t) });
    pool.pieces.delete(drop);
    bump(tab, 0.8);
    caught();
}
