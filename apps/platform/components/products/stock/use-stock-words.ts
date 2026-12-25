import { formatAmount, productSoldBy } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import { useLineAmount, type ProductUnit } from "@/hooks/use-line-amount";
import type { BuyRow } from "@/lib/products/buy-plan";
import { formatCount } from "@/lib/utils";

/** The Stock tab's phrases built from numbers, the same in every part of it. */
export function useStockWords() {
    const { t, language } = useLanguage();
    const amount = useLineAmount();
    /** «تخلص بعد 5 أيام»; null = it does not sell. `rest` = what is left of it, with what is on the way. */
    const left = (days: number | null, rest: number): string => {
        if (days === null) return t("stockTab.order.noSales");
        if (days > 0) return t("stockTab.order.left", { days: t("stockTab.days", { count: days }) });
        return t(rest > 0 ? "stockTab.order.today" : "stockTab.order.out");
    };
    return {
        left,
        /** The same for a whole product: with sizes, the one that ran out is named. */
        rowLeft: ({ units, daysLeft }: Pick<BuyRow, "units" | "daysLeft">): string => {
            const out = units.filter((u) => u.daysLeft === 0 && u.have + u.coming <= 0);
            const name = out[0]?.name;
            if (name) return out.length === 1 ? t("stockTab.order.outSize", { size: name }) : t("stockTab.order.outSizes", { count: out.length });
            return left(Number.isFinite(daysLeft) ? daysLeft : null, units.reduce((n, u) => n + u.have + u.coming, 0));
        },
        /** «تبيع 3 باليوم», by the week for what sells less than one a day; «تبيع 1.5 كغم باليوم» for something sold by an amount. */
        rate: (product: ProductUnit, perDay: number): string => {
            const by = productSoldBy(product);
            const daily = perDay * (by?.step ?? 1);
            const [n, key] = daily >= 1 ? [daily, "stockTab.order.rate"] : [daily * 7, "stockTab.order.rateWeek"];
            if (n >= 10 && !by) return t(key, { n: formatCount(n) });
            const read = n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
            return t(key, { n: by ? formatAmount(read, by.unit, language === "ar" ? "ar" : "en") : String(read) });
        },
        /** «12», or «10 كغم» for something sold by an amount. */
        count: (product: ProductUnit, pieces: number): string => amount.productCount(product, pieces) ?? formatCount(pieces),
        /** «12 قطعة», or «10 كغم». */
        pieces: (product: ProductUnit, pieces: number): string => amount.productCount(product, pieces) ?? t("stockTab.pieces", { count: pieces }),
    };
}
