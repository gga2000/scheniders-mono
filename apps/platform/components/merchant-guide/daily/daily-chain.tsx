"use client";

import { motion } from "framer-motion";
import { useReducedMotion } from "@/components/first-run/film";
import { useLanguage } from "@/hooks/use-language";
import type { DailyStep, DailyView } from "@/lib/merchant-guide/daily";
import { cn } from "@/lib/utils";

const SIZES = {
    small: { light: "h-2.5 w-2.5", thread: "w-3.5" },
    card: { light: "h-3 w-3", thread: "w-6" },
    large: { light: "h-5 w-5 sm:h-6 sm:w-6", thread: "w-5 sm:w-11" },
} as const;

/** The newest light waits for the picture behind it to settle. */
const LIGHT_UP_S = 0.55;

/**
 * The seven steps as lights on one thread: gold once done, the next one
 * waiting with a gold rim. `newest` is the step just finished: its light
 * comes on in front of the merchant.
 */
export function DailyChain({
    steps,
    next,
    newest = null,
    size = "card",
}: {
    steps: DailyView["steps"];
    next: DailyStep | null;
    newest?: DailyStep | null;
    size?: keyof typeof SIZES;
}) {
    const { t } = useLanguage();
    const reduced = useReducedMotion();
    const { light, thread } = SIZES[size];
    const done = steps.filter((step) => step.done).length;
    return (
        <span role="img" aria-label={t("guide.progress", { done, total: steps.length })} className="inline-flex items-center" data-testid="daily-chain">
            {steps.map((step, i) => {
                const joined = step.done && !!steps[i - 1]?.done;
                const lighting = step.id === newest && !reduced;
                return (
                    <span key={step.id} className="inline-flex items-center">
                        {i > 0 && (
                            <span className={cn("h-[2px] rounded-full", thread, joined ? "bg-[#ffd29a]/70" : "bg-white/15")} aria-hidden="true" />
                        )}
                        <span className={cn("relative rounded-full", light, !step.done && (step.id === next ? "border-2 border-[#ffd29a]" : "bg-white/20"))}>
                            {step.done && (
                                <motion.span
                                    className="absolute inset-0 rounded-full bg-[#ffd29a] shadow-[0_0_16px_rgba(255,210,154,0.75)]"
                                    initial={lighting ? { scale: 0, opacity: 0 } : false}
                                    animate={{ scale: 1, opacity: 1 }}
                                    transition={{ delay: LIGHT_UP_S, type: "spring", stiffness: 380, damping: 14 }}
                                />
                            )}
                            {lighting && (
                                <motion.span
                                    className="absolute inset-0 rounded-full bg-[#ffd29a]"
                                    initial={{ scale: 1, opacity: 0 }}
                                    animate={{ scale: [1, 5], opacity: [0.7, 0] }}
                                    transition={{ delay: LIGHT_UP_S, duration: 1.1, ease: "easeOut" }}
                                />
                            )}
                        </span>
                    </span>
                );
            })}
        </span>
    );
}
