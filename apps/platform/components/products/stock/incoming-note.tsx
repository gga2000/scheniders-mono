"use client";

import { useState } from "react";
import { Truck } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useOpenPosBySupply } from "@/hooks/use-open-pos-by-supply";
import { arrivalDay, daysUntilDay } from "@/lib/products/on-the-way";
import type { Product } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { useStockWords } from "./use-stock-words";

/** «20 بالطريق، الخميس» beside a product's stock while an order of it has not arrived. */
export function IncomingNote({ product, className }: { product: Product; className?: string }) {
    const { t, language } = useLanguage();
    const words = useStockWords();
    const { data } = useOpenPosBySupply();
    const [now] = useState(() => Date.now());
    const coming = data?.get(product.id);
    if (!coming || coming.quantity <= 0) return null;

    const n = words.count(product, coming.quantity);
    const days = coming.expectedDate ? daysUntilDay(coming.expectedDate, now) : null;
    const text = () => {
        if (days === null || !coming.expectedDate) return t("stockTab.order.incomingPlain", { n });
        if (days < 0) return t("stockTab.order.incomingLate", { n });
        return days === 0 ? t("stockTab.order.incomingToday", { n }) : t("stockTab.order.incoming", { n, day: arrivalDay(coming.expectedDate, now, language) });
    };
    return (
        <span className={cn("inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold", days !== null && days < 0 ? "text-[#C81E32] dark:text-[#F87171]" : "text-muted", className)} data-testid="product-incoming">
            <Truck className="h-3 w-3 shrink-0" aria-hidden />
            <bdi>{text()}</bdi>
        </span>
    );
}
