"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/hooks/use-language";
import { useStorefrontUrl } from "@/hooks/use-storefront-url";
import { cn } from "@/lib/utils";
import { DailyAsk } from "./daily-ask";

/** «انتسخ الرابط» stays readable this long before the card moves on. */
const READ_MS = 1100;

/** Sharing the link is done right here: copying it is the step. */
export function DailyShare({ slug, tenantId, onShared, onLater }: { slug: string; tenantId: string; onShared: () => void; onLater: () => void }) {
    const { t } = useLanguage();
    const url = useStorefrontUrl(slug, tenantId);
    const [copied, setCopied] = useState(false);
    const link = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!copied) return;
        const id = window.setTimeout(onShared, READ_MS);
        return () => window.clearTimeout(id);
    }, [copied, onShared]);

    const copy = (): void => {
        navigator.clipboard.writeText(url).then(
            () => setCopied(true),
            // Clipboard refused (no permission): select the link, and copying it by hand counts (onCopy).
            () => link.current?.select(),
        );
    };

    return (
        <DailyAsk
            step="share"
            main={{ label: t(copied ? "guide.done.copied" : "guide.done.copy"), onClick: copy }}
            onLater={onLater}
        >
            <input
                ref={link}
                readOnly
                dir="ltr"
                value={url.replace(/^https?:\/\//, "")}
                aria-label={t("guide.done.copy")}
                onFocus={(e) => e.currentTarget.select()}
                onCopy={() => setCopied(true)}
                className={cn(
                    "h-14 w-[min(420px,100%)] rounded-2xl border bg-black/35 px-5 text-lg font-semibold outline-none backdrop-blur-xl transition-colors duration-500",
                    copied ? "border-[#ffd29a] text-[#ffd29a]" : "border-white/20 text-[#F4EFE9]",
                )}
            />
        </DailyAsk>
    );
}
