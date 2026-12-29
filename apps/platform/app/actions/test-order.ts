"use server";

import { z } from "zod";
import { memberHasPermission } from "@/lib/auth/member-has-permission";
import { resolveCaller } from "@/lib/auth/resolve-order-caller";
import { PERMISSIONS } from "@/lib/permissions";
import { ORDER_READ_COLUMNS } from "@/lib/repositories/order-columns";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import type { Order } from "@/types/order";

/**
 * «لا، هذا طلب حقيقي»: an order the store took as the owner's own test (it came
 * from the shop's number, apps/storefront/app/actions/checkout.ts) counts as a
 * sale from here on. Browsers may not touch the test mark (the database refuses
 * it), so the server does it for whoever may edit orders, in their own shop.
 * The guide's practice orders and the order form's test fill stay tests.
 */
export async function makeTestOrderRealAction(orderId: string, accessToken: string): Promise<{ success: true; order: Order } | { success: false }> {
    const resolved = await resolveCaller(accessToken);
    if ("error" in resolved) return { success: false };
    const { caller } = resolved;
    const id = z.uuid().safeParse(orderId);
    if (!id.success || !(await memberHasPermission(caller, PERMISSIONS.EDIT_ORDERS))) return { success: false };

    const { data, error } = await createSupabaseServiceClient()
        .from("orders")
        .update({ is_test: false })
        .eq("id", id.data)
        .eq("tenant_id", caller.tenantId)
        .eq("is_test", true)
        .eq("guide_practice", false)
        .eq("source", "storefront")
        .is("deleted_at", null)
        .select(ORDER_READ_COLUMNS)
        .maybeSingle();
    if (error) throw new Error(`test order not made real: ${error.message}`);
    return data ? { success: true, order: data as Order } : { success: false };
}
