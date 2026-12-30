"use client";

import { shopIdentityFromRow } from "@scheniders/shared";
import { useTenant } from "@/hooks/use-tenant";

/** The merchant's own store name, the one its customers see; empty until known. */
export function useMerchantName(): string {
    const row = useTenant().data;
    return shopIdentityFromRow(row).name || "";
}
