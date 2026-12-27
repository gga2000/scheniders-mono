"use client";

import { useEffect, type Dispatch, type SetStateAction } from "react";
import { useDebounce } from "@/hooks/use-debounce";
import { extractScannedOrderId } from "@/lib/scan-utils";
import { useOrderStore } from "@/store/use-order-store";

/**
 * What is typed in the orders search, on the computer and on phones, and the
 * search it starts a moment after the last key.
 *
 * Search is a server lookup across every date and status (see
 * useServerOrderSearch), so it does not touch the date filter. It used to wipe
 * the date range when a search started, so the client could filter the whole
 * book, and reset it to TODAY when the search was cleared, throwing away
 * whatever range the merchant had been working in.
 */
export function useOrderSearchText(setFilters: Dispatch<SetStateAction<{ searchQuery?: string }>>): [string, (text: string) => void] {
    const text = useOrderStore((state) => state.localSearchQuery);
    const setText = useOrderStore((state) => state.setLocalSearchQuery);
    const settled = useDebounce(text, 300);
    useEffect(() => {
        // Normalize scanned/pasted QR ("QR:{id}|PHONE:..") down to the order id; plain text passes through.
        const next = extractScannedOrderId(settled) || undefined;
        setFilters((prev) => (prev.searchQuery === next ? prev : { ...prev, searchQuery: next }));
    }, [settled, setFilters]);
    return [text, setText];
}
