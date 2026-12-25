"use client";

import { ArrowUpRight, Check, Copy, Loader2, SearchX, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { BUTTON, BUTTON_DARK, META_AD_ACCOUNTS_URL } from "@/components/ads/page/ads-ui";
import { useCopyText } from "@/components/ads/page/ads-link-card";
import { useErrorText } from "@/hooks/use-error-text";

interface SetupShareProps {
    /** Fermi's Meta business id, the one the merchant types into Meta. */
    businessId: string;
    looking: boolean;
    /** Meta's own reason when it refused. */
    error: string | null;
    /** The last look found no shared account whose ads go to this shop's store. */
    none: boolean;
    onBack: (() => void) | null;
    onShared: () => void;
}

const STEPS = ["share1", "share2", "share3"] as const;

/**
 * The «share with Fermi» way to connect (Ali's pick 1B): the merchant shares
 * the ad account with Fermi's Meta business from Business settings, with
 * «View performance» only, then we look for it. No token to make or paste.
 */
export function SetupShare({ businessId, looking, error, none, onBack, onShared }: SetupShareProps) {
    const { t } = useLanguage();
    const readable = useErrorText();
    const dir = useTextDir();
    const { copied, copy } = useCopyText(businessId);

    return (
        <div data-testid="ads-share">
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--card-border)] bg-stone-500/5 p-4">
                <div className="min-w-0 flex-1">
                    <div className="text-left text-[12px] font-semibold text-muted" dir={dir}>{t("adsPage.setup.share.idLabel")}</div>
                    <div className="mt-1 text-left font-mono text-[18px] font-semibold tracking-wide tabular-nums" dir="ltr" data-testid="ads-share-id">
                        {businessId}
                    </div>
                </div>
                <button type="button" onClick={copy} className={BUTTON}>
                    {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                    {copied ? t("adsPage.link.copied") : t("adsPage.setup.share.copy")}
                </button>
            </div>

            <ol className="mt-6 space-y-3">
                {STEPS.map((k, i) => (
                    <li key={k} className="flex items-start gap-3">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-[var(--card-border)] text-[12px] font-semibold">{i + 1}</span>
                        <span className="pt-0.5 text-left text-[13.5px] leading-relaxed" dir={dir}>{t(`adsPage.setup.share.${k}`)}</span>
                    </li>
                ))}
            </ol>
            <a href={META_AD_ACCOUNTS_URL} target="_blank" rel="noopener noreferrer" className={cn(BUTTON, "mt-4")}>
                {t("adsPage.setup.connect.openSettings")}
                <ArrowUpRight className="size-4" aria-hidden="true" />
            </a>

            <p className="mt-6 flex items-start gap-2 text-left text-[12.5px] leading-relaxed text-muted" dir={dir}>
                <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t("adsPage.setup.share.rule")}
            </p>

            {none && !looking && (
                <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-3" role="status" data-testid="ads-share-none">
                    <SearchX className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
                    <div>
                        <div className="text-left text-[13px] font-semibold text-amber-800 dark:text-amber-200" dir={dir}>{t("adsPage.setup.share.none")}</div>
                        <div className="mt-0.5 text-left text-[12.5px] leading-relaxed text-amber-800/80 dark:text-amber-200/80" dir={dir}>{t("adsPage.setup.share.noneBody")}</div>
                    </div>
                </div>
            )}
            {error && (
                <p className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-left text-[13px] text-rose-700 dark:text-rose-300" dir={dir} role="alert">
                    {t("adsPage.setup.share.failed", { error: readable(error) })}
                </p>
            )}

            <div className="mt-7 flex items-center justify-between gap-3">
                {onBack ? (
                    <button type="button" onClick={onBack} className={BUTTON}>
                        {t("adsPage.setup.back")}
                    </button>
                ) : (
                    <span />
                )}
                <button type="button" onClick={onShared} disabled={looking} className={BUTTON_DARK} data-testid="ads-share-done">
                    {looking && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                    {looking ? t("adsPage.setup.share.looking") : none ? t("adsPage.setup.share.again") : t("adsPage.setup.share.done")}
                </button>
            </div>
        </div>
    );
}
