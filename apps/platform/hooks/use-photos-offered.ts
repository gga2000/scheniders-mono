"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";

export const photoEditKeys = {
    offer: (tenantId: string | null) => ["photo-edits", tenantId, "offer"] as const,
    tries: (tenantId: string | null) => ["photo-edits", tenantId, "tries"] as const,
    inUse: (tenantId: string | null) => ["photo-edits", tenantId, "in-use"] as const,
    offers: (tenantId: string | null) => ["photo-edits", tenantId, "offers"] as const,
    results: (tenantId: string | null) => ["photo-edits", tenantId, "results"] as const,
};

/**
 * Whether professional photos are offered to this shop, for the pages that only
 * lead to them. What reads the answer comes with the question, so those pages
 * do not carry the photo tool (hooks/use-photo-edits) in their first load.
 */
export function usePhotosOffered(enabled: boolean): boolean {
    const { tenantId, clientReady } = useAuth();
    const { data } = useQuery({
        queryKey: photoEditKeys.offer(tenantId),
        enabled: enabled && clientReady && tenantId !== null,
        queryFn: async () => (await import("@/lib/product-photos/edit-calls")).loadPhotoEditOffer(),
        staleTime: 5 * 60_000,
    });
    return data?.offer.on ?? false;
}
