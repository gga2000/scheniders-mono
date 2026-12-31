import type { NextRequest } from "next/server";
import { createSupabaseServerClientWithToken } from "@/lib/supabase-server";
import { goodsSchema, type Good } from "./schemas";

/**
 * The goods a list or a bill is matched to, read as the caller (server only):
 * wholesale_goods itself refuses who may not see the shop's money, and a shop
 * without wholesale. Null when it refused.
 */
export async function goodsForCaller(request: NextRequest, tenantId: string): Promise<Good[] | null> {
    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    const { data, error } = await createSupabaseServerClientWithToken(token).rpc("wholesale_goods", { p_tenant_id: tenantId });
    if (error?.code === "42501") return null;
    if (error) throw error;
    return goodsSchema.parse(data).items;
}
