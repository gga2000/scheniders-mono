"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Check, HelpCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { Money, formatWhole } from "@/components/finances/summary/money";
import { InfoTip } from "@/components/finances/summary/info-tip";
import { LOSS_COLOR, PROFIT_COLOR } from "@/components/finances/summary/colors";
import { meterPositions, type ProfitReading } from "@/lib/ads-insights";
import { CARD, CARD_TITLE, PILL, PILL_BAD, PILL_GOOD, PILL_QUIET } from "./ads-ui";

/** Why there is no verdict yet, in the order they are checked. */
export type VerdictBlocker = "loading" | "noSpend" | "noDelivered" | "noMargin";

interface AdsVerdictProps {
    reading: ProfitReading;
    blocker: VerdictBlocker | null;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

/**
 * «إعلاناتك رابحة؟»: the answer as a pill, then a meter that is green up to
 * the shop's break-even and red after it, with a marker where the cost of one
 * delivered order sits. Under it, what is left on each order and the most the
 * same orders could have cost in ads.
 */
export function AdsVerdict({ reading, blocker }: AdsVerdictProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const reduceMotion = useReducedMotion();
    const { verdict, costPerDelivered, breakEven, headroomPerOrder, maxSpend } = reading;
    const known = verdict !== "unknown" && costPerDelivered !== null && breakEven !== null;

    const pill =
        verdict === "profitable" ? (
            <span className={cn(PILL, PILL_GOOD)}><Check className="size-3.5" aria-hidden="true" />{t("adsPage.verdict.yes")}</span>
        ) : verdict === "losing" ? (
            <span className={cn(PILL, PILL_BAD)}><X className="size-3.5" aria-hidden="true" />{t("adsPage.verdict.no")}</span>
        ) : (
            <span className={cn(PILL, PILL_QUIET)}><HelpCircle className="size-3.5" aria-hidden="true" />{t("adsPage.verdict.unknown")}</span>
        );

    const sub = known
        ? verdict === "profitable"
            ? t("adsPage.verdict.yesSub")
            : t("adsPage.verdict.noSub", { amount: formatWhole(-(headroomPerOrder ?? 0)) })
        : t(`adsPage.verdict.${blocker ?? "noSpend"}`);

    return (
        <section className={cn(CARD, "flex flex-col p-6")} data-testid="ads-verdict" data-verdict={verdict}>
            <div className="flex items-center justify-between gap-3">
                <h2 className={CARD_TITLE} dir={dir}>{t("adsPage.verdict.title")}</h2>
                {pill}
            </div>
            <p className="mt-1.5 text-left text-[13.5px] text-muted" dir={dir}>{sub}</p>

            {known ? (
                <Meter costPerDelivered={costPerDelivered} breakEven={breakEven} reduceMotion={reduceMotion === true} />
            ) : (
                <div className="mt-12 h-3 rounded-full bg-stone-500/10" aria-hidden="true" />
            )}

            <div className="mt-auto grid grid-cols-2 border-t border-[var(--card-border)] pt-4">
                <div>
                    <div className="text-left text-[12px] text-muted" dir={dir}>
                        {headroomPerOrder !== null && headroomPerOrder < 0 ? t("adsPage.verdict.over") : t("adsPage.verdict.headroom")}
                    </div>
                    <div className="mt-1 text-[20px] font-semibold tracking-[-0.02em]" data-stat="headroom">
                        {headroomPerOrder === null ? "—" : <Money value={Math.abs(headroomPerOrder)} />}
                    </div>
                </div>
                <div className="border-s border-[var(--card-border)] ps-5">
                    <div className="text-left text-[12px] text-muted" dir={dir}>{t("adsPage.verdict.maxSpend")}</div>
                    <div className="mt-1 text-[20px] font-semibold tracking-[-0.02em]" data-stat="max_spend">
                        {maxSpend === null ? "—" : <Money value={maxSpend} />}
                    </div>
                </div>
            </div>
        </section>
    );
}

function Meter({ costPerDelivered, breakEven, reduceMotion }: { costPerDelivered: number; breakEven: number; reduceMotion: boolean }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const at = meterPositions(costPerDelivered, breakEven);
    const pct = (f: number) => `${(f * 100).toFixed(2)}%`;
    // The marker's label would run off the card at either end: it hugs the edge there instead.
    const shift = at.marker < 0.15 ? "0%" : at.marker > 0.85 ? "-100%" : "-50%";
    return (
        <div
            className="mt-14"
            role="img"
            aria-label={t("adsPage.verdict.meter", { cost: formatWhole(costPerDelivered), limit: formatWhole(breakEven) })}
        >
            <div className="relative">
                <div className="flex h-3 overflow-hidden rounded-full" aria-hidden="true">
                    <div style={{ width: pct(at.breakEven), background: PROFIT_COLOR }} />
                    <div className="flex-1" style={{ background: LOSS_COLOR }} />
                </div>
                <div className="absolute -top-1.5 h-6 w-0.5 bg-foreground" style={{ left: pct(at.breakEven) }} aria-hidden="true" />
                <motion.div
                    className="absolute -top-[46px] flex flex-col items-center"
                    style={{ x: "-50%" }}
                    initial={reduceMotion ? false : { left: "0%" }}
                    animate={{ left: pct(at.marker) }}
                    transition={{ duration: 0.9, ease: EASE_OUT, delay: 0.15 }}
                    aria-hidden="true"
                >
                    <div
                        className="whitespace-nowrap rounded-lg bg-stone-900 px-2.5 py-1 text-[12.5px] font-semibold text-stone-50 dark:bg-stone-50 dark:text-stone-900"
                        style={{ transform: `translateX(calc(${shift} + 50%))` }}
                    >
                        <span dir={dir}>{t("adsPage.verdict.here")}</span> · <span className="tabular-nums">{formatWhole(costPerDelivered)}</span>
                    </div>
                    <div className="h-3 w-0.5 bg-stone-900 dark:bg-stone-50" />
                    <div className="-mt-0.5 size-5 rounded-full border-[3px] border-stone-900 bg-white dark:border-stone-50 dark:bg-stone-900" />
                </motion.div>
            </div>
            <div className="relative mt-3 h-8 text-[12px]">
                <span className="absolute left-0 tabular-nums text-muted">0</span>
                <span className="absolute flex -translate-x-1/2 items-center gap-1 whitespace-nowrap font-semibold" style={{ left: pct(at.breakEven) }}>
                    <span dir={dir}>{t("adsPage.verdict.breakEven")}</span>
                    <span className="tabular-nums">{formatWhole(breakEven)}</span>
                    <InfoTip text={t("adsPage.verdict.breakEven.hint")} textDir={dir} />
                </span>
                <span className="absolute right-0 font-semibold text-rose-700 dark:text-rose-300">{t("adsPage.verdict.loss")}</span>
            </div>
        </div>
    );
}
