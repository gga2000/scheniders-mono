"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { DAILY_MINUTES, type DailyStep } from "@/lib/merchant-guide/daily";
import { cn } from "@/lib/utils";
import { DISPLAY, KineticTitle } from "../intro/intro-parts";
import { DailyButtons, type DailyAction } from "./daily-buttons";

/** One step, asked for: its minutes, its name, what it is about, and «يلا». */
export function DailyAsk({
    step,
    main,
    onLater,
    art,
    children,
}: {
    step: DailyStep;
    main: DailyAction;
    onLater: () => void;
    /** Stands in the open side of the film. */
    art?: ReactNode;
    /** Sits between the name and the buttons. */
    children?: ReactNode;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className="flex h-full flex-col justify-end gap-6 p-7 sm:p-11">
            {art}
            <div className="relative grid max-w-[680px] justify-items-start gap-5">
                <motion.span
                    dir={dir}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.25, duration: 0.5 }}
                    className={cn("text-lg font-bold tabular-nums text-[#F4EFE9]/75", DISPLAY)}
                >
                    {t("guide.day.label")} · {t("guide.value.minutes", { count: DAILY_MINUTES[step] })}
                </motion.span>
                <h2 id="daily-card-title" className={cn("-mt-3 text-[clamp(42px,5.4vw,72px)] font-extrabold leading-[1.12] [text-shadow:0_6px_40px_rgba(0,0,0,0.55)]", DISPLAY)}>
                    <KineticTitle text={t(`guide.day.${step}.title`)} />
                </h2>
                {children}
                <DailyButtons main={main} quiet={{ label: t("guide.fo.later"), onClick: onLater }} />
            </div>
        </div>
    );
}
