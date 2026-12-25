"use client";

import { PRICE_LIST_KINDS, type PriceListKind } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** «مفرد» and «جملة»: two lists, each with its own link. */
export function KindTabs({ kind, onKind }: { kind: PriceListKind; onKind: (kind: PriceListKind) => void }) {
    const { t } = useLanguage();
    return (
        <div role="tablist" aria-label={t("priceList.kind.label")} className="inline-flex rounded-[13px] bg-[var(--background)] p-1">
            {PRICE_LIST_KINDS.map((option) => (
                <button
                    key={option}
                    type="button"
                    role="tab"
                    aria-selected={option === kind}
                    onClick={() => onKind(option)}
                    className={cn(
                        "h-9 rounded-[10px] px-5 text-sm font-semibold transition-colors",
                        option === kind ? "bg-[#1e1a16] text-white dark:bg-primary dark:text-primary-foreground" : "text-muted hover:text-foreground",
                    )}
                >
                    {t(`priceList.kind.${option}`)}
                </button>
            ))}
        </div>
    );
}
