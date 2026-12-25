"use client";

import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { EASE_OUT, MOTION } from "@scheniders/ui/motion";
import type { GoalFace, GoalQuestion } from "@/lib/goals/goal-face";
import { cn } from "@/lib/utils";
import { GoalPill } from "./goal-pill";
import type { GoalOpener } from "./goal-ui-store";

/** Out of sight: over the top edge of the window, shadow and all. */
const AWAY = { y: -76, opacity: 0 };
/** In the middle, where the bar that lies there while a window is open does not push it aside. */
const MIDDLE = "left-[calc(50%-var(--removed-body-scroll-bar-size,0px)/2)] top-3 -translate-x-1/2";
/** At the end of a table's head, which sticks to the top: only the ring, over none of its words. */
const CORNER = "right-[calc(2rem+var(--removed-body-scroll-bar-size,0px))] top-[7px]";

/** The goal over the page: it comes down as the top bar goes up, and leaves as the bar comes back. */
export function GoalFloat({ face, shown, corner, open, onOpen }: {
    face: GoalFace | GoalQuestion;
    shown: boolean;
    corner: boolean;
    open: boolean;
    onOpen: (from: GoalOpener) => void;
}) {
    return createPortal(
        <AnimatePresence>
            {shown && (
                <motion.div
                    initial={AWAY}
                    animate={{ y: 0, opacity: 1 }}
                    exit={AWAY}
                    transition={{ duration: MOTION.slow, ease: EASE_OUT }}
                    data-testid="goal-float"
                    className={cn("fixed z-(--z-page-sticky) rounded-full shadow-[0_0_0_3px_var(--card-bg),0_16px_32px_-10px_rgba(29,23,21,0.55)]", corner ? CORNER : MIDDLE)}
                >
                    <GoalPill face={face} size="small" width={corner ? 0 : 290} open={open} onPress={(small) => onOpen({ small, align: corner ? "end" : "center" })} />
                </motion.div>
            )}
        </AnimatePresence>,
        document.body,
    );
}
