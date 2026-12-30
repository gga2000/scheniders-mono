"use client";

import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { create } from "zustand";

interface OverPages {
    node: ReactNode;
    show: (node: ReactNode) => void;
    /** Fades it away; nothing happens when nothing is there. */
    leave: () => void;
}

/**
 * One full-screen part that stays while the page under it changes: a page
 * hands it over (`show`), goes to the next page, and whatever comes there
 * says when it may go (`leave`). The sign-up film uses it, so no half-drawn
 * page shows between it and the welcome film.
 */
export const useOverPages = create<OverPages>((set) => ({
    node: null,
    show: (node) => set({ node }),
    leave: () => set({ node: null }),
}));

export function OverPagesHost() {
    const node = useOverPages((s) => s.node);
    return (
        <AnimatePresence>
            {node !== null && (
                <motion.div key="over" className="relative z-[80]" exit={{ opacity: 0 }} transition={{ duration: 0.9, ease: "easeInOut" }}>
                    {node}
                </motion.div>
            )}
        </AnimatePresence>
    );
}
