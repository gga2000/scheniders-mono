"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { primeShipmentsKey } from "@/hooks/use-prime-shipments";
import { supabase } from "@/lib/supabase";
import { primeMonthRates, type PrimeMonthGroup } from "@/lib/prime/months";
import { primeProductReturns, type PrimeProductGroup } from "@/lib/prime/returns-products";
import type { PrimeAreaNorm } from "@/lib/prime/work";
import { primeReturnsSummary, type PrimeReturnsGroup, type PrimeReturnsSummary } from "@/lib/prime/returns";

const groupSchema = z
    .object({
        shipment_status: z.string().nullable(),
        step_code: z.string().nullable(),
        cancelled: z.boolean(),
        resent: z.boolean(),
        governorate: z.string().nullable(),
        reason: z.string().nullable(),
        changed_day: z.string(),
        parcels: z.coerce.number(),
        // Added by migration 20261105080900; absent until it is applied.
        deliver_hours: z.coerce.number().nullish(),
    })
    .transform(
        (r): PrimeReturnsGroup => ({
            shipmentStatus: r.shipment_status,
            stepCode: r.step_code,
            cancelled: r.cancelled,
            resent: r.resent,
            governorate: r.governorate,
            reason: r.reason,
            changedDay: r.changed_day,
            parcels: r.parcels,
            deliverHours: r.deliver_hours ?? undefined,
        }),
    );

/**
 * Why the store's Prime parcels come back: the last 60 days grouped in the
 * database (prime_returns_groups) and read here with the order card's rules.
 * Under the Prime shipments key, so it refreshes with the other Prime views.
 */
export function usePrimeReturns(enabled: boolean) {
    const { session, clientReady, tenantId } = useAuth();
    const query = useQuery({
        queryKey: [...primeShipmentsKey(tenantId), "returns"],
        enabled: enabled && !!session && clientReady && !!tenantId,
        staleTime: 5 * 60_000,
        queryFn: async () => {
            if (!tenantId) throw new Error("No active tenant");
            const { data, error } = await supabase.rpc("prime_returns_groups", { p_tenant_id: tenantId });
            if (error) throw error;
            return z.array(groupSchema).parse(data ?? []);
        },
    });

    const summary = useMemo((): PrimeReturnsSummary | null => (query.data ? primeReturnsSummary(query.data, query.dataUpdatedAt) : null), [query.data, query.dataUpdatedAt]);
    return { summary, isPending: query.isPending, isError: query.isError, refetch: query.refetch };
}

/** How long delivery usually takes in each governorate over the last 30 days, by its code: what the late list compares with. */
export function usePrimeAreaNorms(enabled: boolean): ReadonlyMap<string, PrimeAreaNorm> {
    const { summary } = usePrimeReturns(enabled);
    return useMemo(
        () => new Map((summary?.areas ?? []).flatMap((a) => (a.governorate ? [[a.governorate, { delivered: a.parcels - a.returned, days: a.days }] as const] : []))),
        [summary],
    );
}

const productSchema = z
    .object({
        product_id: z.string(),
        product_name: z.string().nullable(),
        image_url: z.string().nullable(),
        shipment_status: z.string().nullable(),
        step_code: z.string().nullable(),
        cancelled: z.boolean(),
        reason: z.string().nullable(),
        parcels: z.coerce.number(),
    })
    .transform(
        (r): PrimeProductGroup => ({
            productId: r.product_id,
            name: r.product_name,
            imageUrl: r.image_url,
            shipmentStatus: r.shipment_status,
            stepCode: r.step_code,
            cancelled: r.cancelled,
            reason: r.reason,
            parcels: r.parcels,
        }),
    );

/** Which products come back with Prime over the last 30 days (prime_returns_products), against the store's own rate. */
export function usePrimeProductReturns(storeRate: number | null) {
    const { session, clientReady, tenantId } = useAuth();
    const query = useQuery({
        queryKey: [...primeShipmentsKey(tenantId), "returns-products"],
        enabled: !!session && clientReady && !!tenantId,
        staleTime: 5 * 60_000,
        queryFn: async () => {
            if (!tenantId) throw new Error("No active tenant");
            const { data, error } = await supabase.rpc("prime_returns_products", { p_tenant_id: tenantId });
            if (error) throw error;
            return z.array(productSchema).parse(data ?? []);
        },
    });
    const products = useMemo(() => (query.data ? primeProductReturns(query.data, storeRate) : []), [query.data, storeRate]);
    return { products, isPending: query.isPending, isError: query.isError };
}

const monthSchema = z
    .object({ month: z.string(), shipment_status: z.string().nullable(), step_code: z.string().nullable(), cancelled: z.boolean(), parcels: z.coerce.number() })
    .transform((r): PrimeMonthGroup => ({ month: r.month, shipmentStatus: r.shipment_status, stepCode: r.step_code, cancelled: r.cancelled, parcels: r.parcels }));

/** The share Prime delivered in each of the last six months (prime_month_groups). */
export function usePrimeMonthRates() {
    const { session, clientReady, tenantId } = useAuth();
    const query = useQuery({
        queryKey: [...primeShipmentsKey(tenantId), "months"],
        enabled: !!session && clientReady && !!tenantId,
        staleTime: 5 * 60_000,
        queryFn: async () => {
            if (!tenantId) throw new Error("No active tenant");
            const { data, error } = await supabase.rpc("prime_month_groups", { p_tenant_id: tenantId });
            if (error) throw error;
            return z.array(monthSchema).parse(data ?? []);
        },
    });
    const months = useMemo(() => (query.data ? primeMonthRates(query.data, query.dataUpdatedAt) : []), [query.data, query.dataUpdatedAt]);
    return { months, isPending: query.isPending, isError: query.isError };
}
