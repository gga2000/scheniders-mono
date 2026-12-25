"use client";

import { pricePerUnit, soldBy } from "@scheniders/shared";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { formatCount } from "@/lib/utils";
import type { OrderItem } from "@/types/order";

/** «آخر سعر 27,500»: how low staff may go on this product when the customer bargains. The price beside it says the currency and the unit. */
export function LineFloor({ line, floor }: { line: OrderItem; floor: number | null }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    if (floor === null) return null;
    const by = soldBy(line);
    return (
        <bdi dir={dir} title={t("floor.tip")} data-testid="line-floor" className="shrink-0 font-semibold text-violet-800 dark:text-violet-200">
            {t("floor.line", { price: formatCount(by ? pricePerUnit(floor, by.step) : floor) })}
        </bdi>
    );
}
