"use client";

import { useLayoutEffect, useRef } from "react";

/** The fields voice and the screenshot reader fill, in the order they animate. */
export const FILL_ORDER = ["customer_name", "phone", "secondary_phone", "city", "address_details", "notes"] as const;
export type FillField = (typeof FILL_ORDER)[number];

/** Where a fill came from: its chip on New Order is where style C's light starts. */
export type FillSource = "voice" | "image";

/** Each voice or screenshot fill gets a new run number; a field animates once per run. */
export interface AutoFill {
    run: number;
    source: FillSource;
    fields: FillField[];
}

export const NO_FILL: AutoFill = { run: 0, source: "voice", fields: [] };

/** The fields a fill wrote (non-empty values), in FILL_ORDER. */
export function filledFields(values: Partial<Record<FillField, string>>): FillField[] {
    return FILL_ORDER.filter((field) => (values[field]?.trim() ?? "") !== "");
}

export type FillStyle = "type" | "glow" | "light";

/**
 * Ali is trying the three styles in the real app before picking one
 * (/orders?fill=a, b or c; thread "Add speech to text to the app"). Glow (b)
 * plays otherwise. The two he does not pick leave the code with this switch.
 */
export function fillStyleFromSearch(search: string): FillStyle {
    const pick = new URLSearchParams(search).get("fill");
    return pick === "a" ? "type" : pick === "c" ? "light" : "glow";
}

/** The time between one field starting and the next, per style. */
export const FILL_STAGGER_MS: Record<FillStyle, number> = { type: 200, glow: 90, light: 160 };

const GLOW_MS = 900;
const SETTLE_MS = 520;
const TYPE_STEP_MS = 30;
const TYPE_MAX_MS = 420;
const FLIGHT_MS = 260;
const LAND_MS = 320;
const ACCENT = "#a855f7";

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** True when the control lines its words up on the right. */
function alignedRight({ direction, textAlign }: CSSStyleDeclaration): boolean {
    if (textAlign === "right" || textAlign === "left") return textAlign === "right";
    if (textAlign === "end") return direction !== "rtl";
    return direction === "rtl";
}

const FIRST_LETTER = /\p{L}/u;
const ARABIC_LETTER = /[\u0600-\u06FF]/;

/** True when the words start with an Arabic letter, so they read from the right. */
function readsFromRight(text: string): boolean {
    const letter = text.match(FIRST_LETTER)?.[0];
    return letter !== undefined && ARABIC_LETTER.test(letter);
}

/**
 * Where the control's words sit on screen, and which way they read. The app is
 * LTR, so Arabic words usually sit on the left yet start at their right end.
 */
interface Words {
    left: number;
    right: number;
    rtl: boolean;
    letters: number;
}

function controlText(control: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): string {
    return control instanceof HTMLSelectElement ? (control.selectedOptions[0]?.text ?? "") : control.value;
}

function textWidth(text: string, font: string): number {
    const context = document.createElement("canvas").getContext("2d");
    if (!context) return 0;
    context.font = font;
    return context.measureText(text).width;
}

function wordsOf(control: Control): Words | null {
    const text = controlText(control);
    const box = control.getBoundingClientRect();
    if (!text || box.width === 0) return null;
    const style = getComputedStyle(control);
    const padLeft = parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
    const padRight = parseFloat(style.paddingRight) + parseFloat(style.borderRightWidth);
    const width = Math.min(textWidth(text, `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`), box.width - padLeft - padRight);
    const left = alignedRight(style) ? box.right - padRight - width : box.left + padLeft;
    return { left, right: left + width, rtl: readsFromRight(text), letters: Math.max(1, [...text].length) };
}

const SWEEP: Keyframe[] = [
    { opacity: 0, "--fill-angle": "0deg" },
    { opacity: 1, "--fill-angle": "120deg", offset: 0.25 },
    { opacity: 0.9, "--fill-angle": "260deg", offset: 0.65 },
    { opacity: 0, "--fill-angle": "360deg" },
];

interface Parts {
    wrapper: HTMLElement;
    control: Control;
    ring: HTMLElement;
    halo: HTMLElement;
    veil: HTMLElement;
    plate: HTMLElement;
    caret: HTMLElement;
    order: number;
    words: Words | null;
    source: FillSource;
}

/** B: a colour glow runs around the field while its words slide out of a blur. */
function playGlow({ ring, halo, veil, order, words }: Parts): () => void {
    const delay = order * FILL_STAGGER_MS.glow;
    veil.dataset.side = words?.rtl === false ? "left" : "right";
    const played = [
        ring.animate(SWEEP, { duration: GLOW_MS, delay, easing: "ease-out" }),
        halo.animate(SWEEP.map((frame) => ({ ...frame, opacity: Number(frame.opacity) * 0.6 })), { duration: GLOW_MS, delay, easing: "ease-out" }),
        veil.animate(
            [{ opacity: 1, "--fill-wipe": "-30%" }, { opacity: 1, "--fill-wipe": "100%" }],
            { duration: SETTLE_MS, delay, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)", fill: "backwards" },
        ),
    ];
    return () => played.forEach((animation) => animation.cancel());
}

/**
 * A: the field lights up purple and its words type in. The control is masked
 * so its letters show one by one; a plate behind it keeps the field's own
 * background meanwhile, and a caret rides the edge.
 */
function playType({ wrapper, control, plate, caret, order, words }: Parts): () => void {
    if (!words) return () => {};
    const style = getComputedStyle(control);
    const box = control.getBoundingClientRect();
    const frame = wrapper.getBoundingClientRect();
    // The mask shows the control from its reading-start edge up to --fill-wipe.
    const from = words.rtl ? box.right - words.right : words.left - box.left;
    const to = words.rtl ? box.right - words.left : words.right - box.left;
    const duration = Math.min(words.letters * TYPE_STEP_MS, TYPE_MAX_MS);
    const delay = order * FILL_STAGGER_MS.type;
    const typing = `steps(${words.letters}, end)`;

    const kept = control.getAttribute("style");
    const edge = words.rtl ? "to left" : "to right";
    control.style.transition = "none";
    control.style.backgroundColor = "transparent";
    control.style.borderColor = "transparent";
    control.style.setProperty("mask-image", `linear-gradient(${edge}, #000 var(--fill-wipe), transparent var(--fill-wipe))`);
    control.style.setProperty("-webkit-mask-image", `linear-gradient(${edge}, #000 var(--fill-wipe), transparent var(--fill-wipe))`);

    plate.style.backgroundColor = style.backgroundColor;
    plate.style.borderRadius = style.borderRadius;
    plate.style.borderColor = style.borderTopColor;
    plate.style.borderWidth = style.borderTopWidth;
    plate.style.inset = `${box.top - frame.top}px ${frame.right - box.right}px ${frame.bottom - box.bottom}px ${box.left - frame.left}px`;

    const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.4;
    const top = control instanceof HTMLTextAreaElement
        ? parseFloat(style.paddingTop) + parseFloat(style.borderTopWidth)
        : (box.height - lineHeight) / 2;
    caret.style.top = `${box.top - frame.top + top}px`;
    caret.style.height = `${lineHeight}px`;
    caret.style.left = `${(words.rtl ? words.right : words.left) - frame.left - 1}px`;
    const travel = words.rtl ? words.left - words.right : words.right - words.left;

    // Back to the field's own look with its transition still off, so its
    // background does not fade in over the plate that just went away.
    const restore = () => {
        for (const property of ["background-color", "border-color", "mask-image", "-webkit-mask-image"]) control.style.removeProperty(property);
        void control.offsetWidth;
        if (kept === null) control.removeAttribute("style");
        else control.setAttribute("style", kept);
    };
    const lit = { opacity: 1, borderColor: ACCENT, backgroundColor: `color-mix(in srgb, ${ACCENT} 8%, ${style.backgroundColor})` };
    const rest = { opacity: 1, borderColor: style.borderTopColor, backgroundColor: style.backgroundColor };
    const played = [
        control.animate(
            [{ "--fill-wipe": `${(from / box.width) * 100}%` }, { "--fill-wipe": `${(to / box.width) * 100}%` }],
            { duration, delay, easing: typing, fill: "backwards" },
        ),
        plate.animate([rest, { ...lit, offset: 0.15 }, { ...lit, offset: 0.8 }, rest], { duration: duration + 380, delay, fill: "both" }),
        caret.animate(
            [{ opacity: 1, transform: "translateX(0)" }, { opacity: 1, transform: `translateX(${travel}px)`, offset: 0.7 }, { opacity: 0, transform: `translateX(${travel}px)` }],
            // No fill: the caret shows only while its own field types.
            { duration: duration / 0.7, delay, easing: typing },
        ),
    ];
    let done = false;
    const finish = () => {
        if (done) return;
        done = true;
        restore();
        played.forEach((animation) => animation.cancel());
    };
    played[1].finished.then(finish, () => {});
    return finish;
}

/**
 * C: a small light flies from the chip that heard the order to the field;
 * where it lands the field pulses and the words come out of a blur.
 */
function playLight({ ring, veil, control, order, words, source }: Parts): () => void {
    const origin = document.querySelector(`[data-fill-origin="${source}"]`)?.getBoundingClientRect();
    const target = control.getBoundingClientRect();
    if (!origin) return () => {};
    const delay = order * FILL_STAGGER_MS.light;
    const from = { x: origin.left + origin.width / 2, y: origin.top + origin.height / 2 };
    // Lands where the words start.
    const x = words ? (words.rtl ? words.right : words.left) : target.left + 14;
    const to = { x, y: target.top + Math.min(target.height, 36) / 2 };

    const orb = document.createElement("span");
    orb.className = "fill-light-orb";
    orb.setAttribute("aria-hidden", "true");
    document.body.append(orb);
    veil.dataset.side = words?.rtl === false ? "left" : "right";
    ring.dataset.style = "light";
    const played = [
        orb.animate(
            [
                { opacity: 0, transform: `translate(${from.x}px, ${from.y}px)` },
                { opacity: 1, transform: `translate(${from.x}px, ${from.y}px)`, offset: 0.1 },
                { opacity: 1, transform: `translate(${to.x}px, ${to.y}px)`, offset: 0.9 },
                { opacity: 0, transform: `translate(${to.x}px, ${to.y}px)` },
            ],
            { duration: FLIGHT_MS + 60, delay, easing: "cubic-bezier(0.5, 0, 0.2, 1)", fill: "both" },
        ),
        ring.animate(
            [{ opacity: 0.9, transform: "scale(1)" }, { opacity: 0, transform: "scale(1.04)" }],
            { duration: 520, delay: delay + FLIGHT_MS, easing: "ease-out" },
        ),
        veil.animate(
            [{ opacity: 1, "--fill-wipe": "-30%" }, { opacity: 0, "--fill-wipe": "-30%" }],
            { duration: LAND_MS, delay: delay + FLIGHT_MS, easing: "ease-out", fill: "backwards" },
        ),
    ];
    played[0].finished.then(() => orb.remove(), () => {});
    return () => {
        played.forEach((animation) => animation.cancel());
        orb.remove();
        delete ring.dataset.style;
    };
}

const PLAY: Record<FillStyle, (parts: Parts) => () => void> = { type: playType, glow: playGlow, light: playLight };

export interface FillEffectProps {
    /** The fill this field animates for; 0 before the first fill. */
    run: number;
    /** This field's place among the fields the fill wrote, or null when it wrote none here. */
    order: number | null;
    source: FillSource;
}

/** FillEffect props for one field of the latest fill. */
export function fillEffectFor(fill: AutoFill, field: FillField): FillEffectProps {
    const order = fill.fields.indexOf(field);
    return { run: fill.run, order: order === -1 ? null : order, source: fill.source };
}

/**
 * Plays once on a field each time «احجي الطلب» or the screenshot reader fills
 * it, so the merchant sees what was written where. Goes inside the field's
 * wrapper (`relative isolate`), after its input, textarea or select and before
 * any button over it. Never takes a click; the merchant can type at once.
 * Stays still for people who turn animations off. Styles: .fill-* in
 * app/globals.css.
 */
export function FillEffect({ run, order, source }: FillEffectProps) {
    const ring = useRef<HTMLSpanElement>(null);
    const halo = useRef<HTMLSpanElement>(null);
    const veil = useRef<HTMLSpanElement>(null);
    const plate = useRef<HTMLSpanElement>(null);
    const caret = useRef<HTMLSpanElement>(null);

    // Layout effect: the new words must be covered before the browser paints
    // them, or they flash sharp first.
    useLayoutEffect(() => {
        if (run === 0 || order === null) return;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const wrapper = ring.current?.parentElement;
        const control = wrapper?.querySelector<Control>("input, textarea, select");
        if (!wrapper || !control || !ring.current || !halo.current || !veil.current || !plate.current || !caret.current) return;
        if (typeof control.animate !== "function") return;
        return PLAY[fillStyleFromSearch(window.location.search)]({
            wrapper,
            control,
            ring: ring.current,
            halo: halo.current,
            veil: veil.current,
            plate: plate.current,
            caret: caret.current,
            order,
            words: wordsOf(control),
            source,
        });
    }, [run, order, source]);

    return (
        <>
            <span ref={plate} aria-hidden className="fill-plate" />
            <span ref={halo} aria-hidden className="fill-glow-halo" />
            <span ref={ring} aria-hidden className="fill-glow-ring" />
            <span ref={veil} aria-hidden className="fill-glow-veil" />
            <span ref={caret} aria-hidden className="fill-caret" />
        </>
    );
}
