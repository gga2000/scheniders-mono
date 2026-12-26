"use client";

import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { useArrivedOrders } from "@/store/use-arrived-orders";

/** On the menu's Orders button: how many came in since the page was last open. Each one lands with a pop. */
export function NavArrivedOrders({ collapsed }: { collapsed: boolean }) {
    const { t } = useLanguage();
    const count = useArrivedOrders((state) => state.count);
    if (count === 0) return null;
    return (
        <span
            key={count}
            data-testid="nav-arrived-orders"
            className={cn(
                "animate-pop-in absolute grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#d91f36] px-1 text-[11px] font-bold leading-none text-white tabular-nums ring-2 ring-[#1E1E1E]",
                collapsed ? "right-2 top-0.5" : "right-3 top-1/2 -mt-[9px]",
            )}
        >
            <span aria-hidden="true">{count > 99 ? "99+" : count}</span>
            <span className="sr-only">{t("orders.arrival.count", { count })}</span>
        </span>
    );
}
