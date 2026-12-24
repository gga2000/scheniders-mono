"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { primeShipmentsKey } from "@/hooks/use-prime-shipments";
import { supabase } from "@/lib/supabase";
import { addDaysToDayKey, baghdadDayKey, baghdadDayStart } from "@/lib/order-window";
import { primeMonthRange, primeMonthReport, type PrimeMonthParcel, type PrimeMonthReport } from "@/lib/prime/month-report";
import { primeCollectIqd } from "@/lib/prime/pay-placeholder";

const PAGE = 1000;

/** The order fields shown, and the ones the cash at the door depends on (lib/order-money doorCashAmounts). */
const ORDER_COLUMNS = "order_id, customer_name, city, status, price, delivery_fee, payment_status, is_return, is_replacement";

const rowSchema = z.object({
    sent_at: z.string(),
    shipment_status: z.string().nullable(),
    step_code: z.string().nullable(),
    step_name: z.string().nullable(),
    cancelled_at: z.string().nullable(),
    receipt_amount_iqd: z.coerce.number().nullable(),
    shipment_charge: z.coerce.number().nullable(),
    orders: z.object({
        order_id: z.string(),
        customer_name: z.string().nullable(),
        city: z.string().nullable(),
        status: z.string(),
        price: z.coerce.number().nullable(),
        delivery_fee: z.coerce.number().nullable(),
        payment_status: z.string().nullable(),
        is_return: z.boolean().nullable(),
        is_replacement: z.boolean().nullable(),
    }),
});
export type PrimeMonthRow = z.infer<typeof rowSchema>;

/**
 * One prime_shipments row as the report reads it. What Prime collected is
 * its receipt amount, except on a parcel where the driver pays the customer
 * (a refund, or a replacement cheaper than the item it swaps): that receipt
 * carries the 1 IQD placeholder, not cash Prime collected, so it counts 0
 * (Money N-04: the month's collected total added 1 IQD for each). A parcel
 * Prime has not reported an amount for stays empty.
 */
export function primeMonthParcel(r: PrimeMonthRow): PrimeMonthParcel {
    return {
        orderNumber: r.orders.order_id,
        customerName: r.orders.customer_name ?? "",
        city: r.orders.city,
        sentAt: r.sent_at,
        orderStatus: r.orders.status,
        collected: r.receipt_amount_iqd === null ? null : primeCollectIqd(r.receipt_amount_iqd, r.orders),
        fee: r.shipment_charge,
        primeStatus: r.step_name,
        shipmentStatus: r.shipment_status,
        stepCode: r.step_code,
        primeCancelled: r.cancelled_at !== null,
    };
}

async function fetchRange(tenantId: string, range: { from: string; to: string }): Promise<PrimeMonthParcel[]> {
    const parcels: PrimeMonthParcel[] = [];
    // Pages, because the API hands out at most 1000 rows at a time.
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabase
            .from("prime_shipments")
            .select(`sent_at, shipment_status, step_code, step_name, cancelled_at, receipt_amount_iqd, shipment_charge, orders!inner(${ORDER_COLUMNS})`)
            .eq("tenant_id", tenantId)
            .gte("sent_at", range.from)
            .lt("sent_at", range.to)
            .order("sent_at", { ascending: true })
            .order("order_id", { ascending: true })
            .range(from, from + PAGE - 1);
        if (error) throw error;
        const rows = z.array(rowSchema).parse(data ?? []);
        parcels.push(...rows.map(primeMonthParcel));
        if (rows.length < PAGE) return parcels;
    }
}

/** The parcels handed to Prime in the last `days` Baghdad days (today included), for the day-batches view. */
export function usePrimeRecentParcels(days: number, enabled: boolean): { parcels: PrimeMonthParcel[]; isPending: boolean; isError: boolean } {
    const { session, clientReady, tenantId } = useAuth();
    const query = useQuery({
        queryKey: [...primeShipmentsKey(tenantId), "recent", days],
        enabled: enabled && !!session && clientReady && !!tenantId,
        staleTime: 60_000,
        queryFn: () => {
            if (!tenantId) throw new Error("No active tenant");
            const now = Date.now();
            const from = new Date(baghdadDayStart(addDaysToDayKey(baghdadDayKey(now), -(days - 1)))).toISOString();
            return fetchRange(tenantId, { from, to: new Date(now + 86_400_000).toISOString() });
        },
    });
    return { parcels: query.data ?? [], isPending: query.isPending, isError: query.isError };
}

/** The parcels handed to Prime in a Baghdad month (`YYYY-MM`) and the month's counts. */
export function usePrimeMonthReport(month: string, enabled: boolean): { parcels: PrimeMonthParcel[]; report: PrimeMonthReport | null; isPending: boolean; isError: boolean } {
    const { session, clientReady, tenantId } = useAuth();
    const query = useQuery({
        queryKey: [...primeShipmentsKey(tenantId), "month", month],
        enabled: enabled && !!session && clientReady && !!tenantId,
        staleTime: 5 * 60_000,
        queryFn: () => {
            const range = primeMonthRange(month);
            if (!range) throw new Error(`Bad month: ${month}`);
            if (!tenantId) throw new Error("No active tenant");
            return fetchRange(tenantId, range);
        },
    });
    const parcels = query.data ?? [];
    return { parcels, report: query.data ? primeMonthReport(query.data) : null, isPending: query.isPending, isError: query.isError };
}
