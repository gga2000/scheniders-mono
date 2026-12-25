"use server";

import { z } from "zod";
import { orderPageSecret, signOrderPageToken } from "@scheniders/shared/order-page-token";
import { memberHasPermission } from "@/lib/auth/member-has-permission";
import { resolveCaller } from "@/lib/auth/resolve-order-caller";
import { PERMISSIONS } from "@/lib/permissions";
import { createSupabaseServiceClient } from "@/lib/supabase-server";

/**
 * The path of a shopper's private order page on their store, for the shop to
 * send them. It lets whoever holds it change the order, so it takes the same
 * permission as changing the order here.
 */
export async function orderPageLinkAction(orderId: string, accessToken: string): Promise<{ success: true; path: string } | { success: false }> {
    const resolved = await resolveCaller(accessToken);
    if ("error" in resolved) return { success: false };
    const { caller } = resolved;
    const id = z.uuid().safeParse(orderId);
    const secret = orderPageSecret();
    if (!id.success || !secret || !(await memberHasPermission(caller, PERMISSIONS.EDIT_ORDERS))) return { success: false };

    const { data, error } = await createSupabaseServiceClient()
        .from("orders")
        .select("id")
        .eq("id", id.data)
        .eq("tenant_id", caller.tenantId)
        .is("deleted_at", null)
        .maybeSingle();
    if (error) throw new Error(`order link read failed: ${error.message}`);
    if (!data) return { success: false };
    return { success: true, path: `/my-order/open/${signOrderPageToken({ tenantId: caller.tenantId, orderId: data.id, level: "full" }, secret)}` };
}
