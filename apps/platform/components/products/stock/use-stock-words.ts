import { useLanguage } from "@/hooks/use-language";
import { useLineAmount } from "@/hooks/use-line-amount";
import type { Product } from "@/lib/supabase";
import { formatCount } from "@/lib/utils";

/** The Stock tab's phrases built from numbers, the same in every part of it. */
export function useStockWords() {
    const { t } = useLanguage();
    const amount = useLineAmount();
    return {
        /** «تخلص بعد 5 أيام»; null = it does not sell. */
        left: (days: number | null): string => {
            if (days === null) return t("stockTab.order.noSales");
            return days === 0 ? t("stockTab.order.out") : t("stockTab.order.left", { days: t("stockTab.days", { count: days }) });
        },
        /** «تبيع 3 باليوم», by the week for what sells less than one a day. */
        rate: (perDay: number): string => {
            const [n, key] = perDay >= 1 ? [perDay, "stockTab.order.rate"] : [perDay * 7, "stockTab.order.rateWeek"];
            return t(key, { n: n >= 10 ? formatCount(Math.round(n)) : String(Math.round(n * 10) / 10) });
        },
        /** «12», or «10 كغم» for something sold by an amount. */
        count: (product: Product, pieces: number): string => amount.productCount(product, pieces) ?? formatCount(pieces),
        /** «12 قطعة», or «10 كغم». */
        pieces: (product: Product, pieces: number): string => amount.productCount(product, pieces) ?? t("stockTab.pieces", { count: pieces }),
    };
}
