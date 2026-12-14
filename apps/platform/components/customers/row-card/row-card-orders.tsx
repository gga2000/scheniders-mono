"use client";

import { useLanguage } from "@/hooks/use-language";
import type { PaginatedCustomer } from "@/hooks/use-paginated-customers";
import { cn } from "@/lib/utils";
import { effectiveSuccessRate, firstDeliveryPending } from "@/lib/customer-reliability";
import { ORDER_STATUS_TONE } from "@/lib/order-status-labels";
import { CustomerStatusFlags } from "@/components/customers/customer-status-flags";

/**
 * Middle column of the wide customer card: how their orders went. The order
 * count, the delivered count and the bad outcomes as chips in the order-status
 * colours, one bar that splits the orders the same way, and the delivery rate.
 */
export function RowCardOrders({ customer }: { customer: PaginatedCustomer }) {
    const { t } = useLanguage();
    const pending = firstDeliveryPending(customer);
    const rate = effectiveSuccessRate(customer);
    const bad = customer.rejected_count + customer.no_response_count + customer.returned_count + customer.cancelled_count;
    const delivered = customer.completed_count;
    const open = Math.max(0, customer.total_orders - delivered - bad);
    const parts = [
        { n: delivered, tone: "bg-emerald-500" },
        { n: customer.rejected_count + customer.no_response_count, tone: "bg-rose-500" },
        { n: customer.returned_count, tone: "bg-amber-500" },
        { n: customer.cancelled_count, tone: "bg-stone-400" },
        { n: open, tone: "bg-stone-200 dark:bg-white/15" },
    ].filter((p) => p.n > 0);

    return (
        <div data-row-card-area="orders" className="flex min-w-0 flex-1 flex-col items-start gap-2">
            <div className="flex max-w-full flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center rounded-full bg-foreground px-2.5 py-1 text-xs font-bold tabular-nums text-background whitespace-nowrap">
                    {t("customers.card.orderCount", { count: customer.total_orders })}
                </span>
                {delivered > 0 && (
                    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap", ORDER_STATUS_TONE.delivered)}>
                        <span className="font-mono tabular-nums">{delivered}</span>
                        {t("customers.card.delivered")}
                    </span>
                )}
                <CustomerStatusFlags customer={customer} max={3} />
            </div>
            {parts.length > 0 && (
                <div aria-hidden className="flex h-[7px] w-full max-w-[260px] gap-0.5 overflow-hidden rounded-full">
                    {parts.map((p, i) => <span key={i} className={p.tone} style={{ flexGrow: p.n }} />)}
                </div>
            )}
            <div className="text-[13px]">
                {pending ? (
                    <span className="text-muted-foreground">{t("customers.card.firstDeliveryPending")}</span>
                ) : (
                    <>
                        <span className="font-bold tabular-nums text-foreground">{rate}%</span>{" "}
                        <span className="text-muted-foreground">{t("customers.table.success")}</span>
                    </>
                )}
            </div>
        </div>
    );
}
