"use client";

import { useState } from "react";
import { ArrowUpRight, Check, Copy } from "lucide-react";
import { FERMI_DISPLAY } from "@/app/fonts/baloo";
import { HillStage } from "@/components/shared/hill-stage";
import { LiveShopPhone } from "@/components/shared/live-shop-phone";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

/** The merchant's own shop, live, with the two things to do with it: send its link, or open it. */
export function MyShop({ name, url, className }: { name: string; url: string | null; className?: string }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [copied, setCopied] = useState(false);

    const copy = (): void => {
        if (!url) return;
        navigator.clipboard.writeText(url).then(
            () => setCopied(true),
            // Clipboard refused: the address itself is what they need, long enough to copy it by hand.
            () => toast({ title: url, duration: 10_000 }),
        );
    };

    return (
        <HillStage className={cn("flex flex-col items-center gap-6 rounded-[32px] px-7 pt-8", className)}>
            <div className="flex w-full items-start justify-between gap-4">
                <div className="grid min-w-0 gap-1">
                    <h2 dir="auto" className={cn(FERMI_DISPLAY, "truncate text-left text-3xl font-extrabold leading-tight")}>
                        {name}
                    </h2>
                    <span dir={dir} className="inline-flex items-center gap-2 justify-self-start text-[15px] font-semibold text-white/85">
                        <span className="h-2 w-2 rounded-full bg-[#ffd29a]" aria-hidden="true" />
                        {t("firstDays.open")}
                    </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <button
                        type="button"
                        onClick={copy}
                        disabled={!url}
                        data-testid="first-days-copy-link"
                        className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[15px] font-bold text-[#1d1715] hover:bg-[#ffd29a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60"
                    >
                        {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                        {t(copied ? "guide.done.copiedShort" : "firstDays.copyLink")}
                    </button>
                    {url && (
                        <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={t("firstDays.visit")}
                            title={t("firstDays.visit")}
                            className="grid h-11 w-11 place-items-center rounded-full bg-[#1d1715] text-white hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                        >
                            <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
                        </a>
                    )}
                </div>
            </div>
            <LiveShopPhone url={url} name={name} title={t("firstDays.visit")} width={270} stroll />
        </HillStage>
    );
}
