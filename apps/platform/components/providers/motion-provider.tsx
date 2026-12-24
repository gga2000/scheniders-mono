"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { DEFAULT_TRANSITION } from "@scheniders/ui/motion";

/**
 * The app's motion defaults: a component with no `transition` of its own moves
 * like the rest, and a device that asks for less motion gets fades only.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
    return (
        <MotionConfig reducedMotion="user" transition={DEFAULT_TRANSITION}>
            {children}
        </MotionConfig>
    );
}
