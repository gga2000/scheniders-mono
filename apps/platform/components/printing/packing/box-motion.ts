// The packing box's movements: a photo is thrown from its line into the box, and
// the shut box goes up to its order in the list while the next one takes its
// place. Each one ends in what the page already shows, so cutting it short at any
// moment leaves the right picture.
//
// A thrown piece is the one that stands in the box, drawn elsewhere for a moment.
// It is part of the box's own 3D scene, so it passes over the flaps and goes down
// behind the front wall by itself.

import { PARCEL_VIEW } from "@scheniders/sections/helpers/parcel";
import { EASE_MOVE, springEasing } from "@scheniders/ui/motion";
import type { BoxPiece } from "./box-state";

/** A piece is drawn as large as its photo in the list, so it leaves there sharp; in the box it is this much smaller. */
export const PIECE = 240;
const IN_BOX = 62 / PIECE;

const THROW_MS = 680;
/** Between two pieces of one line. */
const EVERY_MS = 110;
const DIP_MS = 300;
const SINK_MS = 260;
const TO_LIST_MS = 520;
/** The thank-you page takes its time over the closing; a packer has the next parcel in hand. */
const SHUT_RATE = 1.7;

/** Where the pieces stand, from the back of the box to its front: px from its middle, and a lean in degrees. */
const SEATS = [
    { x: -31, y: -36, z: -34, lean: -5 },
    { x: 30, y: -41, z: -28, lean: 4 },
    { x: -4, y: -35, z: -8, lean: -3 },
    { x: -36, y: -33, z: 12, lean: 5 },
    { x: 35, y: -37, z: 18, lean: -4 },
    { x: 3, y: -31, z: 34, lean: 2 },
] as const;
/** Older pieces than these stand right behind a newer one, unseen. */
export const MOST_PIECES = SEATS.length * 2;
/** How far a piece goes down, out of the way of the flaps. */
const SINK = 44;

interface Point {
    x: number;
    y: number;
    z: number;
}

const placed = (at: Point, turn: Point, scale: number) =>
    `translate3d(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px,${at.z.toFixed(1)}px) rotateY(${turn.y.toFixed(2)}deg) rotateX(${turn.x.toFixed(2)}deg) rotate(${turn.z.toFixed(2)}deg) scale(${scale.toFixed(3)})`;

const seatOf = (piece: BoxPiece) => SEATS[piece.n % SEATS.length];

/** Where a piece stands: showing over the edge, or down under the flaps. */
export function standing(piece: BoxPiece, sunk: boolean): string {
    const { x, y, z, lean } = seatOf(piece);
    return placed({ x, y: sunk ? y + SINK : y, z }, { x: 0, y: 0, z: lean }, IN_BOX);
}

const STEPS = 20;
/** The top of the throw, clear of the open flaps. */
const APEX = -164;
/** Shares of the time: from here on it falls, from here on it is over its place, and until here it stays flat as it lay on the page. */
const FALLS = 0.55;
const OVER = 0.86;
const FLAT = 0.14;
/** Pieces of one line wait this far behind each other, or they would cut through one another as they turn. */
const BEHIND = 26;

const mix = (from: number, to: number, share: number) => from + (to - from) * share;
/** How far `t` is on its way from one share of the time to another. */
const part = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));
/** Starts and stops softly, a little quicker to leave than to arrive. */
const glide = (t: number) => (1 - Math.cos(Math.PI * t ** 0.85)) / 2;

/** A point of the page, in px from the box's middle, as it lies from inside the turned box. */
function fromPage({ x, y, z }: Point): Point {
    const across = (-PARCEL_VIEW.turnY * Math.PI) / 180;
    const down = (-PARCEL_VIEW.turnX * Math.PI) / 180;
    const depth = y * Math.sin(down) + z * Math.cos(down);
    return { x: x * Math.cos(across) + depth * Math.sin(across), y: y * Math.cos(down) - z * Math.sin(down), z: depth * Math.cos(across) - x * Math.sin(across) };
}

/** From flat on the page, `dx`/`dy` px from the box's middle, over its edge and down to its place inside. */
export function throwPath(from: { dx: number; dy: number; scale: number }, piece: BoxPiece): Keyframe[] {
    const seat = seatOf(piece);
    // Farther from the eye and larger by as much, it looks the same.
    const back = piece.copy * BEHIND;
    const far = 1 + back / PARCEL_VIEW.eye;
    const start = fromPage({ x: from.dx * far, y: (from.dy + PARCEL_VIEW.above) * far - PARCEL_VIEW.above, z: -back });
    return Array.from({ length: STEPS + 1 }, (_, step) => {
        const t = step / STEPS;
        const over = glide(part(t, 0, OVER));
        const turned = glide(part(t, FLAT, OVER));
        const at = {
            x: mix(start.x, seat.x, over),
            y: mix(mix(start.y, APEX, glide(part(t, 0, FALLS))), seat.y, part(t, FALLS, 1) ** 2),
            z: mix(start.z, seat.z, over),
        };
        const turn = { x: mix(-PARCEL_VIEW.turnX, 0, turned), y: mix(-PARCEL_VIEW.turnY, 0, turned), z: mix(0, seat.lean, turned) };
        return { transform: placed(at, turn, mix(from.scale * far, IN_BOX, over)) };
    });
}

/** Throws these pieces in from their lines' photos; the box gives a little under each. */
export function throwIn(stage: HTMLElement, pieces: readonly BoxPiece[]): void {
    const box = stage.querySelector<HTMLElement>(".bk-parcel-box");
    if (!box) return;
    // It has no size of its own: this is the middle of the box.
    const middle = box.getBoundingClientRect();
    for (const piece of pieces) {
        const element = stage.querySelector<HTMLElement>(`[data-piece="${piece.n}"]`);
        const photo = document.querySelector(`[data-pack-line="${CSS.escape(piece.lineKey)}"]`);
        if (!element || !photo) continue;
        const { left, top, width, height } = photo.getBoundingClientRect();
        // The lines of a long order run on below the window: a photo down there leaves from its edge.
        const view = photo.closest("main")?.getBoundingClientRect();
        const seen = view ? Math.max(view.top, Math.min(top, view.bottom - height)) : top;
        const from = { dx: left + width / 2 - middle.left, dy: seen + height / 2 - middle.top, scale: width / PIECE };
        const delay = piece.copy * EVERY_MS;
        element.animate(throwPath(from, piece), { duration: THROW_MS, delay, fill: "backwards" });
        box.animate([{ transform: "translateY(0)" }, { transform: "translateY(4px)", offset: 0.25 }, { transform: "translateY(-1px)", offset: 0.6 }, { transform: "translateY(0)" }], {
            duration: DIP_MS, delay: delay + THROW_MS - 30, composite: "add", easing: "ease-out",
        });
    }
}

/** When everything that moves in the box now has come to rest. */
export function atRest(stage: HTMLElement): Promise<unknown> {
    return Promise.allSettled(stage.getAnimations({ subtree: true }).map((animation) => animation.finished));
}

/** For a box that was just told to shut: its pieces go down while it is taped and labelled. Returns what cuts it short. */
export function shutBox(stage: HTMLElement, onShut: () => void): () => void {
    let live = true;
    for (const shutting of stage.getAnimations({ subtree: true })) shutting.updatePlaybackRate(SHUT_RATE);
    for (const element of stage.querySelectorAll<HTMLElement>("[data-piece]")) {
        const down = element.style.transform;
        element.animate([{ transform: `translateY(${-SINK}px) ${down}` }, { transform: `translateY(0) ${down}` }], { duration: SINK_MS, easing: "cubic-bezier(.5,0,.6,1)" });
    }
    void atRest(stage).then(() => {
        if (live) onShut();
    });
    return () => {
        live = false;
    };
}

/** The shut box goes up to its order's row, whose tick answers. Returns what cuts it short. */
export function sendToList(stage: HTMLElement, orderId: string, onAway: () => void): () => void {
    const row = document.querySelector(`[data-pack-row="${CSS.escape(orderId)}"]`);
    const tick = row?.firstElementChild;
    const list = row?.parentElement;
    let trip: Animation;
    if (tick && list) {
        const goal = tick.getBoundingClientRect();
        const box = stage.getBoundingClientRect();
        const dx = goal.left + goal.width / 2 - (box.left + box.width / 2);
        // A list that is scrolled down hides its first row: the box goes to its upper edge.
        const dy = Math.max(goal.top, list.getBoundingClientRect().top) + goal.height / 2 - (box.top + box.height / 2);
        trip = stage.animate(
            [
                { transform: "none", opacity: 1 },
                { transform: `translate(${dx * 0.9}px,${dy * 0.94}px) scale(.16)`, opacity: 1, offset: 0.84 },
                { transform: `translate(${dx}px,${dy}px) scale(.07)`, opacity: 0 },
            ],
            { duration: TO_LIST_MS, easing: `cubic-bezier(${EASE_MOVE.join(",")})`, fill: "forwards" },
        );
        tick.animate({ transform: ["none", "scale(1.35)", "none"] }, { duration: 420, delay: TO_LIST_MS * 0.86, easing: springEasing() });
    } else {
        // Undone meanwhile: it has no row to go to.
        trip = stage.animate({ opacity: [1, 0] }, { duration: SINK_MS, fill: "forwards" });
    }
    void trip.finished.then(onAway, () => undefined);
    return () => trip.cancel();
}
