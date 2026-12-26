// New orders where the list cannot show them: the drop opens into a red pill.
// Orders that come meanwhile fall into it, and it counts them. Pressing it opens
// the order; the pointer on it holds it open. Then it is a drop again and goes
// where the orders are.

import type { Drop } from "@/components/liquid/drop";
import type { Scene } from "@/components/liquid/stage";
import { easeOut } from "@/components/liquid/pool";
import { chipOnScreen } from "@/components/orders/flight/status-tag";
import { formatCount } from "@/lib/utils";
import { arrivalWords, bringIn, sumOf, type ArrivalWords } from "./arrival-words";
import { aWindowIsOpen } from "./loaded";
import { bump, clamp, join, shapeOf, splash } from "./moves";
import type { NewOrder, Teller } from "./new-order";
import { DROP, fall, RED, wellUp } from "./red-drop";
import { intoChip, intoSideBar, intoTab } from "./ways-out";

const WIDTH = 230;
const HEIGHT = 40;
/** Seconds it can be read, counted from the last order that came into it. */
const STAY = 3.4;

type Place = { x: number; y: number } & ({ from: "top"; chip: HTMLElement | null } | { from: "bottom" });

/** The one that is open now. */
let open: OrdersPill | null = null;

/** `drop`: one that hangs at the top already, waiting for a card that did not come. */
export async function showOnPill(scene: Scene, orders: readonly NewOrder[], teller: Teller, drop?: Drop): Promise<void> {
    const place = whereToOpen();
    if (place.from === "bottom") {
        if (drop) scene.pool.pieces.delete(drop);
        if (open) return open.take(orders);
        open = new OrdersPill(scene, orders, teller, place, scene.pool.drop({ x: place.x, y: innerHeight + DROP, w: DROP, h: DROP, r: DROP }, RED));
        return open.play();
    }
    const hanging = drop ?? (await wellUp(scene.pool, place.x));
    if (open) return open.take(orders, hanging);
    open = new OrdersPill(scene, orders, teller, place, hanging);
    return open.play();
}

class OrdersPill {
    private readonly orders: NewOrder[];
    private readonly half: number;
    private left = STAY;
    private held = false;
    private readonly button = document.createElement("button");
    /** Sets it off from what it lies on: the first card of the phone's Home is as red as it is. */
    private readonly shade = document.createElement("div");
    private words: ArrivalWords;

    constructor(
        private readonly scene: Scene,
        orders: readonly NewOrder[],
        private readonly teller: Teller,
        private readonly place: Place,
        private readonly body: Drop,
    ) {
        this.orders = [...orders];
        this.half = Math.min(WIDTH, innerWidth / 2 - 12);
        this.words = arrivalWords(this.orders, teller, "pill", this.half < WIDTH ? 0.86 : 1);
    }

    async play(): Promise<void> {
        try {
            if (this.place.from === "top") await this.fallIn(this.place.chip);
            await this.read();
        } finally {
            if (open === this) open = null;
            this.button.remove();
            this.shade.remove();
        }
        await this.goHome();
    }

    /** More orders. `hanging`: the drop they come in, if it hangs at the top already. */
    async take(orders: readonly NewOrder[], hanging?: Drop): Promise<void> {
        const { pool } = this.scene;
        this.left = STAY;
        if (this.place.from === "top") {
            const falling = hanging ? pool.drop({ x: hanging.x.at, y: hanging.y.at, w: DROP, h: DROP, r: DROP }, RED) : await wellUp(pool, this.body.x.at);
            hanging?.set({ w: 0, h: 0 });
            pool.melt.go(34, 20, 1);
            await fall(pool, falling, () => this.body.y.at - HEIGHT + 4, 2600);
            pool.pieces.delete(falling);
            splash(pool, { x: this.body.x.at, y: this.body.y.at - HEIGHT + 2 }, RED, 3, 0.8);
        }
        this.body.h.speed += 260;
        this.body.w.speed -= 420;
        this.body.y.speed += 190;
        this.left = STAY;
        this.count(orders);
    }

    private async fallIn(chip: HTMLElement | null): Promise<void> {
        const { pool } = this.scene;
        const { body } = this;
        // A drop that waited for a card in vain hangs somewhere else.
        body.go({ x: this.place.x }, 13, 1);
        if (!chip) return fall(pool, body, () => this.place.y - 12, 3000);
        // Over the chip that counts it, then out from under it.
        const row = () => chip.getBoundingClientRect();
        await fall(pool, body, () => row().top - 14, 3000);
        splash(pool, { x: body.x.at, y: row().top }, RED, 3, 0.8);
        bump(chip);
        const leave = join(pool, chip);
        pool.melt.go(44, 12, 1);
        void pool.wait(1).then(leave);
    }

    /** Opens, can be read for a while, and closes. */
    private async read(): Promise<void> {
        const { pool } = this.scene;
        const { body } = this;
        body.y.speed = 0;
        body.go({ x: this.place.x, y: this.place.y, w: this.half, h: HEIGHT, r: HEIGHT }, 13, 0.56);
        this.putWords();
        await pool.wait(0.12);
        bringIn(this.words.line);
        this.words.line.style.visibility = "";
        await new Promise<void>((done) => {
            const stop = pool.each((seconds) => {
                if (!this.held) this.left -= seconds;
                this.button.style.pointerEvents = aWindowIsOpen() ? "none" : "auto";
                if (this.left > 0) return;
                stop();
                done();
            });
        });
        if (open === this) open = null;
        this.button.style.pointerEvents = "none";
        for (const part of [this.words.line, this.shade]) part.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: "forwards" });
        await pool.wait(0.08);
        body.go({ w: 19, h: 19, r: 19 }, 15, 0.8);
        await pool.wait(0.24);
    }

    /** The words are cut off where the red ends, however it moves. */
    private putWords(): void {
        const { button, shade, words, half, body } = this;
        button.type = "button";
        button.className = "absolute left-0 top-0 block cursor-pointer overflow-hidden rounded-full";
        const holder = document.createElement("span");
        holder.className = "absolute left-1/2 top-1/2 block -translate-x-1/2 -translate-y-1/2 ps-2.5 pe-6";
        holder.dir = this.teller.dir;
        holder.style.cssText = `width:${half * 2}px;height:${HEIGHT * 2}px`;
        words.line.style.visibility = "hidden";
        holder.append(words.line);
        button.append(holder);
        button.addEventListener("pointerenter", () => (this.held = true));
        button.addEventListener("pointerleave", () => (this.held = false));
        button.addEventListener("click", () => {
            this.teller.open(this.orders.length === 1 ? this.orders[0].href : "/orders");
            this.held = false;
            this.left = 0;
        });
        shade.className = "absolute left-0 top-0 rounded-full shadow-[0_8px_26px_rgb(48_6_14/0.42)]";
        shade.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
        this.scene.below.append(shade);
        this.scene.above.append(button);
        this.scene.pool.each(() => {
            const { x, y, w, h } = body;
            for (const { style } of [button, shade]) {
                style.width = `${w.at * 2}px`;
                style.height = `${h.at * 2}px`;
                style.transform = `translate(${x.at - w.at}px,${y.at - h.at}px)`;
            }
        });
    }

    private count(orders: readonly NewOrder[]): void {
        const before = sumOf(this.orders);
        this.orders.push(...orders);
        const words = arrivalWords(this.orders, this.teller, "pill", this.half < WIDTH ? 0.86 : 1);
        this.words.line.replaceWith(words.line);
        this.words = words;
        words.line.children[1].animate([{ transform: "translateY(10px)", opacity: 0.2 }, { transform: "none", opacity: 1 }], { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" });
        const after = sumOf(this.orders);
        void this.scene.pool.tween(0.5, (t) => (words.sum.textContent = formatCount(Math.round(before + (after - before) * t))), easeOut);
    }

    private async goHome(): Promise<void> {
        const { pool } = this.scene;
        const { body, place, teller } = this;
        const landed = () => teller.landed(this.orders.length);
        const chip = place.from === "top" ? chipOnScreen("new") : null;
        const link = [...document.querySelectorAll<HTMLElement>("[data-guide='nav-orders']")].find((element) => element.offsetWidth > 0);
        const bar = link?.closest<HTMLElement>("aside");
        if (chip) {
            landed();
            return intoChip(pool, body, chip);
        }
        if (place.from === "top" && link) return bar ? intoSideBar(pool, body, bar, link, landed) : intoTab(pool, body, link, landed);
        // Under a window, or on a page without the menu, it leaves the way it came.
        landed();
        body.go({ y: place.from === "top" ? -DROP * 2 : innerHeight + DROP * 2 }, 10, 1);
        await pool.wait(0.5);
    }
}

/** Under the «جديد» chip on the orders page, at the top of any other page, at the bottom while a window is open. */
function whereToOpen(): Place {
    if (aWindowIsOpen()) return { from: "bottom", x: innerWidth / 2, y: innerHeight - HEIGHT - 24 };
    const room = Math.min(WIDTH, innerWidth / 2 - 12) + 12;
    const chip = chipOnScreen("new");
    const chipPlace = chip && shapeOf(chip.getBoundingClientRect(), 0);
    const bar = document.querySelector("aside")?.getBoundingClientRect();
    const left = bar && bar.left < innerWidth / 3 ? Math.max(0, bar.right) : 0;
    if (chip && chipPlace && chipPlace.y > 0 && chipPlace.y < innerHeight - 160) {
        return { from: "top", chip, x: clamp(chipPlace.x + 30, left + room, innerWidth - room), y: chipPlace.y + chipPlace.h + 58 };
    }
    return { from: "top", chip: null, x: (left + innerWidth) / 2, y: innerWidth < 768 ? 76 : 118 };
}
