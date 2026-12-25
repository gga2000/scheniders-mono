"use client";

import { MoneyFigure } from "@/components/offers/results/money-figure";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { RevealToggle } from "@/components/ui/reveal-toggle";
import { useLanguage } from "@/hooks/use-language";
import type { ProductReport } from "@/lib/products/product-report";

/** What stays with the shop from each paid order, after goods, courier and the parcels that came back. Covered until the eye is pressed. */
export function ReportKept({ kept }: { kept: NonNullable<ProductReport["kept"]> }) {
    const { t } = useLanguage();
    const { revealed } = useFinancialVisibility();
    return (
        <section className="flex flex-col gap-5 rounded-[24px] bg-[#EFFF00] p-7 text-[#121212]" data-testid="product-report-kept">
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-left text-lg font-black">{t("productReport.kept")}</h2>
                <RevealToggle size={18} className="h-9 w-9 text-[#121212] hover:text-[#121212]/70" />
            </div>
            <p className="text-[52px] font-black leading-none tracking-[-0.04em]">
                {kept.orders === 0 ? "–" : revealed ? <MoneyFigure amount={kept.total / kept.orders} plain /> : <span aria-hidden="true">••••</span>}
            </p>
            <div className="mt-auto flex flex-col gap-1 text-left text-[13px] font-medium text-[#121212]/75">
                <p dir="auto">{t("productReport.keptHint")}</p>
                {kept.cost_missing > 0 && (
                    <p className="font-bold text-[#121212]" dir="auto">
                        {t("productReport.keptNoCost", { count: kept.cost_missing })}
                    </p>
                )}
            </div>
        </section>
    );
}
