"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, BellRing, Clock, Megaphone, TrendingUp, Wallet, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { LOSS_COLOR, PROFIT_COLOR } from "@/components/finances/summary/colors";
import { BUTTON_DARK, CARD } from "@/components/ads/page/ads-ui";

interface SetupWelcomeProps {
    canManage: boolean;
    onStart: () => void;
}

const VALUES: { key: string; icon: LucideIcon }[] = [
    { key: "profit", icon: Wallet },
    { key: "best", icon: TrendingUp },
    { key: "alerts", icon: BellRing },
];

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

/** Step 0: what linking Meta gives the shop, a picture of it, and one button. */
export function SetupWelcome({ canManage, onStart }: SetupWelcomeProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const reduceMotion = useReducedMotion();
    const rise = (i: number) => ({
        initial: reduceMotion ? false : { opacity: 0, y: 10 },
        animate: { opacity: 1, y: 0 },
        transition: { delay: 0.08 * i, duration: 0.5, ease: EASE_OUT },
    });

    return (
        <div className="mx-auto grid max-w-[1120px] items-center gap-10 py-6 lg:grid-cols-[1.05fr_1fr]" data-testid="ads-setup" data-step="welcome">
            <div>
                <motion.span {...rise(0)} className="inline-flex size-12 items-center justify-center rounded-2xl bg-[#4f63d8]/12 text-[#3a4cc0] dark:text-[#a9b4ff]">
                    <Megaphone className="size-6" aria-hidden="true" />
                </motion.span>
                <motion.h1 {...rise(1)} className="mt-5 text-left text-[34px] font-semibold leading-[1.2] tracking-[-0.02em] text-foreground" dir={dir}>
                    {t("adsPage.setup.welcome.title")}
                </motion.h1>
                <motion.p {...rise(2)} className="mt-3 max-w-xl text-left text-[15px] leading-relaxed text-muted" dir={dir}>
                    {t("adsPage.setup.welcome.sub")}
                </motion.p>
                <ul className="mt-7 space-y-4">
                    {VALUES.map(({ key, icon: Icon }, i) => (
                        <motion.li key={key} {...rise(3 + i)} className="flex gap-3.5">
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)]">
                                <Icon className="size-[18px]" aria-hidden="true" />
                            </span>
                            <div>
                                <div className="text-left text-[14.5px] font-semibold" dir={dir}>{t(`adsPage.setup.value.${key}`)}</div>
                                <div className="mt-0.5 text-left text-[13.5px] text-muted" dir={dir}>{t(`adsPage.setup.value.${key}.body`)}</div>
                            </div>
                        </motion.li>
                    ))}
                </ul>
                <motion.div {...rise(6)} className="mt-8">
                    {canManage ? (
                        <div className="flex flex-wrap items-center gap-4">
                            <button type="button" onClick={onStart} className={cn(BUTTON_DARK, "px-5 py-3 text-[14.5px]")} data-testid="ads-setup-start">
                                {t("adsPage.setup.start")}
                                <ArrowRight className="size-4" aria-hidden="true" />
                            </button>
                            <span className="flex items-center gap-1.5 text-[13px] text-muted" dir={dir}>
                                <Clock className="size-3.5" aria-hidden="true" />
                                {t("adsPage.setup.time")}
                            </span>
                        </div>
                    ) : (
                        <p className="max-w-md rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-3 text-left text-[13.5px] text-muted" dir={dir}>
                            {t("adsPage.setup.askOwner")}
                        </p>
                    )}
                </motion.div>
            </div>

            <motion.div {...rise(2)} aria-hidden="true" className="relative">
                <Preview />
            </motion.div>
        </div>
    );
}

/** A still picture of the page a linked shop gets: the dark strip and the profit meter. Example numbers only. */
function Preview() {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className={cn(CARD, "space-y-4 p-5 shadow-xl shadow-black/5")}>
            <span className="inline-flex rounded-full bg-stone-500/10 px-2.5 py-1 text-[11.5px] font-semibold text-muted" dir={dir}>{t("adsPage.setup.preview")}</span>
            <div className="rounded-2xl bg-stone-900 p-5 text-stone-50 dark:bg-[#1d1c1a]">
                <div className="text-left text-[12px] text-stone-400" dir={dir}>{t("adsPage.strip.net")}</div>
                <div className="mt-1 text-left text-[32px] font-semibold leading-none tracking-[-0.03em] text-[#dcfb3a] tabular-nums" dir={dir}>
                    <bdi dir="ltr">1,608,600</bdi>
                    <span className="ms-2 text-[13px] font-medium tracking-normal text-stone-400">{t("common.iqd")}</span>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-3 border-t border-white/10 pt-3 text-[11.5px] text-stone-400">
                    <div>
                        <div className="text-left" dir={dir}>{t("adsPage.strip.spend")}</div>
                        <div className="mt-0.5 text-[15px] font-semibold text-stone-50 tabular-nums">2,080,077</div>
                    </div>
                    <div>
                        <div className="text-left" dir={dir}>{t("adsPage.strip.cpd")}</div>
                        <div className="mt-0.5 text-[15px] font-semibold text-stone-50 tabular-nums">10,722</div>
                    </div>
                    <div>
                        <div className="text-left" dir={dir}>{t("adsPage.strip.delivered")}</div>
                        <div className="mt-0.5 text-[15px] font-semibold text-stone-50 tabular-nums">194</div>
                    </div>
                </div>
            </div>
            <div className="rounded-2xl border border-[var(--card-border)] p-4">
                <div className="flex items-center justify-between">
                    <span className="text-left text-[13.5px] font-semibold" dir={dir}>{t("adsPage.verdict.title")}</span>
                    <span className="rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-300" dir={dir}>
                        {t("adsPage.verdict.yes")}
                    </span>
                </div>
                <div className="relative mt-7">
                    <div className="flex h-2.5 overflow-hidden rounded-full">
                        <div style={{ width: "70%", background: PROFIT_COLOR }} />
                        <div className="flex-1" style={{ background: LOSS_COLOR }} />
                    </div>
                    <div className="absolute -top-1 h-[18px] w-0.5 bg-foreground" style={{ left: "70%" }} />
                    <div className="absolute -top-[7px] size-4 -translate-x-1/2 rounded-full border-[3px] border-stone-900 bg-white dark:border-stone-50 dark:bg-stone-900" style={{ left: "39.5%" }} />
                </div>
            </div>
        </div>
    );
}
