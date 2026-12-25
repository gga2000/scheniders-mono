"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useLanguage } from "@/hooks/use-language";
import { usePrimeQueueTabs } from "@/hooks/use-prime-queue-tabs";
import { useStatusLabel } from "@/hooks/use-status-label";
import { getDropdownItemStyle } from "@/lib/order-format-utils";
import { OrderStatusIcon, PRIME_QUEUE_ICONS } from "@/lib/order-status-icons";
import { isOrderChipId, MAIN_ORDER_CHIP_IDS, ORDER_CHIP_COLOURS, ORDER_CHIP_IDS, ORDER_CHIP_LABEL_KEYS, type OrderChipCounts, type OrderChipId } from "@/lib/orders/order-chips";
import type { PrimeQueueId } from "@/lib/prime/queues";
import { cn } from "@/lib/utils";
import type { Order } from "@/types/order";

const QUEUE_COLOURS: Record<PrimeQueueId, string> = {
    fix: "bg-[#E5484D] text-white",
    back: "bg-[#FBEAE8] text-[#8F1D13] dark:bg-rose-500/15 dark:text-rose-200",
};

const MAIN: ReadonlySet<string> = new Set(MAIN_ORDER_CHIP_IDS);

interface StatusTab {
    id: string;
    label: string;
    icon?: ReactNode;
    /** Colours of the icon's tile. */
    tile?: string;
    /** Null while the number would not be the length of the list the tab opens. */
    count: number | null;
    on: boolean;
    pick: () => void;
}

interface OrdersStatusTabsProps {
    /** The list's status: one of the tabs, or one a link asked for. */
    status: string;
    counts: OrderChipCounts;
    countsHidden: boolean;
    onPick: (status: OrderChipId) => void;
}

/**
 * The phone's status row: the same tabs, names and numbers as the computer's,
 * swiped sideways. The everyday ones are always there; the rest only while
 * they hold orders, so nothing hides behind a menu.
 */
export function OrdersStatusTabs({ status, counts, countsHidden, onPick }: OrdersStatusTabsProps) {
    const { t } = useLanguage();
    const statusLabel = useStatusLabel();
    const queues = usePrimeQueueTabs();
    const onQueue = queues.some((queue) => queue.on);

    const chip = (id: OrderChipId): StatusTab => ({
        id,
        label: t(id === "all" ? "orders.filter.all" : ORDER_CHIP_LABEL_KEYS[id]),
        icon: id === "all" ? undefined : <OrderStatusIcon status={id} className="h-4 w-4" />,
        tile: ORDER_CHIP_COLOURS[id] ?? getDropdownItemStyle(id as Order["status"]),
        count: countsHidden ? null : counts[id],
        on: !onQueue && status === id,
        pick: () => onPick(id),
    });
    const tabs: StatusTab[] = ORDER_CHIP_IDS
        .filter((id) => MAIN.has(id) || counts[id] > 0 || status === id)
        .map(chip);
    // The Prime queues sit after the abandoned carts, as on the computer.
    tabs.splice(tabs.findIndex((tab) => tab.id === "pending_checkout") + 1, 0, ...queues.map((queue): StatusTab => {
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

    // The picked tab is brought to the middle, so the ones beside it can be reached.
    const row = useRef<HTMLDivElement>(null);
    const picked = tabs.find((tab) => tab.on)?.id;
    const centred = useRef(false);
    useEffect(() => {
        const tab = row.current?.querySelector<HTMLElement>("[aria-pressed=true]");
        if (!row.current || !tab) return;
        row.current.scrollTo({ left: tab.offsetLeft - (row.current.clientWidth - tab.offsetWidth) / 2, behavior: centred.current ? "smooth" : "instant" });
        centred.current = true;
    }, [picked]);

    return (
        <div ref={row} data-guide="order-status-tabs" data-testid="phone-status-tabs" className="scrollbar-hide relative flex gap-2 overflow-x-auto overscroll-x-contain px-4 py-2">
            {tabs.map((tab) => (
                <button
                    key={tab.id}
                    type="button"
                    onClick={tab.pick}
                    aria-pressed={tab.on}
                    data-chip={tab.id}
                    data-chip-count={tab.count ?? undefined}
                    className={cn(
                        "flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full pe-4 text-[15px] font-bold transition-colors duration-150 active:scale-[0.97]",
                        tab.icon ? "ps-1.5" : "ps-4",
                        tab.on ? "bg-foreground text-background" : "bg-[var(--card-bg)] text-foreground",
                    )}
                >
                    {tab.icon && <span aria-hidden="true" className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full border-0!", tab.tile)}>{tab.icon}</span>}
                    {tab.label}
                    {Boolean(tab.count) && <span className={cn("tabular-nums", tab.on ? "opacity-75" : "text-[var(--foreground-muted)]")}>{tab.count}</span>}
                </button>
            ))}
        </div>
    );
}
