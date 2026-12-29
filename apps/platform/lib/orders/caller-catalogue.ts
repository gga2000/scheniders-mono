import type { NextRequest } from "next/server";
import type { CatalogueLine } from "@/lib/orders/order-catalogue";
import { loadShopCatalogue } from "@/lib/orders/shop-catalogue";
import { createSupabaseServerClientWithToken } from "@/lib/supabase-server";

/**
 * The store's products for Gemini to pick from, as the screenshot reader
 * reads them: the store the session belongs to, read with the caller's own
 * token, never a list from the request (audit N-04: the browser's list went
 * into the prompt, so its size set the bill). An order is still worth reading
 * without them, so when the products cannot be read the failure is logged
 * under `route` and the products named go to the notes.
 */
export async function callerCatalogue(request: NextRequest, tenantId: string, route: string): Promise<CatalogueLine[]> {
    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    try {
        return await loadShopCatalogue(createSupabaseServerClientWithToken(token), tenantId);
    } catch (err) {
        console.error(`[${route}] could not read the store's products:`, err);
        return [];
    }
}
