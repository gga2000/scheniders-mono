"use client";

import { useMemo } from "react";
import { useStockTodayQuery } from "@/hooks/use-stock-today-query";
import { shortLines, type StockedLine } from "@/lib/orders/short-lines";
import type { StockTodayItem } from "@/lib/orders/stock-today";

const NONE = new Map<string, { left: number }>();
const NO_LINES: readonly StockedLine[] = [];
const NO_STOCK: StockTodayItem[] = [];
/** One shared stock read for every card on the page; a confirm elsewhere shows within a minute. */
const SHARED_STALE_MS = 60_000;

/**
 * The short lines of an open order with two lines or more (lib/orders/short-lines).
 * The stock read only starts for such orders, so a shop of one-piece orders
 * never pays for it.
 */
export function useShortLines(status: string, lines: readonly StockedLine[] | null | undefined) {
    const list = lines ?? NO_LINES;
    const wanted = list.length >= 2 && ["new", "contacted", "confirmed"].includes(status);
    const { data } = useStockTodayQuery(wanted, { live: false, staleTime: SHARED_STALE_MS });
    const stock = data ?? NO_STOCK;
    const short = useMemo(() => (wanted && stock.length > 0 ? shortLines(status, list, stock) : NONE), [wanted, status, list, stock]);
    return { short, stock };
}
