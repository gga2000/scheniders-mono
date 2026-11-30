"use client";

// On a phone the keyboard covers half the screen, so the guide's card steps
// aside while the merchant types in a field and comes back when they leave it.
// A field on the card itself (the shop's name) keeps the card: it is the
// card's own question.

import { useEffect, useState } from "react";

/** Below this width the guide treats the screen as a phone (same as useIsMobile). */
export const GUIDE_PHONE_MAX_WIDTH = 768;

/** Inputs that open no keyboard. */
const NO_KEYBOARD = new Set(["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"]);

/** The guide's card: typing in a field on it never hides it. */
const GUIDE_CARD = '[data-testid="merchant-guide-card"]';

export function opensKeyboard(el: EventTarget | null): boolean {
    if (el instanceof HTMLTextAreaElement) return !el.readOnly;
    if (el instanceof HTMLInputElement) return !el.readOnly && !NO_KEYBOARD.has(el.type);
    return el instanceof HTMLElement && el.isContentEditable === true;
}

function onPhone(): boolean {
    return window.innerWidth < GUIDE_PHONE_MAX_WIDTH;
}

/** Typing in a page's field, on a phone: the card steps aside. */
function hidesCard(el: EventTarget | null): boolean {
    return onPhone() && opensKeyboard(el) && !(el instanceof Element && el.closest(GUIDE_CARD));
}

export function usePhoneTyping(): boolean {
    // The card mounts in the browser only (it waits for the guide's data).
    const [typing, setTyping] = useState(() => typeof document !== "undefined" && hidesCard(document.activeElement));
    useEffect(() => {
        // focusin names the field gaining focus; focusout names the one taking
        // over (relatedTarget), or null when focus leaves every field.
        const onIn = (e: FocusEvent): void => setTyping(hidesCard(e.target));
        const onOut = (e: FocusEvent): void => setTyping(hidesCard(e.relatedTarget));
        document.addEventListener("focusin", onIn);
        document.addEventListener("focusout", onOut);
        return () => {
            document.removeEventListener("focusin", onIn);
            document.removeEventListener("focusout", onOut);
        };
    }, []);
    return typing;
}
