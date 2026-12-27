"use client";

import { Bell } from "lucide-react";
import { useOrdersContext } from "@/components/providers/orders-provider";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useWaitingBeforeCount } from "@/hooks/use-waiting-before";
import { cn } from "@/lib/utils";
import { useOrderStore } from "@/store/use-order-store";

/**
 * «3 طلبات تنتظرك من قبل اليوم · شوفها»: the page opens on today, so an order
 * from last night is not on it. One tap shows the waiting ones in place of
 * the list, another goes back to the list as it was. Not there while none wait.
 * `inside`: the foot of the phone's strip of orders to call (RunStrip), not a bar of its own.
 */
export function WaitingOrdersLine({ inside = false }: { inside?: boolean }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { filters, setFilters, orderSearch } = useOrdersContext();
    const count = useWaitingBeforeCount();
    const open = useOrderStore((s) => s.waitingBefore);
    const showWaiting = useOrderStore((s) => s.openWaitingBefore);
    const leave = useOrderStore((s) => s.setPrimeQueue);
    // A search already looks through every day.
    if (count === 0 || orderSearch.active) return null;

    const press = () => {
        if (open) return leave(null);
        // The risk filter would hide some of them. Changing a filter closes the list, so it goes first.
        if (filters.riskLevel) setFilters((prev) => ({ ...prev, riskLevel: undefined }));
        showWaiting();
    };

    return (
        <button
            type="button"
            data-testid="waiting-orders-line"
            data-count={count}
            aria-pressed={open}
            onClick={press}
            className={cn(
                "flex w-full items-center gap-3 px-4 text-left text-[15px] font-bold text-white",
                inside
                    ? "-mt-6 min-h-[70px] rounded-b-[24px] bg-[#d91f36] pt-6 active:bg-[#c01a30]"
                    : "mb-3 rounded-2xl bg-[#d91f36] py-3 transition-colors hover:bg-[#c01a30] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d91f36]",
            )}
        >
            <Bell className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span dir={dir} className="min-w-0 flex-1 text-left">{t("orders.waiting.line", { count })}</span>
            <span className="shrink-0 underline underline-offset-4">
                {open ? t("orders.primeQueue.backToList") : t("orders.waiting.show", { count })}
            </span>
        </button>
    );
}
