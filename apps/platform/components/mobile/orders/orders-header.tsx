"use client";

import { Loader2, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PhoneBarTail } from "@/components/mobile/shell/phone-bar-tail";
import { PhoneSearchField } from "@/components/mobile/shell/phone-search-field";
import { useOrdersContext } from "@/components/providers/orders-provider";
import { useLanguage } from "@/hooks/use-language";
import { useOrderSearchText } from "@/hooks/use-order-search-text";
import type { OrdersNarrowing } from "@/hooks/use-orders-narrowing";
import type { OrderChipId } from "@/lib/orders/order-chips";
import { cn } from "@/lib/utils";
import { useOrderStore } from "@/store/use-order-store";
import { OrdersNarrowingPills } from "./orders-narrowing";
import { OrdersPeriod } from "./orders-period";
import { OrdersStatusTabs } from "./orders-status-tabs";

interface OrdersHeaderProps {
    /** How many orders the list holds; null while that is not known. */
    listed: number | null;
    /** The tabs' numbers are not the length of the list each one opens. */
    countsHidden: boolean;
    /** What hides orders from the list, besides its days and its status. */
    narrowing: OrdersNarrowing[];
    /** The page has not shown its first orders yet. */
    opening: boolean;
    onOpenTools: () => void;
}

/**
 * The top of the phone's orders: find one, whose days, the tools, and the
 * status row, which stays under the top bar while the list scrolls. A search
 * answers from every day and status, so while one is open the days, the tabs
 * and what narrows the list step aside.
 */
export function OrdersHeader({ listed, countsHidden, narrowing, opening, onOpenTools }: OrdersHeaderProps) {
    const { t } = useLanguage();
    const { filters, setFilters, statusCounts, orderSearch } = useOrdersContext();
    const [text, setText] = useOrderSearchText(setFilters);
    const primeQueue = useOrderStore((state) => state.waitingBefore ? "waiting" : state.primeQueue);
    const field = useRef<HTMLInputElement>(null);
    const [typing, setTyping] = useState(false);
    const searching = typing || text !== "";

    // The list is wanted, not the keyboard over it.
    useEffect(() => {
        if (!typing) return;
        const putKeyboardAway = () => field.current?.blur();
        window.addEventListener("touchmove", putKeyboardAway, { passive: true, once: true });
        return () => window.removeEventListener("touchmove", putKeyboardAway);
    }, [typing]);

    const leaveSearch = () => {
        setText("");
        setFilters((prev) => (prev.searchQuery === undefined ? prev : { ...prev, searchQuery: undefined }));
        field.current?.blur();
    };

    const showStatus = (id: OrderChipId) => {
        useOrderStore.getState().setFilterStuckTransit(false);
        setFilters((prev) => ({ ...prev, status: id === "all" ? undefined : id }));
    };

    return (
        <>
            <div className="flex items-center gap-2 px-4 pb-1 pt-1">
                <PhoneSearchField
                    value={text}
                    onChange={setText}
                    placeholder={t(typing ? "phone.orders.searchHint" : "phone.orders.search")}
                    clearLabel={t("orders.ui.clearSearch")}
                    onFocus={() => setTyping(true)}
                    onBlur={() => setTyping(false)}
                    inputRef={field}
                />
                {searching ? (
                    <button
                        type="button"
                        // Pressing it must not close the keyboard first: the row would change under the finger.
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={leaveSearch}
                        className="h-12 shrink-0 rounded-full px-2 text-[16px] font-bold text-foreground active:bg-foreground/[0.06]"
                    >
                        {t("common.cancel")}
                    </button>
                ) : (
                    <>
                        <OrdersPeriod
                            dateFrom={filters.dateFrom}
                            dateTo={filters.dateTo}
                            opening={opening}
                            onChange={(dateFrom, dateTo) => setFilters((prev) => ({ ...prev, dateFrom, dateTo }))}
                        />
                        <button
                            type="button"
                            onClick={onOpenTools}
                            aria-label={t("phone.orders.tools")}
                            aria-haspopup="dialog"
                            className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-full active:scale-95", narrowing.length > 0 ? "bg-foreground text-background" : "bg-[var(--card-bg)] text-foreground")}
                        >
                            <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
                        </button>
                    </>
                )}
            </div>
            <PhoneBarTail listKey={JSON.stringify([filters, narrowing.map(({ id }) => id), primeQueue])}>
                {orderSearch.active ? (
                    <SearchLine listed={listed} />
                ) : (
                    <OrdersStatusTabs status={filters.status || "all"} counts={statusCounts} countsHidden={countsHidden} opening={opening} onPick={showStatus} />
                )}
            </PhoneBarTail>
            {!orderSearch.active && <OrdersNarrowingPills narrowing={narrowing} listed={listed} />}
        </>
    );
}

/** In the status row's place while a search is open: how many it found, and that it looked everywhere. Found nothing: the page under it says so. */
function SearchLine({ listed }: { listed: number | null }) {
    const { t } = useLanguage();
    const { failure, pending, retry } = useOrdersContext().orderSearch;
    if (listed === 0 && !failure && !pending) return null;
    return (
        <div role="status" data-testid="phone-orders-found" className="flex min-h-15 items-center gap-2 px-5 text-[15px] leading-snug text-[var(--foreground-muted)]">
            {failure ? (
                <>
                    <span className="min-w-0 flex-1">{t(failure === "network" ? "orders.ui.searchFailedOffline" : "orders.ui.searchFailedServer")}</span>
                    <button type="button" onClick={retry} className="h-11 shrink-0 rounded-full bg-foreground px-4 text-[15px] font-bold text-background active:scale-[0.97]">
                        {t("orders.ui.tryAgain")}
                    </button>
                </>
            ) : pending || listed === null ? (
                <>
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                    {t("phone.orders.looking")}
                </>
            ) : (
                <span>
                    <b className="font-extrabold text-foreground">{t("phone.orders.found", { count: listed })}</b> {t("phone.orders.foundIn")}
                </span>
            )}
        </div>
    );
}
