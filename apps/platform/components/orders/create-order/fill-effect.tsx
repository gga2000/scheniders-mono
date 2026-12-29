"use client";

import { useLayoutEffect, useRef } from "react";

/** The fields voice and the screenshot reader fill, in the order the light visits them. */
export const FILL_ORDER = [
    "source",
    "customer_name",
    "phone",
    "secondary_phone",
    "city",
    "address_details",
    "payment_status",
    "delivery_slot",
    "items",
    "notes",
    "internal_notes",
] as const;
export type FillField = (typeof FILL_ORDER)[number];

/** Where a fill came from: the light leaves from that chip, marked [data-fill-origin]. */
export type FillSource = "voice" | "image" | "paste";

/** Each voice or screenshot fill gets a new run number; the light plays once per run. */
export interface AutoFill {
    run: number;
    source: FillSource;
    fields: FillField[];
}

export const NO_FILL: AutoFill = { run: 0, source: "voice", fields: [] };

/** The fields a fill wrote (non-empty values), in FILL_ORDER. */
export function filledFields(values: Partial<Record<FillField, string | undefined>>): FillField[] {
    return FILL_ORDER.filter((field) => (values[field]?.trim() ?? "") !== "");
}

/** The light appears on the chip, */
const BLOOM_MS = 140;
/** hops from field to field (longer hops take longer, within these), */
const HOP_MIN_MS = 170;
const HOP_MAX_MS = 320;
/** and melts into the last one. */
const FADE_MS = 280;
/** A field starts to clear just before the light touches it. */
const LEAD_MS = 40;
/** Its words come out of the blur from where the light landed, */
const CLEAR_MS = 460;
/** while its edge glows and ripples out. */
const RING_MS = 700;
/** The trail: three fading copies of the light, each a moment behind. */
const TRAIL_LAG_MS = [16, 32, 48];
const SAMPLES_PER_HOP = 12;

export interface Point {
    x: number;
    y: number;
}

/** How long the light takes to hop `distance` pixels. */
export function hopMs(distance: number): number {
    return Math.round(Math.min(HOP_MAX_MS, Math.max(HOP_MIN_MS, 130 + distance * 0.42)));
}

/** A point on the soft arc from a to b (t from 0 to 1). The arc bows upward, like a light tossed across. */
export function arcPoint(a: Point, b: Point, t: number): Point {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy) || 1;
    // The side of the line that faces up the screen.
    const side = dx > 0 ? -1 : 1;
    const bow = Math.min(44, length * 0.22);
    const bend = { x: (a.x + b.x) / 2 + side * (-dy / length) * bow, y: (a.y + b.y) / 2 + side * (dx / length) * bow };
    const u = 1 - t;
    return { x: u * u * a.x + 2 * u * t * bend.x + t * t * b.x, y: u * u * a.y + 2 * u * t * bend.y + t * t * b.y };
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const tenth = (value: number) => Math.round(value * 10) / 10;

function frame(point: Point, scale: number, opacity: number, offset: number): Keyframe {
    return { offset, opacity, transform: `translate(${tenth(point.x)}px, ${tenth(point.y)}px) scale(${Math.round(scale * 100) / 100})` };
}

/** The light appears on the chip. */
export function bloomFrames(at: Point): Keyframe[] {
    return [frame(at, 0.2, 0, 0), frame(at, 1, 1, 1)];
}

/** Where the light rests once it has landed: a little swollen. */
const LANDED_SCALE = 1.22;

/**
 * One hop along the soft arc from a to b, sampled so it runs on the
 * compositor: smaller mid-hop, swelling as it lands. `fromLanding` starts it
 * at the swell the last landing left it with.
 */
export function hopFrames(a: Point, b: Point, fromLanding: boolean): Keyframe[] {
    const leaving = fromLanding ? LANDED_SCALE - 1 : 0;
    return Array.from({ length: SAMPLES_PER_HOP + 1 }, (_, step) => {
        const u = step / SAMPLES_PER_HOP;
        const scale = 1 - 0.2 * Math.sin(Math.PI * u) + leaving * (1 - u) ** 4 + (LANDED_SCALE - 1) * u ** 6;
        return frame(arcPoint(a, b, easeInOut(u)), scale, 1, u);
    });
}

/** The light melts into the last field. */
export function fadeFrames(at: Point): Keyframe[] {
    return [frame(at, LANDED_SCALE, 1, 0), frame(at, 1.5, 0.6, 0.4), frame(at, 2.1, 0, 1)];
}

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** True when the control lines its words up on the right. */
function alignedRight({ direction, textAlign }: CSSStyleDeclaration): boolean {
    if (textAlign === "right" || textAlign === "left") return textAlign === "right";
    if (textAlign === "end") return direction !== "rtl";
    return direction === "rtl";
}

const FIRST_LETTER = /\p{L}/u;
const ARABIC_LETTER = /[؀-ۿ]/;

/** True when the words start with an Arabic letter, so they read from the right. */
function readsFromRight(text: string): boolean {
    const letter = text.match(FIRST_LETTER)?.[0];
    return letter !== undefined && ARABIC_LETTER.test(letter);
}

function controlText(control: Control): string {
    return control instanceof HTMLSelectElement ? (control.selectedOptions[0]?.text ?? "") : control.value;
}

/** A computed length in pixels; 0 when the browser gives none. */
const px = (value: string) => parseFloat(value) || 0;

function textWidth(text: string, font: string): number {
    const context = document.createElement("canvas").getContext("2d");
    if (!context) return 0;
    context.font = font;
    return context.measureText(text).width;
}

/**
 * Where the control's words sit on screen and which way they read. The app is
 * LTR, so Arabic words usually sit on the left yet start at their right end.
 */
interface Words {
    left: number;
    right: number;
    rtl: boolean;
}

function wordsOf(control: Control, box: DOMRect, style: CSSStyleDeclaration): Words | null {
    const text = controlText(control);
    if (!text) return null;
    const padLeft = px(style.paddingLeft) + px(style.borderLeftWidth);
    const padRight = px(style.paddingRight) + px(style.borderRightWidth);
    const width = Math.min(textWidth(text, `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`), box.width - padLeft - padRight);
    const left = alignedRight(style) ? box.right - padRight - width : box.left + padLeft;
    return { left, right: left + width, rtl: readsFromRight(text) };
}

/** The strip of the screen the scroll area shows. */
interface View {
    top: number;
    bottom: number;
}

const inView = (rect: DOMRect, view: View) => rect.height > 0 && rect.bottom > view.top + 6 && rect.top < view.bottom - 6;

interface Edges {
    top: number;
    right: number;
    bottom: number;
    left: number;
}

/** CSS `inset` that lays `edges` over `frame`, for an absolutely placed child of frame. */
function insetWithin(frame: DOMRect, edges: Edges): string {
    return `${edges.top - frame.top}px ${frame.right - edges.right}px ${frame.bottom - edges.bottom}px ${edges.left - frame.left}px`;
}

interface Landing {
    ring: HTMLElement;
    veil: HTMLElement | null;
    point: Point;
}

/**
 * Lays the field's ring over its control (or the choice now picked) and its
 * veil over the words, and says where the light should touch down: where the
 * words start, or the middle of a choice. Null when the field is scrolled out
 * of sight.
 */
function landingFor(ring: HTMLElement, view: View): Landing | null {
    const wrapper = ring.parentElement;
    if (!wrapper) return null;
    // A text field's control sits right in its wrapper; a set of choices
    // lands on the one now chosen, a list on its [data-fill-target].
    const control = wrapper.querySelector<Control>(":scope > input, :scope > textarea, :scope > select");
    const target = control ?? wrapper.querySelector<HTMLElement>('[data-fill-target], [aria-pressed="true"]') ?? wrapper;
    const box = target.getBoundingClientRect();
    if (!inView(box, view)) return null;
    const frame = wrapper.getBoundingClientRect();
    const style = getComputedStyle(target);
    ring.style.inset = insetWithin(frame, box);
    ring.style.borderRadius = style.borderRadius;
    if (!control) return { ring, veil: null, point: { x: box.left + box.width / 2, y: box.top + box.height / 2 } };

    const lineHeight = px(style.lineHeight) || px(style.fontSize) * 1.4;
    const y = control instanceof HTMLTextAreaElement
        ? box.top + px(style.borderTopWidth) + px(style.paddingTop) + lineHeight / 2
        : box.top + box.height / 2;
    const words = wordsOf(control, box, style);
    const veil = wrapper.querySelector<HTMLElement>("[data-fill-veil]");
    if (!words || !veil) return { ring, veil: null, point: { x: box.left + 14, y } };

    const inner = {
        top: box.top + px(style.borderTopWidth),
        bottom: box.bottom - px(style.borderBottomWidth),
        left: box.left + px(style.borderLeftWidth),
        right: box.right - px(style.borderRightWidth),
    };
    veil.style.inset = insetWithin(frame, {
        top: inner.top,
        bottom: inner.bottom,
        left: Math.max(inner.left, words.left - 8),
        right: Math.min(inner.right, words.right + 8),
    });
    veil.style.borderRadius = style.borderRadius;
    veil.dataset.side = words.rtl ? "right" : "left";
    return { ring, veil, point: { x: words.rtl ? words.right : words.left, y } };
}

/** The chip the fill came from, if it shows in the scroll area right now. */
function originOf(source: FillSource, scroller: HTMLElement, view: View): Point | null {
    const area = scroller.parentElement ?? scroller;
    for (const chip of area.querySelectorAll<HTMLElement>(`[data-fill-origin="${source}"]`)) {
        if (chip.closest('[data-shown="false"]')) continue;
        const rect = chip.getBoundingClientRect();
        if (inView(rect, view)) return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
    return null;
}

const RING_FRAMES: Keyframe[] = [
    { opacity: 0, boxShadow: "0 0 0 0 rgb(168 85 247 / 0.45), inset 0 0 0 0 rgb(168 85 247 / 0)" },
    { opacity: 1, boxShadow: "0 0 0 2px rgb(168 85 247 / 0.2), inset 0 0 10px 0 rgb(168 85 247 / 0.14)", offset: 0.16 },
    { opacity: 0, boxShadow: "0 0 0 9px rgb(168 85 247 / 0), inset 0 0 6px 0 rgb(168 85 247 / 0)" },
];

const CLEAR_FRAMES: Keyframe[] = [
    { opacity: 1, "--fill-wipe": "-35%" },
    { opacity: 1, "--fill-wipe": "100%" },
];

const COVERED_FRAMES: Keyframe[] = [CLEAR_FRAMES[0], CLEAR_FRAMES[0]];
/** Outlasts any flight; the flight cancels it when it ends. */
const COVER_MS = 60_000;

function spawn(layer: HTMLElement, className: string, step?: number): HTMLElement {
    const dot = document.createElement("span");
    dot.className = className;
    if (step !== undefined) dot.dataset.step = String(step);
    layer.append(dot);
    return dot;
}

/** Where the scroll area shows on screen right now, and a screen point's place on the light's layer. */
function measure(scroller: HTMLElement): { view: View; toLayer: (point: Point) => Point } {
    const area = scroller.getBoundingClientRect();
    return {
        view: { top: area.top + scroller.clientTop, bottom: area.bottom },
        // The layer sits at the top left of the scroll area's content and
        // scrolls with the fields, so the light stays on them if the merchant
        // scrolls mid-flight.
        toLayer: ({ x, y }) => ({
            x: x - area.left - scroller.clientLeft + scroller.scrollLeft,
            y: y - area.top - scroller.clientTop + scroller.scrollTop,
        }),
    };
}

/**
 * One light leaves the chip that heard the order and visits each field the
 * fill wrote, in FILL_ORDER. Where it lands the field's edge glows and its new
 * words come out of a blur, starting where the light touched. Fields scrolled
 * out of sight are left as they are.
 */
function playFill(layer: HTMLElement, scroller: HTMLElement, fill: AutoFill): () => void {
    const start = measure(scroller);
    const rings = fill.fields.flatMap((field) => {
        const ring = scroller.querySelector<HTMLElement>(`[data-fill-ring="${field}"]`);
        return ring ? [ring] : [];
    });
    const firstLandings = rings.map((ring) => landingFor(ring, start.view));
    const firstStop = firstLandings.find((landing) => landing !== null);
    if (!firstStop) return () => {};

    const running = new Set<Animation>();
    const play = (element: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
        const animation = element.animate(keyframes, options);
        running.add(animation);
        return animation;
    };
    // The new words in sight stay blurred until the light gets to them.
    const covers = new Map<HTMLElement, Animation>();
    for (const landing of firstLandings) {
        if (landing?.veil) covers.set(landing.ring, play(landing.veil, COVERED_FRAMES, { duration: COVER_MS }));
    }

    const dots = [spawn(layer, "fill-light-orb"), ...TRAIL_LAG_MS.map((_, index) => spawn(layer, "fill-light-trail", index + 1))];
    let flight: Animation[] = [];
    const fly = (keyframes: Keyframe[], duration: number) => {
        const before = flight;
        flight = dots.map((dot, index) =>
            play(dot, keyframes, { duration, delay: index === 0 ? 0 : TRAIL_LAG_MS[index - 1], easing: "linear", fill: "both" }),
        );
        before.forEach((animation) => animation.cancel());
        return flight[0].finished;
    };
    const settling: Animation[] = [];

    let stopped = false;
    const stop = () => {
        stopped = true;
        running.forEach((animation) => animation.cancel());
        dots.forEach((dot) => dot.remove());
    };

    // Each hop looks up where its field is right then: a panel that loads in
    // after the fill (the customer's record, say) can push fields down mid-flight.
    const journey = async () => {
        let here = start.toLayer(originOf(fill.source, scroller, start.view) ?? firstStop.point);
        await fly(bloomFrames(here), BLOOM_MS);
        let landed = false;
        for (const ring of rings) {
            if (stopped) return;
            const now = measure(scroller);
            const landing = landingFor(ring, now.view);
            const cover = covers.get(ring);
            if (!landing) {
                cover?.cancel();
                continue;
            }
            const to = now.toLayer(landing.point);
            const distance = Math.hypot(to.x - here.x, to.y - here.y);
            const hop = distance < 1 ? 0 : hopMs(distance);
            const at = Math.max(0, hop - LEAD_MS);
            settling.push(play(ring, RING_FRAMES, { duration: RING_MS, delay: at, easing: "cubic-bezier(0.2, 0.6, 0.3, 1)" }));
            // Only words that were covered clear; "both" keeps them clear until the flight ends.
            if (landing.veil && cover) settling.push(play(landing.veil, CLEAR_FRAMES, { duration: CLEAR_MS, delay: at, easing: "cubic-bezier(0.3, 0.6, 0.2, 1)", fill: "both" }));
            if (hop > 0) await fly(hopFrames(here, to, landed), hop);
            here = to;
            landed = true;
        }
        await fly(fadeFrames(here), FADE_MS);
        await Promise.all(settling.map((animation) => animation.finished));
        stop();
    };
    // A flight cut short (a new fill, or the form closing) rejects `finished`;
    // stop() has tidied up by then.
    journey().catch(() => undefined);
    return stop;
}

/**
 * Marks a field the fill light can land on. Goes inside the field's wrapper
 * (`relative isolate`): after the input, textarea or select it holds directly
 * and before any button over it; or after a set of choices, whose picked one
 * has aria-pressed; or after a list marked [data-fill-target]. Never takes a
 * click.
 */
export function FillMark({ field }: { field: FillField }) {
    return (
        <>
            <span aria-hidden data-fill-ring={field} className="fill-ring" />
            <span aria-hidden data-fill-veil={field} className="fill-veil" />
        </>
    );
}

/**
 * Plays the fill light once each time «احجي الطلب» or the screenshot reader
 * fills New Order, so the merchant sees what was written where. Goes first
 * inside the form's scroll area (`relative`), which holds the FillMarks; the
 * [data-fill-origin] chips sit in it or beside it. Stays still for people who
 * turn animations off. Styles: .fill-* in app/globals.css.
 */
export function FillLight({ fill }: { fill: AutoFill }) {
    const layer = useRef<HTMLDivElement>(null);

    // Layout effect: the new words must be covered before the browser paints
    // them, or they flash sharp first.
    useLayoutEffect(() => {
        const host = layer.current;
        const scroller = host?.parentElement;
        if (fill.run === 0 || !host || !scroller || typeof host.animate !== "function") return;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        return playFill(host, scroller, fill);
    }, [fill]);

    return <div ref={layer} aria-hidden className="fill-light-layer" />;
}
