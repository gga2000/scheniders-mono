// A new order arrives: a red drop falls from the top of the page. When the
// orders list is open it opens into the order's own card, and the red runs off
// it; anywhere else it opens into a pill (orders-pill.ts).

import { play, type Scene } from "@/components/liquid/stage";
import { chipOnScreen } from "@/components/orders/flight/status-tag";
import { arrivalWords, bringIn } from "./arrival-words";
import { awaitCard, type HeldCard } from "./awaited-cards";
import { aWindowIsOpen } from "./loaded";
import { bump, CARD_RADIUS, cardShape, clamp, drain, knock, middleOf, soak, splash } from "./moves";
import type { NewOrder, Teller } from "./new-order";
import { showOnPill } from "./orders-pill";
import { DROP, fall, RED, wellUp } from "./red-drop";

/** More at once and the list is only red: the others just come in. */
const MOST_CARDS = 3;
/** Side by side at the top, not in one another. */
const APART = 170;
/** The list draws a new order within this time, or it is not one for this list. */
const PATIENCE_MS = 950;
/** Seconds the order can be read on the red. */
const STAY = 1.15;

let onCards = 0;

/** `inList`: the page shows a list that new orders come into. */
export function arrive(orders: readonly NewOrder[], teller: Teller, inList: boolean): void {
    const [{ id }] = orders;
    if (!inList || orders.length > 1 || id === null || aWindowIsOpen()) return void play((scene) => showOnPill(scene, orders, teller));
    if (onCards >= MOST_CARDS) return;
    const place = onCards++;
    void play((scene) => openIntoCard(scene, orders[0], id, teller, place)).finally(() => onCards--);
}

async function openIntoCard(scene: Scene, order: NewOrder, id: string, teller: Teller, place: number): Promise<void> {
    const { pool } = scene;
    const list = document.querySelector("[data-order-row]")?.parentElement;
    const coming = awaitCard(id, PATIENCE_MS);
    const middle = list ? middleOf(list).x : innerWidth / 2;
    const drop = await wellUp(pool, middle + [0, -APART, APART][place]);
    const card = await coming;
    if (!card) return showOnPill(scene, [order], teller, drop);
    try {
        const box = () => cardShape(card.element.getBoundingClientRect());
        // The cards of a grid are not all under the middle.
        const lane = box();
        const room = lane.w - DROP * 2;
        drop.go({ x: clamp(drop.x.at, lane.x - room, lane.x + room) }, 9, 1);
        await fall(pool, drop, () => box().y - box().h + 6);
        const { x, y, w, h } = box();
        // It hits the place the list has made for it, flat, and runs out to the edges.
        drop.y.speed = 0;
        drop.set({ w: 40, h: 16, r: 16 });
        drop.go({ x, w }, 13.5, 0.8).go({ y, h }, 15, 0.52);
        drop.r.go(CARD_RADIUS, 20, 1);
        splash(pool, { x: drop.x.at, y: y - h }, RED, 5, 1.15);
        knock(card.element);
        const chip = chipOnScreen("new");
        if (chip) bump(chip, 0.7);
        await pool.wait(0.32);
        await read(scene, order, teller, card, () => pool.pieces.delete(drop));
    } finally {
        card.show();
    }
}

/** The order's words on the red of its card, and the card itself as the red runs off. `covered`: the red has the card's shape now. */
async function read({ pool, above }: Scene, order: NewOrder, teller: Teller, card: HeldCard, covered: () => void): Promise<void> {
    const box = () => cardShape(card.element.getBoundingClientRect());
    const { w, h } = box();
    const { line } = arrivalWords([order], teller, "card", clamp(Math.min(h / 76, w / 460), 0.5, 1));
    const slab = document.createElement("div");
    slab.className = "absolute left-0 top-0";
    slab.style.cssText = `width:${w * 2}px;height:${h * 2}px;padding:0 ${Math.min(38, w * 0.08)}px`;
    slab.append(line);
    const follow = pool.each(() => {
        const now = box();
        slab.style.transform = `translate(${now.x - now.w}px,${now.y - now.h}px)`;
    });
    above.append(slab);
    bringIn(line);
    try {
        await pool.wait(0.34);
        soak(pool, box, RED);
        covered();
        card.show();
        await pool.wait(STAY);
        await drain(pool, box, RED, 0.62, (reach) => {
            const now = box();
            slab.style.clipPath = `inset(0 ${clamp(now.x + now.w - reach, 0, now.w * 2)}px 0 0)`;
        });
    } finally {
        follow();
        slab.remove();
    }
}
