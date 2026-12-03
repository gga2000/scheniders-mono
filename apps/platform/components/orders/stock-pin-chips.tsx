"use client";

import { Package } from "lucide-react";
import { cn } from "@/lib/utils";
import { ProductThumb } from "@/components/products/product-thumb";
import { useLanguage } from "@/hooks/use-language";
import { useStockPins } from "@/hooks/use-stock-pins";
import { useStockTodayQuery } from "@/hooks/use-stock-today-query";
import { laneState, OPEN_BOX_LOW_AT, type StockLane, type StockState, type StockTodayItem } from "@/lib/orders/stock-today";

const BAR = "flex h-[50px] min-w-0 items-center gap-3 rounded-full border border-white/20 bg-white/40 py-1.5 pl-1.5 pr-4 ring-1 ring-black/5 backdrop-blur-md shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] orders-toolbar-pill";

/** Plain ink for a healthy count; colour only when the merchant should look. */
const COUNT_TONE: Record<StockState, string> = {
    oversold: "text-red-600 dark:text-red-400",
    short: "text-amber-600 dark:text-amber-400",
    out: "text-[var(--foreground-muted)]",
    low: "text-amber-600 dark:text-amber-400",
    ok: "text-foreground",
};

/**
 * The store's pinned products beside the Stock pill, as one bar: photo, short
 * name and what is left to sell. Only mounted while this person has the eye on
 * (see useStockPinsShown), so a hidden bar reads and polls nothing. A tap opens
 * Stock today.
 */
export function StockPinChips({ onOpen }: { onOpen: () => void }) {
    const { t } = useLanguage();
    const { data, isSuccess } = useStockTodayQuery(true);
    const { pinned } = useStockPins(data ?? []);

    if (!isSuccess) return null;

    if (pinned.length === 0) {
        return (
            <button type="button" onClick={onOpen} className={cn(BAR, "pl-4 text-sm font-semibold text-[var(--foreground-muted)] transition-colors hover:text-foreground")}>
                {t("orders.stockToday.pin.empty", "Pin products from Stock")}
            </button>
        );
    }

    return (
        <div className={BAR}>
            {pinned.map((item, i) => (
                <div key={item.key} className="flex min-w-0 items-center gap-3">
                    {i > 0 && <span aria-hidden className="h-6 w-px shrink-0 bg-black/10 dark:bg-white/15" />}
                    <PinnedProduct item={item} onOpen={onOpen} />
                </div>
            ))}
        </div>
    );
}

function PinnedProduct({ item, onOpen }: { item: StockTodayItem; onOpen: () => void }) {
    const { t } = useLanguage();
    const fresh = laneState(item.fresh, item.lowAt);
    const box = item.openBox;
    const signed = (n: number) => (n < 0 ? `−${Math.abs(n)}` : String(n));
    return (
        <button
            type="button"
            onClick={onOpen}
            title={item.name}
            aria-label={`${item.shortName}: ${t("orders.stockToday.new", "New")} ${signed(item.fresh.left)}${box ? `, ${t("orders.stockToday.openBox", "Open box")} ${signed(box.left)}` : ""}`}
            className="flex min-w-0 items-center gap-2 rounded-full pr-1 transition-opacity hover:opacity-80"
        >
            <span className="relative grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full bg-black/5 text-[var(--foreground-muted)] ring-2 ring-white dark:bg-white/10 dark:ring-white/10">
                {item.imageUrl ? <ProductThumb src={item.imageUrl} alt="" sizes="32px" /> : <Package className="h-4 w-4" />}
            </span>
            <span className="max-w-[7.5rem] truncate text-sm font-bold text-foreground" dir="auto">{item.shortName}</span>
            <Count lane={item.fresh} state={fresh} />
            {box && <OpenBox lane={box} />}
        </button>
    );
}

/** What is left; past zero it says how many are missing instead of a bare minus. */
function Count({ lane, state }: { lane: StockLane; state: StockState }) {
    const { t } = useLanguage();
    if (state === "oversold") {
        return (
            <span className="whitespace-nowrap rounded-full bg-red-500/10 px-2 py-0.5 text-xs font-extrabold text-red-700 dark:bg-red-500/15 dark:text-red-300" dir="auto">
                {t("orders.stockToday.pin.over", "{count} short", { count: Math.abs(lane.left) })}
            </span>
        );
    }
    if (state === "out") {
        return (
            <span className="whitespace-nowrap rounded-full bg-black/5 px-2 py-0.5 text-xs font-bold text-[var(--foreground-muted)] dark:bg-white/10" dir="auto">
                {t("orders.stockToday.state.out", "Sold out")}
            </span>
        );
    }
    return (
        <span className={cn("text-[17px] font-extrabold leading-none tabular-nums", COUNT_TONE[state])} dir="ltr">
            {lane.left}
        </span>
    );
}

/** Open-box units ride along quietly; nothing when there are none to sell. */
function OpenBox({ lane }: { lane: StockLane }) {
    const { t } = useLanguage();
    if (lane.left === 0) return null;
    const state = laneState(lane, OPEN_BOX_LOW_AT);
    const over = lane.left < 0;
    return (
        <span
            className={cn("whitespace-nowrap text-xs font-semibold", over ? "text-red-600 dark:text-red-400" : state === "low" ? "text-amber-600 dark:text-amber-400" : "text-[var(--foreground-muted)]")}
            dir="auto"
        >
            {over
                ? t("orders.stockToday.pin.openBoxOver", "open box {count} short", { count: Math.abs(lane.left) })
                : t("orders.stockToday.pin.openBox", "+{count} open box", { count: lane.left })}
        </span>
    );
}
