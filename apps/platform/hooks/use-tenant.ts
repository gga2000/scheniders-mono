"use client";

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { readTenant, tenantKey, type TenantRow } from "@/lib/frame-reads";

const wholeRow = (row: TenantRow | null) => row;

/**
 * Shared current-tenant query.
 *
 * Several always-mounted parts of the frame need a few fields of the tenant
 * row (banners, the shop code, the sidebar's bookings link, the gear badge,
 * the label's shop line). Each used to fetch it on its own, up to four
 * round-trips and as many CORS preflights on every load. They all read this
 * one cached row; `useTenantRow` picks a part of it with a stable `select`.
 */
export function useTenantRow<T>(select: (row: TenantRow | null) => T, enabled = true) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: tenantKey(tenantId),
        enabled: enabled && !!tenantId,
        // Status/restrictions change occasionally; refetch on focus so a pause or
        // trial change reflects promptly. display_id is effectively static.
        staleTime: 30_000,
        refetchOnWindowFocus: true,
        queryFn: () => {
            if (!tenantId) throw new Error("No active tenant");
            return readTenant(supabase, tenantId);
        },
        select,
    });
}

export function useTenant() {
    return useTenantRow(wholeRow);
}

/** What the store sells (Fermi B10), in the order ticked; empty until known. */
export function useBusinessTypes(): string[] {
    return useTenant().data?.business_types ?? NO_TYPES;
}

const NO_TYPES: string[] = [];

const sellsWholesale = (row: TenantRow | null) => row?.wholesale_on === true;

/** Whether the store sells to shops too; false until known. */
export function useSellsWholesale(): boolean {
    return useTenantRow(sellsWholesale).data === true;
}
