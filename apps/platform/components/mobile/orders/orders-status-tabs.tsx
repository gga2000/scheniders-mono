"use client";

import { PhonePills, type PhonePill } from "@/components/mobile/shell/phone-pills";
import { useLanguage } from "@/hooks/use-language";
import { usePrimeQueueTabs } from "@/hooks/use-prime-queue-tabs";
import { useStatusLabel } from "@/hooks/use-status-label";
import { getDropdownItemStyle } from "@/lib/order-format-utils";
import { OrderStatusIcon } from "@/components/orders/order-status-icon";
import { PRIME_QUEUE_ICONS } from "@/lib/order-status-icons";
import { isOrderChipId, MAIN_ORDER_CHIP_IDS, ORDER_CHIP_COLOURS, ORDER_CHIP_IDS, ORDER_CHIP_LABEL_KEYS, type OrderChipCounts, type OrderChipId } from "@/lib/orders/order-chips";
import type { PrimeQueueId } from "@/lib/prime/queues";
import type { Order } from "@/types/order";

const QUEUE_COLOURS: Record<PrimeQueueId, string> = {
    fix: "bg-[#E5484D] text-white",
    back: "bg-[#FBEAE8] text-[#8F1D13] dark:bg-rose-500/15 dark:text-rose-200",
};

const MAIN: ReadonlySet<string> = new Set(MAIN_ORDER_CHIP_IDS);

interface OrdersStatusTabsProps {
    /** The list's status: one of the tabs, or one a link asked for. */
    status: string;
    counts: OrderChipCounts;
    countsHidden: boolean;
    /** The page is opening: its first text says which tab is lit, their numbers, and which of the rest hold orders. */
    opening: boolean;
    onPick: (status: OrderChipId) => void;
}

/**
 * The phone's status row: the same tabs, names and numbers as the computer's,
 * swiped sideways. The everyday ones are always there; the rest only while
 * they hold orders, so nothing hides behind a menu.
 */
export function OrdersStatusTabs({ status, counts, countsHidden, opening, onPick }: OrdersStatusTabsProps) {
    const { t } = useLanguage();
    const statusLabel = useStatusLabel();
    const queues = usePrimeQueueTabs();
    const onQueue = queues.some((queue) => queue.on);
    const shown = (id: OrderChipId) => MAIN.has(id) || counts[id] > 0 || status === id;

    const chip = (id: OrderChipId): PhonePill => ({
        id,
        label: t(id === "all" ? "orders.filter.all" : ORDER_CHIP_LABEL_KEYS[id]),
        icon: id === "all" ? undefined : <OrderStatusIcon status={id} className="h-4 w-4" />,
        tile: ORDER_CHIP_COLOURS[id] ?? getDropdownItemStyle(id as Order["status"]),
        // No number while it would not be the length of the list the tab opens.
        count: countsHidden ? null : counts[id],
        on: !onQueue && status === id,
        unsure: !shown(id),
        pick: () => onPick(id),
    });
    const tabs: PhonePill[] = ORDER_CHIP_IDS.filter((id) => opening || shown(id)).map(chip);
    // The Prime queues sit after the abandoned carts, as on the computer.
    tabs.splice(tabs.findIndex((tab) => tab.id === "pending_checkout") + 1, 0, ...queues.map((queue): PhonePill => {
        const Icon = PRIME_QUEUE_ICONS[queue.id];
        return {
            id: `prime_${queue.id}`,
            label: t(`orders.primeQueue.${queue.id}.label`),
            icon: <Icon className="h-4 w-4" aria-hidden="true" />,
            tile: QUEUE_COLOURS[queue.id],
            count: queue.waiting,
            on: queue.on,
            pick: queue.toggle,
        };
    }));
    // A link can ask for a status that has no tab of its own (returns still to be picked up).
    if (!isOrderChipId(status)) {
        tabs.splice(1, 0, {
            id: status,
            label: statusLabel(status),
            icon: <OrderStatusIcon status={status} className="h-4 w-4" />,
            tile: getDropdownItemStyle(status as Order["status"]),
            count: null,
            on: !onQueue,
            pick: () => {},
        });
    }

    return <PhonePills pills={tabs} opening={opening} data-guide="order-status-tabs" data-testid="phone-status-tabs" />;
}
