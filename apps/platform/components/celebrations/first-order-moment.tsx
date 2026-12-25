"use client";

import { motion } from "framer-motion";
import { EASE_OUT, MOTION, SPRING_MOVE } from "@scheniders/ui/motion";
import { QuietLink } from "@/components/layout/quiet-link";
import { NUMBER_FACE } from "@/components/goals/number-face";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { FirstOrder } from "@/lib/goals/shop-day";
import { cn, formatIQDText } from "@/lib/utils";
import { WinCard } from "./win-card";

/** The first order the shop ever had, once in its life: its own slip of paper lands, and gets the seal of number one. */
export function FirstOrderMoment({ order, onClose }: { order: FirstOrder; onClose: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <WinCard colour="#6a2a35" onClose={onClose} className="w-[440px] px-7 pb-7 pt-8">
            <div className="text-left" dir={dir}>
                <motion.h2
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: MOTION.slow, ease: EASE_OUT, delay: 0.15 }}
                    className={cn("text-[46px] font-bold leading-[1.1] text-[#ffd29a]", NUMBER_FACE)}
                >
                    {t("wins.first.title")}
                </motion.h2>
                <p className="mt-1 text-[16px] font-medium">{t("wins.first.body")}</p>
            </div>
            <motion.div
                initial={{ opacity: 0, x: 120, rotate: 7 }}
                animate={{ opacity: 1, x: 0, rotate: -1.5 }}
                transition={{ ...SPRING_MOVE, delay: 0.45 }}
                className="relative mt-6 flex items-center gap-4 rounded-2xl bg-[#fffdf8] px-5 py-4 text-[#1d1715]"
            >
                <div className="min-w-0 flex-1 text-left" dir={dir}>
                    <p className="truncate text-[18px] font-bold">{order.customer}</p>
                    <p className="truncate text-[14px] text-[#675a52]">
                        {order.city && <>{order.city} · </>}
                        <bdi>#{order.order_id}</bdi>
                    </p>
                </div>
                {/* The direction comes from the tag: the invisible marks in formatIQD split a number set in the digits face. */}
                <bdi dir={dir} className={cn("shrink-0 pr-12 text-[22px] font-bold", NUMBER_FACE)}>{formatIQDText(order.price)}</bdi>
                <motion.span
                    aria-hidden="true"
                    initial={{ opacity: 0, scale: 1.9, rotate: 20 }}
                    animate={{ opacity: 1, scale: 1, rotate: 10 }}
                    transition={{ duration: MOTION.slow, ease: EASE_OUT, delay: 1.05 }}
                    className="absolute -right-3 -top-5 grid size-[74px] place-items-center"
                >
                    <svg viewBox="0 0 100 100" className="absolute inset-0 size-full">
                        <path d={SEAL} fill="#ffd29a" />
                        <circle cx="50" cy="50" r="35" fill="none" stroke="#6a2a35" strokeWidth="1.5" />
                    </svg>
                    <span className={cn("relative text-[36px] font-bold leading-none text-[#6a2a35]", NUMBER_FACE)}>1</span>
                </motion.span>
            </motion.div>
            <QuietLink
                href={`/orders?order=${order.id}`}
                onClick={onClose}
                className="mt-6 inline-flex h-11 items-center rounded-full bg-[#ffd29a] px-6 text-[15px] font-bold text-[#1d1715] hover:bg-white"
            >
                <span dir={dir}>{t("wins.first.open")}</span>
            </QuietLink>
        </WinCard>
    );
}

/** A round seal with a toothed edge, drawn on a 100 by 100 box. */
const SEAL = `${Array.from({ length: 48 }, (_, i) => {
    const angle = (i / 48) * 2 * Math.PI;
    const r = i % 2 ? 46 : 41;
    return `${i ? "L" : "M"}${(50 + r * Math.cos(angle)).toFixed(1)} ${(50 + r * Math.sin(angle)).toFixed(1)}`;
}).join("")}Z`;
