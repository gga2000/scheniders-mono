"use client";

import { useLayoutEffect, useRef } from "react";
import { springEasing } from "@scheniders/ui/motion";
import { findCard, isStill, pictureLayer, pictureOf, placeOf } from "@/components/orders/flight/card-on-page";
import { useOrderStore } from "@/store/use-order-store";
import { OW_OVERLAY } from "./ui";

const OPEN_MS = 480;
const CLOSE_MS = 320;
const CLOSE_EASE = "cubic-bezier(.45,0,.1,1)";
const CARD_RADIUS = 20;
const WINDOW_RADIUS = 24;

/**
 * The order window grows out of the card that was pressed, and folds back into
 * it on close, so the eye keeps the order it was on. The window starts exactly
 * on the card (same place, width and height) and is moved, scaled and uncovered
 * to its own place; only transform, clip-path and opacity change. A window
 * opened with no card in view (a scan, a link) keeps the plain entrance.
 *
 * Rendered inside the window, not a hook of it: the window reaches the page one
 * render after the component that opens it.
 */
export function GrowFromCard({ orderId }: { orderId: string }) {
    // The window's previous / next change the order while it is open; it folds into the card of the last one.
    const lastId = useRef(orderId);
    useLayoutEffect(() => {
        lastId.current = orderId;
    }, [orderId]);
    useLayoutEffect(() => {
        const element = document.querySelector<HTMLElement>("[data-order-window]");
        if (!element) return;
        const stop = grow(element, lastId.current);
        return () => {
            stop?.();
            // Only a real close: another dialog can take the window's place for a while.
            if (!useOrderStore.getState().isModalOpen) fold(element, lastId.current);
        };
    }, []);
    return null;
}

/** What puts the window exactly over the card, and the window as it stands. */
function between(card: DOMRect, own: DOMRect) {
    const scale = card.width / own.width;
    const cut = Math.max(0, own.height - card.height / scale);
    return {
        scale,
        onCard: {
            transform: `translate3d(${card.left - own.left}px,${card.top - own.top}px,0) scale(${scale})`,
            clipPath: `inset(0px 0px ${cut}px 0px round ${CARD_RADIUS / scale}px)`,
        },
        inPlace: { transform: "translate3d(0,0,0) scale(1)", clipPath: `inset(0px 0px 0px 0px round ${WINDOW_RADIUS}px)` },
    };
}

function grow(element: HTMLElement, orderId: string): (() => void) | undefined {
    const card = isStill() ? null : findCard(orderId);
    const from = card && placeOf(card);
    if (!card || !from) return;
    // The plain entrance stands down before the window is measured.
    element.style.animation = "none";
    element.style.transformOrigin = "0 0";
    const own = element.getBoundingClientRect();
    const { scale, onCard, inPlace } = between(from, own);

    const layer = pictureLayer("data-order-grow", 51);
    const copy = pictureOf(card);
    copy.style.cssText += `;position:absolute;left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.height}px;transform-origin:0 0`;
    layer.append(copy);

    const easing = springEasing();
    const path = element.animate([onCard, inPlace], { duration: OPEN_MS, easing });
    copy.animate(
        { transform: ["none", `translate3d(${own.left - from.left}px,${own.top - from.top}px,0) scale(${1 / scale})`] },
        { duration: OPEN_MS, easing, fill: "forwards" },
    );
    // One fades out before the other fades in: two sets of words over each other read as noise.
    copy.animate([{ opacity: 1 }, { opacity: 1, offset: 0.04 }, { opacity: 0, offset: 0.2 }, { opacity: 0 }], { duration: OPEN_MS, fill: "forwards" });
    const content = [...element.children].map((part) => part.animate([{ opacity: 0 }, { opacity: 0, offset: 0.14 }, { opacity: 1, offset: 0.42 }, { opacity: 1 }], OPEN_MS));
    // The card has become the window; it is not also in the list.
    card.animate({ opacity: [0, 0] }, OPEN_MS);

    const stop = () => {
        layer.remove();
        for (const animation of [path, ...content]) animation.cancel();
        element.style.transformOrigin = "";
    };
    path.finished.then(stop, () => undefined);
    return stop;
}

/** The window is already gone from the page by the time this is seen: what folds is a picture of it. */
function fold(element: HTMLElement, orderId: string): void {
    if (isStill()) return;
    const own = element.getBoundingClientRect();
    const card = findCard(orderId);
    const to = card && placeOf(card);

    const layer = pictureLayer("data-order-grow", 50);
    const dim = document.createElement("div");
    dim.className = `absolute inset-0 ${OW_OVERLAY}`;
    const copy = pictureOf(element);
    copy.style.cssText += `;position:absolute;left:${own.left}px;top:${own.top}px;width:${own.width}px;height:${own.height}px;margin:0;max-height:none;transform-origin:0 0;animation:none`;
    layer.append(dim, copy);
    keepScroll(element, copy);

    const timing = { duration: CLOSE_MS, fill: "forwards" } as const;
    dim.animate({ opacity: [1, 0] }, { ...timing, easing: "ease-out" });
    if (card && to) {
        const { onCard, inPlace } = between(to, own);
        copy.animate([inPlace, onCard], { ...timing, easing: CLOSE_EASE });
        copy.animate([{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], timing);
        for (const part of copy.children) part.animate([{ opacity: 1 }, { opacity: 1, offset: 0.12 }, { opacity: 0, offset: 0.6 }, { opacity: 0 }], timing);
        card.animate([{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1, offset: 0.6 }, { opacity: 1 }], CLOSE_MS);
    } else {
        copy.animate({ opacity: [1, 0], transform: ["none", "translateY(6px)"] }, { ...timing, duration: CLOSE_MS / 2, easing: "ease-out" });
    }
    window.setTimeout(() => layer.remove(), CLOSE_MS);
}

/** A copied element starts at its top; the picture has to show what was in view. */
function keepScroll(from: HTMLElement, to: HTMLElement): void {
    const copies = to.querySelectorAll("*");
    from.querySelectorAll("*").forEach((element, i) => {
        if (element.scrollTop > 0) copies[i].scrollTop = element.scrollTop;
    });
}
