"use client";

import { CalendarSearch, CheckCircle2, CloudAlert, PackageOpen, SearchX, WifiOff } from "lucide-react";
import { PhoneEmpty } from "@/components/mobile/shell/phone-empty";
import { useLanguage } from "@/hooks/use-language";
import { useLoadFailureHint } from "@/hooks/use-load-failure-hint";
import { useOrderStore } from "@/store/use-order-store";
import type { PhoneOrdersGap } from "./use-phone-orders-list";

interface OrdersGapProps {
    gap: PhoneOrdersGap;
    /** Shows the orders of every day. */
    onAllDays: () => void;
    /** Drops what narrows the list; absent while nothing does. */
    onDropAll?: () => void;
}

/** The phone's orders list without orders: still coming, not loaded, or why there are none, each with its way out. */
export function OrdersGap({ gap, onAllDays, onDropAll }: OrdersGapProps) {
    const { t } = useLanguage();
    const failureHint = useLoadFailureHint();

    switch (gap.is) {
        case "loading":
            return (
                <div className="space-y-3 px-4 pt-1" aria-busy="true" aria-live="polite" data-testid="phone-orders-loading">
                    {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="h-[156px] w-full animate-pulse rounded-[26px] bg-[var(--card-bg)]" />
                    ))}
                </div>
            );
        case "failed": {
            const failure = failureHint(gap.error);
            return (
                <PhoneEmpty
                    alert
                    name="failed"
                    icon={failure.kind === "network" ? WifiOff : CloudAlert}
                    title={t("orders.ui.errorTitle")}
                    text={failure.hint}
                    action={{ label: t("orders.ui.tryAgain"), onClick: gap.retry }}
                />
            );
        }
        case "searchFailed":
            return null;
        case "queueDone":
            return (
                <PhoneEmpty
                    name="queueDone"
                    icon={CheckCircle2}
                    title={t(`orders.primeQueue.${gap.queue}.empty`)}
                    text={t(`orders.primeQueue.${gap.queue}.emptyHint`)}
                    action={{ label: t("orders.primeQueue.backToList"), onClick: () => useOrderStore.getState().setPrimeQueue(null) }}
                />
            );
        case "waitingDone":
            return (
                <PhoneEmpty
                    name="waitingDone"
                    icon={CheckCircle2}
                    title={t("orders.waiting.done")}
                    text={t("orders.waiting.doneHint")}
                    action={{ label: t("orders.primeQueue.backToList"), onClick: () => useOrderStore.getState().setPrimeQueue(null) }}
                />
            );
        case "period":
            return <PhoneEmpty name="period" icon={CalendarSearch} title={t("orders.emptyState.period.title")} action={{ label: t("phone.orders.period.showAll"), onClick: onAllDays }} />;
        case "noOrders":
            return <PhoneEmpty name="noOrders" icon={PackageOpen} title={t("orders.emptyState.noOrders.title")} text={t("orders.emptyState.noOrders.desc")} />;
        case "noResults":
            return (
                <PhoneEmpty
                    name="noResults"
                    icon={SearchX}
                    title={t("orders.emptyState.noResults.title")}
                    action={onDropAll && { label: t("phone.orders.dropAll"), onClick: onDropAll }}
                />
            );
        case "notFound":
            return <PhoneEmpty name="notFound" icon={SearchX} title={t("phone.orders.notFound")} text={t("phone.orders.notFoundHint")} />;
    }
}
