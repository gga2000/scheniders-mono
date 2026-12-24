"use client";

import { motion } from "framer-motion";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { DailyStep, DailyView } from "@/lib/merchant-guide/daily";
import { cn } from "@/lib/utils";
import { DISPLAY, GOLD_TEXT, KineticTitle } from "../intro/intro-parts";
import { savedTimeText } from "../saved-time";
import { DailyButtons } from "./daily-buttons";
import { DailyChain } from "./daily-chain";
import { dailyStepName } from "./daily-words";

const EASE = [0.16, 1, 0.3, 1] as const;

/** A step just finished: its light comes on, the days in a row, and what tomorrow holds. */
export function DailyMoment({
    step,
    view,
    orders,
    onMore,
    onClose,
}: {
    step: DailyStep;
    view: DailyView;
    /** Real orders so far, for the time given back once all seven are done. */
    orders: number;
    onMore: () => void;
    onClose: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const row = view.next !== null && view.streak > 1;
    const title = cn("text-[clamp(44px,6vw,80px)] font-extrabold leading-[1.15] [text-shadow:0_6px_40px_rgba(0,0,0,0.55)]", DISPLAY);
    return (
        <div className="flex h-full flex-col items-center justify-center gap-8 p-6 text-center">
            <DailyChain steps={view.steps} next={view.next} newest={step} size="large" />
            {row ? (
                <motion.h2
                    id="daily-card-title"
                    initial={{ opacity: 0, scale: 0.8, filter: "blur(18px)" }}
                    animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                    transition={{ delay: 0.7, duration: 1, ease: EASE }}
                    className={cn("grid justify-items-center leading-none", DISPLAY)}
                >
                    <span className={cn("text-[clamp(110px,14vw,180px)] font-extrabold tabular-nums [filter:drop-shadow(0_10px_60px_rgba(255,190,110,0.45))]", GOLD_TEXT)} data-testid="daily-streak">
                        {view.streak}
                    </span>
                    <span dir={dir} className="text-[clamp(26px,3vw,40px)] font-extrabold">{t("guide.day.streak")}</span>
                </motion.h2>
            ) : (
                <h2 id="daily-card-title" className={title}>
                    <KineticTitle text={t(view.next ? "guide.day.first" : "guide.day.all")} delay={0.7} />
                </h2>
            )}
            <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2, duration: 0.7, ease: EASE }} className="grid justify-items-center gap-7">
                {view.next && (
                    <p dir={dir} className={cn("text-xl font-bold text-[#F4EFE9]/80", DISPLAY)} data-testid="daily-tomorrow">
                        {t("guide.day.tomorrow", { step: dailyStepName(t, view.next) })}
                    </p>
                )}
                {!view.next && orders > 0 && (
                    <p dir={dir} className={cn("text-xl font-bold text-[#F4EFE9]/80", DISPLAY)} data-testid="daily-given-back">
                        {t("guide.meter.title")} <span className="text-[#ffd29a]">{savedTimeText(t, orders)}</span>
                    </p>
                )}
                <DailyButtons
                    main={{ label: t("guide.day.ok"), onClick: onClose }}
                    quiet={view.next ? { label: t("guide.day.more"), onClick: onMore } : undefined}
                />
            </motion.div>
        </div>
    );
}
