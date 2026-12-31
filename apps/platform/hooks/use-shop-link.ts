"use client";

import { useCallback } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useStorefrontUrlState } from "@/hooks/use-storefront-url";
import { useTenant } from "@/hooks/use-tenant";

/** The address of a wholesale shop's own page, from its code; null without one, and until the store's own address is known. */
export function useShopLink(): (code: string | null | undefined) => string | null {
    const { tenantId } = useAuth();
    const { data: tenant } = useTenant();
    const { url, resolved } = useStorefrontUrlState(tenant?.slug ?? "", tenantId);
    const store = tenant?.slug && resolved ? url : null;
    return useCallback((code) => (store && code ? `${store}/w/${code}` : null), [store]);
}
