"use client";

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { CACHE_PRESETS } from "@/lib/query-config";

export const attributeValueKeys = {
    all: ["product-attribute-values"] as const,
    forProduct: (productId: string) => [...attributeValueKeys.all, productId] as const,
};

export interface AttributeValueRow {
    attribute_def_id: string;
    value: unknown;
}

async function fetchValues(productId: string): Promise<AttributeValueRow[]> {
    const { data, error } = await supabase
        .from("product_attribute_values")
        .select("attribute_def_id, value")
        .eq("product_id", productId);
    if (error) throw error;
    return data ?? [];
}

export function useProductAttributeValuesQuery(productId: string | undefined) {
    const { session, clientReady } = useAuth();
    return useQuery({
        queryKey: attributeValueKeys.forProduct(productId ?? ""),
        queryFn: () => fetchValues(productId!),
        enabled: !!productId && !!session && clientReady,
        staleTime: CACHE_PRESETS.STANDARD.staleTime,
        gcTime: CACHE_PRESETS.STANDARD.gcTime,
    });
}

/**
 * Write a product's held spec changes: a value is set, null takes the spec off
 * (an empty control deletes the row rather than storing a blank, so "no value"
 * and "the empty string" cannot drift apart). `tenant_id` is sent because the
 * column is NOT NULL, but it is not trusted: a BEFORE trigger overwrites it
 * from the product's own tenant and refuses the row if the definition belongs
 * to a different tenant.
 */
export async function saveProductAttributeValues(productId: string, tenantId: string, held: Record<string, unknown>): Promise<void> {
    const entries = Object.entries(held);
    const sets = entries.filter(([, value]) => value !== null).map(([defId, value]) => ({ product_id: productId, attribute_def_id: defId, tenant_id: tenantId, value }));
    const clears = entries.filter(([, value]) => value === null).map(([defId]) => defId);
    if (sets.length > 0) {
        const { error } = await supabase.from("product_attribute_values").upsert(sets as never, { onConflict: "product_id,attribute_def_id" });
        if (error) throw error;
    }
    if (clears.length > 0) {
        const { error } = await supabase.from("product_attribute_values").delete().eq("product_id", productId).in("attribute_def_id", clears);
        if (error) throw error;
    }
}
