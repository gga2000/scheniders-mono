"use client";

import { productSoldBy } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import { useLineAmount } from "@/hooks/use-line-amount";
import { matchRange } from "@/lib/products/search-highlight";
import type { Product } from "@/lib/supabase";

/** A name with the searched word marked, so the eye lands on the match. */
export function MatchedName({ name, tokens }: { name: string; tokens: string[] }) {
    const range = tokens.length > 0 ? matchRange(name, tokens) : null;
    if (!range) return name;
    return (
        <>
            {name.slice(0, range[0])}
            <mark className="rounded-[4px] bg-amber-200 px-0.5 text-inherit dark:bg-amber-400/30">{name.slice(range[0], range[1])}</mark>
            {name.slice(range[1])}
        </>
    );
}

/** A product read as an order line of `quantity` steps, for the amount and price texts. */
export function unitLine(product: Product, quantity: number) {
    return { quantity, price: product.price, unit: product.sell_unit, unit_step: product.unit_step };
}

interface StockLeft {
    label: string;
    tone: "ok" | "low" | "out";
    /** The opened boxes of it, when there are any. */
    openBox: { label: string; over: boolean } | null;
}

/**
 * What is free to sell, said in words: new = on hand minus confirmed orders;
 * open box = open_box_quantity (already net of confirmed open-box orders).
 * Below zero reads as oversold.
 */
export function useStockLeft(): (product: Product) => StockLeft {
    const { t } = useLanguage();
    const { stepper } = useLineAmount();
    return (product) => {
        const fresh = (product.stock_quantity ?? 0) - (product.reserved_quantity ?? 0);
        const openBox = product.open_box_quantity ?? 0;
        const low = fresh <= (product.low_stock_threshold ?? 5);
        // Sold by the kilo (idea 18): what is left reads in kilos, not steps.
        const n = (steps: number): number | string => (productSoldBy(product) ? stepper(unitLine(product, steps)) : steps);
        return {
            label: fresh < 0 ? t("orders.productPicker.stock.over", { count: n(Math.abs(fresh)) })
                : fresh === 0 ? t("orders.productPicker.stock.out")
                    : t(low ? "orders.productPicker.stock.low" : "orders.productPicker.stock.left", { count: n(fresh) }),
            tone: fresh <= 0 ? "out" : low ? "low" : "ok",
            openBox: openBox === 0 ? null : {
                label: openBox < 0 ? t("orders.productPicker.stock.openOver", { count: Math.abs(openBox) }) : t("orders.productPicker.stock.open", { count: openBox }),
                over: openBox < 0,
            },
        };
    };
}
