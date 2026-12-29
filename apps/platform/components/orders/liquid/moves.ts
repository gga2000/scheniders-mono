// What the moves of orders have in common: flying to a part of the page,
// splashing into it, and the part's own reaction.

import { rgbOf } from "@/components/liquid/colour";
import type { Drop } from "@/components/liquid/drop";
import { inOut, type Cover, type Pool } from "@/components/liquid/pool";
import type { Shape } from "@/components/liquid/piece";
import { springEasing } from "@scheniders/ui/motion";

export const CARD_RADIUS = 20;
/** The coloured ring some cards have stands this far outside them. */
export const CARD_RING = 2;

export interface Point {
    x: number;
    y: number;
}
export const clamp = (value: number, low: number, high: number): number => (low > high ? (low + high) / 2 : Math.min(high, Math.max(low, value)));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** An element's place as the liquid measures: from its middle. */
export function shapeOf(place: DOMRect, r: number): Shape {
    return { x: place.left + place.width / 2, y: place.top + place.height / 2, w: place.width / 2, h: place.height / 2, r };
}
export function cardShape({ x, y, width, height }: DOMRect): Shape {
    return shapeOf(new DOMRect(x - CARD_RING, y - CARD_RING, width + CARD_RING * 2, height + CARD_RING * 2), CARD_RADIUS + CARD_RING);
}
export function middleOf(element: Element): Point {
    const { x, y } = shapeOf(element.getBoundingClientRect(), 0);
    return { x, y };
}
/** A place on the page as it was, which moves with the page when it is scrolled. */
export function pinned(place: DOMRect): () => DOMRect {
    const { scrollX: x, scrollY: y } = window;
    return () => new DOMRect(place.left + x - window.scrollX, place.top + y - window.scrollY, place.width, place.height);
}

/** The liquid melts into this part of the page until the returned call. */
export function join(pool: Pool, part: HTMLElement, r?: number): () => void {
    pool.joined.set(part, { colour: rgbOf(getComputedStyle(part).backgroundColor), r });
    return () => void pool.joined.delete(part);
}

/** A box full of colour. */
export function soak(pool: Pool, box: () => Shape, colour: string): Cover {
    return (pool.cover = { how: "drain", box, colour: rgbOf(colour), x: 0, y: 0, reach: innerWidth * 2, wave: 9 });
}

/** A box full of colour, which runs off to the left. `on` gets how far right it still reaches. */
export async function drain(pool: Pool, box: () => Shape, colour: string, seconds: number, on?: (reach: number) => void): Promise<void> {
    const cover = soak(pool, box, colour);
    await pool.tween(
        seconds,
        (t) => {
            const { x, w } = box();
            cover.reach = mix(x + w + 24, x - w - 24, t);
            on?.(cover.reach);
        },
        inOut,
    );
    if (pool.cover === cover) pool.cover = null;
}

/** Along a bend from where the drop is to `to`, which may move meanwhile. `bend`: how far the way's middle is pushed aside. */
export function fly(
    pool: Pool,
    drop: Drop,
    to: () => Point,
    seconds: number,
    { bend, ease = inOut, on }: { bend: Point; ease?: (t: number) => number; on?: (t: number) => void },
): Promise<void> {
    const from = { x: drop.x.at, y: drop.y.at };
    return pool.tween(
        seconds,
        (t) => {
            const goal = to();
            const middle = { x: mix(from.x, goal.x, 0.5) + bend.x, y: mix(from.y, goal.y, 0.5) + bend.y };
            const along = (axis: "x" | "y") => (1 - t) ** 2 * from[axis] + 2 * t * (1 - t) * middle[axis] + t * t * goal[axis];
            drop.x.set(along("x"));
            drop.y.set(along("y"));
            on?.(t);
        },
        ease,
    );
}

/** Small drops are thrown up, and fall back into where they came from. */
export function splash(pool: Pool, at: Point, colour: string, count: number, strength = 1): void {
    for (let i = 0; i < count; i++) {
        const r = (3 + ((i * 7) % 4)) * Math.min(1, strength);
        const bead = pool.piece({ ...at, w: r, h: r, r }, colour);
        const across = ((i - (count - 1) / 2) * 95 + (i % 2 ? 22 : -14)) * strength;
        let up = -(250 + ((i * 83) % 130)) * strength;
        const stop = pool.each((seconds) => {
            up += 1150 * seconds;
            bead.x.set(bead.x.at + across * seconds);
            bead.y.set(bead.y.at + up * seconds);
            if (up < 0 || bead.y.at < at.y + 2) return;
            stop();
            pool.pieces.delete(bead);
        });
    }
}

/** A tab swallows a drop: it swells, and its neighbours feel it. */
export function bump(tab: HTMLElement, strength = 1): void {
    const wide = 0.09 * strength;
    const high = 0.16 * strength;
    tab.animate(
        { transform: ["none", `scale(${1 + wide},${1 + high})`, `scale(${1 - wide * 0.3},${1 - high * 0.35})`, "none"], offset: [0, 0.26, 0.62, 1] },
        { duration: 520, easing: "ease-out" },
    );
    const row = [...(tab.parentElement?.children ?? [])];
    const place = row.indexOf(tab);
    row.forEach((other, i) => {
        const far = Math.abs(i - place);
        if (far === 0 || far > 3) return;
        const push = (Math.sign(i - place) * 5 * strength) / far;
        other.animate({ transform: ["none", `translateX(${push}px)`, "none"] }, { duration: 460, delay: far * 24, easing: springEasing() });
    });
}

/** What stands under a card that has just landed feels it, the nearest the most. */
export function knock(card: HTMLElement): void {
    const row = card.closest<HTMLElement>("[data-order-row]");
    const top = card.getBoundingClientRect().top;
    const under = [...(row?.parentElement?.children ?? [])]
        .map((element) => ({ element, y: element.getBoundingClientRect().top }))
        .filter(({ element, y }) => element !== row && y > top && y < innerHeight)
        .sort((a, b) => a.y - b.y);
    under.forEach(({ element }, i) => {
        const push = 9 / (1 + i * 0.4);
        // `translate`: the list keeps each row's place in `transform`.
        element.animate({ translate: ["0 0", `0 ${push}px`, `0 ${-push * 0.25}px`, "0 0"], offset: [0, 0.3, 0.65, 1] }, { duration: 460, delay: i * 45, easing: "ease-out" });
    });
}
