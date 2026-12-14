"use client";

import { useLanguage } from "@/hooks/use-language";
import type { PaginatedCustomer } from "@/hooks/use-paginated-customers";
import { averageBasket, firstDeliveryPending } from "@/lib/customer-reliability";
import { spentLabel } from "@/lib/customer-format";
import { formatIQD } from "@/lib/utils";

/** The money column, set like the Orders card's total: a small label, the spend large, the average basket under it. */
export function RowCardMoney({ customer }: { customer: PaginatedCustomer }) {
    const { t } = useLanguage();
    const pending = firstDeliveryPending(customer);
    const avg = averageBasket(customer.total_spent, customer.completed_count);

    return (
        <div data-row-card-area="money" className="flex w-[170px] flex-shrink-0 flex-col items-end justify-center gap-0.5 self-stretch whitespace-nowrap">
            <span className="text-[11.5px] text-muted-foreground" title={t("customers.spentOnItemsHint")}>{t("customers.spentOnItems")}</span>
            <span className="text-[23px] font-extrabold tabular-nums tracking-tight text-foreground">{spentLabel(customer.total_spent, pending)}</span>
            {avg !== null && (
                <span className="text-[12px] text-muted-foreground">
                    {t("customers.drawer.avgBasket")} <span className="font-semibold tabular-nums text-foreground">{formatIQD(avg)}</span>
                </span>
            )}
        </div>
    );
}
