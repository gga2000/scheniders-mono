"use client";

import { useState } from "react";
import { TrendingUp } from "lucide-react";
import { LazyPart, warmPart } from "@/components/layout/lazy-part";
import { useLanguage } from "@/hooks/use-language";
import { useCostRises } from "@/hooks/use-cost-rises";
import type { Product } from "@/lib/supabase";

const loadDialog = () => import("./cost-rise-dialog").then((m) => m.CostRiseDialog);

/** One quiet row above the products: whose cost went up while the price stayed. Nothing when there are none. */
export function CostRiseStrip({ products }: { products: readonly Product[] }) {
    const { t } = useLanguage();
    const rises = useCostRises(products);
    const [open, setOpen] = useState(false);
    const close = () => setOpen(false);
    if (rises.length === 0) return null;
    return (
        <>
            <section className="flex items-center gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-2" data-testid="cost-rise-strip">
                <TrendingUp className="h-4 w-4 shrink-0 text-[#C81E32] dark:text-[#F87171]" aria-hidden="true" />
                <p className="min-w-0 flex-1 truncate text-left text-sm text-foreground" dir="auto">
                    {rises.length === 1 ? t("costRise.stripOne", { name: rises[0].product.name }) : t("costRise.strip", { count: rises.length })}
                </p>
                <button
                    type="button"
                    onPointerEnter={() => warmPart(loadDialog)}
                    onClick={() => setOpen(true)}
                    className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold text-foreground hover:bg-[var(--background)]"
                    data-testid="cost-rise-open"
                >
                    {t("costRise.open")}
                </button>
            </section>
            {open && <LazyPart load={loadDialog} when props={{ rows: rises, onClose: close }} onFail={close} />}
        </>
    );
}
