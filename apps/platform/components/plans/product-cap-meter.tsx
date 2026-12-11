"use client";

import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { PRODUCT_CAP_WARN } from "@/hooks/use-product-cap";

/** The products used against the Start cap: amber from 80%, red at the cap. */
export function ProductCapMeter({ used, limit, label = "meter" }: { used: number; limit: number; label?: "meter" | "near" }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const share = limit > 0 ? Math.min(1, used / limit) : 1;
    const full = used >= limit;
    return (
        <div className="space-y-1.5" data-testid="product-cap-meter">
            <div
                className="h-2 overflow-hidden rounded-full bg-(--card-border)"
                role="meter"
                aria-valuemin={0}
                aria-valuemax={limit}
                aria-valuenow={Math.min(used, limit)}
            >
                <span
                    className={cn("block h-full rounded-full", full ? "bg-red-500" : share >= PRODUCT_CAP_WARN ? "bg-amber-500" : "bg-emerald-500")}
                    style={{ width: `${share * 100}%` }}
                />
            </div>
            <p dir={dir} className="text-left text-xs font-medium tabular-nums text-muted-foreground">
                {t(label === "near" ? "gate.products.near" : "gate.products.meter", { used, limit })}
            </p>
        </div>
    );
}
