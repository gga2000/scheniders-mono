"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePlayApp } from "@/hooks/use-play-app";
import { PRODUCT_CAP_WARN, useProductCap } from "@/hooks/use-product-cap";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { PlanBadge } from "./plan-badge";
import { ProductCapMeter } from "./product-cap-meter";
import { UpgradeActions } from "./upgrade-panel";

/**
 * Start's product cap on the products page (Ali, 2026-12-10, "limit reached:
 * inline, never a wall"). Nothing until 80% of the cap; then a quiet meter;
 * at the cap, what stays live and the two ways on. Products already in the
 * store keep selling either way.
 */
export function ProductCapCard() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const playApp = usePlayApp();
    const cap = useProductCap();
    const showUpgrade = useUpgradeStore((s) => s.show);
    if (!cap || cap.used < cap.limit * PRODUCT_CAP_WARN) return null;
    const full = cap.used >= cap.limit;

    if (!full || playApp) {
        return (
            <div data-testid="product-cap-near" className="flex items-center gap-4 rounded-2xl border border-(--card-border) bg-(--card-bg) px-4 py-3">
                <div className="min-w-0 flex-1">
                    <ProductCapMeter used={cap.used} limit={cap.limit} label="near" />
                </div>
                {!playApp && (
                    <button type="button" onClick={() => showUpgrade("products.unlimited")} className="shrink-0">
                        <PlanBadge plan="growth" />
                    </button>
                )}
            </div>
        );
    }
    return (
        <section data-testid="product-cap-full" className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50/50 p-5 dark:border-amber-700 dark:bg-amber-950/20">
            <h2 dir={dir} className="text-left text-base font-bold text-foreground">{t("gate.products.title", { limit: cap.limit })}</h2>
            <ProductCapMeter used={cap.used} limit={cap.limit} />
            <p dir={dir} className="text-left text-sm text-muted-foreground">{t("gate.products.body")}</p>
            <UpgradeActions needs="growth" feature="products.unlimited" />
        </section>
    );
}
