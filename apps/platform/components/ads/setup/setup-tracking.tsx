"use client";

import { motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ArrowRight, Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { META_URL_PARAMETERS } from "@/lib/ads-report";
import { NOT_YOUR_SHARED_ACCOUNT } from "@/hooks/use-meta-ads";
import { BUTTON, CARD, CARD_TITLE } from "@/components/ads/page/ads-ui";
import { CopyParamsButton } from "@/components/ads/page/ads-link-card";
import { useErrorText } from "@/hooks/use-error-text";

interface SetupTrackingProps {
    /** The save-and-import call. */
    status: "idle" | "pending" | "success" | "error";
    error: string | null;
    /** The same account again: only the latest week is re-read. */
    again: boolean;
    onRetry: () => void;
    onDone: () => void;
}

const IMPORT_STEPS = ["step1", "step2", "step3", "step4"] as const;

/**
 * Step 3: the tracking link, with a drawing of where it goes in Ads Manager,
 * while the first import runs beside it; «شوف أرقامك» opens the page once
 * the numbers are in.
 */
export function SetupTracking({ status, error, again, onRetry, onDone }: SetupTrackingProps) {
    const { t } = useLanguage();
    const readable = useErrorText();
    const dir = useTextDir();
    const reduceMotion = useReducedMotion();
    const done = status === "success";
    const failed = status === "error";

    return (
        <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
            <section className={cn(CARD, "p-7")}>
                <h2 className={cn(CARD_TITLE, "text-[20px]")} dir={dir}>{t("adsPage.setup.tracking.title")}</h2>
                <p className="mt-1.5 text-left text-[14px] text-muted" dir={dir}>{t("adsPage.setup.tracking.sub")}</p>

                <div className="mt-6 rounded-2xl border border-[var(--card-border)] bg-stone-500/5 p-5" aria-hidden="true">
                    <div className="text-[12px] font-semibold text-muted" dir={dir}>{t("adsPage.adsManager")}</div>
                    <div className="mt-3 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
                        <div className="text-left text-[12.5px] font-semibold" dir={dir}>{t("adsPage.setup.tracking.mockField")}</div>
                        <div className="mt-2 rounded-lg border-2 border-[#4f63d8] px-3 py-2 font-mono text-[11.5px] leading-relaxed text-foreground/80" dir="ltr">
                            {META_URL_PARAMETERS}
                        </div>
                    </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                    <CopyParamsButton dark />
                </div>

                <ol className="mt-6 grid gap-3 md:grid-cols-3">
                    {(["step1", "step2", "step3"] as const).map((step, i) => (
                        <li key={step} className="flex items-start gap-3 rounded-xl border border-[var(--card-border)] p-3.5">
                            <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-[var(--card-border)] text-[12px] font-semibold">{i + 1}</span>
                            <span className="text-left text-[13px] leading-relaxed" dir={dir}>{t(`adsPage.link.${step}`)}</span>
                        </li>
                    ))}
                </ol>
            </section>

            <section className="flex flex-col rounded-2xl bg-stone-900 p-6 text-stone-50 shadow-lg shadow-black/10 ring-1 ring-white/5 dark:bg-[#1d1c1a]" data-testid="ads-import" data-status={status}>
                <div className="flex items-center gap-2.5">
                    {done ? (
                        <span className="flex size-7 items-center justify-center rounded-full bg-[#dcfb3a] text-stone-900"><Check className="size-4" aria-hidden="true" /></span>
                    ) : failed ? (
                        <AlertTriangle className="size-5 text-amber-300" aria-hidden="true" />
                    ) : (
                        <Loader2 className="size-5 animate-spin text-[#dcfb3a]" aria-hidden="true" />
                    )}
                    <h3 className="text-left text-[15px] font-semibold" dir={dir}>
                        {done ? t("adsPage.setup.import.done") : failed ? t("adsPage.setup.import.failedTitle") : again ? t("adsPage.setup.import.runningAgain") : t("adsPage.setup.import.running")}
                    </h3>
                </div>

                {failed ? (
                    <p className="mt-4 text-left text-[13px] leading-relaxed text-stone-300" dir={dir} role="alert">
                        {error === NOT_YOUR_SHARED_ACCOUNT ? t("adsPage.setup.share.notYours") : t("adsPage.setup.import.failed", { error: readable(error ?? "") })}
                    </p>
                ) : (
                    <ul className="mt-5 space-y-3">
                        {IMPORT_STEPS.map((step) => (
                            <li key={step} className="flex items-center gap-3 text-[13.5px]">
                                <span
                                    className={cn(
                                        "flex size-5 shrink-0 items-center justify-center rounded-full",
                                        done ? "bg-emerald-500 text-white" : "border border-white/20",
                                    )}
                                >
                                    {done ? <Check className="size-3" aria-hidden="true" /> : <span className="size-1.5 animate-pulse rounded-full bg-stone-400" />}
                                </span>
                                <span className={cn("text-left", done ? "text-stone-50" : "text-stone-400")} dir={dir}>{t(`adsPage.setup.import.${step}`)}</span>
                            </li>
                        ))}
                    </ul>
                )}

                {!done && !failed && (
                    <div className="mt-6 h-1 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                        <motion.div
                            className="h-1 w-1/3 rounded-full bg-[#dcfb3a]"
                            animate={reduceMotion ? undefined : { x: ["-100%", "300%"] }}
                            transition={{ duration: 1.4, ease: "easeInOut", repeat: Infinity }}
                        />
                    </div>
                )}

                <div className="mt-auto pt-7">
                    {failed ? (
                        <button type="button" onClick={onRetry} className={cn(BUTTON, "w-full justify-center border-white/15 bg-white/5 text-stone-50 hover:border-white/30")}>
                            {t("adsPage.setup.back")}
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={onDone}
                            disabled={!done}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#dcfb3a] px-4 py-3 text-[14px] font-semibold text-stone-900 transition-opacity disabled:opacity-40 dark:bg-primary dark:text-primary-foreground"
                            data-testid="ads-import-see"
                        >
                            {t("adsPage.setup.import.see")}
                            <ArrowRight className="size-4" aria-hidden="true" />
                        </button>
                    )}
                </div>
            </section>
        </div>
    );
}
