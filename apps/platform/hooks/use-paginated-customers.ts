"use client";

import { useQuery, useInfiniteQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { CACHE_PRESETS } from '@/lib/query-config';
import {
    customersListKey, customerStatsKey, readCustomersPage, readCustomerStats, type PaginatedCustomerFilters,
} from "@/lib/customers/list-read";

export * from "@/lib/customers/list-read";

/**
 * Hook to fetch paginated customers directly from the database using an RPC.
 * Uses useInfiniteQuery to support infinite scrolling in the virtualized list.
 */
export function usePaginatedCustomers(
    limit: number = 20,
    filters?: PaginatedCustomerFilters
) {
    const { tenantId } = useAuth();
    return useInfiniteQuery({
        queryKey: customersListKey(tenantId, limit, filters),
        enabled: !!tenantId,
        initialPageParam: 1,
        queryFn: ({ pageParam }) => readCustomersPage(supabase, limit, filters, pageParam),
        getNextPageParam: (lastPage) => lastPage.nextPage,
        // Keep data fresh for 5 minutes — avoids repeated fetches on navigation
        staleTime: 5 * 60 * 1000,
        gcTime: CACHE_PRESETS.PAGINATION.gcTime,
        // Don't refetch on mount if we already have cached pages — show cached data instantly
        refetchOnMount: false,
        // Refetch when window regains focus to catch new orders
        refetchOnWindowFocus: true,
    });
}

/**
 * Hook to fetch the top-level stats for the dashboard quickly.
 */
export function useCustomerDashboardStats() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: customerStatsKey(tenantId),
        enabled: !!tenantId,
        queryFn: () => readCustomerStats(supabase),
        staleTime: CACHE_PRESETS.PAGINATION.staleTime,
        gcTime: CACHE_PRESETS.PAGINATION.gcTime,
        // Keep the KPI/chip counts in sync with the card list (which refetches on focus).
        refetchOnWindowFocus: true,
    });
}
