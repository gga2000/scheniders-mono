"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { shelfRow, toShelfProduct, type ShelfProduct } from "@/lib/product-photos/shelf";
import { fetchAllPages } from "@/lib/repositories/fetch-all-pages";
import { supabase } from "@/lib/supabase";

export const photoShelfKey = (tenantId: string | null) => ["photo-shelf", tenantId] as const;

const SHELF_COLUMNS =
    "id, name, short_name, sku, barcode, image_url, gallery_urls, price, box_slots, product_images(count), product_variants(name, sku, barcode)";

/**
 * Every product the shop sells, with how many photos it has. Supplies and
 * catalogue fillers are left out: nobody shoots those. A read of its own, far
 * smaller than the Products page's list, since the walk happens on mobile data.
 * On a computer it is read again every minute the page is in view: the photos
 * may be coming in from the phone meanwhile.
 */
export function usePhotoShelf(enabled: boolean, alsoOnPhone = false) {
    const { tenantId, clientReady } = useAuth();
    const query = useQuery({
        queryKey: photoShelfKey(tenantId),
        enabled: enabled && clientReady && tenantId !== null,
        staleTime: 60_000,
        refetchInterval: alsoOnPhone ? 60_000 : false,
        queryFn: async () => {
            const rows = await fetchAllPages((from, to) =>
                supabase
                    .from("products")
                    .select(SHELF_COLUMNS)
                    .eq("tenant_id", tenantId ?? "")
                    .eq("is_archived", false)
                    .eq("is_supply", false)
                    .eq("is_filler", false)
                    .order("created_at", { ascending: false })
                    .order("id")
                    .range(from, to),
            );
            return z.array(shelfRow).parse(rows).map(toShelfProduct);
        },
    });
    const products = useMemo<readonly ShelfProduct[]>(() => query.data ?? [], [query.data]);
    return { products, loading: query.isPending, failed: query.isError, reload: query.refetch };
}
