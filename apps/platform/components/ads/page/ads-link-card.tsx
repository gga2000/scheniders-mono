"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { formatWhole } from "@/components/finances/summary/money";
import { META_URL_PARAMETERS } from "@/lib/ads-report";
import type { LinkHealth } from "@/lib/ads-insights";
import { BUTTON, BUTTON_DARK, CARD, CARD_TITLE, PROFIT_BAR } from "./ads-ui";

/** Copies `text` (the URL parameters, Fermi's business id); `copied` stays true for two seconds, for «انتسخ». */
export function useCopyText(text: string): { copied: boolean; copy: () => void } {
    const [copied, setCopied] = useState(false);
    useEffect(() => {
        if (!copied) return;
        const id = setTimeout(() => setCopied(false), 2000);
        return () => clearTimeout(id);
    }, [copied]);
    return {
        copied,
        copy: () => {
            void navigator.clipboard.writeText(text).then(() => setCopied(true));
        },
    };
}

export function CopyParamsButton({ dark = false }: { dark?: boolean }) {
    const { t } = useLanguage();
    const { copied, copy } = useCopyText(META_URL_PARAMETERS);
    return (
        <button type="button" onClick={copy} className={dark ? BUTTON_DARK : BUTTON} data-testid="ads-copy-link">
            {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            {copied ? t("adsPage.link.copied") : t("adsPage.link.copy")}
        </button>
    );
}

/** One line on how many ad orders can be credited to one ad. */
export function useLinkHealthText(links: LinkHealth): string {
    const { t } = useLanguage();
    if (links.adOrders === 0) return t("adsPage.link.healthNone");
    if (links.campaignLevel > links.adLevel) {
        return t("adsPage.link.healthOld", { old: formatWhole(links.campaignLevel), count: links.adOrders });
    }
    return t("adsPage.link.health", { with: formatWhole(links.adLevel), count: links.adOrders });
}

interface AdsLinkCardProps {
    links: LinkHealth;
    adsManagerHref: string;
    /** The summary's short card: one line and the copy button. */
    compact?: boolean;
}

/** The URL parameters every ad should carry, how to paste them, and how many orders already carry them. */
export function AdsLinkCard({ links, adsManagerHref, compact = false }: AdsLinkCardProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const health = useLinkHealthText(links);
    const share = links.adOrders > 0 ? links.adLevel / links.adOrders : null;

    if (compact) {
        return (
            <section className={cn(CARD, "flex items-center gap-5 p-5")} data-testid="ads-link-card">
                <div className="min-w-0 flex-1">
                    <h2 className={CARD_TITLE} dir={dir}>{t("adsPage.link.title")}</h2>
                    <p className="mt-1 text-left text-[13px] leading-relaxed text-muted" dir={dir}>{health}</p>
                </div>
                <CopyParamsButton dark />
            </section>
        );
    }

    return (
        <section className={cn(CARD, "p-6")} data-testid="ads-link-card">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                    <h2 className={CARD_TITLE} dir={dir}>{t("adsPage.link.title")}</h2>
                    <p className="mt-1.5 text-left text-[13.5px] text-muted" dir={dir}>{t("adsPage.link.help")}</p>
                </div>
                <CopyParamsButton dark />
            </div>
            <code className="mt-4 block break-all rounded-xl border border-[var(--card-border)] bg-stone-500/5 px-4 py-3 text-left font-mono text-[12.5px] leading-relaxed text-foreground" dir="ltr">
                {META_URL_PARAMETERS}
            </code>
            <ol className="mt-5 grid gap-3 md:grid-cols-3">
                {(["step1", "step2", "step3"] as const).map((step, i) => (
                    <li key={step} className="flex items-start gap-3 rounded-xl border border-[var(--card-border)] p-3.5">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-stone-900 text-[12px] font-semibold text-stone-50 dark:bg-primary dark:text-primary-foreground">
                            {i + 1}
                        </span>
                        <span className="text-left text-[13px] leading-relaxed" dir={dir}>{t(`adsPage.link.${step}`)}</span>
                    </li>
                ))}
            </ol>
            <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-[var(--card-border)] pt-4">
                <div className="min-w-0 flex-1">
                    <p className="text-left text-[13px] text-foreground" dir={dir}>{health}</p>
                    {share !== null && (
                        <div className="mt-2 h-1.5 max-w-md rounded-full bg-stone-500/10">
                            <div className={cn("h-1.5 rounded-full", PROFIT_BAR)} style={{ width: `${Math.max(share * 100, 1)}%` }} />
                        </div>
                    )}
                </div>
                <a href={adsManagerHref} target="_blank" rel="noopener noreferrer" className={BUTTON}>
                    {t("adsPage.openAdsManager")}
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                </a>
            </div>
        </section>
    );
}
