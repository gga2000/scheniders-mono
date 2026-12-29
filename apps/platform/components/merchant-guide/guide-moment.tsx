"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { useModalFocus } from "@scheniders/ui/focus-return";
import { cn } from "@/lib/utils";

/** The window for a moment of the guide worth stopping at: the page dims behind it and it rises once. */
export function GuideMoment({
    labelledBy,
    testId,
    dark = false,
    children,
}: {
    labelledBy: string;
    testId: string;
    /** A film fills the window: the window itself turns dark under it, so no light edge shows round its corners. */
    dark?: boolean;
    children: ReactNode;
}) {
    const modalRef = useModalFocus<HTMLElement>(true);
    return (
        <motion.div
            className="fixed inset-0 z-[60] grid place-items-center bg-[#0b0907]/65 p-4 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4 }}
            data-testid={testId}
        >
            <motion.section
                ref={modalRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={labelledBy}
                initial={{ y: 48, scale: 0.95 }}
                animate={{ y: 0, scale: 1 }}
                transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                className={cn(
                    // The same colours in dark mode, so what stands on it takes the light ones.
                    "light h-[min(660px,calc(100dvh-32px))] w-full max-w-[1040px] overflow-y-auto rounded-[36px]! text-[#1d1715] shadow-[0_60px_140px_-40px_rgba(0,0,0,0.95)] md:overflow-hidden",
                    dark ? "bg-[#0b0907]" : "bg-[#fffdf8]",
                )}
            >
                {children}
            </motion.section>
        </motion.div>
    );
}
