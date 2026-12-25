"use client";

import { useCallback } from "react";
import { orderPageLinkAction } from "@/app/actions/order-page-link";
import { useAuth } from "@/components/auth/auth-provider";
import { useStorefrontUrl } from "@/hooks/use-storefront-url";
import { useTenant } from "@/hooks/use-tenant";
import { freshAccessToken } from "@/lib/authed-fetch";

/** Makes the link of a customer's own order page; null when it could not be made. */
export function useOrderPageUrl(): (orderId: string) => Promise<string | null> {
    const { tenantId } = useAuth();
    const { data: tenant } = useTenant();
    const slug = tenant?.slug ?? "";
    const store = useStorefrontUrl(slug, tenantId);
    return useCallback(
        async (orderId) => {
            if (!slug) return null;
            try {
                const link = await orderPageLinkAction(orderId, await freshAccessToken());
                return link.success ? `${store}${link.path}` : null;
            } catch {
                return null;
            }
        },
        [slug, store],
    );
}
