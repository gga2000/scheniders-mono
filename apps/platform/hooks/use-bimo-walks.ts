"use client";

import { useReducedMotion } from "framer-motion";
import { usePersistedToggle } from "@/hooks/use-persisted-toggle";
import { useComputer, useLgWindow } from "@/hooks/use-phone-screen";

/**
 * Whether Bimo can walk on a page here: only on a computer, with room for him,
 * that shows motion. And whether this merchant wants him to: he walks until
 * someone puts him back into his button, which each device remembers.
 */
export function useBimoWalks(): { canWalk: boolean; stays: boolean; toggle: () => void } {
    const isComputer = useComputer();
    const hasRoom = useLgWindow();
    const isStill = useReducedMotion();
    const [stays, toggle] = usePersistedToggle("bimoStaysHome");
    return { canWalk: isComputer === true && hasRoom === true && !isStill, stays, toggle };
}
