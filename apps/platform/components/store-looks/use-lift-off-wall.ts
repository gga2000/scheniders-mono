"use client";

import { useEffectEvent, useLayoutEffect, type RefObject } from "react";
import { EASE_OUT, MOTION } from "@scheniders/ui/motion";
import { PHONE_BEZEL } from "@/components/shared/phone-frame";
import { PHONE } from "./stage-places";

/**
 * The picture pressed on the wall becomes the phone on the stage: the phone
 * starts over that picture, as large as it, and moves to its own place. The
 * stage fills the window from its top left corner, so where the picture hangs
 * in the window is where it is on the stage.
 */
export function useLiftOffWall(phone: RefObject<HTMLElement | null>, look: string, standing: boolean): void {
    const lift = useEffectEvent(() => {
        const picture = document.querySelector(`[data-look="${look}"] .look-shot`)?.getBoundingClientRect();
        const el = phone.current;
        if (!el || !picture || typeof el.animate !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const scale = picture.width / (PHONE.width - 2 * PHONE_BEZEL);
        const edge = PHONE_BEZEL * scale;
        el.animate([{ offset: 0, transform: `translate(${picture.left - edge}px, ${picture.top - edge}px) scale(${scale})` }], {
            duration: MOTION.slow * 1000,
            easing: `cubic-bezier(${EASE_OUT.join(", ")})`,
        });
    });
    useLayoutEffect(() => {
        if (standing) lift();
    }, [standing]);
}
