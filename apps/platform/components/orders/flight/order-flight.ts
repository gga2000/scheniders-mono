// An order that is moved to another status travels there: its card closes into
// a small tag in the status's own colour, the tag flies to that status's chip,
// and the chip's number rolls as it lands. It answers «where did it go?» for a
// card that leaves the list the moment it is confirmed.
//
// Drawn on copies above the page, so the list itself never waits: the next
// card is already in place, and can be pressed, while the tag is in the air.
// Someone confirming one order after another gets a shorter version.

import { getStatusBadgeStyle } from "@/lib/order-format-utils";
import { cn } from "@/lib/utils";
import { springEasing } from "@scheniders/ui/motion";
import { isOrderChipId, type OrderChipId } from "@/lib/orders/order-chips";
import type { Order, OrderStatus } from "@/types/order";
import { isStill, pictureLayer } from "./card-on-page";

const FLIGHT_MS = 660;
const QUICK_MS = 400;
/** A second order this soon after the last one means the merchant is working through a list. */
const QUICK_WITHIN_MS = 1600;
/** A change that has not reached the list by now (refused, or a question is open) is not animated. */
const EXPIRES_MS = 4000;

export interface ExpectedMove {
    status: OrderStatus;
    chip: OrderChipId;
    name: string;
    at: number;
    /** Where the merchant pressed: the tag forms there. */
    from: { x: number; y: number };
}

const expected = new Map<string, ExpectedMove>();
/** Chips whose number waits for a tag that is on its way. */
const waiting = new Set<OrderChipId>();
const listeners = new Set<() => void>();
let lastFlightAt = -Infinity;
let press = { x: 0, y: 0 };

const changed = () => listeners.forEach((listener) => listener());

/** For the chips: subscribe, then ask `isAwaited`. */
export function onAwaitedChange(listener: () => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
}
export const isAwaited = (chip: string): boolean => isOrderChipId(chip) && waiting.has(chip);

/** Remembers the latest press on the page. Returns what stops it. */
export function watchPresses(): () => void {
    const remember = (event: PointerEvent) => (press = { x: event.clientX, y: event.clientY });
    window.addEventListener("pointerdown", remember, { capture: true, passive: true });
    return () => window.removeEventListener("pointerdown", remember, { capture: true });
}

/** The chip an order of this status is counted on, if it has one. */
export function chipOf(status: OrderStatus): OrderChipId | null {
    // A return awaiting pickup is confirmed work (ORDER_CHIP_PREDICATES).
    if (status === "return_pending") return "confirmed";
    return isOrderChipId(status) ? status : null;
}

/** Called when the merchant moves one order. Its card flies once the list has changed. */
export function expectMove(order: Pick<Order, "id" | "status" | "customer_name">, status: OrderStatus): void {
    const chip = chipOf(status);
    if (!chip || chip === chipOf(order.status) || isStill()) return;
    const move: ExpectedMove = { status, chip, name: order.customer_name, at: performance.now(), from: press };
    expected.set(order.id, move);
    waiting.add(chip);
    changed();
    window.setTimeout(() => {
        if (expected.get(order.id) === move) forgetMove(order.id);
    }, EXPIRES_MS);
}

export function forgetMove(orderId: string): void {
    const move = expected.get(orderId);
    if (!move) return;
    expected.delete(orderId);
    land(move.chip);
}

export const expectedMoves = (): ReadonlyMap<string, ExpectedMove> => expected;

/** `card`: a copy of the card that has left the list and the place it had; without it only the tag flies. */
export function flyMove(orderId: string, card: { copy: HTMLElement; place: DOMRect } | null): void {
    const move = expected.get(orderId);
    if (!move) return;
    expected.delete(orderId);
    const chip = chipOnScreen(move.chip);
    if (!chip) return land(move.chip);

    const now = performance.now();
    const ms = now - lastFlightAt < QUICK_WITHIN_MS ? QUICK_MS : FLIGHT_MS;
    lastFlightAt = now;

    const layer = pictureLayer("data-order-flight", 45);
    const tag = tagFor(move);
    layer.append(tag.across);

    const width = tag.face.offsetWidth;
    const height = tag.face.offsetHeight;
    const start = card
        ? {
            x: clamp(move.from.x, card.place.left + width / 2 + 16, card.place.right - width / 2 - 16),
            y: clamp(card.place.top + card.place.height / 2, 40, innerHeight - 40),
        }
        : { x: move.from.x, y: move.from.y };
    const goal = chip.getBoundingClientRect();
    // A chip that is scrolled away is still a direction: the tag leaves by the top.
    const end = { x: goal.x + goal.width / 2, y: Math.max(goal.y + goal.height / 2, -height) };

    if (card) closeCard(layer, card, move.status, start, { width, height }, ms);

    // Across and up run on their own curves; that is what bends the path.
    const lift = card ? 0.24 : 0;
    const travel: KeyframeAnimationOptions = { duration: ms * (1 - lift), delay: ms * lift, fill: "both" };
    tag.across.animate(
        { transform: [`translate3d(${start.x}px,0,0)`, `translate3d(${end.x}px,0,0)`] },
        { ...travel, easing: "cubic-bezier(.55,0,.35,1)" },
    );
    tag.up.animate(
        { transform: [`translate3d(0,${start.y}px,0)`, `translate3d(0,${end.y}px,0)`] },
        { ...travel, easing: "cubic-bezier(.5,-.18,.3,1)" },
    );
    const landing = tag.face.animate(
        card
            ? [
                { transform: "translate(-50%,-50%) scale(1.04)", opacity: 0 },
                { transform: "translate(-50%,-50%) scale(1.04)", opacity: 0, offset: 0.2 },
                { transform: "translate(-50%,-50%)", opacity: 1, offset: 0.31 },
                { transform: "translate(-50%,-50%)", opacity: 1, offset: 0.62 },
                { transform: "translate(-50%,-50%) scale(.62)", opacity: 1, offset: 0.93 },
                { transform: "translate(-50%,-50%) scale(.5)", opacity: 0 },
            ]
            : [
                { transform: "translate(-50%,-50%) scale(.5)", opacity: 0 },
                { transform: "translate(-50%,-50%)", opacity: 1, offset: 0.22 },
                { transform: "translate(-50%,-50%)", opacity: 1, offset: 0.55 },
                { transform: "translate(-50%,-50%) scale(.62)", opacity: 1, offset: 0.93 },
                { transform: "translate(-50%,-50%) scale(.5)", opacity: 0 },
            ],
        { duration: ms, fill: "both" },
    );

    window.setTimeout(() => land(move.chip), ms * 0.9);
    chip.animate({ transform: ["none", "scale(1.1)", "none"] }, { duration: 420, delay: ms * 0.88, easing: springEasing() });
    const done = () => layer.remove();
    landing.finished.then(done, done);
}

/** The card takes the status's colour and closes around the place where the tag forms. */
function closeCard(
    layer: HTMLElement,
    card: { copy: HTMLElement; place: DOMRect },
    status: OrderStatus,
    centre: { x: number; y: number },
    tag: { width: number; height: number },
    ms: number,
): void {
    const { place, copy } = card;
    const box = document.createElement("div");
    box.style.cssText = `position:absolute;left:${place.left}px;top:${place.top}px;width:${place.width}px;height:${place.height}px`;
    const flood = document.createElement("div");
    flood.className = cn(getStatusBadgeStyle(status), "border-0 ring-0 shadow-none");
    flood.style.cssText = "position:absolute;inset:0";
    box.append(copy, flood);
    layer.prepend(box);

    const left = centre.x - place.left - tag.width / 2;
    const top = centre.y - place.top - tag.height / 2;
    const shut = `inset(${top}px ${place.width - left - tag.width}px ${place.height - top - tag.height}px ${left}px round ${tag.height / 2}px)`;
    box.animate(
        [
            { clipPath: "inset(0px 0px 0px 0px round 20px)", opacity: 1, easing: "cubic-bezier(.6,0,.15,1)" },
            { clipPath: shut, opacity: 1, offset: 0.32 },
            { clipPath: shut, opacity: 0, offset: 0.36 },
            { clipPath: shut, opacity: 0 },
        ],
        { duration: ms, fill: "both" },
    );
    // The colour is full before the shape is small, so no cut-off words show at its edges.
    flood.animate([{ opacity: 0 }, { opacity: 1, offset: 0.11 }, { opacity: 1 }], { duration: ms, fill: "both" });
}

/** The status's own sign and colour with the customer's name, as the chips draw them. */
function tagFor(move: ExpectedMove) {
    const across = document.createElement("div");
    const up = document.createElement("div");
    const face = document.createElement("div");
    across.style.cssText = up.style.cssText = "position:absolute;left:0;top:0;will-change:transform";
    face.className = cn(
        "absolute flex max-w-60 items-center gap-2 rounded-full px-4 py-2 text-sm font-bold whitespace-nowrap will-change-transform",
        getStatusBadgeStyle(move.status),
        "border-0 ring-0 shadow-[0_8px_20px_-6px_rgb(0_0_0/0.28)]",
    );
    const sign = document.querySelector(`[data-chip="${move.chip}"] svg`)?.cloneNode(true);
    if (sign) face.append(sign);
    const name = document.createElement("span");
    name.className = "truncate";
    name.textContent = move.name;
    face.append(name);
    up.append(face);
    across.append(up);
    return { across, up, face };
}

/** The status's chip, or «المزيد» while the chip is folded under it. */
function chipOnScreen(chip: OrderChipId): HTMLElement | null {
    const wanted = document.querySelector<HTMLElement>(`[data-chip="${chip}"]`);
    if (wanted && wanted.offsetWidth > 0) return wanted;
    const more = document.querySelector<HTMLElement>('[aria-controls="orders-status-more"]');
    return more && more.offsetWidth > 0 ? more : null;
}

function land(chip: OrderChipId): void {
    if (waiting.delete(chip)) changed();
}

const clamp = (value: number, low: number, high: number) => (low > high ? (low + high) / 2 : Math.min(high, Math.max(low, value)));
