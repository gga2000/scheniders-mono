// An order changes its status. The status's colour floods the card, the card
// gathers into one drop, the drop turns into the status's picture and dives into
// its tab. An undo is the same way back: the drop leaves the tab and opens into
// the card. Nothing waits for it: the list has moved on already.

import { easeOut, type Cover, type Pool } from "@/components/liquid/pool";
import { rgbOf } from "@/components/liquid/colour";
import type { Drop } from "@/components/liquid/drop";
import { play } from "@/components/liquid/stage";
import type { OrderStatus } from "@/types/order";
import { bump, CARD_RADIUS, CARD_RING, cardShape, clamp, drain, fly, join, middleOf, mix, pinned, splash, type Point } from "./moves";
import { showPicture } from "./status-pictures";
import { statusLook } from "./status-look";

/** A drop on its way, and as it goes into the tab. */
const DROP = 28;
const LANDING = 15;
/** How far under the middle of a tab a drop hangs at least, so that it never lies on the row it is about to dive into. */
const UNDER_TABS = 56;
/** How much faster the short form runs, for someone who works through a list. */
const QUICK = 1.65;
/** Falls into the tab: slow at first, and still fast when it hits. */
const dive = (t: number) => t * t * (1.6 - 0.6 * t);

interface Way {
    status: OrderStatus;
    /** Its tab; without one on the screen the drop leaves by the top. */
    tab: HTMLElement | null;
    press: Point;
    quick: boolean;
    /** The drop is in: the tab may count. Called again at the end, whatever happened on the way. */
    land: () => void;
}
export interface LeavingCard {
    copy: HTMLElement;
    place: DOMRect;
    /** The card itself, when it stays in the list with its new status. */
    stays: HTMLElement | null;
}

/** `card`: a copy of the card as it was, and its place; without it a drop forms where the merchant pressed. */
export function pourAway({ status, tab, press, quick, land }: Way, card: LeavingCard | null): void {
    void play(async ({ pool, below }) => {
        try {
            if (quick) pool.rate = QUICK;
            const { fill, ink } = statusLook(status);
            const goal = () => (tab?.isConnected ? overTheTop(middleOf(tab)) : { x: press.x, y: -DROP * 2 });
            const drop = card ? await gather(pool, below, card, press, goal(), fill) : pool.drop({ ...press, w: 6, h: 6, r: 6 }, fill).go({ w: DROP, h: DROP, r: DROP }, 15, 0.6);
            const picture = showPicture(pool, drop, status, ink);
            await pool.wait(card ? 0.1 : 0.06);
            picture.open();
            await pool.wait(0.24);

            const to = goal();
            const leave = tab?.isConnected ? join(pool, tab) : undefined;
            drop.go({ w: DROP - 3, h: DROP - 3, r: DROP - 3 }, 8, 1);
            let near = false;
            await fly(pool, drop, goal, 0.46, {
                // From a tab to its neighbour it goes under the row, not over the tabs between them.
                bend: { x: (to.x - drop.x.at) * 0.14, y: drop.y.at - to.y > 120 ? -46 : 54 },
                ease: dive,
                on: (t) => {
                    if (t < 0.62 || near) return;
                    near = true;
                    pool.melt.go(34, 20, 1);
                    picture.close();
                    drop.go({ w: LANDING, h: LANDING, r: LANDING }, 14, 1);
                },
            });
            land();
            pool.picture = null;
            if (tab && to.y > 0) {
                const { height } = tab.getBoundingClientRect();
                bump(tab);
                splash(pool, { x: to.x, y: to.y - height / 2 + 3 }, fill, 4);
            }
            drop.go({ w: 3, h: 3, r: 3 }, 22, 1);
            await pool.wait(0.3);
            pool.pieces.delete(drop);
            await pool.wait(0.4);
            leave?.();
        } finally {
            land();
        }
    });
}

/** The colour floods the card from where it was pressed; then the card gathers into a drop, on the way to its tab. */
async function gather(pool: Pool, below: HTMLElement, card: LeavingCard, press: Point, goal: Point, fill: string): Promise<Drop> {
    const place = pinned(card.place);
    const box = () => cardShape(card.stays?.isConnected ? card.stays.getBoundingClientRect() : place());
    const start = box();
    const [left, right] = [start.x - start.w, start.x + start.w];
    const from = { x: clamp(press.x, left, right), y: clamp(press.y, start.y - start.h, start.y + start.h) };
    const picture = document.createElement("div");
    picture.style.cssText = `position:absolute;left:0;top:0;width:${card.place.width}px;height:${card.place.height}px`;
    picture.append(card.copy);
    below.append(picture);
    const cover: Cover = { how: "spread", box, colour: rgbOf(fill), ...from, reach: 0, wave: 0 };
    pool.cover = cover;
    const follow = pool.each(() => {
        const { x, y, w, h } = box();
        picture.style.transform = `translate(${x - w + CARD_RING}px,${y - h + CARD_RING}px)`;
    });
    const far = Math.hypot(Math.max(from.x - left, right - from.x), start.h * 2) + 30;
    await pool.tween(0.3, (t) => {
        cover.reach = far * t;
        cover.wave = 13 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 3;
    }, easeOut);
    follow();
    picture.remove();

    // Away from the buttons at once: the next card's are under the pointer now.
    const at = box();
    const rest = {
        x: mix(clamp(press.x, left + 90, right - 90), clamp(goal.x, left + 60, right - 60), 0.34),
        y: Math.max(mix(at.y, goal.y, 0.2), goal.y + UNDER_TABS),
    };
    if (!card.stays) {
        pool.cover = null;
        const drop = pool.drop({ ...at, r: CARD_RADIUS }, fill);
        drop.go({ w: DROP, x: rest.x }, 15, 0.8);
        drop.go({ h: DROP, r: DROP, y: rest.y }, 12.5, 0.66);
        drop.r.go(DROP, 16, 1);
        await pool.wait(0.24);
        return drop;
    }
    // The card stays: its colour runs off it, and a drop of it goes on alone.
    const top = Math.max(Math.min(rest.y, at.y - at.h - DROP - 14), goal.y + UNDER_TABS);
    const drop = pool.drop({ x: rest.x, y: at.y - at.h + 22, w: 30, h: 24, r: 24 }, fill);
    pool.melt.set(26);
    drop.go({ y: top, w: DROP, h: DROP, r: DROP }, 12.5, 0.6);
    void drain(pool, box, fill, 0.5).then(() => pool.melt.go(18, 14, 1));
    await pool.wait(0.24);
    return drop;
}

/** The way back: the drop leaves the tab the order was on, and opens into its card. `hidden`: the card has just come back into the list. */
export function pourHome({ status, before, tab, press, land }: Omit<Way, "quick"> & { before: OrderStatus }, card: { element: HTMLElement; place: DOMRect; hidden: boolean }): void {
    // Until the drop is there the list keeps the card's place empty.
    const hold = card.hidden ? card.element.animate({ opacity: [0, 0] }, { duration: 2500 }) : null;
    void play(async ({ pool }) => {
        try {
            const { fill, ink } = statusLook(status);
            const place = pinned(card.place);
            const box = () => cardShape(card.element.isConnected ? card.element.getBoundingClientRect() : place());
            const from = tab ? overTheTop(middleOf(tab)) : press;
            const leave = tab ? join(pool, tab) : undefined;
            tab?.animate({ transform: ["none", "scale(.92,.86)", "scale(1.04,1.06)", "none"] }, { duration: 420, easing: "ease-out" });
            const drop = pool.drop({ ...from, w: 10, h: 10, r: 10 }, statusLook(before).fill);
            pool.melt.set(34);
            drop.go({ w: DROP, h: DROP, r: DROP }, 11, 0.8).turnTo(fill);
            const picture = showPicture(pool, drop, status, ink);
            const goal = () => {
                const { x, y } = box();
                return { x: mix(from.x, x, 0.5), y: clamp(y, 40, innerHeight - 40) };
            };
            void pool.wait(0.1).then(() => {
                pool.melt.go(18, 12, 1);
                picture.open();
            });
            void pool.wait(0.4).then(() => picture.close());
            await fly(pool, drop, goal, 0.52, { bend: { x: 0, y: 30 } });
            land();
            const { x, y, w, h } = box();
            drop.go({ x, w }, 14, 0.86).go({ y, h }, 16, 0.62);
            drop.r.go(CARD_RADIUS, 18, 1);
            await pool.wait(0.34);
            pool.picture = null;
            const drained = drain(pool, box, fill, 0.46);
            pool.pieces.delete(drop);
            hold?.cancel();
            await drained;
            leave?.();
        } finally {
            hold?.cancel();
            land();
        }
    });
}

/** A tab that is scrolled away is still a direction: the drop leaves, or comes in, by the top. */
const overTheTop = ({ x, y }: Point): Point => ({ x, y: Math.max(y, -DROP) });
