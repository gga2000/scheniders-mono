"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PriceListItem, PriceListKind, PriceListLook } from "@scheniders/shared";
import { useAuth } from "@/hooks/use-auth";
import { isSavedElsewhere, myPriceListsSchema, priceListSaveSchema, type MyPriceLists, type SeenLists } from "@/lib/price-list";
import { supabase } from "@/lib/supabase";

const priceListsKey = (tenantId: string | null | undefined) => ["price-lists", tenantId] as const;

/** The shop's price lists, with how often each link was opened this week. */
export function usePriceLists() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: priceListsKey(tenantId),
        enabled: !!tenantId,
        staleTime: 30_000,
        queryFn: async () => {
            const { data, error } = await supabase.rpc("my_price_lists", { p_tenant_id: tenantId ?? "" });
            if (error) throw error;
            return myPriceListsSchema.parse(data);
        },
    });
}

export interface PriceListToSave {
    kind: PriceListKind;
    look: PriceListLook;
    items: PriceListItem[];
    /** The page's own record, read when this save's turn comes and moved on by it, so its next save stands on this one. */
    seen: SeenLists;
}

/**
 * Saves a whole list and answers its link's code. One save at a time, so the
 * last change is the one kept. A list another device saved meanwhile is not
 * written over: the save is refused (isSavedElsewhere) and the list read again.
 */
export function useSavePriceList() {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    const queryKey = priceListsKey(tenantId);
    return useMutation({
        scope: { id: "price-list" },
        // A read already on its way would bring back the list as it was before this save.
        onMutate: () => queryClient.cancelQueries({ queryKey }),
        mutationFn: async ({ kind, look, items, seen }: PriceListToSave) => {
            const { data, error } = await supabase.rpc("save_price_list", {
                p_tenant_id: tenantId ?? "",
                p_kind: kind,
                p_look: look,
                p_items: items.map((item) => ({ ...item })),
                p_seen: seen[kind],
            });
            if (error) throw error;
            const save = priceListSaveSchema.parse(data);
            seen[kind] = save.saved_at;
            return save;
        },
        onSuccess: (save, { kind, look, items }) =>
            queryClient.setQueryData<MyPriceLists>(queryKey, (lists) => ({
                ...lists,
                [kind]: { opens_week: 0, orders_week: 0, ...lists?.[kind], look, items, ...save },
            })),
        onError: (error) => (isSavedElsewhere(error) ? queryClient.invalidateQueries({ queryKey }) : undefined),
    });
}

/** Ends the old link and answers the new one's code. */
export function useChangePriceListLink() {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    return useMutation({
        scope: { id: "price-list" },
        mutationFn: async (kind: PriceListKind) => {
            const { data, error } = await supabase.rpc("change_price_list_link", { p_tenant_id: tenantId ?? "", p_kind: kind });
            if (error) throw error;
            return data;
        },
        onSuccess: (code, kind) =>
            queryClient.setQueryData<MyPriceLists>(priceListsKey(tenantId), (lists) => {
                const list = lists?.[kind];
                return list && code ? { ...lists, [kind]: { ...list, link_code: code } } : lists;
            }),
    });
}
