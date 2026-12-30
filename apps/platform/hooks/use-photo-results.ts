"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { photoShelfKey } from "@/hooks/use-photo-shelf";
import { photoEditKeys } from "@/hooks/use-photos-offered";
import { productImageKeys } from "@/hooks/use-product-images-query";
import { refreshProductRows } from "@/hooks/use-products-query";
import { resendUntilAnswered } from "@/lib/connection";
import { decidePhotoResult, loadPhotoResults } from "@/lib/product-photos/edit-calls";
import type { PhotoResult, PhotoResultAction } from "@/lib/product-photos/results";

const none: readonly PhotoResult[] = [];

/** What each new main photo of the shop sold (lib/product-photos/results), and the choices that follow from it. */
export function usePhotoResults(enabled: boolean): {
    results: readonly PhotoResult[];
    loading: boolean;
    failed: boolean;
    decide: (result: PhotoResult, action: PhotoResultAction) => Promise<void>;
} {
    const { tenantId, clientReady } = useAuth();
    const queryClient = useQueryClient();
    // Visitors come all day: a page opened again after a while reads the counts anew.
    const query = useQuery({ queryKey: photoEditKeys.results(tenantId), enabled: enabled && clientReady && tenantId !== null, queryFn: loadPhotoResults, staleTime: 60_000 });

    const decide = useCallback(
        async ({ id, product_id }: PhotoResult, action: PhotoResultAction) => {
            try {
                await resendUntilAnswered(() => decidePhotoResult(id, action));
            } finally {
                await queryClient.invalidateQueries({ queryKey: ["photo-edits", tenantId] });
            }
            if (action !== "back") return;
            void queryClient.invalidateQueries({ queryKey: photoShelfKey(tenantId) });
            void queryClient.invalidateQueries({ queryKey: productImageKeys.list(product_id) });
            void refreshProductRows(queryClient, tenantId, [product_id]);
        },
        [queryClient, tenantId],
    );
    return { results: query.data ?? none, loading: enabled && query.isPending, failed: query.isError, decide };
}
