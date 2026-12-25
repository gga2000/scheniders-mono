"use client";

import { ImageDown } from "lucide-react";
import { motion } from "framer-motion";
import { Dialog, DialogDescription, DialogTitle, DialogWindowContent } from "@scheniders/ui/dialog";
import { HILL_TONES } from "@scheniders/ui/hill-chart";
import { EASE_OUT } from "@scheniders/ui/motion";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { PaperStrips } from "@/components/celebrations/paper-strips";
import { NUMBER_FACE } from "@/components/goals/number-face";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { StageShop } from "./stage-shop";

const { sky, hill, line, mark } = HILL_TONES.red;

/** Seconds: the old shop goes down, the new one comes up in its place, then the words. */
const SINK = { delay: 0.65, duration: 0.52, ease: [0.5, 0, 0.8, 0.3] } as const;
const RISES_AT = { first: 0.45, after: 1.13 };
/** The last shop has palms on both sides: a little smaller, it keeps clear of the words. */
const LAST_SHOP = "mx-auto block w-[90%]";
/** It comes up stretched, lands, and settles: its feet never leave the ground. */
const LANDS = { scaleY: [1.12, 1.07, 0.95, 1.015, 1], times: [0, 0.5, 0.68, 0.86, 1], duration: 0.95 };

/**
 * A stage is reached. The only win that takes the middle of the screen, because
 * it comes a few times in the life of a shop.
 */
export function StageMoment({ stage, name, next, onStory, onClose }: {
    stage: number;
    /** The shop's name, for the sign. */
    name: string;
    /** The stage ahead and the deliveries still missing to it; null at the last one. */
    next: { stage: number; left: number } | null;
    onStory: () => void;
    onClose: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const rises = stage > 1 ? RISES_AT.after : RISES_AT.first;
    const words = (order: number) => ({
        initial: { opacity: 0, y: 10 },
        animate: { opacity: 1, y: 0 },
        transition: { delay: rises + 0.4 + order * 0.11, duration: 0.42, ease: EASE_OUT },
    });

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogWindowContent
                data-testid="stage-moment"
                // Focus lands on the window, not on a button: no ring over the news.
                onOpenAutoFocus={(e) => {
                    e.preventDefault();
                    if (e.currentTarget instanceof HTMLElement) e.currentTarget.focus({ preventScroll: true });
                }}
                className={cn(
                    "left-1/2 top-1/2 h-[560px] w-[min(920px,calc(100vw-48px))] -translate-x-1/2 -translate-y-1/2 rounded-[32px]! text-white outline-none!",
                    balooArabic.variable, balooDigits.variable,
                )}
                style={{ background: `linear-gradient(to top, ${hill} 12px, ${sky} 12px)` }}
            >
                <PaperStrips wide after={rises + 0.35} />
                <div className="absolute bottom-[139px] left-12 w-[372px]">
                    {stage > 1 && (
                        <motion.div className="absolute inset-x-0 bottom-0" initial={{ y: 0 }} animate={{ y: "112%" }} transition={SINK}>
                            <StageShop stage={stage - 1} name={name} className="block w-full" />
                        </motion.div>
                    )}
                    <motion.div
                        style={{ transformOrigin: "50% 100%" }}
                        initial={{ y: "128%", scaleY: LANDS.scaleY[0] }}
                        animate={{ y: "0%", scaleY: LANDS.scaleY }}
                        transition={{
                            y: { delay: rises, duration: 0.5, ease: [0.2, 0.8, 0.3, 1] },
                            scaleY: { delay: rises, duration: LANDS.duration, times: LANDS.times, ease: "easeInOut" },
                        }}
                    >
                        <StageShop stage={stage} name={name} className={next ? "block w-full" : LAST_SHOP} />
                    </motion.div>
                </div>
                <svg viewBox="0 0 920 205" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[205px] w-full">
                    <path d="M0 63H460C570 63 570 111 920 111V207H0Z" fill={hill} />
                    <path d="M0 63H460C570 63 570 111 920 111" fill="none" stroke={line} strokeWidth={5} vectorEffect="non-scaling-stroke" />
                </svg>
                <div dir={dir} className="absolute left-[480px] right-10 top-[72px] text-left">
                    <motion.p {...words(0)} className="text-[19px] font-semibold" style={{ color: mark }}>{t("road.new")}</motion.p>
                    <motion.div {...words(1)}>
                        <DialogTitle className={cn("text-[clamp(44px,5.2vw,62px)] font-bold leading-[1.15] text-white", NUMBER_FACE)}>{t(`road.stage.${stage}.title`)}</DialogTitle>
                    </motion.div>
                    <motion.div {...words(2)}>
                        <DialogDescription className="mt-2 whitespace-pre-line text-balance text-[20px] font-medium leading-relaxed text-white">{t(`road.stage.${stage}.body`)}</DialogDescription>
                    </motion.div>
                </div>
                <motion.div {...words(6)} className="absolute inset-x-12 bottom-6 flex items-center justify-between gap-6">
                    <p dir={dir} className="text-left text-[16px] font-medium">
                        {next ? t("road.then", { count: next.left, stage: t(`road.stage.${next.stage}`) }) : t("road.last")}
                    </p>
                    <div className="flex shrink-0 gap-3">
                        <button
                            type="button"
                            onClick={onStory}
                            data-testid="stage-story"
                            className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[16px] font-bold text-[#1d1715] hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                            <ImageDown className="size-5" aria-hidden="true" />
                            <span dir={dir}>{t("story.make")}</span>
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            data-testid="stage-close"
                            className="h-12 rounded-full bg-white/15 px-6 text-[16px] font-bold hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                            <span dir={dir}>{t("road.go")}</span>
                        </button>
                    </div>
                </motion.div>
            </DialogWindowContent>
        </Dialog>
    );
}
