"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { useSideReadsHeld } from "@/lib/first-load-hold";
import { supabase } from "@/lib/supabase";
import { productKeys } from "@/hooks/use-products-query";
import { buildPhotoIndex, type ProductPhoto } from "@/lib/orders/line-photo";

const PAGE = 1000;
/** A product's photo rarely changes; any product edit refreshes it through productKeys. */
const STALE_MS = 30 * 60_000;

/**
 * The photos of the shop's products, for order lines that carry none of their
 * own. One read shared by every card, and only once a card needs it.
 */
export function useProductPhotos(wanted: boolean) {
    const { session, clientReady, tenantId } = useAuth();
    const held = useSideReadsHeld();
    return useQuery({
        queryKey: [...productKeys.all, "photos", tenantId] as const,
        queryFn: async () => {
            const products: ProductPhoto[] = [];
            if (!tenantId) return buildPhotoIndex(products);
            for (let from = 0; ; from += PAGE) {
                const { data, error } = await supabase
                    .from("products")
                    .select("id, name, image_url")
                    .eq("tenant_id", tenantId)
                    .order("id")
                    .range(from, from + PAGE - 1);
                if (error) throw error;
                products.push(...data);
                if (data.length < PAGE) return buildPhotoIndex(products);
            }
        },
        enabled: wanted && !!session && clientReady && !!tenantId && !held,
        staleTime: STALE_MS,
    }).data;
}
