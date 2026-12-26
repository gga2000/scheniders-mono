// An order that is moved to another status travels there: the status's colour
// floods its card, the card gathers into a drop, the drop dives into that
// status's chip, and the chip's number rolls as it lands. It answers «where did
// it go?» for a card that leaves the list the moment it is confirmed. An undo is
// the same way back: the drop leaves the chip and opens into the card.
//
// The liquid is components/orders/liquid. Until it has loaded, on a device that
// cannot paint it and while a window is open, the flight is a plain one: the
// card closes into a small tag in the status's colour, and the tag flies.
//
// Drawn on copies above the page, so the list itself never waits: the next
// card is already in place, and can be pressed, while the order is in the air.
// Someone confirming one order after another gets a shorter version.

import { springEasing } from "@scheniders/ui/motion";
import type { OrderChipId } from "@/lib/orders/order-chips";
import type { Order, OrderStatus } from "@/types/order";
import { aWindowIsOpen, liquidNow } from "@/components/orders/liquid/loaded";
import { awaitOn, land } from "./awaited-chips";
import { closeCard, openCard } from "./card-door";
import { isStill, pictureLayer } from "./card-on-page";
import { centreOf, chipOf, chipOnScreen, tagFor, type Point } from "./status-tag";

const FLIGHT_MS = 660;
const QUICK_MS = 400;
/** A second order this soon after the last one means the merchant is working through a list. */
const QUICK_WITHIN_MS = 1600;
/** How much of a flight home is the way, before the card opens. */
const WAY = 0.6;
/** How far under the status chips the tag goes when it only changes chip. */
const HOP = 44;
/** A change that has not been saved by now is not animated. */
const EXPIRES_MS = 4000;
/** The list draws a change a moment after it is saved, at the latest. */
const LIST_IS_LATE_MS = 300;

export interface ExpectedMove {
    id: string;
    name: string;
    /** The status it takes, and the chip that counts it there. */
    status: OrderStatus;
    chip: OrderChipId;
    /** The status it had. */
    before: OrderStatus;
    /** It goes straight back to where its last flight began. */
    undo: boolean;
    /** Where the merchant pressed. */
    press: Point;
}

const expected = new Map<string, ExpectedMove>();
/** Each order's last move on this visit, by which an undo is known. */
const lastMoves = new Map<string, { from: OrderStatus; to: OrderStatus }>();
let lastFlightAt = -Infinity;
let press: Point = { x: 0, y: 0 };

/** Remembers the latest press on the page. Returns what stops it. */
export function watchPresses(): () => void {
    const remember = (event: PointerEvent) => (press = { x: event.clientX, y: event.clientY });
    window.addEventListener("pointerdown", remember, { capture: true, passive: true });
    return () => window.removeEventListener("pointerdown", remember, { capture: true });
}

/**
 * Called when the merchant moves one order; its card flies once the list has
 * changed. Returns what to call with the answer of the save. Saved with nothing
 * to show in the list (another tab is open), the tag goes on its own.
 */
export function expectMove(order: Pick<Order, "id" | "status" | "customer_name">, status: OrderStatus): (saved: boolean) => void {
    const chip = chipOf(status);
    if (!chip || chip === chipOf(order.status) || isStill()) return () => undefined;
    const last = lastMoves.get(order.id);
    const move: ExpectedMove = {
        id: order.id,
        name: order.customer_name,
        status,
        chip,
        before: order.status,
        undo: last?.from === status && last.to === order.status,
        press,
    };
    lastMoves.set(order.id, { from: order.status, to: status });
    expected.set(order.id, move);
    awaitOn(chip);
    window.setTimeout(() => forgetMove(move), EXPIRES_MS);
    return (saved) => {
        if (saved) window.setTimeout(() => flyAway(move, null), LIST_IS_LATE_MS);
        else forgetMove(move);
    };
}

export const expectedMoves = (): readonly ExpectedMove[] => [...expected.values()];

export function forgetMove(move: ExpectedMove): void {
    if (take(move)) land(move.chip);
}

/** False when it has flown already, or a newer move of the same order replaced it. */
function take(move: ExpectedMove): boolean {
    return expected.get(move.id) === move && expected.delete(move.id);
}

/** The liquid moves, unless a window would be painted over. */
const liquid = () => (aWindowIsOpen() ? null : liquidNow());

/** A copy of the card as it was, and the place it had. `stays`: the card itself, still in the list with its new status. */
export interface MovedCard {
    copy: HTMLElement;
    place: DOMRect;
    stays: HTMLElement | null;
}

/** Without a card in view only the drop, or the tag, flies. */
export function flyAway(move: ExpectedMove, card: MovedCard | null): void {
    if (!take(move)) return;
    const chip = chipOnScreen(move.chip);
    if (!chip) return land(move.chip);

    const quick = isQuick();
    const pour = liquid()?.pourAway;
    if (pour) return pour({ status: move.status, tab: chip, press: startOf(move), quick, land: () => land(move.chip) }, card);
    flyTag(move, chip, card?.stays ? null : card, quick ? QUICK_MS : FLIGHT_MS);
}

/** The merchant's press; an undo starts from the chip the order was on. */
function startOf(move: ExpectedMove): Point {
    const left = move.undo ? chipOnScreen(chipOf(move.before)) : null;
    return left ? centreOf(left) : move.press;
}

function flyTag(move: ExpectedMove, chip: HTMLElement, card: MovedCard | null, ms: number): void {
    const layer = pictureLayer("data-order-flight", 45);
    const tag = tagFor(move.status, move.name);
    layer.append(tag.across);
    const width = tag.face.offsetWidth;
    const height = tag.face.offsetHeight;

    const start = card
        ? { x: clamp(move.press.x, card.place.left + width / 2 + 16, card.place.right - width / 2 - 16), y: middleInView(card.place) }
        : startOf(move);
    const goal = centreOf(chip);
    if (card) closeCard(layer, card, move.status, { centre: start, width, height }, ms);

    const lift = card ? 0.24 : 0;
    travel(tag, start, { x: goal.x, y: overTheTop(goal.y, height) }, { duration: ms * (1 - lift), delay: ms * lift }, ["cubic-bezier(.55,0,.35,1)", "cubic-bezier(.5,-.18,.3,1)"]);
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
    removeAfter(landing, layer);
}

/** `hidden`: the card has just come back into the list, and shows only once the drop, or the tag, is there. */
export function flyHome(move: ExpectedMove, card: { element: HTMLElement; place: DOMRect; hidden: boolean }): void {
    if (!take(move)) return;
    const pour = liquid()?.pourHome;
    const { status, before, press } = move;
    if (pour) return pour({ status, before, tab: chipOnScreen(chipOf(before)), press, land: () => land(move.chip) }, card);
    // An undo is one press on purpose, however soon it comes: it always takes its time.
    const ms = FLIGHT_MS;
    const layer = pictureLayer("data-order-flight", 45);
    const tag = tagFor(move.before, move.name);
    layer.append(tag.across);
    const width = tag.face.offsetWidth;
    const height = tag.face.offsetHeight;

    const left = chipOnScreen(chipOf(move.before));
    const from = left ? centreOf(left) : move.press;
    const centre = { x: card.place.left + card.place.width / 2, y: middleInView(card.place) };
    travel(tag, { x: from.x, y: overTheTop(from.y, height) }, centre, { duration: ms * WAY }, ["cubic-bezier(.65,0,.45,1)", "cubic-bezier(.7,0,.5,1.18)"]);
    const landing = tag.face.animate(
        [
            { transform: "translate(-50%,-50%) scale(.5)", opacity: 0 },
            { transform: "translate(-50%,-50%) scale(.62)", opacity: 1, offset: 0.08 },
            { transform: "translate(-50%,-50%)", opacity: 1, offset: 0.36 },
            { transform: "translate(-50%,-50%)", opacity: 1, offset: WAY },
            { transform: "translate(-50%,-50%) scale(1.04)", opacity: 0, offset: WAY + 0.09 },
            { transform: "translate(-50%,-50%) scale(1.04)", opacity: 0 },
        ],
        { duration: ms, fill: "both" },
    );
    left?.animate({ transform: ["none", "scale(.94)", "none"] }, { duration: 300, easing: "ease-out" });
    openCard(layer, card, move.before, { centre, width, height }, { delay: ms * WAY, ms: ms * (1 - WAY) });
    window.setTimeout(() => land(move.chip), ms * WAY);
    removeAfter(landing, layer);
}

/** Across and up run on their own curves; that is what bends the path. */
function travel(tag: { across: HTMLElement; up: HTMLElement }, from: Point, to: Point, timing: KeyframeAnimationOptions, [across, up]: [string, string]): void {
    const level = Math.abs(to.y - from.y) < HOP;
    tag.across.animate({ transform: [`translate3d(${from.x}px,0,0)`, `translate3d(${to.x}px,0,0)`] }, { ...timing, easing: across, fill: "both" });
    tag.up.animate(
        // From one chip to another the tag goes under the row, not over the chips between them.
        level
            ? { transform: [from.y, from.y + HOP, to.y].map((y) => `translate3d(0,${y}px,0)`), easing: ["cubic-bezier(.3,.6,.6,1)", "cubic-bezier(.4,0,.7,.4)"] }
            : { transform: [`translate3d(0,${from.y}px,0)`, `translate3d(0,${to.y}px,0)`], easing: up },
        { ...timing, fill: "both" },
    );
}

function removeAfter(landing: Animation, layer: HTMLElement): void {
    const done = () => layer.remove();
    landing.finished.then(done, done);
}

/** Whether this one follows the last so soon that the merchant is working through a list. */
function isQuick(): boolean {
    const now = performance.now();
    const quick = now - lastFlightAt < QUICK_WITHIN_MS;
    lastFlightAt = now;
    return quick;
}

/** A chip that is scrolled away is still a direction: the tag leaves, or comes in, by the top. */
const overTheTop = (y: number, height: number) => Math.max(y, -height);
const middleInView = (place: DOMRect) => clamp(place.top + place.height / 2, 40, innerHeight - 40);
const clamp = (value: number, low: number, high: number) => (low > high ? (low + high) / 2 : Math.min(high, Math.max(low, value)));
