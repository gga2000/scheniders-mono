import { NextResponse, type NextRequest } from "next/server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { lookStatus, shownCopy } from "@/lib/look-switch/change";
import type { ShopLooksReply } from "@/lib/look-switch/contract";
import { orderingOf } from "@/lib/look-switch/ordering";
import { handColors } from "@/lib/store-dress";
import { readFreeLook, readProductPath, readShop } from "@/lib/look-switch/shop";
import { createTypedSupabaseServiceClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

/**
 * GET /api/store-looks: what the looks page opens with. The look the shop
 * has, one waiting in its draft, the one to go back to, and the look every
 * plan opens. Shop admins only; the shop comes from the session.
 */
async function handleGET(request: NextRequest): Promise<NextResponse> {
    const caller = await requireRequestCaller(request, "tenant-admin");
    if (!caller.ok) return caller.response;
    const db = createTypedSupabaseServiceClient();
    const [shop, productPath] = await Promise.all([readShop(db, caller.tenantId), readProductPath(db, caller.tenantId)]);
    if (!shop) return NextResponse.json({ success: false, error: "no_shop" }, { status: 404 });
    const shown = shownCopy(shop);
    const data: ShopLooksReply = {
        status: lookStatus(shop),
        trades: shop.trades,
        free_look: await readFreeLook(db, shop.trades),
        ordering: orderingOf(shown),
        product_path: productPath,
        colors: shown ? Object.values(handColors(shown)) : [],
    };
    return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "no-store" } });
}

export const GET = withFailureReport("api/store-looks GET", handleGET);
