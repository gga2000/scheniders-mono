"use client";

import { useSyncExternalStore } from "react";
import { Package, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePlayApp } from "@/hooks/use-play-app";
import { PRODUCT_CAP_WARN, useProductCap } from "@/hooks/use-product-cap";
import { hideToday, isHiddenToday, readHiddenDay, subscribeHiddenToday } from "@/lib/hidden-today";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { ProductCapMeter } from "./product-cap-meter";
import { UpgradeActions } from "./upgrade-actions";
import { PLAN_BUTTON } from "./plan-look";

const nearHiddenKey = (tenantId: string) => `product-cap-near-hidden:${tenantId}`;

/**
 * Start's product cap on the products page (Ali, 2026-12-10, "limit reached:
 * inline, never a wall"; look 2026-12-11, Home's soft cards). Nothing until
 * 80% of the cap; then a yellow card with the count, a ten-step meter and
 * «شوف الفريق», which the merchant can hide for the day; at the cap a pink
 * card that says what stays live and starts the upgrade. Products already in
 * the store keep selling either way.
 */
export function ProductCapCard() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { tenantId } = useAuth();
    const playApp = usePlayApp();
    const cap = useProductCap();
    const showUpgrade = useUpgradeStore((s) => s.show);
    const hiddenDay = useSyncExternalStore(
        subscribeHiddenToday,
        () => (tenantId ? readHiddenDay(nearHiddenKey(tenantId)) : null),
        () => null,
    );
    if (!cap || cap.used < cap.limit * PRODUCT_CAP_WARN) return null;
    const full = cap.used >= cap.limit;

    if (!full || playApp) {
        if (isHiddenToday(hiddenDay)) return null;
        return (
            <div data-testid="product-cap-near" className="pastel-card pastel-card-yellow relative flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
                <div className="flex items-baseline gap-1.5">
                    <p className="text-4xl font-bold tracking-tight tabular-nums text-amber-950">{cap.used}</p>
                    <span className="text-lg font-bold tabular-nums text-amber-800/70">/{cap.limit}</span>
                    <span dir={dir} className="ms-1 text-sm font-semibold text-amber-900/70">{t("gate.products.unit")}</span>
                </div>
                <div className="min-w-[200px] flex-1 space-y-2">
                    {/* Google Play's copy names no plan: the count and the meter only. */}
                    {!playApp && (
                        <span dir={dir} className="inline-flex rounded-full bg-amber-600/20 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                            {t("gate.products.chipNear")}
                        </span>
                    )}
                    <ProductCapMeter used={cap.used} limit={cap.limit} tone="yellow" />
                    {!playApp && (
                        <p dir={dir} className="text-left text-[13px] font-medium text-amber-800/70">
                            {t("gate.products.leftLine", { count: Math.max(0, cap.limit - cap.used) })}
                        </p>
                    )}
                </div>
                {!playApp && (
                    <button
                        type="button"
                        onClick={() => showUpgrade("products.unlimited")}
                        className={cn("rounded-2xl px-4 py-2.5 text-sm font-bold", PLAN_BUTTON)}
                    >
                        {t("gate.products.see")}
                    </button>
                )}
                {tenantId && (
                    <button
                        type="button"
                        aria-label={t("gate.hideToday")}
                        title={t("gate.hideToday")}
                        onClick={() => hideToday(nearHiddenKey(tenantId))}
                        className="absolute right-3 top-3 inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/60 text-amber-900/70 transition-colors hover:bg-white dark:bg-white/10 dark:hover:bg-white/20"
                    >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                )}
            </div>
        );
    }
    return (
        <section data-testid="product-cap-full" className="pastel-card pastel-card-pink relative overflow-hidden p-5">
            <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
                <div className="min-w-0 space-y-2">
                    <span dir={dir} className="inline-flex rounded-full bg-rose-600/20 px-2.5 py-0.5 text-xs font-bold text-rose-800">
                        {t("gate.products.chipFull")}
                    </span>
                    <div className="flex items-baseline gap-1.5">
                        <p className="text-5xl font-bold tracking-tight tabular-nums text-rose-950">{cap.used}</p>
                        <span className="text-xl font-bold tabular-nums text-rose-800/70">/{cap.limit}</span>
                        <span dir={dir} className="ms-1 text-sm font-semibold text-rose-900/70">{t("gate.products.unit")}</span>
                    </div>
                    <h2 dir={dir} className="text-left text-base font-bold text-rose-950 dark:text-white">{t("gate.products.title", { limit: cap.limit })}</h2>
                    <p className="flex items-center gap-2 text-sm font-medium text-rose-800/70">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-600" aria-hidden="true" />
                        <span dir={dir} className="text-left">{t("gate.products.fullLine")}</span>
                    </p>
                </div>
                <div className="relative w-full max-w-sm">
                    <UpgradeActions needs="growth" feature="products.unlimited" tone="soft" />
                </div>
            </div>
            <Package className="pointer-events-none absolute -bottom-4 right-4 h-28 w-28 text-rose-900 opacity-10" aria-hidden="true" />
        </section>
    );
}
