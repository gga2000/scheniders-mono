"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { useChangePriceListLink } from "@/hooks/use-price-lists";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";

/** Ends a wholesale link that reached the wrong person, once the shop said it means to. */
export function NewLinkButton() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [open, setOpen] = useState(false);
    const change = useChangePriceListLink();
    const go = () =>
        change.mutate("wholesale", {
            onSuccess: () => {
                setOpen(false);
                toast.success(t("priceList.newLink.done"));
            },
            onError: () => toast.error(t("priceList.linkFailed")),
        });
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <button type="button" className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-foreground/75 transition-colors hover:bg-[var(--card-bg)] hover:text-foreground">
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                    {t("priceList.newLink")}
                </button>
            </PopoverTrigger>
            <PopoverContent align="end" sideOffset={8} className="w-[320px] rounded-2xl border-[var(--card-border)] bg-[var(--card-bg)] p-4">
                <p dir={dir} className="text-left text-sm leading-relaxed text-foreground">{t("priceList.newLink.ask")}</p>
                <button
                    type="button"
                    onClick={go}
                    disabled={change.isPending}
                    className="mt-3 h-10 w-full rounded-xl bg-[var(--ink)] text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                    {t("priceList.newLink.go")}
                </button>
            </PopoverContent>
        </Popover>
    );
}
